import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockBroadcast, type BroadcastSource } from '../api/mockBroadcast'
import type {
  BroadcastApi,
  Command,
  ControlState,
  LineupPayload,
  OutputTransport,
  Presentation,
  PreviewRequest,
  Scene,
} from '../contract'
import { BroadcastApiError, ERROR_MESSAGES } from '../errors'
import { FIXTURE_R3 } from '../fixtures'
import {
  BroadcastControlProvider,
  LineupAirButton,
  LineupPreviewButton,
  type LineupPreviewPlayer,
  type RoomStep,
} from './BroadcastControl'
import { useBroadcastControl, type BroadcastControlContextValue } from './broadcastControlContext'
import { ControlPanel } from './ControlPanel'

const sceneProps: Presentation[] = []
vi.mock('./SceneFrame', async (load) => {
  const real = await load<typeof import('./SceneFrame')>()
  return {
    ...real,
    SceneFrame: (props: Parameters<typeof real.SceneFrame>[0]) => {
      if (props.presentation) sceneProps.push(props.presentation)
      return <real.SceneFrame {...props} />
    },
  }
})

function makeSource(
  channelId: string,
  options: {
    missingCount?: number
    gameRef?: string
    previousGameRef?: string | null
    gameNumber?: number
    result?: NonNullable<BroadcastSource['editing']>['result']
    heroOverride?: Record<string, string | null>
  } = {},
): BroadcastSource {
  const missing = options.missingCount ?? 0
  const gameRef = options.gameRef ?? FIXTURE_R3.context.gameRef
  const members = FIXTURE_R3.members.map((m, idx) => {
    const baseSlot = FIXTURE_R3.draft.slots[idx]
    const shouldMiss = idx >= 10 - missing
    const heroOverride = options.heroOverride?.[m.memberId]
    return {
      ...m,
      lane: shouldMiss ? null : baseSlot.lane,
      hero:
        heroOverride !== undefined
          ? heroOverride
          : shouldMiss
            ? null
            : baseSlot.hero,
    }
  })

  return {
    channelId,
    kind: 'room',
    label: 'Phòng Quick Pick',
    editing: {
      context: { roomId: FIXTURE_R3.context.roomId, gameRef },
      previousGameRef: options.previousGameRef ?? null,
      roundLabel: null,
      mode: 'COMPETITIVE',
      bestOf: 3,
      gameNumber: options.gameNumber ?? 1,
      teams: {
        a: { label: 'Đội Xanh', wins: 0 },
        b: { label: 'Đội Đỏ', wins: 0 },
      },
      members,
      waiting: [],
      result:
        options.result !== undefined
          ? options.result
          : {
              context: { roomId: FIXTURE_R3.context.roomId, gameRef },
              gameNumber: options.gameNumber ?? 1,
              status: 'pending',
            },
    },
    matches: [],
    authorized: true,
  }
}

/** Chủ phòng luôn vừa thao tác trên chính trang này. */
const JUST_ACTED = {
  get current() {
    return Date.now()
  },
  set current(_value: number) {},
}

async function setupChannel(
  getSource: () => BroadcastSource,
  options: { issueLink?: boolean; connectOutput?: boolean; now?: () => number } = {},
) {
  const { issueLink = true, connectOutput = true, now } = options
  const api = createMockBroadcast({ getSource, now })
  const opened = await api.open({ roomId: getSource().editing!.context.roomId })
  let grant: string | null = null
  if (issueLink) {
    const linked = await api.command(opened.channel.id, {
      action: 'ISSUE_LINK',
      commandId: crypto.randomUUID(),
      expectedRevision: opened.channel.revision,
    })
    grant = linked.channel.grant!
    if (connectOutput) {
      await api.read(
        grant,
        -1,
        { clientId: 'obs-1', renderedRevision: linked.channel.revision, state: 'hidden' },
        new AbortController().signal,
      )
    }
  }
  return { api, grant }
}

function makeDirectPlayers(): LineupPreviewPlayer[] {
  const lanes = ['top', 'jungle', 'mid', 'adc', 'support'] as const
  const blueHeroes = ['Florentino', 'Nakroth', 'Tulen', 'Violet', 'Alice']
  const redHeroes = ['Airi', 'Aoi', 'Krixi', 'Hayate', 'Thane']
  return [
    ...lanes.map((lane, i) => ({
      name: `Xanh ${i + 1}`,
      side: 'blue' as const,
      lane,
      hero: blueHeroes[i],
    })),
    ...lanes.map((lane, i) => ({
      name: `Đỏ ${i + 1}`,
      side: 'red' as const,
      lane,
      hero: redHeroes[i],
    })),
  ]
}

