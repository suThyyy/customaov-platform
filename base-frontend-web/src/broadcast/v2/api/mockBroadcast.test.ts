import { beforeEach, describe, expect, it } from 'vitest'
import { BroadcastApiError } from '../errors'
import { createMockBroadcast, type BroadcastSource } from './mockBroadcast'
import type { BroadcastSourceMember } from './source'

function makeTenMembers(): BroadcastSourceMember[] {
  const lanes = ['top', 'jungle', 'mid', 'adc', 'support'] as const
  return [
    ...lanes.map((lane, i) => ({
      memberId: `a-${i}`,
      side: 'a' as const,
      slot: i,
      name: `A${i + 1}`,
      lane,
      hero: `HeroA${i + 1}`,
    })),
    ...lanes.map((lane, i) => ({
      memberId: `b-${i}`,
      side: 'b' as const,
      slot: i,
      name: `B${i + 1}`,
      lane,
      hero: `HeroB${i + 1}`,
    })),
  ]
}

describe('mockBroadcast', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('syncs across two tabs, separates preview from presence, and supports NORMAL mode + REPLAY + ended rules', async () => {
    let clock = Date.parse('2026-12-24T00:00:00.000Z')
    const source: BroadcastSource = {
      channelId: 'ch-normal',
      kind: 'room',
      label: 'Phòng Từng Ván',
      editing: {
        context: { roomId: 'r-normal', gameRef: 's-norm:2' },
        roundLabel: null,
        mode: 'NORMAL',
        bestOf: null,
        gameNumber: 2,
        teams: {
          a: { label: 'Đội Xanh', wins: null },
          b: { label: 'Đội Đỏ', wins: null },
        },
        members: makeTenMembers(),
        waiting: [],
        result: {
          context: { roomId: 'r-normal', gameRef: 's-norm:1' },
          gameNumber: 1,
          status: 'game_won',
          winner: 'a',
        },
        capacity: 10,
      },
      matches: [],
      authorized: true,
    }

    let uuidCounter = 0
    const uuid = () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`
    const tabHost = createMockBroadcast({ getSource: () => source, now: () => clock, uuid })
    const tabOutput = createMockBroadcast({ getSource: () => null, now: () => clock, uuid })

    const opened = await tabHost.open({ roomId: 'r-normal' })
    expect(opened.editing?.mode).toBe('NORMAL')
    expect(opened.editing?.bestOf).toBeNull()

    // Preview does NOT create output presence
    const previewLineup = await tabHost.preview('ch-normal', {
      context: { roomId: 'r-normal', gameRef: 's-norm:2' },
      scene: 'LINEUP',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: 10,
      showCountdown: true,
    })
    expect(previewLineup.errors).toEqual([])
    const afterPreview = await tabHost.readControl('ch-normal', null)
    expect(afterPreview.outputs).toEqual([])

    // Issue link and read from output tab
    const linked = await tabHost.command('ch-normal', {
      action: 'ISSUE_LINK',
      commandId: uuid(),
      expectedRevision: afterPreview.channel.revision,
    })
    const grant = linked.channel.grant!
    const env1 = await tabOutput.read(
      grant,
      -1,
      { clientId: 'obs-1', renderedRevision: linked.channel.revision, state: 'hidden' },
      new AbortController().signal,
    )
    expect(env1.status).toBe('ok')

    // Publish LINEUP and check replayPresentationId persists after expiry
    const pubState = await tabHost.command('ch-normal', {
      action: 'PUBLISH',
      commandId: 'cmd-pub-1',
      expectedRevision: linked.channel.revision,
      context: { roomId: 'r-normal', gameRef: 's-norm:2' },
      scene: 'LINEUP',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: 10,
      showCountdown: true,
      sourceVersion: previewLineup.sourceVersion,
    })
    expect(pubState.outputs).toHaveLength(1)
    const presId = pubState.published!.presentation!.presentationId
    expect(pubState.published?.replayPresentationId).toBe(presId)

    // Advance 11s -> expired -> output reads presentation: null at same revision, replayPresentationId still kept
    clock += 11_000
    const envExpired = await tabOutput.read(grant, pubState.channel.revision, null, new AbortController().signal)
    expect(envExpired).toMatchObject({ status: 'ok', revision: pubState.channel.revision, presentation: null })
    const controlAfterExpiry = await tabHost.readControl('ch-normal', null)
    expect(controlAfterExpiry.published?.replayPresentationId).toBe(presId)

    // REPLAY with presentationId works
    const replayed = await tabHost.command('ch-normal', {
      action: 'REPLAY',
      presentationId: presId,
      commandId: uuid(),
      expectedRevision: controlAfterExpiry.channel.revision,
    })
    expect(replayed.published?.presentation?.presentationId).not.toBe(presId)

    // RESULT_FRAME uses editing.result.context (game 1), NOT editing.context (game 2)
    const resPreview = await tabHost.preview('ch-normal', {
      context: { roomId: 'r-normal', gameRef: 's-norm:1' },
      scene: 'RESULT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    expect(resPreview.content?.scene).toBe('RESULT_FRAME')
    expect(resPreview.content?.payload.gameNumber).toBe(1)

    // Replaying same commandId returns CURRENT state (not old snapshot) and rejects different payload
    const revokeCmd = {
      action: 'REVOKE_LINK' as const,
      commandId: 'cmd-revoke',
      expectedRevision: replayed.channel.revision,
    }
    const revoked = await tabHost.command('ch-normal', revokeCmd)
    expect(revoked.channel.grant).toBeNull()
    expect(await tabOutput.read(grant, -1, null, new AbortController().signal)).toEqual({ status: 'revoked' })

    const retryPubCurrent = await tabHost.command('ch-normal', {
      action: 'PUBLISH',
      commandId: 'cmd-pub-1',
      expectedRevision: linked.channel.revision,
      context: { roomId: 'r-normal', gameRef: 's-norm:2' },
      scene: 'LINEUP',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: 10,
      showCountdown: true,
      sourceVersion: previewLineup.sourceVersion,
    })
    expect(retryPubCurrent.channel.grant).toBeNull()
    expect(retryPubCurrent.channel.revision).toBe(revoked.channel.revision)

    await expect(
      tabHost.command('ch-normal', {
        action: 'HIDE',
        commandId: 'cmd-pub-1',
        expectedRevision: 0,
      }),
    ).rejects.toMatchObject({ code: 'COMMAND_REUSED' })

    // Ended channel accepts ONLY REOPEN and HIDE
    const ended = await tabHost.command('ch-normal', {
      action: 'END',
      commandId: uuid(),
      expectedRevision: revoked.channel.revision,
    })
    expect(ended.channel.status).toBe('ended')
    await expect(
      tabHost.command('ch-normal', {
        action: 'ISSUE_LINK',
        commandId: uuid(),
        expectedRevision: ended.channel.revision,
      }),
    ).rejects.toBeInstanceOf(BroadcastApiError)

    const hiddenWhileEnded = await tabHost.command('ch-normal', {
      action: 'HIDE',
      commandId: uuid(),
      expectedRevision: 0,
    })
    expect(hiddenWhileEnded.channel.status).toBe('ended')

    const reopened = await tabHost.command('ch-normal', {
      action: 'REOPEN',
      commandId: uuid(),
      expectedRevision: hiddenWhileEnded.channel.revision,
    })
    expect(reopened.channel.status).toBe('active')
    expect(reopened.channel.grant).toBeNull()
  })
})
