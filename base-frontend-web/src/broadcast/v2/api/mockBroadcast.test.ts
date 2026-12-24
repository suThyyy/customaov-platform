import { beforeEach, describe, expect, it, vi } from 'vitest'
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

  it('does not revive hidden scene or revoked grant when read ACK interleaves with HIDE/REVOKE_LINK', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    const source: BroadcastSource = {
      channelId: 'ch-race',
      kind: 'room',
      label: 'Phòng Race',
      editing: {
        context: { roomId: 'r-race', gameRef: 'r-race:r1:1' },
        roundLabel: null,
        mode: 'NORMAL',
        bestOf: null,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: null }, b: { label: 'B', wins: null } },
        members: makeTenMembers(),
        waiting: [],
        result: null,
      },
      matches: [],
      authorized: true,
    }

    let uuidSeq = 0
    const uuid = () => `10000000-0000-4000-8000-${String(++uuidSeq).padStart(12, '0')}`
    const tabHost = createMockBroadcast({ getSource: () => source, now: () => clock, uuid })
    const opened = await tabHost.open({ roomId: 'r-race' })
    const linked = await tabHost.command('ch-race', {
      action: 'ISSUE_LINK',
      commandId: uuid(),
      expectedRevision: opened.channel.revision,
    })
    const grant = linked.channel.grant!
    const prev = await tabHost.preview('ch-race', {
      context: { roomId: 'r-race', gameRef: 'r-race:r1:1' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    const pub = await tabHost.command('ch-race', {
      action: 'PUBLISH',
      commandId: uuid(),
      expectedRevision: linked.channel.revision,
      context: { roomId: 'r-race', gameRef: 'r-race:r1:1' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
      sourceVersion: prev.sourceVersion,
    })

    // Interleave: trigger HIDE at the moment output tab reads GRANT_PREFIX before locking channel
    let pendingHide: Promise<unknown> | null = null
    let injectHide = true
    const instrumentedStorage: Storage = {
      get length() {
        return localStorage.length
      },
      clear: () => localStorage.clear(),
      key: (i) => localStorage.key(i),
      removeItem: (k) => localStorage.removeItem(k),
      setItem: (k, v) => localStorage.setItem(k, v),
      getItem: (k) => {
        if (injectHide && k === `customaov.broadcast.v2.grant.${grant}`) {
          injectHide = false
          pendingHide = tabHost.command('ch-race', {
            action: 'HIDE',
            commandId: uuid(),
            expectedRevision: 0,
          })
        }
        return localStorage.getItem(k)
      },
    }

    const tabOutput = createMockBroadcast({
      getSource: () => null,
      now: () => clock,
      uuid,
      storage: instrumentedStorage,
    })

    const envAfterHide = await tabOutput.read(
      grant,
      -1,
      { clientId: 'obs-race', renderedRevision: pub.channel.revision, state: 'rendered' },
      new AbortController().signal,
    )
    await pendingHide
    expect(envAfterHide).toMatchObject({ status: 'ok', presentation: null })
    const stateAfterHide = await tabHost.readControl('ch-race', null)
    expect(stateAfterHide.published?.presentation).toBeNull()

    // Same interleaving with REVOKE_LINK: ACK must see revoked and never revive grant
    let pendingRevoke: Promise<unknown> | null = null
    let injectRevoke = true
    const instrumentedRevokeStorage: Storage = {
      ...instrumentedStorage,
      getItem: (k) => {
        if (injectRevoke && k === `customaov.broadcast.v2.grant.${grant}`) {
          injectRevoke = false
          pendingRevoke = tabHost.command('ch-race', {
            action: 'REVOKE_LINK',
            commandId: uuid(),
            expectedRevision: stateAfterHide.channel.revision,
          })
        }
        return localStorage.getItem(k)
      },
    }
    const tabOutput2 = createMockBroadcast({
      getSource: () => null,
      now: () => clock,
      uuid,
      storage: instrumentedRevokeStorage,
    })
    const envAfterRevoke = await tabOutput2.read(
      grant,
      -1,
      { clientId: 'obs-race', renderedRevision: pub.channel.revision, state: 'rendered' },
      new AbortController().signal,
    )
    await pendingRevoke
    expect(envAfterRevoke).toEqual({ status: 'revoked' })
    const stateAfterRevoke = await tabHost.readControl('ch-race', null)
    expect(stateAfterRevoke.channel.grant).toBeNull()
  })

  it('migrates draft once under lock across START previousGameRef keeping version and matching memberId', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    const membersBefore = makeTenMembers()
    let matchState: BroadcastSource = {
      channelId: 'ch-start',
      kind: 'room',
      label: 'Phòng START',
      editing: {
        context: { roomId: 'r-start', gameRef: 'r-start:r1:1' },
        roundLabel: 'Vòng 1',
        mode: 'COMPETITIVE',
        bestOf: 3,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: 0 }, b: { label: 'B', wins: 0 } },
        members: membersBefore,
        waiting: [],
        result: null,
      },
      matches: [],
      authorized: true,
    }

    const api = createMockBroadcast({ getSource: () => matchState, now: () => clock })
    await api.open({ roomId: 'r-start' })

    const v1 = await api.saveDraft('ch-start', {
      gameRef: 'r-start:r1:1',
      version: 0,
      slots: membersBefore.map((m) => ({
        memberId: m.memberId,
        lane: m.lane ?? null,
        hero: m.memberId === 'a-0' ? 'Florentino' : m.hero ?? null,
      })),
    })
    expect(v1.version).toBe(1)

    // START creates series and replaces one player (b-4 -> b-new)
    const membersAfter = membersBefore.map((m) =>
      m.memberId === 'b-4' ? { ...m, memberId: 'b-new', name: 'NewSup', lane: null, hero: null } : m,
    )
    matchState = {
      ...matchState,
      editing: {
        ...matchState.editing!,
        context: { roomId: 'r-start', gameRef: 'series-99:1' },
        previousGameRef: 'r-start:r1:1',
        members: membersAfter,
      },
    }

    const afterStart = await api.readControl('ch-start', null)
    expect(afterStart.editing?.draft.gameRef).toBe('series-99:1')
    expect(afterStart.editing?.draft.version).toBe(1)
    expect(afterStart.editing?.draft.slots.find((s) => s.memberId === 'a-0')?.hero).toBe('Florentino')
    // Replaced member must not inherit old player's hero/lane
    expect(afterStart.editing?.draft.slots.find((s) => s.memberId === 'b-new')).toEqual({
      memberId: 'b-new',
      lane: null,
      hero: null,
    })
  })

  it('re-reads source and authorization inside lock before PUBLISH and hashes reserveCount and capacity in sourceVersion', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    let source: BroadcastSource = {
      channelId: 'ch-hash',
      kind: 'room',
      label: 'Phòng Hash',
      editing: {
        context: { roomId: 'r-hash', gameRef: 'r-hash:r1:1' },
        roundLabel: null,
        mode: 'NORMAL',
        bestOf: null,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: null }, b: { label: 'B', wins: null } },
        members: makeTenMembers(),
        waiting: [],
        reserveCount: 1,
        capacity: 10,
        result: null,
      },
      matches: [],
      authorized: true,
    }

    const api = createMockBroadcast({ getSource: () => source, now: () => clock })
    const opened = await api.open({ roomId: 'r-hash' })

    const prev1 = await api.preview('ch-hash', {
      context: { roomId: 'r-hash', gameRef: 'r-hash:r1:1' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })

    // Changing reserveCount or capacity must change sourceVersion -> SOURCE_CHANGED on PUBLISH
    source = {
      ...source,
      editing: { ...source.editing!, reserveCount: 3, capacity: 12 },
    }
    const prev2 = await api.preview('ch-hash', {
      context: { roomId: 'r-hash', gameRef: 'r-hash:r1:1' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    expect(prev2.sourceVersion).not.toBe(prev1.sourceVersion)

    await expect(
      api.command('ch-hash', {
        action: 'PUBLISH',
        commandId: 'pub-stale-reserve',
        expectedRevision: opened.channel.revision,
        context: { roomId: 'r-hash', gameRef: 'r-hash:r1:1' },
        scene: 'WAITING',
        swapSides: false,
        layoutProfile: 'safe-16x9',
        durationSeconds: null,
        showCountdown: false,
        sourceVersion: prev1.sourceVersion,
      }),
    ).rejects.toMatchObject({ code: 'SOURCE_CHANGED' })

    // If authorization changes while waiting for lock, PUBLISH inside lock rejects FORBIDDEN
    let lockRelease!: () => void
    const heldLock = new Promise<void>((r) => {
      lockRelease = r
    })
    let callIdx = 0
    vi.stubGlobal('navigator', {
      locks: {
        request: async (_name: string, fn: () => unknown) => {
          callIdx += 1
          if (callIdx === 1) {
            await heldLock
          }
          return fn()
        },
      },
    })
    try {
      const pubPromise = api.command('ch-hash', {
        action: 'PUBLISH',
        commandId: 'pub-auth-race',
        expectedRevision: opened.channel.revision,
        context: { roomId: 'r-hash', gameRef: 'r-hash:r1:1' },
        scene: 'WAITING',
        swapSides: false,
        layoutProfile: 'safe-16x9',
        durationSeconds: null,
        showCountdown: false,
        sourceVersion: prev2.sourceVersion,
      })
      source = { ...source, authorized: false }
      lockRelease()
      await expect(pubPromise).rejects.toMatchObject({ code: 'FORBIDDEN' })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps HIDE and REVOKE_LINK intact across two adapter instances when interleaved between ACK read and write without Web Locks', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    const source: BroadcastSource = {
      channelId: 'ch-sep',
      kind: 'room',
      label: 'Phòng Sep',
      editing: {
        context: { roomId: 'r-sep', gameRef: 'r-sep:r1:1' },
        roundLabel: null,
        mode: 'NORMAL',
        bestOf: null,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: null }, b: { label: 'B', wins: null } },
        members: makeTenMembers(),
        waiting: [],
        result: null,
      },
      matches: [],
      authorized: true,
    }

    let uuidSeq = 0
    const uuid = () => `20000000-0000-4000-8000-${String(++uuidSeq).padStart(12, '0')}`
    const tabHost = createMockBroadcast({ getSource: () => source, now: () => clock, uuid })
    const opened = await tabHost.open({ roomId: 'r-sep' })
    const linked = await tabHost.command('ch-sep', {
      action: 'ISSUE_LINK',
      commandId: uuid(),
      expectedRevision: opened.channel.revision,
    })
    const grant = linked.channel.grant!
    const prev = await tabHost.preview('ch-sep', {
      context: { roomId: 'r-sep', gameRef: 'r-sep:r1:1' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    const pub = await tabHost.command('ch-sep', {
      action: 'PUBLISH',
      commandId: uuid(),
      expectedRevision: linked.channel.revision,
      context: { roomId: 'r-sep', gameRef: 'r-sep:r1:1' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
      sourceVersion: prev.sourceVersion,
    })

    // Simulate another tab (independent storage wrapper, no Web Locks):
    // HIDE runs right after ACK reads the channel and before ACK writes presence.
    let injectAction: 'HIDE' | 'REVOKE_LINK' | null = 'HIDE'
    const tabOutputStorage: Storage = {
      get length() {
        return localStorage.length
      },
      clear: () => localStorage.clear(),
      key: (i) => localStorage.key(i),
      removeItem: (k) => localStorage.removeItem(k),
      setItem: (k, v) => localStorage.setItem(k, v),
      getItem: (k) => {
        const val = localStorage.getItem(k)
        if (injectAction && k === 'customaov.broadcast.v2.channel.ch-sep' && val) {
          const action = injectAction
          injectAction = null
          // Mutate channel directly as another tab completing HIDE/REVOKE before ACK writes
          const ch = JSON.parse(val)
          ch.revision += 1
          if (action === 'HIDE') {
            ch.published = { ...ch.published, presentation: null, replayPresentationId: null }
          } else {
            localStorage.removeItem(`customaov.broadcast.v2.grant.${grant}`)
            ch.grant = null
            ch.published = null
          }
          localStorage.setItem(k, JSON.stringify(ch))
        }
        return val
      },
    }

    const tabOutput = createMockBroadcast({
      getSource: () => null,
      now: () => clock,
      uuid,
      storage: tabOutputStorage,
    })

    await tabOutput.read(
      grant,
      -1,
      { clientId: 'obs-sep', renderedRevision: pub.channel.revision, state: 'rendered' },
      new AbortController().signal,
    )

    // HIDE from tabHost must NOT be overwritten by tabOutput's ACK write
    const afterHide = await tabHost.readControl('ch-sep', null)
    expect(afterHide.channel.revision).toBe(pub.channel.revision + 1)
    expect(afterHide.published?.presentation).toBeNull()

    // Same interleaving with REVOKE_LINK: grant stays null and outputs stays empty
    injectAction = 'REVOKE_LINK'
    await tabOutput.read(
      grant,
      -1,
      { clientId: 'obs-sep', renderedRevision: pub.channel.revision, state: 'rendered' },
      new AbortController().signal,
    )
    const afterRevoke = await tabHost.readControl('ch-sep', null)
    expect(afterRevoke.channel.grant).toBeNull()
    expect(afterRevoke.outputs).toEqual([])
  })

  it('does not write storage or lose draft when preview runs before roster exists and checks context first', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    const members = makeTenMembers()
    let source: BroadcastSource = {
      channelId: 'ch-prev',
      kind: 'room',
      label: 'Phòng Preview',
      editing: {
        context: { roomId: 'r-prev', gameRef: 'r-prev:r1:1' },
        roundLabel: null,
        mode: 'COMPETITIVE',
        bestOf: 3,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: 0 }, b: { label: 'B', wins: 0 } },
        members,
        waiting: [],
        result: null,
      },
      matches: [],
      authorized: true,
    }

    let setItemCalls = 0
    const spyStorage: Storage = {
      get length() {
        return localStorage.length
      },
      clear: () => localStorage.clear(),
      key: (i) => localStorage.key(i),
      getItem: (k) => localStorage.getItem(k),
      removeItem: (k) => localStorage.removeItem(k),
      setItem: (k, v) => {
        setItemCalls += 1
        localStorage.setItem(k, v)
      },
    }

    const api = createMockBroadcast({ getSource: () => source, now: () => clock, storage: spyStorage })
    await api.open({ roomId: 'r-prev' })
    await api.saveDraft('ch-prev', {
      gameRef: 'r-prev:r1:1',
      version: 0,
      slots: members.map((m) => ({
        memberId: m.memberId,
        lane: m.lane ?? null,
        hero: m.memberId === 'a-0' ? 'Nakroth' : m.hero ?? null,
      })),
    })

    // Series created (gameRef changed), but roster is temporarily empty -> must NOT wipe draft
    source = {
      ...source,
      editing: {
        ...source.editing!,
        context: { roomId: 'r-prev', gameRef: 'series-1:1' },
        previousGameRef: 'r-prev:r1:1',
        members: [],
      },
    }

    const callsBefore = setItemCalls
    // Wrong context must fail with CONTEXT_CHANGED before touching draft
    await expect(
      api.preview('ch-prev', {
        context: { roomId: 'r-prev', gameRef: 'stale-ref' },
        scene: 'WAITING',
        swapSides: false,
        layoutProfile: 'safe-16x9',
        durationSeconds: null,
        showCountdown: false,
      }),
    ).rejects.toMatchObject({ code: 'CONTEXT_CHANGED' })

    // Preview with new context + roster assigned must compute on copy without writing storage
    source = {
      ...source,
      editing: { ...source.editing!, members },
    }
    const prev = await api.preview('ch-prev', {
      context: { roomId: 'r-prev', gameRef: 'series-1:1' },
      scene: 'LINEUP',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: 10,
      showCountdown: true,
    })
    expect(setItemCalls).toBe(callsBefore)
    expect(prev.content?.scene).toBe('LINEUP')
    if (prev.content?.scene === 'LINEUP') {
      expect(prev.content.payload.slots.find((s) => s.name === 'A1')?.hero).toBe('Nakroth')
    }

    // Now readControl migrates once under lock when roster has members
    const migrated = await api.readControl('ch-prev', null)
    expect(migrated.editing?.draft.gameRef).toBe('series-1:1')
    expect(migrated.editing?.draft.version).toBe(1)
    expect(migrated.editing?.draft.slots.find((s) => s.memberId === 'a-0')?.hero).toBe('Nakroth')
  })

  it('computes stale per contract line 68 and keeps new game draft version 0 clean', async () => {
    let clock = Date.parse('2026-12-24T00:00:00.000Z')
    const baseMembers = makeTenMembers().map((m) => ({ ...m, lane: null, hero: null }))
    let source: BroadcastSource = {
      channelId: 'ch-stale',
      kind: 'room',
      label: 'Phòng Stale',
      editing: {
        context: { roomId: 'r-stale', gameRef: 'r-stale:r1:1' },
        roundLabel: 'Vòng 1',
        mode: 'COMPETITIVE',
        bestOf: 3,
        gameNumber: 1,
        teams: { a: { label: 'Alpha', wins: 0 }, b: { label: 'Beta', wins: 0 } },
        members: baseMembers,
        waiting: [{ name: 'Chờ 1' }],
        result: {
          context: { roomId: 'r-stale', gameRef: 'r-stale:r1:1' },
          gameNumber: 1,
          status: 'pending',
        },
      },
      matches: [],
      authorized: true,
    }

    let uuidSeq = 0
    const uuid = () => `30000000-0000-4000-8000-${String(++uuidSeq).padStart(12, '0')}`
    const api = createMockBroadcast({ getSource: () => source, now: () => clock, uuid })
    const opened = await api.open({ roomId: 'r-stale' })

    // 1) Nothing on air -> stale is null
    expect(opened.published).toBeNull()

    // Save draft on game 1 (with heroes) and publish LINEUP (10s)
    await api.saveDraft('ch-stale', {
      gameRef: 'r-stale:r1:1',
      version: 0,
      slots: makeTenMembers().map((m) => ({
        memberId: m.memberId,
        lane: m.lane ?? null,
        hero: m.hero ?? null,
      })),
    })
    const lineupPrev = await api.preview('ch-stale', {
      context: { roomId: 'r-stale', gameRef: 'r-stale:r1:1' },
      scene: 'LINEUP',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: 10,
      showCountdown: true,
    })
    let rev = opened.channel.revision
    const pubLineup = await api.command('ch-stale', {
      action: 'PUBLISH',
      commandId: uuid(),
      expectedRevision: rev,
      context: { roomId: 'r-stale', gameRef: 'r-stale:r1:1' },
      scene: 'LINEUP',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: 10,
      showCountdown: true,
      sourceVersion: lineupPrev.sourceVersion,
    })
    rev = pubLineup.channel.revision
    expect(pubLineup.published?.stale).toBeNull()

    // START converts <room>:r1:1 -> <series>:1 -> NOT SCORE stale
    source = {
      ...source,
      editing: {
        ...source.editing!,
        context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
        previousGameRef: 'r-stale:r1:1',
        result: {
          context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
          gameNumber: 1,
          status: 'pending',
        },
      },
    }
    const afterStart = await api.readControl('ch-stale', null)
    expect(afterStart.published?.stale).toBeNull()

    // LINEUP does NOT report ROSTER for waiting list changes, nor RESULT for match.result changes
    source = {
      ...source,
      editing: {
        ...source.editing!,
        waiting: [{ name: 'Chờ 1' }, { name: 'Chờ 2' }],
        result: {
          context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
          gameNumber: 1,
          status: 'game_won',
          winner: 'a',
        },
      },
    }
    expect((await api.readControl('ch-stale', null)).published?.stale).toBeNull()

    // Order RESULT, SCORE, ROSTER: when both SCORE (gameRef -> game 2) and ROSTER change on LINEUP, SCORE wins
    source = {
      ...source,
      editing: {
        ...source.editing!,
        context: { roomId: 'r-stale', gameRef: 'series-stale:2' },
        previousGameRef: null,
        gameNumber: 2,
        members: baseMembers.map((m, idx) => (idx === 0 ? { ...m, name: 'A1-Renamed' } : m)),
      },
    }
    const scoreOverRoster = await api.readControl('ch-stale', null)
    expect(scoreOverRoster.published?.stale).toBe('SCORE')
    // Game 2 draft version 0 must NOT copy heroes from game 1
    expect(scoreOverRoster.editing?.draft.gameRef).toBe('series-stale:2')
    expect(scoreOverRoster.editing?.draft.version).toBe(0)
    expect(scoreOverRoster.editing?.draft.slots.every((s) => s.hero === null)).toBe(true)

    // Expired LINEUP -> stale is null even when underlying data changed
    clock += 11_000
    expect((await api.readControl('ch-stale', null)).published?.stale).toBeNull()

    // WAITING checks both members and waiting list -> ROSTER
    const waitPrev = await api.preview('ch-stale', {
      context: { roomId: 'r-stale', gameRef: 'series-stale:2' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    const pubWait = await api.command('ch-stale', {
      action: 'PUBLISH',
      commandId: uuid(),
      expectedRevision: rev,
      context: { roomId: 'r-stale', gameRef: 'series-stale:2' },
      scene: 'WAITING',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
      sourceVersion: waitPrev.sourceVersion,
    })
    rev = pubWait.channel.revision
    source = {
      ...source,
      editing: { ...source.editing!, waiting: [{ name: 'Chờ mới' }] },
    }
    expect((await api.readControl('ch-stale', null)).published?.stale).toBe('ROSTER')

    // DRAFT_FRAME ignores ROSTER changes
    const draftPrev = await api.preview('ch-stale', {
      context: { roomId: 'r-stale', gameRef: 'series-stale:2' },
      scene: 'DRAFT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    const pubDraft = await api.command('ch-stale', {
      action: 'PUBLISH',
      commandId: uuid(),
      expectedRevision: rev,
      context: { roomId: 'r-stale', gameRef: 'series-stale:2' },
      scene: 'DRAFT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
      sourceVersion: draftPrev.sourceVersion,
    })
    rev = pubDraft.channel.revision
    source = {
      ...source,
      editing: {
        ...source.editing!,
        members: source.editing!.members.map((m, idx) => (idx === 1 ? { ...m, name: 'A2-Sub' } : m)),
      },
    }
    expect((await api.readControl('ch-stale', null)).published?.stale).toBeNull()

    // RESULT_FRAME: RESULT triggers on status/winner change for published gameRef, takes precedence over SCORE, ignores ROSTER
    source = {
      ...source,
      editing: {
        ...source.editing!,
        result: {
          context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
          gameNumber: 1,
          status: 'pending',
        },
      },
    }
    const resPrev = await api.preview('ch-stale', {
      context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
      scene: 'RESULT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    await api.command('ch-stale', {
      action: 'PUBLISH',
      commandId: uuid(),
      expectedRevision: rev,
      context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
      scene: 'RESULT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
      sourceVersion: resPrev.sourceVersion,
    })
    const onAirSource = source
    source = {
      ...source,
      editing: {
        ...source.editing!,
        result: {
          context: { roomId: 'r-stale', gameRef: 'series-stale:2' },
          gameNumber: 2,
          status: 'pending',
        },
      },
    }
    expect((await api.readControl('ch-stale', null)).published?.stale).toBeNull()
    source = onAirSource
    source = {
      ...source,
      editing: {
        ...source.editing!,
        teams: { a: { label: 'Alpha', wins: 1 }, b: { label: 'Beta', wins: 0 } },
        result: {
          context: { roomId: 'r-stale', gameRef: 'series-stale:1' },
          gameNumber: 1,
          status: 'game_won',
          winner: 'a',
        },
      },
    }
    expect((await api.readControl('ch-stale', null)).published?.stale).toBe('RESULT')
  })

  it('rejects RESULT_FRAME with cutout-16x9 as INVALID_REQUEST while allowing DRAFT_FRAME cutout-16x9', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    const source: BroadcastSource = {
      channelId: 'ch-cut',
      kind: 'room',
      label: 'Phòng Cutout',
      editing: {
        context: { roomId: 'r-cut', gameRef: 's-cut:1' },
        roundLabel: null,
        mode: 'COMPETITIVE',
        bestOf: 3,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: 0 }, b: { label: 'B', wins: 0 } },
        members: makeTenMembers(),
        waiting: [],
        result: { context: { roomId: 'r-cut', gameRef: 's-cut:1' }, gameNumber: 1, status: 'pending' },
      },
      matches: [],
      authorized: true,
    }

    const api = createMockBroadcast({ getSource: () => source, now: () => clock })
    const opened = await api.open({ roomId: 'r-cut' })

    const draftCut = await api.preview('ch-cut', {
      context: { roomId: 'r-cut', gameRef: 's-cut:1' },
      scene: 'DRAFT_FRAME',
      swapSides: false,
      layoutProfile: 'cutout-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    expect(draftCut.content?.scene).toBe('DRAFT_FRAME')

    await expect(
      api.preview('ch-cut', {
        context: { roomId: 'r-cut', gameRef: 's-cut:1' },
        scene: 'RESULT_FRAME',
        swapSides: false,
        layoutProfile: 'cutout-16x9',
        durationSeconds: null,
        showCountdown: false,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })

    await expect(
      api.command('ch-cut', {
        action: 'PUBLISH',
        commandId: 'pub-cut-res',
        expectedRevision: opened.channel.revision,
        context: { roomId: 'r-cut', gameRef: 's-cut:1' },
        scene: 'RESULT_FRAME',
        swapSides: false,
        layoutProfile: 'cutout-16x9',
        durationSeconds: null,
        showCountdown: false,
        sourceVersion: 'any',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  })

  it('keeps a saved draft over newer room assignments, like the SQL', async () => {
    const clock = Date.parse('2026-12-24T00:00:00.000Z')
    let members: BroadcastSourceMember[] = makeTenMembers().map((m) => ({
      ...m,
      lane: null,
      hero: null,
    }))
    let source: BroadcastSource = {
      channelId: 'ch-room-truth',
      kind: 'room',
      label: 'Phòng Một Nguồn',
      editing: {
        context: { roomId: 'r-truth', gameRef: 's-truth:1' },
        roundLabel: null,
        mode: 'COMPETITIVE',
        bestOf: 3,
        gameNumber: 1,
        teams: { a: { label: 'Xanh', wins: 0 }, b: { label: 'Đỏ', wins: 0 } },
        members,
        waiting: [],
        result: null,
      },
      matches: [],
      authorized: true,
    }

    const api = createMockBroadcast({ getSource: () => source, now: () => clock })
    await api.open({ roomId: 'r-truth' })

    // Old draft saved earlier when room had empty assignments
    await api.saveDraft('ch-room-truth', {
      gameRef: 's-truth:1',
      version: 0,
      slots: members.map((m) => ({
        memberId: m.memberId,
        lane: m.memberId === 'a-0' ? 'top' : null,
        hero: m.memberId === 'a-0' ? 'Airi' : null,
      })),
    })

    // Room later updates assignments -> SQL still returns the saved draft
    members = makeTenMembers().map((m) =>
      m.memberId === 'a-0' ? { ...m, lane: 'top', hero: 'Florentino' } : m,
    )
    source = { ...source, editing: { ...source.editing!, members } }

    const refreshed = await api.readControl('ch-room-truth', null)
    expect(refreshed.editing?.draft.version).toBe(1)
    expect(refreshed.editing?.draft.slots.find((s) => s.memberId === 'a-0')?.hero).toBe('Airi')
  })

  it('returns editing null for a tournament exactly where the SQL does, and keeps context once published', async () => {
    const context = { roomId: 'r-cup', gameRef: 's-cup:1' }
    const source: BroadcastSource = {
      channelId: 'ch-cup-null',
      kind: 'tournament',
      label: 'Cúp',
      editing: {
        context,
        roundLabel: null,
        mode: 'COMPETITIVE',
        bestOf: 3,
        gameNumber: 1,
        teams: { a: { label: 'A', wins: 0 }, b: { label: 'B', wins: 0 } },
        members: makeTenMembers(),
        waiting: [],
        result: null,
      },
      matches: [],
      authorized: true,
    }
    let clock = Date.parse('2026-12-24T00:00:00.000Z')
    const api = createMockBroadcast({ getSource: () => source, now: () => clock })
    const opened = await api.open({ tournamentId: 't' })
    expect(opened.editing).toBeNull()
    expect((await api.readControl('ch-cup-null', null)).editing).toBeNull()
    expect((await api.readControl('ch-cup-null', 'r-cup')).editing?.context).toEqual(context)

    const req = {
      context,
      scene: 'LINEUP' as const,
      swapSides: false,
      layoutProfile: 'safe-16x9' as const,
      durationSeconds: 30 as const,
      showCountdown: true,
    }
    const { sourceVersion } = await api.preview('ch-cup-null', req)
    const publish = { action: 'PUBLISH' as const, ...req, sourceVersion: sourceVersion!, commandId: 'c-pub', expectedRevision: 0 }
    expect((await api.command('ch-cup-null', publish)).editing?.context).toEqual(context)
    expect((await api.command('ch-cup-null', publish)).editing).toBeNull()

    clock += 31_000
    const expired = await api.readControl('ch-cup-null', 'r-cup')
    expect(expired.published?.presentation?.scene).toBe('LINEUP')

    const linked = await api.command('ch-cup-null', { action: 'ISSUE_LINK', commandId: 'c-link', expectedRevision: 1 })
    expect(linked.editing).toBeNull()
    expect(linked.published).toMatchObject({ context, presentation: null })
  })
})
