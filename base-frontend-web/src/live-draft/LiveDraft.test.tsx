import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameLane, Side } from '../api/supabase/series'
import { computeGlobalBan, type GlobalBanResult } from '../components/domain/quick-pick/globalBan'
import type { QuickPickPlayer, QuickPickRow } from '../components/domain/quick-pick/quickPickLogic'
import { DraftSetup } from './DraftSetup'
import { LiveDraft } from './LiveDraft'
import { useLiveDraft } from './useLiveDraft'

const PLAYERS: QuickPickPlayer[] = [
  { id: 'a1', name: 'Kaito', side: 'a', slot: 1 },
  { id: 'a2', name: 'Sói', side: 'a', slot: 2 },
  { id: 'a3', name: 'Mây', side: 'a', slot: 3 },
  { id: 'a4', name: 'Rin', side: 'a', slot: 4 },
  { id: 'a5', name: 'Khiên', side: 'a', slot: 5 },
  { id: 'b1', name: 'An Nhiên', side: 'b', slot: 1 },
  { id: 'b2', name: 'Zero', side: 'b', slot: 2 },
  { id: 'b3', name: 'Huy Hoàng', side: 'b', slot: 3 },
  { id: 'b4', name: 'Bơ', side: 'b', slot: 4 },
  { id: 'b5', name: 'Gấu', side: 'b', slot: 5 },
]

const HEROES = [
  'Yena',
  'Florentino',
  'Nakroth',
  'Murad',
  'Tulen',
  'Liliana',
  'Krixi',
  'Điêu Thuyền',
  'Violet',
  'Hayate',
  'Alice',
  'Grakk',
  'Thane',
  'Aoi',
  'Zip',
  'Zata',
  'Lauriel',
  'Bright',
  'Veres',
  'Allain',
]

