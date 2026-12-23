import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BroadcastApi, Command, ControlState, PreviewRequest } from '../contract'
import { createMockBroadcast, type BroadcastSource } from '../api/mockBroadcast'
import { FIXTURE_R3, FIXTURE_R4, FIXTURE_T1, FIXTURE_T2, TOURNAMENT_1_MATCHES } from '../fixtures'
import { ControlPanel } from './ControlPanel'

function makeSourceFromFixture(
  channelId: string,
  editing: typeof FIXTURE_R3,
  options: { kind?: 'room' | 'tournament'; matches?: typeof TOURNAMENT_1_MATCHES; matchesByRoomId?: Record<string, typeof FIXTURE_R3> } = {},
): BroadcastSource {
  const slotMap = new Map(editing.draft.slots.map((s) => [s.memberId, s]))
  const toMatch = (f: typeof FIXTURE_R3) => ({
    context: f.context,
    roundLabel: f.roundLabel,
    mode: f.mode,
    bestOf: f.bestOf,
    gameNumber: f.gameNumber,
    teams: f.teams,
    members: f.members.map((m) => {
      const ds = new Map(f.draft.slots.map((s) => [s.memberId, s])).get(m.memberId)
      return { ...m, lane: ds?.lane ?? null, hero: ds?.hero ?? null }
    }),
    waiting: f.waiting,
    result: f.result,
    initialDraftSlots: f.draft.slots,
  })
  void slotMap
  return {
    channelId,
    kind: options.kind ?? 'room',
    label: options.kind === 'tournament' ? 'Cúp Thiên Quang' : 'Phòng Tối Thứ Sáu',
    editing: toMatch(editing),
    matches: options.matches ?? [],
    matchesByRoomId: options.matchesByRoomId
      ? Object.fromEntries(Object.entries(options.matchesByRoomId).map(([k, v]) => [k, toMatch(v)]))
      : undefined,
    authorized: true,
  }
}