describe('BroadcastControlProvider, LineupAirButton, LineupPreviewButton & Auto Scenes', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('shares a single useControl connection across provider, ControlPanel, and LineupAirButton, and never calls saveDraft', async () => {
    const source = makeSource('ch-single')
    const { api } = await setupChannel(() => source)
    const openSpy = vi.spyOn(api, 'open')
    const saveDraftSpy = vi.spyOn(api, 'saveDraft')

    render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        enabled
      >
        <LineupAirButton />
        <LineupPreviewButton />
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await screen.findByText('Đủ 10/10')
    expect(openSpy).toHaveBeenCalledTimes(1)
    expect(saveDraftSpy).not.toHaveBeenCalled()

    // Collapse & re-expand ControlPanel -> still only 1 open call total
    const toggle = screen.getByRole('button', { name: /Trình chiếu OBS/ })
    fireEvent.click(toggle)
    fireEvent.click(toggle)
    expect(openSpy).toHaveBeenCalledTimes(1)
  })

  it('shows disabled reasons on LineupAirButton for missing players, no link (with panel opener), and no output', async () => {
    // 1) Missing 3 players
    const missingSrc = makeSource('ch-miss3', { missingCount: 3 })
    const { api: apiMiss } = await setupChannel(() => missingSrc)

    const { unmount } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={apiMiss}
        step="playing"
        enabled
      >
        <LineupAirButton />
      </BroadcastControlProvider>,
    )

    const btnMiss = (await screen.findByRole('button', { name: 'Phát đội hình' })) as HTMLButtonElement
    await waitFor(() => expect(screen.getByText('Còn 3 người')).toBeTruthy())
    expect(btnMiss.disabled).toBe(true)
    unmount()

    // 2) No link yet -> helper button opens and scrolls to collapsed OBS panel
    const noLinkSrc = makeSource('ch-nolink-air')
    const { api: apiNoLink } = await setupChannel(() => noLinkSrc, { issueLink: false, connectOutput: false })
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView

    const { unmount: unmount2 } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={apiNoLink}
        step="playing"
        enabled
      >
        <LineupAirButton />
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} />
      </BroadcastControlProvider>,
    )

    await screen.findByText('Chưa có link OBS')
    const btnNoLink = screen.getByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement
    expect(btnNoLink.disabled).toBe(true)

    const obsBar = screen.getByRole('button', { name: /Trình chiếu OBS/ })
    expect(obsBar.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Mở bảng OBS' }))
    expect(obsBar.getAttribute('aria-expanded')).toBe('true')
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    unmount2()

    // 3) Link exists, no output connected
    const noOutSrc = makeSource('ch-noout-air')
    const { api: apiNoOut } = await setupChannel(() => noOutSrc, { issueLink: true, connectOutput: false })

    render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={apiNoOut}
        step="playing"
        enabled
      >
        <LineupAirButton />
      </BroadcastControlProvider>,
    )

    await screen.findByText('Chưa có đầu ra OBS kết nối')
    expect((screen.getByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('airs LINEUP for 30s with countdown, refreshes before preview, returns to ready after expiry, and shows Phát lại when lineup changes', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T12:00:00.000Z'))

    let source = makeSource('ch-air-flow')
    const { api } = await setupChannel(() => source, { now: () => Date.now() })
    const readSpy = vi.spyOn(api, 'readControl')
    const previewSpy = vi.spyOn(api, 'preview')
    const commandSpy = vi.spyOn(api, 'command')

    render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        enabled
      >
        <LineupAirButton />
      </BroadcastControlProvider>,
    )

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    const airBtn = screen.getByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement
    expect(airBtn.disabled).toBe(false)

    // Update room hero right before clicking Phát đội hình (simulating fresh save before poll)
    source = makeSource('ch-air-flow', { heroOverride: { 'r3-a-1': 'Murad' } })
    const readsBefore = readSpy.mock.calls.length

    await act(async () => {
      fireEvent.click(airBtn)
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    // Must refresh before previewing and publish 30s LINEUP with showCountdown: true
    expect(readSpy.mock.calls.length).toBeGreaterThan(readsBefore)
    expect(previewSpy).toHaveBeenCalledWith(
      'ch-air-flow',
      expect.objectContaining({ scene: 'LINEUP', durationSeconds: 30, showCountdown: true }),
    )
    const pubCall = commandSpy.mock.calls.find(([, cmd]) => cmd.action === 'PUBLISH')
    expect(pubCall?.[1]).toMatchObject({
      action: 'PUBLISH',
      scene: 'LINEUP',
      durationSeconds: 30,
      showCountdown: true,
    })

    // While airing: shows remaining seconds + Hiện game
    expect(screen.getByText(/Đang phát · 30 giây/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hiện game' })).toBeTruthy()

    // Advance 10s -> remaining 20s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(screen.getByText(/Đang phát · 20 giây/)).toBeTruthy()

    // Advance remaining 21s -> expired -> done
    await act(async () => {
      await vi.advanceTimersByTimeAsync(21_000)
    })
    expect(screen.queryByRole('button', { name: 'Hiện game' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Phát đội hình' })).toBeTruthy()

    // Change lineup after airing -> button switches to "Phát lại" and publishes fresh data
    source = makeSource('ch-air-flow', { heroOverride: { 'r3-a-1': 'Yena' } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    const reairBtn = screen.getByRole('button', { name: 'Phát lại' })
    expect(reairBtn).toBeTruthy()

    await act(async () => {
      fireEvent.click(reairBtn)
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    const publishCalls = commandSpy.mock.calls.filter(([, cmd]) => cmd.action === 'PUBLISH')
    expect(publishCalls).toHaveLength(2)
    expect(screen.getByText(/Đang phát · 30 giây/)).toBeTruthy()

    // Clicking Hiện game sends HIDE immediately
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Hiện game' }))
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(commandSpy.mock.calls.some(([, cmd]) => cmd.action === 'HIDE')).toBe(true)
  })

  it('makes zero network calls when enabled=false while LineupPreviewButton still plays full-screen with Escape, close, and focus return', async () => {
    vi.useFakeTimers()
    const api: BroadcastApi = {
      open: vi.fn(),
      readControl: vi.fn(),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(),
    }

    render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        enabled={false}
      >
        <LineupAirButton />
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
        <LineupPreviewButton
          players={makeDirectPlayers()}
          blueLabel="Đội Xanh"
          redLabel="Đội Đỏ"
          blueWins={1}
          redWins={0}
          gameNumber={2}
          bestOf={3}
        />
      </BroadcastControlProvider>,
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000)
    })

    expect(api.open).not.toHaveBeenCalled()
    expect(api.readControl).not.toHaveBeenCalled()
    expect(api.preview).not.toHaveBeenCalled()
    expect(api.command).not.toHaveBeenCalled()
    expect(api.saveDraft).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Phát đội hình' })).toBeNull()

    // Open full-screen preview
    const previewBtn = screen.getByRole('button', { name: 'Xem đội hình' })
    previewBtn.focus()
    fireEvent.click(previewBtn)

    const dialog = screen.getByRole('dialog', { name: 'Xem trước đội hình' })
    await act(async () => { await vi.dynamicImportSettled() })
    expect(dialog.querySelector('[data-scene="LINEUP"]')).toBeTruthy()
    expect(dialog.textContent).toContain('Florentino')
    expect(dialog.textContent).toContain('Đội Xanh')

    // Escape closes and returns focus to button
    fireEvent.keyDown(document, { key: 'Escape' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(screen.queryByRole('dialog', { name: 'Xem trước đội hình' })).toBeNull()
    expect(document.activeElement).toBe(previewBtn)

    // Reopen and close via Close button -> returns focus
    fireEvent.click(previewBtn)
    const closeBtn = screen.getByRole('button', { name: 'Đóng xem trước đội hình' })
    fireEvent.click(closeBtn)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(screen.queryByRole('dialog', { name: 'Xem trước đội hình' })).toBeNull()
    expect(document.activeElement).toBe(previewBtn)

    // Reopen and verify auto-close after 30s
    fireEvent.click(previewBtn)
    expect(screen.getByRole('dialog', { name: 'Xem trước đội hình' })).toBeTruthy()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(screen.queryByRole('dialog', { name: 'Xem trước đội hình' })).toBeNull()
  })

  it('runs automatic scenes on step transitions (never on mount), handles entering-result cancel HIDE only when auto-put, and respects gameRef change', async () => {
    let source = makeSource('ch-auto', {
      gameRef: 'room-r3:r1:1',
      result: { context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'room-r3:r1:1' }, gameNumber: 1, status: 'pending' },
    })
    const { api } = await setupChannel(() => source)
    const commandSpy = vi.spyOn(api, 'command')

    const { rerender } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="waiting"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await screen.findByText('Đủ 10/10')
    // Never publish on mount/reload
    expect(commandSpy).not.toHaveBeenCalled()

    // waiting -> playing (right after START, gameRef transitions to series:1) -> DRAFT_FRAME cutout-16x9
    source = makeSource('ch-auto', {
      gameRef: 'series-1:1',
      previousGameRef: 'room-r3:r1:1',
      result: { context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'series-1:1' }, gameNumber: 1, status: 'pending' },
    })
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await waitFor(() =>
      expect(commandSpy).toHaveBeenCalledWith(
        'ch-auto',
        expect.objectContaining({
          action: 'PUBLISH',
          scene: 'DRAFT_FRAME',
          layoutProfile: 'cutout-16x9',
        }),
      ),
    )

    // playing -> entering-result -> RESULT_FRAME
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="entering-result"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    await waitFor(() =>
      expect(commandSpy).toHaveBeenCalledWith(
        'ch-auto',
        expect.objectContaining({
          action: 'PUBLISH',
          scene: 'RESULT_FRAME',
        }),
      ),
    )

    // entering-result cancelled -> back to playing -> HIDE (because RESULT_FRAME was auto-put)
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    await waitFor(() =>
      expect(commandSpy).toHaveBeenCalledWith('ch-auto', expect.objectContaining({ action: 'HIDE' })),
    )

    // Manual RESULT_FRAME put on air -> entering-result cancelled should NOT HIDE if manual
    const prevManual = await api.preview('ch-auto', {
      context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'series-1:1' },
      scene: 'RESULT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
    })
    const curState = await api.readControl('ch-auto', null)
    await api.command('ch-auto', {
      action: 'PUBLISH',
      commandId: crypto.randomUUID(),
      expectedRevision: curState.channel.revision,
      context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'series-1:1' },
      scene: 'RESULT_FRAME',
      swapSides: false,
      layoutProfile: 'safe-16x9',
      durationSeconds: null,
      showCountdown: false,
      sourceVersion: prevManual.sourceVersion,
    })

    // Switch to entering-result -> result-saved with winner -> RESULT_FRAME again with winner
    source = makeSource('ch-auto', {
      gameRef: 'series-1:1',
      result: {
        context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'series-1:1' },
        gameNumber: 1,
        status: 'game_won',
        winner: 'a',
      },
    })
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="result-saved"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    await waitFor(async () => {
      const latest = await api.readControl('ch-auto', null)
      expect(latest.published?.presentation?.scene).toBe('RESULT_FRAME')
      if (latest.published?.presentation?.scene === 'RESULT_FRAME') {
        expect(latest.published.presentation.payload.result).toEqual({
          status: 'game_won',
          winner: 'blue',
        })
      }
    })

    // result-saved -> waiting -> WAITING
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="waiting"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    await waitFor(() =>
      expect(commandSpy).toHaveBeenCalledWith(
        'ch-auto',
        expect.objectContaining({ action: 'PUBLISH', scene: 'WAITING' }),
      ),
    )

    // Never publishes LINEUP automatically
    const publishedScenes = commandSpy.mock.calls
      .filter(([, cmd]) => cmd.action === 'PUBLISH')
      .map(([, cmd]) => (cmd as Extract<Command, { action: 'PUBLISH' }>).scene)
    expect(publishedScenes).not.toContain('LINEUP')
  })

  it('does not HIDE manual RESULT_FRAME when entering-result is cancelled', async () => {
    const source = makeSource('ch-manual-res', {
      gameRef: 'series-m:1',
      result: { context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'series-m:1' }, gameNumber: 1, status: 'pending' },
    })
    const { api } = await setupChannel(() => source)
    const commandSpy = vi.spyOn(api, 'command')

    // Start already in entering-result (no auto publish on mount), then host publishes RESULT_FRAME manually
    const { rerender } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="entering-result"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await screen.findByText('Đủ 10/10')
    fireEvent.click(screen.getByRole('radio', { name: /Kết quả/ }))
    const pubBtn = screen.getByRole('button', { name: /Phát Kết quả/ }) as HTMLButtonElement
    await waitFor(() => expect(pubBtn.disabled).toBe(false))
    fireEvent.click(pubBtn)
    await screen.findByText(/Đang phát \/ Kết quả/)

    const hidesBefore = commandSpy.mock.calls.filter(([, c]) => c.action === 'HIDE').length
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const hidesAfter = commandSpy.mock.calls.filter(([, c]) => c.action === 'HIDE').length
    expect(hidesAfter).toBe(hidesBefore)
  })

  it('stops auto scenes when switch is turned off, persists to localStorage, and tolerates storage errors', async () => {
    const source = makeSource('ch-sw-off')
    const { api } = await setupChannel(() => source)
    const commandSpy = vi.spyOn(api, 'command')

    const { rerender, unmount } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="waiting"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    const sw = (await screen.findByRole('switch', { name: 'Tự đổi cảnh' })) as HTMLInputElement
    expect(sw.checked).toBe(true)
    fireEvent.click(sw)
    expect(sw.checked).toBe(false)
    expect(localStorage.getItem(`customaov.obs-v2.auto-scene.room:${FIXTURE_R3.context.roomId}`)).toBe('0')

    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(commandSpy).not.toHaveBeenCalled()
    unmount()

    // Remount remembers switch off
    render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="waiting"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    const swRemount = (await screen.findByRole('switch', { name: 'Tự đổi cảnh' })) as HTMLInputElement
    expect(swRemount.checked).toBe(false)

    // Tolerates localStorage throwing
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded')
    })
    expect(() => fireEvent.click(swRemount)).not.toThrow()
    expect(swRemount.checked).toBe(true)
  })

  it('retries once on CONTEXT_CHANGED/SOURCE_CHANGED/REVISION_CONFLICT, then gives up quietly with a short notice in panel', async () => {
    let revision = 2
    const makeState = (rev: number, gameRef: string): ControlState => ({
      serverNow: '2026-12-24T12:00:00.000Z',
      channel: {
        id: 'ch-retry',
        kind: 'room',
        label: 'Phòng Retry',
        status: 'active',
        revision: rev,
        grant: '7c1e9a42-5b3d-4f8e-9d61-2a0b7c3f3f9a',
      },
      editing: {
        ...FIXTURE_R3,
        context: { roomId: FIXTURE_R3.context.roomId, gameRef },
        result: { context: { roomId: FIXTURE_R3.context.roomId, gameRef }, gameNumber: 1, status: 'pending' },
      },
      matches: [],
      published: null,
      outputs: [
        {
          clientId: 'obs-1',
          lastSeenAt: '2026-12-24T12:00:00.000Z',
          renderedRevision: rev,
          state: 'hidden',
        },
      ],
    })

    // Part 1: 1 conflict -> succeeds on retry
    let publishCalls = 0
    let failMode: 'once' | 'always' = 'once'
    const api: BroadcastApi = {
      open: vi.fn(async () => makeState(revision, 'r3:r1:1')),
      readControl: vi.fn(async () => makeState(revision, 'series-retry:1')),
      preview: vi.fn(async (_ch, req: PreviewRequest) => ({
        sourceVersion: `sv-${req.scene}-${revision}`,
        content: null,
        errors: [],
        warnings: [],
      })),
      saveDraft: vi.fn(),
      command: vi.fn(async (_ch, cmd) => {
        if (cmd.action === 'PUBLISH') {
          publishCalls += 1
          if (failMode === 'once' && publishCalls === 1) {
            revision += 1
            throw new BroadcastApiError('REVISION_CONFLICT')
          }
          if (failMode === 'always') {
            throw new BroadcastApiError('SOURCE_CHANGED')
          }
          revision += 1
          return makeState(revision, 'series-retry:1')
        }
        return makeState(revision, 'series-retry:1')
      }),
    }

    const { rerender } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="waiting"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )
    await screen.findByText('Đủ 10/10')

    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await waitFor(() => expect(publishCalls).toBe(2))
    expect(screen.queryByText(/Tự đổi cảnh tạm bỏ qua một lượt/)).toBeNull()

    // Part 2: Both attempts fail -> gives up quietly after 1 retry (2 attempts total) with short notice
    failMode = 'always'
    publishCalls = 0
    rerender(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step="entering-result"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} defaultExpanded />
      </BroadcastControlProvider>,
    )

    await waitFor(() => expect(publishCalls).toBe(2))
    expect(await screen.findByText('Tự đổi cảnh tạm bỏ qua một lượt')).toBeTruthy()
    expect(screen.getByText(/Tự đổi cảnh chưa phát được Kết quả/)).toBeTruthy()
  })

  it('on rapid step changes while a publish is pending, only the latest step publishes', async () => {
    let resolveFirstRefresh!: (s: ControlState) => void
    let readCount = 0
    const baseState: ControlState = {
      serverNow: '2026-12-24T12:00:00.000Z',
      channel: {
        id: 'ch-rapid',
        kind: 'room',
        label: 'Phòng Rapid',
        status: 'active',
        revision: 1,
        grant: '7c1e9a42-5b3d-4f8e-9d61-2a0b7c3f3f9a',
      },
      editing: {
        ...FIXTURE_R3,
        result: {
          context: FIXTURE_R3.context,
          gameNumber: 1,
          status: 'game_won',
          winner: 'a',
        },
      },
      matches: [],
      published: null,
      outputs: [
        {
          clientId: 'obs-1',
          lastSeenAt: '2026-12-24T12:00:00.000Z',
          renderedRevision: 1,
          state: 'hidden',
        },
      ],
    }

    const publishedScenes: string[] = []
    const api: BroadcastApi = {
      open: vi.fn(async () => baseState),
      readControl: vi.fn(() => {
        readCount += 1
        if (readCount === 1) {
          return new Promise<ControlState>((res) => {
            resolveFirstRefresh = res
          })
        }
        return Promise.resolve(baseState)
      }),
      preview: vi.fn(async (_ch, req: PreviewRequest) => ({
        sourceVersion: `sv-${req.scene}`,
        content: null,
        errors: [],
        warnings: [],
      })),
      saveDraft: vi.fn(),
      command: vi.fn(async (_ch, cmd) => {
        if (cmd.action === 'PUBLISH') {
          publishedScenes.push(cmd.scene)
        }
        return { ...baseState, channel: { ...baseState.channel, revision: baseState.channel.revision + 1 } }
      }),
    }

    const renderStep = (step: RoomStep) => (
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={api}
        step={step}
        hostActionRef={JUST_ACTED}
        enabled
      >
        <div />
      </BroadcastControlProvider>
    )

    const { rerender } = render(renderStep('waiting'))
    await waitFor(() => expect(api.open).toHaveBeenCalledTimes(1))

    // Step 1: waiting -> playing (blocks on slow first refresh)
    rerender(renderStep('playing'))
    await waitFor(() => expect(readCount).toBe(1))

    // While pending, rapidly change playing -> entering-result -> result-saved -> waiting
    rerender(renderStep('entering-result'))
    rerender(renderStep('result-saved'))
    rerender(renderStep('waiting'))

    // Now unblock first refresh -> job 1 aborts, intermediate jobs skipped, ONLY 'waiting' (WAITING) publishes
    resolveFirstRefresh(baseState)
    await waitFor(() => expect(publishedScenes).toEqual(['WAITING']))
  })

  it('triggers auto scene on gameRef change (game 1 -> game 2) and does nothing when no link or no output', async () => {
    // 1) No link / no output -> step change publishes nothing
    const noOutSrc = makeSource('ch-auto-noout')
    const { api: apiNoOut } = await setupChannel(() => noOutSrc, { issueLink: true, connectOutput: false })
    const noOutCmdSpy = vi.spyOn(apiNoOut, 'command')

    const { rerender: rerenderNoOut, unmount } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={apiNoOut}
        step="waiting"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <div />
      </BroadcastControlProvider>,
    )
    await waitFor(() => expect(noOutCmdSpy).not.toHaveBeenCalled())
    rerenderNoOut(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        api={apiNoOut}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <div />
      </BroadcastControlProvider>,
    )
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(noOutCmdSpy).not.toHaveBeenCalled()
    unmount()

    // 2) Connected channel: gameRef changes from series-g:1 -> series-g:2 while step stays playing -> publishes DRAFT_FRAME
    let gameSrc = makeSource('ch-auto-game', { gameRef: 'series-g:1', gameNumber: 1 })
    const { api: apiGame } = await setupChannel(() => gameSrc)
    const gameCmdSpy = vi.spyOn(apiGame, 'command')

    const { rerender: rerenderGame } = render(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        mockSource={gameSrc}
        api={apiGame}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <div />
      </BroadcastControlProvider>,
    )
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(gameCmdSpy).not.toHaveBeenCalled()

    gameSrc = makeSource('ch-auto-game', { gameRef: 'series-g:2', gameNumber: 2 })
    rerenderGame(
      <BroadcastControlProvider
        target={{ roomId: FIXTURE_R3.context.roomId }}
        mockSource={gameSrc}
        api={apiGame}
        step="playing"
        hostActionRef={JUST_ACTED}
        enabled
      >
        <div />
      </BroadcastControlProvider>,
    )
    await waitFor(() =>
      expect(gameCmdSpy).toHaveBeenCalledWith(
        'ch-auto-game',
        expect.objectContaining({
          action: 'PUBLISH',
          scene: 'DRAFT_FRAME',
          layoutProfile: 'cutout-16x9',
          context: { roomId: FIXTURE_R3.context.roomId, gameRef: 'series-g:2' },
        }),
      ),
    )
  })

  describe('kênh giải dùng chung cho nhiều trận', () => {
    const A = 'room-a'
    const B = 'room-b'
    const matchOf = (roomId: string) => {
      const base = makeSource('ch-cup').editing!
      const context = { roomId, gameRef: `${roomId}-s:1` }
      return { ...base, context, result: { context, gameNumber: 1, status: 'pending' as const } }
    }
    const cup: BroadcastSource = {
      ...makeSource('ch-cup'),
      kind: 'tournament',
      editing: matchOf(A),
      matchesByRoomId: { [A]: matchOf(A), [B]: matchOf(B) },
    }
    let control: BroadcastControlContextValue['control'] | null = null
    function Probe() {
      control = useBroadcastControl().control
      return null
    }
    const page = (api: BroadcastApi, roomId: string, step: RoomStep) => (
      <BroadcastControlProvider target={{ tournamentId: 'ch-cup' }} initialRoomId={roomId} api={api} step={step} hostActionRef={JUST_ACTED} enabled>
        <Probe />
        <LineupAirButton />
      </BroadcastControlProvider>
    )
    const setupCup = async () => {
      const api = createMockBroadcast({ getSource: () => cup })
      const opened = await api.open({ tournamentId: 'ch-cup' })
      const linked = await api.command(opened.channel.id, {
        action: 'ISSUE_LINK',
        commandId: crypto.randomUUID(),
        expectedRevision: opened.channel.revision,
      })
      await api.read(
        linked.channel.grant!,
        -1,
        { clientId: 'obs-1', renderedRevision: linked.channel.revision, state: 'hidden' },
        new AbortController().signal,
      )
      return { api, channelId: opened.channel.id }
    }
    const publish = async (api: BroadcastApi, channelId: string, roomId: string) => {
      const state = await api.readControl(channelId, roomId)
      const request: PreviewRequest = {
        context: state.editing!.context,
        scene: 'LINEUP',
        swapSides: false,
        layoutProfile: 'safe-16x9',
        durationSeconds: 30,
        showCountdown: true,
      }
      const preview = await api.preview(channelId, request)
      await api.command(channelId, {
        action: 'PUBLISH',
        ...request,
        sourceVersion: preview.sourceVersion!,
        commandId: crypto.randomUUID(),
        expectedRevision: state.channel.revision,
      })
    }
    const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 60)) })

    it('trận của trang này tự đổi cảnh khi chưa trận nào giữ sóng', async () => {
      const { api } = await setupCup()
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, A, 'waiting'))
      await waitFor(() => expect(control?.state?.editing?.context.roomId).toBe(A))
      rerender(page(api, A, 'playing'))
      await waitFor(() => expect(command).toHaveBeenCalledWith('ch-cup', expect.objectContaining({ scene: 'DRAFT_FRAME' })))
    })

    it('bắt đầu trận B không đè trận A đang phát, nút phát ghi rõ lý do', async () => {
      const { api, channelId } = await setupCup()
      await publish(api, channelId, A)
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, B, 'waiting'))
      expect(await screen.findByText('Kênh đang phát trận khác')).toBeTruthy()
      expect((screen.getByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement).disabled).toBe(true)
      expect(screen.queryByRole('button', { name: 'Hiện game' })).toBeNull()
      rerender(page(api, B, 'playing'))
      await settle()
      expect(command).not.toHaveBeenCalled()
    })

    it('chọn trận khác trong bảng OBS không tự phát cảnh', async () => {
      const { api } = await setupCup()
      const command = vi.spyOn(api, 'command')
      render(page(api, A, 'playing'))
      await waitFor(() => expect(control?.state?.editing?.context.roomId).toBe(A))
      await act(async () => { await control!.selectRoom(B) })
      expect(await screen.findByText('Bảng OBS đang chọn trận khác')).toBeTruthy()
      await act(async () => { await control!.selectRoom(A) })
      await settle()
      expect(command).not.toHaveBeenCalled()
    })

    it('Khung thi đấu tự phát không cắt ngang đội hình đang chiếu', async () => {
      const { api, channelId } = await setupCup()
      await publish(api, channelId, A)
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, A, 'waiting'))
      await waitFor(() => expect(control?.state?.editing?.context.roomId).toBe(A))
      rerender(page(api, A, 'playing'))
      await settle()
      expect(command).not.toHaveBeenCalled()
    })

    it('mở lại khung kết quả ngay sau khi hủy vẫn lên sóng và nút phát không báo thiếu người', async () => {
      const { api } = await setupCup()
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, A, 'playing'))
      await waitFor(() => expect(control?.state?.editing?.context.roomId).toBe(A))
      rerender(page(api, A, 'entering-result'))
      await settle()
      rerender(page(api, A, 'playing'))
      await settle()
      expect(screen.queryByText(/Còn 10 người/)).toBeNull()
      rerender(page(api, A, 'entering-result'))
      await settle()
      expect(command.mock.calls.map(([, cmd]) => cmd.action)).toEqual(['PUBLISH', 'HIDE', 'PUBLISH'])
    })

    it('đội hình trận khác hết hạn thì mở lại nút phát', async () => {
      vi.useFakeTimers()
      const { api, channelId } = await setupCup()
      render(page(api, B, 'playing'))
      await act(async () => { await vi.advanceTimersByTimeAsync(3100) })
      await publish(api, channelId, A)
      await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
      expect(screen.getByText('Kênh đang phát trận khác')).toBeTruthy()
      await act(async () => { await vi.advanceTimersByTimeAsync(31_000) })
      expect(screen.queryByText('Kênh đang phát trận khác')).toBeNull()
      expect((screen.getByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement).disabled).toBe(false)
    })

    it('OBS nối lần đầu không đẩy Phòng chờ khi trận khác đã giữ kênh', async () => {
      const api = createMockBroadcast({ getSource: () => cup })
      const opened = await api.open({ tournamentId: 'ch-cup' })
      const linked = await api.command(opened.channel.id, {
        action: 'ISSUE_LINK', commandId: crypto.randomUUID(), expectedRevision: opened.channel.revision,
      })
      const command = vi.spyOn(api, 'command')
      render(page(api, B, 'waiting'))
      await settle()
      await publish(api, opened.channel.id, A)
      command.mockClear()
      await api.read(
        linked.channel.grant!, -1,
        { clientId: 'obs-1', renderedRevision: 2, state: 'hidden' },
        new AbortController().signal,
      )
      await act(async () => { await control!.refresh() })
      await settle()
      expect(command).not.toHaveBeenCalled()
    })
  })

  it('đang lưu khai báo thì chỉ chặn nút phát', async () => {
    const source = makeSource('ch-saving')
    const { api } = await setupChannel(() => source)
    render(
      <BroadcastControlProvider target={{ roomId: FIXTURE_R3.context.roomId }} api={api} step="playing" enabled>
        <LineupAirButton disabledReason="Đang lưu khai báo" />
      </BroadcastControlProvider>,
    )
    expect(await screen.findByText('Đang lưu khai báo')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement).disabled).toBe(true)
  })

  describe('sửa sau review: nhiều thiết bị, tải lại trang, lỗi khi phát', () => {
    const ROOM = FIXTURE_R3.context.roomId
    let ctx!: BroadcastControlContextValue
    function Probe() {
      ctx = useBroadcastControl()
      return null
    }
    const page = (
      api: BroadcastApi,
      step: RoomStep,
      hostActionRef?: { current: number },
      children: ReactNode = <LineupAirButton />,
    ) => (
      <BroadcastControlProvider target={{ roomId: ROOM }} api={api} step={step} hostActionRef={hostActionRef} enabled>
        <Probe />
        {children}
      </BroadcastControlProvider>
    )
    const settle = (ms = 60) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
    const air = async (api: BroadcastApi, channelId: string, scene: Scene, swapSides = false, roomId: string | null = null) => {
      const state = await api.readControl(channelId, roomId)
      const request: PreviewRequest = {
        context: scene === 'RESULT_FRAME' ? state.editing!.result!.context : state.editing!.context,
        scene,
        swapSides,
        layoutProfile: 'safe-16x9',
        durationSeconds: scene === 'LINEUP' ? 30 : null,
        showCountdown: scene === 'LINEUP',
      }
      const preview = await api.preview(channelId, request)
      return api.command(channelId, {
        action: 'PUBLISH',
        ...request,
        sourceVersion: preview.sourceVersion!,
        commandId: crypto.randomUUID(),
        expectedRevision: state.channel.revision,
      })
    }
    const sent = (spy: { mock: { calls: [string, Command][] } }) =>
      spy.mock.calls.map(([, cmd]) => (cmd.action === 'PUBLISH' ? cmd.scene : cmd.action))
    const won = (gameRef: string) => ({
      context: { roomId: ROOM, gameRef },
      gameNumber: 1,
      status: 'game_won' as const,
      winner: 'a' as const,
    })

    it('phòng giải đã chọn bên thì bảng OBS theo phòng, chỉ cho trận của phòng đó', async () => {
      const source = makeSource('ch-room-sides')
      const { api } = await setupChannel(() => source)
      await air(api, 'ch-room-sides', 'IN_GAME', false)
      const locked = (roomSwapSides: boolean | null) => (
        <BroadcastControlProvider target={{ roomId: ROOM }} initialRoomId={ROOM} api={api} roomSwapSides={roomSwapSides} enabled>
          <Probe />
        </BroadcastControlProvider>
      )
      const { rerender } = render(locked(true))
      await waitFor(() => expect(ctx.control.state?.editing).toBeTruthy())
      expect([ctx.swapSides, ctx.swapSidesLocked]).toEqual([true, true])
      act(() => ctx.setSwapSides(false))
      expect(ctx.swapSides).toBe(true)
      rerender(locked(false))
      expect(ctx.swapSides).toBe(false)
      rerender(locked(true))
      await act(async () => { await ctx.control.selectRoom('other-room') })
      expect([ctx.swapSides, ctx.swapSidesLocked]).toEqual([false, false])
      rerender(locked(null))
      act(() => ctx.setSwapSides(true))
      expect([ctx.swapSides, ctx.swapSidesLocked]).toEqual([true, false])
    })

    it.each([
      ['không truyền ref', undefined],
      ['chưa từng thao tác', { current: 0 }],
      ['thao tác quá 15 giây trước', { current: Date.now() - 60_000 }],
    ])('thiết bị chỉ theo dõi không tự đổi cảnh: %s', async (_name, ref) => {
      const source = makeSource('ch-late')
      const { api } = await setupChannel(() => source)
      await air(api, 'ch-late', 'IN_GAME')
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, 'waiting', ref))
      await settle()
      rerender(page(api, 'playing', ref))
      await settle()
      expect(command).not.toHaveBeenCalled()
    })

    it('kết quả đang trên sóng thì không phát lại lần hai, đổi đội thắng thì phát', async () => {
      let source = makeSource('ch-twice', { gameRef: 's:1', result: won('s:1') })
      const { api } = await setupChannel(() => source)
      await air(api, 'ch-twice', 'RESULT_FRAME')
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, 'playing', JUST_ACTED))
      await settle()
      rerender(page(api, 'result-saved', JUST_ACTED))
      await settle()
      expect(sent(command)).toEqual([])
      source = makeSource('ch-twice', { gameRef: 's:1', result: { ...won('s:1'), winner: 'b' } })
      rerender(page(api, 'entering-result', JUST_ACTED))
      await waitFor(() => expect(sent(command)).toEqual(['RESULT_FRAME']))
    })

    it('Phòng chờ đang trên sóng thì không phát lại', async () => {
      const { api } = await setupChannel(() => makeSource('ch-wait-twice'))
      await air(api, 'ch-wait-twice', 'WAITING')
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, 'result-saved', JUST_ACTED))
      await settle()
      rerender(page(api, 'waiting', JUST_ACTED))
      await settle()
      expect(sent(command)).toEqual([])
    })

    it('nhớ Đổi bên và kiểu khung kết quả sau khi tải lại trang', async () => {
      const { api } = await setupChannel(() => makeSource('ch-keep'))
      const command = vi.spyOn(api, 'command')
      const first = render(page(api, 'playing', JUST_ACTED))
      await settle()
      act(() => {
        ctx.setSwapSides(true)
        ctx.setResultProfile('direct-16x9')
      })
      first.unmount()
      const { rerender } = render(page(api, 'playing', JUST_ACTED))
      await settle()
      rerender(page(api, 'entering-result', JUST_ACTED))
      await waitFor(() =>
        expect(command).toHaveBeenCalledWith(
          'ch-keep',
          expect.objectContaining({ scene: 'RESULT_FRAME', swapSides: true, layoutProfile: 'direct-16x9' }),
        ),
      )
    })

    it('lấy bên theo cảnh thiết bị khác đang phát, nhưng không đè lựa chọn mới hơn khi tải lại', async () => {
      const { api } = await setupChannel(() => makeSource('ch-sides'))
      await air(api, 'ch-sides', 'LINEUP', true)
      const first = render(page(api, 'playing', JUST_ACTED))
      await screen.findByRole('button', { name: 'Hiện game' })
      await waitFor(() => expect(ctx.swapSides).toBe(true))
      expect(screen.queryByRole('button', { name: 'Phát lại' })).toBeNull()
      act(() => ctx.setSwapSides(false))
      first.unmount()
      render(page(api, 'playing', JUST_ACTED))
      await settle()
      expect(ctx.swapSides).toBe(false)
    })

    it('Hiện game bỏ cảnh tự động đang chờ phát', async () => {
      const { api } = await setupChannel(() => makeSource('ch-hide'))
      const realPreview = api.preview
      vi.spyOn(api, 'preview').mockImplementation(async (id, req) => {
        await new Promise(resolve => setTimeout(resolve, 80))
        return realPreview(id, req)
      })
      const command = vi.spyOn(api, 'command')
      const { rerender } = render(page(api, 'waiting', JUST_ACTED))
      await settle()
      rerender(page(api, 'playing', JUST_ACTED))
      await settle(20)
      await act(async () => { await ctx.control.hide() })
      await settle(200)
      expect(sent(command)).toEqual(['HIDE'])
    })

    it.each([
      ['mất mạng', new Error('net'), 'Chưa phát được đội hình. Kiểm tra mạng rồi bấm lại.'],
      ['dữ liệu vừa đổi', new BroadcastApiError('SOURCE_CHANGED'), ERROR_MESSAGES.SOURCE_CHANGED],
    ])('phát đội hình hỏng thì báo ngay cạnh nút: %s', async (_name, error, message) => {
      const { api } = await setupChannel(() => makeSource('ch-fail'))
      vi.spyOn(api, 'command').mockRejectedValue(error)
      render(page(api, 'playing'))
      await settle()
      fireEvent.click(screen.getByRole('button', { name: 'Phát đội hình' }))
      expect((await screen.findByRole('alert')).textContent).toBe(message)
    })

    it('bảng OBS đang thu gọn vẫn báo khi tự đổi cảnh hỏng', async () => {
      const { api } = await setupChannel(() => makeSource('ch-notice'))
      vi.spyOn(api, 'command').mockRejectedValue(new Error('net'))
      const panel = <ControlPanel target={{ roomId: ROOM }} />
      const { rerender } = render(page(api, 'waiting', JUST_ACTED, panel))
      await settle()
      rerender(page(api, 'playing', JUST_ACTED, panel))
      expect(await screen.findByText('Chưa tự đổi được cảnh')).toBeTruthy()
    })

    it('đếm ngược không nằm trong vùng đọc tự động', async () => {
      const { api } = await setupChannel(() => makeSource('ch-live'))
      await air(api, 'ch-live', 'LINEUP')
      render(page(api, 'playing'))
      const countdown = await screen.findByText(/Đang phát · \d+ giây/)
      expect(countdown.getAttribute('aria-hidden')).toBe('true')
      expect(countdown.closest('[role="status"], [aria-live]')).toBeNull()
      expect(screen.getByRole('status').textContent).toBe('Đội hình đang lên sóng')
    })

    it('Xem đội hình đổi bên giống cảnh phát', async () => {
      const { api } = await setupChannel(() => makeSource('ch-preview'))
      const players = makeDirectPlayers().map(p => ({ ...p, side: p.side === 'blue' ? ('a' as const) : ('b' as const) }))
      render(
        page(api, 'playing', undefined, (
          <LineupPreviewButton
            players={players}
            teams={{ a: { label: 'Rồng Lửa' }, b: { label: 'Hổ Bạc' } }}
            blueWins={null}
            redWins={null}
          />
        )),
      )
      await settle()
      act(() => ctx.setSwapSides(true))
      fireEvent.click(screen.getByRole('button', { name: 'Xem đội hình' }))
      expect(sceneProps.at(-1)?.payload).toMatchObject({ blue: { label: 'Hổ Bạc' }, red: { label: 'Rồng Lửa' } })
      expect((sceneProps.at(-1)?.payload as LineupPayload).slots.find(p => p.name === 'Xanh 1')?.side).toBe('red')
    })

    describe('OBS nối lần đầu khi đang gom người', () => {
      const connect = async (api: OutputTransport, grant: string) => {
        await api.read(
          grant,
          -1,
          { clientId: 'obs-1', renderedRevision: 1, state: 'hidden' },
          new AbortController().signal,
        )
      }
      const open = async (id: string, connectOutput = false) => {
        const { api, grant } = await setupChannel(() => makeSource(id), { connectOutput })
        return { api, grant: grant!, command: vi.spyOn(api, 'command') }
      }

      it('phát Phòng chờ đúng một lần, không cần thao tác', async () => {
        const { api, grant, command } = await open('ch-first')
        render(page(api, 'waiting'))
        await settle()
        await connect(api, grant)
        await act(async () => { await ctx.control.refresh() })
        await waitFor(() => expect(sent(command)).toEqual(['WAITING']))
        await act(async () => { await ctx.control.refresh() })
        await settle()
        expect(sent(command)).toEqual(['WAITING'])
      })

      it('tải trang khi OBS đã nối thì không phát', async () => {
        const { api, command } = await open('ch-first-on', true)
        render(page(api, 'waiting', JUST_ACTED))
        await settle()
        await act(async () => { await ctx.control.refresh() })
        await settle()
        expect(command).not.toHaveBeenCalled()
      })

      it.each(['đang đấu', 'tắt công tắc', 'đã từng phát'])('không phát khi %s', async (why) => {
        const { api, grant, command } = await open('ch-first-no')
        if (why === 'tắt công tắc') localStorage.setItem(`customaov.obs-v2.auto-scene.room:${ROOM}`, '0')
        if (why === 'đã từng phát') {
          await air(api, 'ch-first-no', 'WAITING')
          await api.command('ch-first-no', { action: 'HIDE', commandId: crypto.randomUUID(), expectedRevision: 2 })
          command.mockClear()
        }
        render(page(api, why === 'đang đấu' ? 'playing' : 'waiting'))
        await settle()
        await connect(api, grant)
        await act(async () => { await ctx.control.refresh() })
        await settle()
        expect(ctx.control.state?.outputs).toHaveLength(1)
        expect(command).not.toHaveBeenCalled()
      })
    })
  })

  it('Khung thi đấu đang phát thì có nút Hiện game cạnh nút phát, kể cả khi chưa khai đủ', async () => {
    const source = makeSource('ch-frame', { missingCount: 10 })
    const { api } = await setupChannel(() => source)
    const state = await api.readControl('ch-frame', FIXTURE_R3.context.roomId)
    const request: PreviewRequest = {
      context: state.editing!.context,
      scene: 'DRAFT_FRAME',
      swapSides: false,
      layoutProfile: 'cutout-16x9',
      durationSeconds: null,
      showCountdown: false,
    }
    const preview = await api.preview('ch-frame', request)
    await api.command('ch-frame', {
      action: 'PUBLISH',
      ...request,
      sourceVersion: preview.sourceVersion!,
      commandId: crypto.randomUUID(),
      expectedRevision: state.channel.revision,
    })
    render(
      <BroadcastControlProvider target={{ roomId: FIXTURE_R3.context.roomId }} api={api} step="playing" enabled>
        <LineupAirButton />
      </BroadcastControlProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Hiện game' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hiện game' })).toBeNull())
    expect(screen.getByText('Còn 10 người')).toBeTruthy()
  })
})