async function flushLazyRoleMap() {
  await act(async () => {
    await import('../game-data')
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

interface HarnessProps {
  roomId?: string
  gameId?: string | null
  initialRows?: QuickPickRow[]
  onRows?: (rows: QuickPickRow[]) => void
  blueSide?: Side
  sideLabels?: { a: string; b: string }
  globalBan?: GlobalBanResult | null
  globalBanEnabled?: boolean
  previousLanes?: Record<string, GameLane>
  enabled?: boolean
}

function Harness({
  roomId = 'room-1',
  gameId = 'game-1',
  initialRows = [],
  onRows,
  blueSide = 'a',
  sideLabels,
  globalBan = null,
  globalBanEnabled = false,
  previousLanes,
  enabled = true,
}: HarnessProps) {
  const [rows, setRows] = useState<QuickPickRow[]>(initialRows)
  const handleRows = (next: QuickPickRow[]) => {
    setRows(next)
    onRows?.(next)
  }

  const session = useLiveDraft({
    roomId,
    gameId,
    players: PLAYERS,
    rows,
    onRows: handleRows,
    blueSide,
    globalBan,
    globalBanEnabled,
    previousLanes,
    enabled,
  })

  const hasHeroes = rows.some(row => Boolean(row.hero?.trim()))

  return (
    <div>
      <DraftSetup session={session} hasHeroes={hasHeroes} />
      {session.running && (
        <LiveDraft
          session={session}
          players={PLAYERS}
          heroes={HEROES}
          sideLabels={sideLabels}
          blueSide={blueSide}
          globalBan={globalBan}
          globalBanEnabled={globalBanEnabled}
        />
      )}
      <div data-testid="running">{String(session.running)}</div>
      <div data-testid="view-state">{session.view ? 'has-view' : 'no-view'}</div>
    </div>
  )
}

function clickHero(name: string) {
  const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
  fireEvent.click(within(grid).getByRole('button', { name }))
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe('LiveDraft & DraftSetup', () => {
  it('completes a full standard draft by clicking heroes and emits 10 heroes on final onRows', async () => {
    const onRows = vi.fn()
    render(<Harness onRows={onRows} />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    expect(screen.getByText('Mỗi đội cấm 4 tướng, chia hai giai đoạn.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    expect(screen.getByTestId('running').textContent).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh cấm')
    expect(screen.getByText('Giai đoạn 1')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Nhanh' })).toBeNull()

    // 4 bans in phase 1: should not call onRows
    for (const hero of HEROES.slice(0, 4)) clickHero(hero)
    expect(onRows).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh chọn')

    // 6 picks in phase 1 (B, R, R, B, B, R)
    clickHero(HEROES[4])
    expect(onRows).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ chọn 2 tướng')

    for (const hero of HEROES.slice(5, 10)) clickHero(hero)
    expect(onRows).toHaveBeenCalledTimes(6)

    // 4 bans in phase 2: should not call onRows
    expect(screen.getByText('Giai đoạn 2')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ cấm')
    for (const hero of HEROES.slice(10, 14)) clickHero(hero)
    expect(onRows).toHaveBeenCalledTimes(6)

    // 4 picks in phase 2 (R, B, B, R)
    for (const hero of HEROES.slice(14, 18)) clickHero(hero)
    expect(onRows).toHaveBeenCalledTimes(10)
    expect(screen.getByTestId('running').textContent).toBe('false')
    expect(screen.getByTestId('view-state').textContent).toBe('has-view')

    const finalRows = onRows.mock.calls.at(-1)?.[0] as QuickPickRow[]
    expect(finalRows).toHaveLength(10)
    expect(finalRows.every(row => Boolean(row.hero && row.lane))).toBe(true)
    expect(finalRows.find(r => r.member_id === 'a1')?.hero).toBe(HEROES[4])
  })

  it('undoes across the pick-to-ban boundary and only emits onRows for undoing picks', async () => {
    const onRows = vi.fn()
    render(<Harness onRows={onRows} />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    // 4 bans then 1 pick
    for (const hero of HEROES.slice(0, 4)) clickHero(hero)
    expect(onRows).not.toHaveBeenCalled()
    clickHero('Tulen')
    expect(onRows).toHaveBeenCalledTimes(1)
    expect(onRows.mock.calls[0][0]).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ chọn 2 tướng')

    // Undo the pick -> onRows called with empty rows, back to Blue pick
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect(onRows).toHaveBeenCalledTimes(2)
    expect(onRows.mock.calls[1][0]).toEqual([])
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh chọn')

    // Undo across boundary into phase 1 Red ban -> onRows NOT called again
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect(onRows).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ cấm')
    expect(screen.getByRole('button', { name: 'Bỏ lượt cấm' })).toBeTruthy()
  })

  it('allows skipping a ban only during ban turns', async () => {
    const onRows = vi.fn()
    render(<Harness onRows={onRows} />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ lượt cấm' }))
    expect(onRows).not.toHaveBeenCalled()
    expect(screen.getByText('Bỏ cấm')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ cấm')

    // Finish remaining 3 bans to reach pick turn
    clickHero('Yena')
    clickHero('Zip')
    clickHero('Aoi')
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh chọn')
    expect(screen.queryByRole('button', { name: 'Bỏ lượt cấm' })).toBeNull()
  })

  it('swaps heroes between two teammates and cancels swap with Escape', async () => {
    const onRows = vi.fn()
    render(<Harness onRows={onRows} />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Lần lượt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    // Pick B1 (Kaito -> Yena), R1 (An Nhiên -> Tulen), R2 (Zero -> Violet), B2 (Sói -> Nakroth)
    clickHero('Yena')
    clickHero('Tulen')
    clickHero('Violet')
    clickHero('Nakroth')

    const blueTeam = screen.getByRole('region', { name: 'Đội Xanh' })
    const kaitoBtn = within(blueTeam).getByRole('button', { name: /Kaito, Đội Xanh, Yena/ })
    const soiBtn = within(blueTeam).getByRole('button', { name: /Sói, Đội Xanh, Nakroth/ })

    // Bấm thẻ có tướng -> hỏi ai cầm, Esc thì đóng
    fireEvent.click(kaitoBtn)
    expect(screen.getByRole('group', { name: 'Chọn người cầm Yena' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đưa Yena cho Zero' })).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Chọn người cầm Yena' })).toBeNull()

    // Host bấm tên người cầm là đổi ngay
    const callsBeforeSwap = onRows.mock.calls.length
    fireEvent.click(kaitoBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Đưa Yena cho Sói' }))
    expect(onRows).toHaveBeenCalledTimes(callsBeforeSwap + 1)
    expect(screen.queryByRole('group', { name: /Chọn người cầm/ })).toBeNull()

    const swappedRows = onRows.mock.calls.at(-1)?.[0] as QuickPickRow[]
    expect(swappedRows.find(r => r.member_id === 'a1')?.hero).toBe('Nakroth')
    expect(swappedRows.find(r => r.member_id === 'a2')?.hero).toBe('Yena')
    expect(within(blueTeam).getByRole('button', { name: /Kaito, Đội Xanh, Nakroth/ })).toBeTruthy()

    // Kéo thẻ: sang đồng đội thì đổi, sang đội kia thì không
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    const drop = (target: HTMLElement) => {
      fireEvent.dragStart(kaitoBtn, { dataTransfer })
      fireEvent.dragOver(target, { dataTransfer })
      fireEvent.drop(target, { dataTransfer })
      fireEvent.dragEnd(kaitoBtn, { dataTransfer })
    }
    drop(screen.getByRole('button', { name: /, Đội Đỏ, Tulen/ }))
    expect(onRows).toHaveBeenCalledTimes(callsBeforeSwap + 1)
    drop(soiBtn)
    expect(within(blueTeam).getByRole('button', { name: /Kaito, Đội Xanh, Yena/ })).toBeTruthy()
  })

  it('disables banned, picked, and global-banned heroes with reasons from heroBlock', async () => {
    const globalBan = computeGlobalBan({
      bestOf: 7,
      currentGameNo: 2,
      earlierGames: [
        {
          gameNo: 1,
          assignments: [
            { member_id: 'a1', hero: 'Krixi' },
            { member_id: 'b1', hero: 'Violet' },
          ],
          roster: [
            { member_id: 'a1', side: 'a' },
            { member_id: 'b1', side: 'b' },
          ],
        },
      ],
    })
    render(<Harness globalBan={globalBan} globalBanEnabled />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    // Ban Yena
    clickHero('Yena')
    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    const yenaBtn = within(grid).getByRole('button', { name: 'Yena, Đã bị cấm' }) as HTMLButtonElement
    expect(yenaBtn.disabled).toBe(true)
    expect(within(yenaBtn).getByText('Đã bị cấm')).toBeTruthy()

    // Krixi is still bannable during ban phase even though blue used it in game 1
    const krixiDuringBan = within(grid).getByRole('button', { name: 'Krixi' }) as HTMLButtonElement
    expect(krixiDuringBan.disabled).toBe(false)

    // Complete bans
    clickHero('Zip')
    clickHero('Aoi')
    clickHero('Zata')

    // Now on Blue pick: Krixi is blocked by global ban ("Đã dùng ván 1"), Yena still banned
    const krixiBlocked = within(grid).getByRole('button', { name: 'Krixi, Đã dùng ván 1' }) as HTMLButtonElement
    expect(krixiBlocked.disabled).toBe(true)

    // Blue picks Tulen -> on Red pick, Tulen shows "Đội Xanh đã chọn"
    clickHero('Tulen')
    const tulenPicked = within(grid).getByRole('button', { name: 'Tulen, Đội Xanh đã chọn' }) as HTMLButtonElement
    expect(tulenPicked.disabled).toBe(true)
  })

  it('shows expired clock without auto-picking and keeps timer outside status region', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'))
    const onRows = vi.fn()
    render(<Harness onRows={onRows} />)

    fireEvent.click(screen.getByRole('radio', { name: 'Lần lượt' }))
    fireEvent.click(screen.getByRole('button', { name: '30 giây' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Đội Xanh chọn')
    expect(screen.getByText('30s')).toBeTruthy()
    expect(status.textContent).not.toContain('30s')

    act(() => {
      vi.advanceTimersByTime(31_000)
    })

    expect(screen.getByText('Hết giờ')).toBeTruthy()
    expect(onRows).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh chọn')
  })

  it('preserves draft turns across unmount and remount', async () => {
    const { unmount } = render(<Harness roomId="room-persist" gameId="g-persist" />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    clickHero('Yena')
    clickHero('Zip')
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh cấm')

    unmount()

    render(<Harness roomId="room-persist" gameId="g-persist" />)
    expect(screen.getByTestId('running').textContent).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh cấm')
    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    expect((within(grid).getByRole('button', { name: 'Yena, Đã bị cấm' }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(grid).getByRole('button', { name: 'Zip, Đã bị cấm' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('starts clean when switching to a different gameId', async () => {
    const { rerender } = render(<Harness roomId="room-switch" gameId="game-1" />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))
    clickHero('Yena')
    expect(screen.getByTestId('running').textContent).toBe('true')

    rerender(<Harness roomId="room-switch" gameId="game-2" />)
    expect(screen.getByTestId('running').textContent).toBe('false')
    expect(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Danh sách tướng' })).toBeNull()
  })

  it('asks for confirmation before starting when lineup already has heroes and clears rows on confirm', async () => {
    const onRows = vi.fn()
    render(
      <Harness
        initialRows={[{ member_id: 'a1', hero: 'Yena', lane: 'top' }]}
        onRows={onRows}
      />,
    )
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Chuẩn giải' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    expect(screen.getByTestId('running').textContent).toBe('false')
    expect(screen.getByText('Đội hình đang có tướng. Bắt đầu sẽ xóa các tướng này.')).toBeTruthy()
    expect(onRows).not.toHaveBeenCalled()

    // Cancel keeps draft stopped
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.getByTestId('running').textContent).toBe('false')
    expect(onRows).not.toHaveBeenCalled()

    // Confirm clears rows and starts
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa và bắt đầu' }))
    expect(screen.getByTestId('running').textContent).toBe('true')
    expect(onRows).toHaveBeenCalledWith([])
  })

  it('keeps the selected lane tab and scroll position after picking a hero', async () => {
    render(<Harness />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Lần lượt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    const jungleTab = screen.getByRole('button', { name: 'Rừng' })
    fireEvent.click(jungleTab)
    expect(jungleTab.getAttribute('aria-pressed')).toBe('true')

    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    grid.scrollTop = 96

    clickHero('Nakroth')
    expect(jungleTab.getAttribute('aria-pressed')).toBe('true')
    expect(grid.scrollTop).toBe(96)
  })

  it('supports arrow-key mode selection, custom options, free order, search shortcuts, and inline restart', async () => {
    const onRows = vi.fn()
    render(<Harness onRows={onRows} />)
    await flushLazyRoleMap()

    const quickRadio = screen.getByRole('radio', { name: 'Nhanh' })
    fireEvent.keyDown(quickRadio, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Lần lượt' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.keyDown(screen.getByRole('radio', { name: 'Lần lượt' }), { key: 'ArrowRight' })
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Chuẩn giải' }), { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Tùy chỉnh' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('group', { name: 'Số lượt cấm mỗi đội' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Giai đoạn cấm' })).toBeTruthy()

    // Set 1 ban, 1 phase, start
    const banGroup = screen.getByRole('group', { name: 'Số lượt cấm mỗi đội' })
    fireEvent.click(within(banGroup).getByRole('button', { name: '1' }))
    fireEvent.click(screen.getByRole('button', { name: '1 giai đoạn' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    // Enable free order mid-draft -> takes effect immediately
    fireEvent.click(screen.getByRole('switch', { name: 'Đi lượt tự do' }))
    const redTeam = screen.getByRole('region', { name: 'Đội Đỏ' })
    fireEvent.click(within(redTeam).getByRole('button', { name: /Ô cấm 1 của Đội Đỏ/ }))
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ cấm')

    // Search via / shortcut; held Enter does not fire; regular Enter bans first match
    fireEvent.keyDown(document, { key: '/' })
    const searchInput = screen.getByLabelText('Tìm tướng')
    expect(document.activeElement).toBe(searchInput)
    fireEvent.change(searchInput, { target: { value: 'Yena' } })
    fireEvent.keyDown(searchInput, { key: 'Enter', repeat: true })
    expect(screen.getByRole('status').textContent).toBe('Đội Đỏ cấm')
    fireEvent.keyDown(searchInput, { key: 'Enter', repeat: false })
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh cấm')

    // Pick for a specifically chosen player on Red via free order
    fireEvent.click(within(redTeam).getByRole('button', { name: /Huy Hoàng, Đội Đỏ/ }))
    clickHero('Tulen')
    const pickedRows = onRows.mock.calls.at(-1)?.[0] as QuickPickRow[]
    expect(pickedRows.find(r => r.member_id === 'b3')?.hero).toBe('Tulen')

    // Inline restart confirmation (no window.confirm)
    fireEvent.click(screen.getByRole('button', { name: 'Làm lại từ đầu' }))
    expect(screen.getByText('Xóa toàn bộ lượt cấm chọn của ván này?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận làm lại' }))
    expect(onRows.mock.calls.at(-1)?.[0]).toEqual([])
    expect(screen.getByRole('status').textContent).toBe('Đội Xanh cấm')
  })

  it('picks into a chosen open player on the active team and ignores mutations when disabled', async () => {
    const onRows = vi.fn()
    const { rerender } = render(<Harness onRows={onRows} />)
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('radio', { name: 'Lần lượt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu cấm chọn' }))

    // Click open player a4 (Rin) before picking -> hero goes to a4 instead of default a1
    const blueTeam = screen.getByRole('region', { name: 'Đội Xanh' })
    fireEvent.click(within(blueTeam).getByRole('button', { name: /Rin, Đội Xanh/ }))
    clickHero('Yena')
    expect((onRows.mock.calls.at(-1)?.[0] as QuickPickRow[]).find(r => r.member_id === 'a4')?.hero).toBe('Yena')

    // Changing timer mid-draft applies immediately without resetting existing entries
    fireEvent.click(screen.getByRole('button', { name: '45 giây' }))
    expect(screen.getByText('45s')).toBeTruthy()
    expect(within(blueTeam).getByRole('button', { name: /Rin, Đội Xanh, Yena/ })).toBeTruthy()

    // Disabling session stops running state
    rerender(<Harness onRows={onRows} enabled={false} />)
    expect(screen.getByTestId('running').textContent).toBe('false')
  })
})