async function setupConnectedChannel(source: BroadcastSource) {
  const api = createMockBroadcast({ getSource: () => source })
  const opened = await api.open(
    source.kind === 'tournament' ? { tournamentId: source.channelId } : { roomId: source.editing!.context.roomId },
  )
  const linked = await api.command(source.channelId, {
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
  return { api, grant: linked.channel.grant! }
}

describe('ControlPanel', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('disables Publish when LINEUP has missing hero/lane and enforces defaults (20s, cutout-16x9, safe-16x9)', async () => {
    const source = makeSourceFromFixture('ch-missing', FIXTURE_R4)
    const { api } = await setupConnectedChannel(source)

    render(<ControlPanel target={{ roomId: FIXTURE_R4.context.roomId }} api={api} />)

    const pubBtn = (await screen.findByRole('button', { name: /Phát Đội hình/ })) as HTMLButtonElement
    expect(pubBtn.disabled).toBe(true)
    expect(screen.getByText(/Còn thiếu 1 ô/)).toBeTruthy()

    // Default LINEUP duration is 20s
    const dur20 = screen.getByRole('radio', { name: '20 giây' })
    expect(dur20.getAttribute('aria-checked')).toBe('true')

    // Switch to DRAFT_FRAME -> 3 profiles with cutout-16x9 default
    fireEvent.click(screen.getByRole('radio', { name: /Cấm chọn/ }))
    const draftGroup = screen.getByRole('radiogroup', { name: 'Mẫu khung Cấm chọn' })
    const cutoutRadio = within(draftGroup).getByRole('radio', { name: /Khung thi đấu/ })
    expect(cutoutRadio.getAttribute('aria-checked')).toBe('true')
    expect(within(draftGroup).getAllByRole('radio')).toHaveLength(3)

    // Switch to RESULT_FRAME -> 2 profiles with safe-16x9 default (no cutout)
    fireEvent.click(screen.getByRole('radio', { name: /Kết quả/ }))
    const resultGroup = screen.getByRole('radiogroup', { name: 'Mẫu khung Kết quả' })
    expect(within(resultGroup).queryByRole('radio', { name: /Khung thi đấu/ })).toBeNull()
    expect(within(resultGroup).getByRole('radio', { name: /Game thu nhỏ/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('keeps Hiện game clickable and dispatches HIDE immediately while Publish is pending', async () => {
    const sent: Command[] = []
    let resolvePublish!: (s: ControlState) => void
    const baseState: ControlState = {
      serverNow: '2026-12-24T12:00:00.000Z',
      channel: {
        id: 'ch-pending',
        kind: 'room',
        label: 'Phòng Pending',
        status: 'active',
        revision: 2,
        grant: '7c1e9a42-5b3d-4f8e-9d61-2a0b7c3f3f9a',
      },
      editing: FIXTURE_R3,
      matches: [],
      published: null,
      outputs: [
        {
          clientId: 'obs-1',
          lastSeenAt: '2026-12-24T12:00:00.000Z',
          renderedRevision: 2,
          state: 'hidden',
        },
      ],
    }

    const api: BroadcastApi = {
      open: vi.fn(async () => baseState),
      readControl: vi.fn(async () => baseState),
      preview: vi.fn(async (_ch, req: PreviewRequest) => ({
        sourceVersion: 'sv-ok',
        content: {
          scene: req.scene,
          payload: {
            eventLabel: 'Phòng Pending',
            roundLabel: null,
            gameNumber: 1,
            bestOf: 3,
            blue: { label: 'Xanh', wins: 0, logoKey: null },
            red: { label: 'Đỏ', wins: 0, logoKey: null },
            slots: [],
            durationSeconds: 20,
            showCountdown: true,
            introSkipped: false,
          },
        } as never,
        errors: [],
        warnings: [],
      })),
      saveDraft: vi.fn(),
      command: vi.fn((_ch, cmd) => {
        sent.push(cmd)
        if (cmd.action === 'PUBLISH') {
          return new Promise<ControlState>((resolve) => {
            resolvePublish = resolve
          })
        }
        return Promise.resolve({ ...baseState, channel: { ...baseState.channel, revision: 4 } })
      }),
    }

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} />)

    const pubBtn = (await screen.findByRole('button', { name: /Phát Đội hình/ })) as HTMLButtonElement
    await waitFor(() => expect(pubBtn.disabled).toBe(false))
    fireEvent.click(pubBtn)

    await waitFor(() => expect(sent.some((c) => c.action === 'PUBLISH')).toBe(true))
    expect(pubBtn.disabled).toBe(true)

    const hideBtn = screen.getByRole('button', { name: /Hiện game/ }) as HTMLButtonElement
    expect(hideBtn.disabled).toBe(false)
    fireEvent.click(hideBtn)

    await waitFor(() => expect(sent.map((c) => c.action)).toEqual(['PUBLISH', 'HIDE']))
    resolvePublish({ ...baseState, channel: { ...baseState.channel, revision: 3 } })
  })

  it('asks confirmation when switching tournament match while another match is on air', async () => {
    const source = makeSourceFromFixture('ch-tour', FIXTURE_T1, {
      kind: 'tournament',
      matches: TOURNAMENT_1_MATCHES,
      matchesByRoomId: {
        [FIXTURE_T1.context.roomId]: FIXTURE_T1,
        [FIXTURE_T2.context.roomId]: FIXTURE_T2,
      },
    })
    const { api } = await setupConnectedChannel(source)

    render(
      <ControlPanel
        target={{ tournamentId: 'ch-tour' }}
        initialRoomId={FIXTURE_T1.context.roomId}
        api={api}
      />,
    )

    // Switch to WAITING (always valid) and publish on match T1
    fireEvent.click(await screen.findByRole('radio', { name: /Phòng chờ/ }))
    const pubBtn = screen.getByRole('button', { name: /Phát Phòng chờ/ }) as HTMLButtonElement
    await waitFor(() => expect(pubBtn.disabled).toBe(false))
    fireEvent.click(pubBtn)
    await screen.findByText(/Đang phát \/ Phòng chờ/)

    // Click Đổi trận and pick T2
    fireEvent.click(screen.getByRole('button', { name: 'Đổi trận' }))
    fireEvent.click(await screen.findByRole('button', { name: /Bão Tố Esports vs Thiên Ưng/ }))

    // Confirmation dialog appears because T1 is on air
    const dlg = await screen.findByRole('dialog')
    expect(dlg.textContent).toMatch(/Đổi sang Bão Tố Esports vs Thiên Ưng/)
    fireEvent.click(within(dlg).getByRole('button', { name: 'Đổi trận' }))

    await waitFor(() => expect(screen.getByText(/Đang soạn Bán kết 1/)).toBeTruthy())
    expect(screen.getByText(/OBS đang hiện cảnh của trận khác/)).toBeTruthy()
  })

  it('masks link by default in OBS settings, toggles reveal, and confirms link reissue', async () => {
    const source = makeSourceFromFixture('ch-set', FIXTURE_R3)
    const { api, grant } = await setupConnectedChannel(source)

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} />)

    fireEvent.click(await screen.findByRole('tab', { name: 'Cài đặt OBS' }))
    const linkField = await screen.findByTestId('obs-link-field')
    expect(linkField.textContent).toContain('••••')
    expect(linkField.textContent).not.toContain(grant)

    fireEvent.click(screen.getByRole('button', { name: 'Hiện link' }))
    expect(linkField.textContent).toContain(grant)

    fireEvent.click(screen.getByRole('button', { name: 'Cấp link mới' }))
    const reissueDlg = await screen.findByRole('dialog')
    expect(reissueDlg.textContent).toContain('Link cũ ngừng hoạt động ngay')
    fireEvent.click(screen.getAllByRole('button', { name: 'Cấp link mới' }).at(-1)!)

    await waitFor(() => expect(screen.getByTestId('obs-link-field').textContent).not.toContain(grant))
    expect(screen.getByText(/Dán vào OBS/)).toBeTruthy()
  })
})
