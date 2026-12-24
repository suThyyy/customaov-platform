import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BroadcastApi, Command, ControlState, PreviewRequest } from '../contract'
import { BroadcastApiError } from '../errors'
import { createMockBroadcast, type BroadcastSource } from '../api/mockBroadcast'
import { FIXTURE_R0, FIXTURE_R3, FIXTURE_R4, FIXTURE_T1, FIXTURE_T2, TOURNAMENT_1_MATCHES } from '../fixtures'
import { DEFAULTS } from '../../../platform/config'
import { adoptConfig } from '../../../platform/store'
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
    sessionStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('selects DRAFT_FRAME by default for incomplete lineup, disables Publish on LINEUP, and opens missing slot from Xếp đội hình', async () => {
    const source = makeSourceFromFixture('ch-missing', FIXTURE_R4)
    const { api } = await setupConnectedChannel(source)

    render(<ControlPanel target={{ roomId: FIXTURE_R4.context.roomId }} api={api} defaultExpanded />)

    // Đã chia nhưng thiếu 1 ô -> mặc định chọn Cấm chọn (cutout-16x9) thay vì xem trước trống.
    const draftGroup = await screen.findByRole('radiogroup', { name: 'Mẫu khung Cấm chọn' })
    const cutoutRadio = within(draftGroup).getByRole('radio', { name: /Khung thi đấu/ })
    expect(cutoutRadio.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(/kéo nguồn game rộng đúng 1920, giữ nguyên tỷ lệ/)).toBeTruthy()
    expect(within(draftGroup).getAllByRole('radio')).toHaveLength(3)

    // Chuyển sang Đội hình -> chặn Phát, hiện hướng dẫn + nút Xếp đội hình mở ô còn thiếu đầu tiên.
    fireEvent.click(screen.getByRole('radio', { name: /Đội hình/ }))
    const pubBtn = (await screen.findByRole('button', { name: /Phát Đội hình/ })) as HTMLButtonElement
    expect(pubBtn.disabled).toBe(true)
    const actionsRegion = screen.getByRole('region', { name: 'Phát và ẩn' })
    expect(within(actionsRegion).getByText(/Còn thiếu 1 ô/)).toBeTruthy()
    expect(screen.getByText('Điền đủ đường và tướng cho 10 người để xem trước')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Xếp đội hình' }))
    expect(await screen.findByRole('heading', { name: /Dự Bị Một/i })).toBeTruthy()

    // Default LINEUP duration is 20s
    const dur20 = screen.getByRole('radio', { name: '20 giây' })
    expect(dur20.getAttribute('aria-checked')).toBe('true')

    // Switch to RESULT_FRAME -> 2 profiles with safe-16x9 default (no cutout)
    fireEvent.click(screen.getByRole('radio', { name: /Kết quả/ }))
    const resultGroup = screen.getByRole('radiogroup', { name: 'Mẫu khung Kết quả' })
    expect(within(resultGroup).queryByRole('radio', { name: /Khung thi đấu/ })).toBeNull()
    expect(within(resultGroup).getByRole('radio', { name: /Game thu nhỏ/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('blocks Publish with the reason and takes the scene off air while the OBS switch is off', async () => {
    const source = makeSourceFromFixture('ch-switch', FIXTURE_R0)
    const { api, grant } = await setupConnectedChannel(source)
    const request = {
      context: FIXTURE_R0.context, scene: 'WAITING' as const, swapSides: false,
      layoutProfile: 'safe-16x9' as const, durationSeconds: null, showCountdown: false,
    }
    const publish = async () => api.command('ch-switch', {
      ...request, action: 'PUBLISH', commandId: crypto.randomUUID(),
      expectedRevision: (await api.readControl('ch-switch', null)).channel.revision,
      sourceVersion: (await api.preview('ch-switch', request)).sourceVersion,
    })
    const live = (await publish()).channel.revision
    try {
      adoptConfig({ settings: { ...DEFAULTS.settings, obs: false } })
      expect(await api.read(grant, live, null, new AbortController().signal))
        .toMatchObject({ status: 'ok', revision: live + 1, presentation: null })
      await expect(publish()).rejects.toMatchObject({ code: 'FEATURE_OFF' })

      render(<ControlPanel target={{ roomId: FIXTURE_R0.context.roomId }} api={api} defaultExpanded />)
      const button = (await screen.findByRole('button', { name: /^Phát / })) as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(screen.getByText('Phát sóng OBS đang tạm tắt trên toàn hệ thống.')).toBeTruthy()
      expect((screen.getByRole('button', { name: 'Hiện game' }) as HTMLButtonElement).disabled).toBe(false)
    } finally {
      act(() => adoptConfig({ settings: DEFAULTS.settings }))
    }
    expect((await publish()).published?.presentation?.scene).toBe('WAITING')
  })

  it('chooses WAITING by default when unsplit and keeps user scene choice after initial pick', async () => {
    const source = makeSourceFromFixture('ch-unsplit', FIXTURE_R0)
    const { api } = await setupConnectedChannel(source)

    render(<ControlPanel target={{ roomId: FIXTURE_R0.context.roomId }} api={api} defaultExpanded />)

    const waitingRadio = await screen.findByRole('radio', { name: /Phòng chờ/ })
    await waitFor(() => expect(waitingRadio.getAttribute('aria-checked')).toBe('true'))

    fireEvent.click(screen.getByRole('radio', { name: /Đội hình/ }))
    expect(screen.getByText('Chia đội trước rồi xếp đội hình')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Xếp đội hình' })).toBeNull()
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

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} defaultExpanded />)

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
        defaultExpanded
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

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} defaultExpanded />)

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

  it('starts collapsed without calling API, remembers open state, and keeps mounted when collapsed', async () => {
    const source = makeSourceFromFixture('ch-collapse', FIXTURE_R3)
    const api = createMockBroadcast({ getSource: () => source })
    const openSpy = vi.spyOn(api, 'open')

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} />)

    const bar = screen.getByRole('button', { name: /Trình chiếu OBS/ })
    expect(bar.getAttribute('aria-expanded')).toBe('false')
    expect(openSpy).not.toHaveBeenCalled()

    // Mở lần đầu -> gọi open đúng 1 lần và nhớ trong sessionStorage.
    fireEvent.click(bar)
    expect(bar.getAttribute('aria-expanded')).toBe('true')
    await screen.findByRole('button', { name: /Phát Đội hình/ })
    expect(openSpy).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(`customaov.obs-v2.open.room:${FIXTURE_R3.context.roomId}`)).toBe('1')

    // Thu lại -> giữ ControlPanel gắn trong DOM (hidden), không gọi open lại khi mở lần 2.
    fireEvent.click(bar)
    expect(bar.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(bar)
    expect(openSpy).toHaveBeenCalledTimes(1)
  })

  it('propagates REVISION_CONFLICT on saveDraft to LineupEditor without showing channel conflict banner', async () => {
    const latestFromServer: ControlState = {
      serverNow: '2026-12-24T12:00:00.000Z',
      channel: {
        id: 'ch-draft-conflict',
        kind: 'room',
        label: 'Phòng Xung Đột Nháp',
        status: 'active',
        revision: 2,
        grant: '7c1e9a42-5b3d-4f8e-9d61-2a0b7c3f3f9a',
      },
      editing: {
        ...FIXTURE_R3,
        draft: {
          ...FIXTURE_R3.draft,
          version: 5,
          slots: FIXTURE_R3.draft.slots.map((s, i) => (i === 0 ? { ...s, hero: 'Airi' } : s)),
        },
      },
      matches: [],
      published: null,
      outputs: [],
    }
    const initialState: ControlState = {
      ...latestFromServer,
      editing: FIXTURE_R3,
    }
    const readControl = vi.fn(async () => latestFromServer)
    const api: BroadcastApi = {
      open: vi.fn(async () => initialState),
      readControl,
      preview: vi.fn(async () => ({ sourceVersion: 'sv-1', content: null, errors: [], warnings: [] })),
      saveDraft: vi.fn(async () => {
        throw new BroadcastApiError('REVISION_CONFLICT', { version: 5 })
      }),
      command: vi.fn(async () => initialState),
    }

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} defaultExpanded />)

    const slot0 = await screen.findByRole('button', {
      name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh/i,
    })
    fireEvent.click(slot0)
    const picker = await screen.findByRole('region', { name: /Chọn tướng/i })
    fireEvent.click(within(picker).getByRole('button', { name: /Krixi/i }))

    await waitFor(() => expect(screen.getByText('Bản nháp đã được sửa từ thiết bị khác')).toBeTruthy())
    expect(screen.queryByText('Kênh vừa được điều khiển từ thiết bị khác')).toBeNull()
    await waitFor(() => expect(readControl).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: 'Lấy bản mới' }))
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh, đường Caesar, Airi/i,
        }),
      ).toBeTruthy(),
    )
  })

  it('handles null grant create-link flow, safe-16x9 dimensions, and arrow-key radio navigation', async () => {
    const source = makeSourceFromFixture('ch-nolink', FIXTURE_R3)
    const api = createMockBroadcast({ getSource: () => source })

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} defaultExpanded />)

    // Chưa có link: nút ở tab Điều khiển là Tạo link OBS, ghi chú ngắn gọn.
    expect(await screen.findByRole('button', { name: /Tạo link OBS/ })).toBeTruthy()
    expect(screen.getByText('Mở link trong OBS để bật nút Phát.')).toBeTruthy()

    // Phím mũi tên trên radiogroup Cảnh: LINEUP -> IN_GAME -> RESULT_FRAME -> safe-16x9 mặc định hiện đúng số đo.
    const lineupRadio = screen.getByRole('radio', { name: /Đội hình/ })
    expect(lineupRadio.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(lineupRadio, { key: 'ArrowRight' })
    const inGameRadio = screen.getByRole('radio', { name: /Trong trận/ })
    expect(inGameRadio.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Xem thử đoạn mở' })).toBeTruthy()
    fireEvent.keyDown(inGameRadio, { key: 'ArrowRight' })
    const resultRadio = screen.getByRole('radio', { name: /Kết quả/ })
    expect(resultRadio.getAttribute('aria-checked')).toBe('true')
    expect(resultRadio.getAttribute('tabindex')).toBe('0')
    expect(
      screen.getByText('Trong OBS, thu nguồn game vào vùng trống giữa hai dải: rộng 1564, cao 880, cách trên 112.'),
    ).toBeTruthy()

    // Sang tab Cài đặt OBS: không có banner Chưa có đầu ra, không có thẻ Đổi link, bấm Tạo link tạo luôn không modal.
    fireEvent.click(screen.getByRole('tab', { name: 'Cài đặt OBS' }))
    expect(screen.queryByRole('button', { name: 'Mở Cài đặt OBS' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Đổi link' })).toBeNull()
    expect(screen.getByText('Chưa có link. Tạo link rồi dán vào OBS.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Tạo link' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await screen.findByTestId('obs-link-field')
    expect(screen.getByRole('heading', { name: 'Đổi link' })).toBeTruthy()
  })

  it('marks preview as "Giống cảnh đang phát" immediately after publishing non-LINEUP scenes', async () => {
    const source = makeSourceFromFixture('ch-same', FIXTURE_R3)
    const { api } = await setupConnectedChannel(source)

    render(<ControlPanel target={{ roomId: FIXTURE_R3.context.roomId }} api={api} defaultExpanded />)

    fireEvent.click(await screen.findByRole('radio', { name: /Cấm chọn/ }))
    const pubBtn = screen.getByRole('button', { name: /Phát Cấm chọn/ }) as HTMLButtonElement
    await waitFor(() => expect(pubBtn.disabled).toBe(false))
    fireEvent.click(pubBtn)

    await waitFor(() => expect(screen.getByText('Giống cảnh đang phát')).toBeTruthy())
  })
})
