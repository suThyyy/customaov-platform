import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameLane } from '../../../api/supabase/series'
import { computeGlobalBan } from './globalBan'
import { QuickPick, type QuickPickPlayer, type QuickPickRow } from './QuickPick'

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
  'Tướng Không Ảnh',
]

async function flushLazyRoleMap() {
  await act(async () => {
    await import('../../../game-data')
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

afterEach(() => {
  cleanup()
})

const FULL_ROWS: QuickPickRow[] = PLAYERS.map((player, i) => ({
  member_id: player.id,
  hero: HEROES[i],
  lane: (['top', 'jungle', 'mid', 'adc', 'support'] as const)[i % 5],
}))

describe('QuickPick component', () => {
  it('keeps the open tab and scroll position after a pick', async () => {
    render(<QuickPick players={PLAYERS} value={[]} heroes={HEROES} onChange={vi.fn()} resetKey="g" />)
    await flushLazyRoleMap()
    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    grid.scrollTop = 120
    fireEvent.click(within(grid).getByRole('button', { name: 'Thane' }))
    expect(screen.getByRole('button', { name: 'Tất cả' }).getAttribute('aria-pressed')).toBe('true')
    expect(grid.scrollTop).toBe(120)

    // Without auto advance the pick assigns a lane to the same player; the full list must stay.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tự chuyển' }))
    grid.scrollTop = 80
    fireEvent.click(within(grid).getByRole('button', { name: 'Krixi' }))
    expect(screen.getByText(`Tất cả tướng (${HEROES.length})`)).toBeTruthy()
    expect(grid.scrollTop).toBe(80)

    // A different list starts from the top.
    fireEvent.click(screen.getByRole('button', { name: 'Rừng' }))
    expect(screen.getByText('Gợi ý · Rừng')).toBeTruthy()
    expect(grid.scrollTop).toBe(0)
  })

  it('stays open at ten picks until the lineup is locked, and can be reopened', async () => {
    const onLockedChange = vi.fn()
    render(
      <QuickPick players={PLAYERS} value={FULL_ROWS.slice(0, 9)} heroes={HEROES} onChange={vi.fn()} resetKey="g" onLockedChange={onLockedChange} />,
    )
    await flushLazyRoleMap()
    const lock = () => screen.getByRole('button', { name: 'Chốt đội hình' }) as HTMLButtonElement
    expect(lock().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Tướng Không Ảnh' }))
    fireEvent.click(screen.getByRole('button', { name: 'Trợ thủ' }))
    expect(screen.getByText('10/10 đã xếp')).toBeTruthy()
    expect(screen.getByLabelText('Tìm tướng')).toBeTruthy()
    expect(onLockedChange).toHaveBeenLastCalledWith(false)

    fireEvent.click(lock())
    expect(screen.queryByLabelText('Tìm tướng')).toBeNull()
    expect(screen.getByText('Đã chốt đội hình')).toBeTruthy()
    expect(onLockedChange).toHaveBeenLastCalledWith(true)
    const edit = screen.getByRole('button', { name: 'Sửa đội hình' })
    expect(document.activeElement).toBe(edit)

    fireEvent.click(edit)
    expect(screen.getByLabelText('Tìm tướng')).toBeTruthy()
    expect(lock().disabled).toBe(false)
    expect(onLockedChange).toHaveBeenLastCalledWith(false)
  })

  it('opens an already complete lineup as locked and unlocks it when a pick is cleared', async () => {
    render(<QuickPick players={PLAYERS} value={FULL_ROWS} heroes={HEROES} onChange={vi.fn()} resetKey="g" />)
    await flushLazyRoleMap()
    expect(screen.getByText('Đã chốt đội hình')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Kaito,/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tướng' }))
    expect((screen.getByRole('button', { name: 'Chốt đội hình' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('does not emit onChange on mount, even when previousLanes is provided', async () => {
    const onChange = vi.fn()
    render(
      <QuickPick
        players={PLAYERS}
        value={[]}
        heroes={HEROES}
        previousLanes={{ a1: 'mid', a2: 'jungle' }}
        onChange={onChange}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText('0/10 đã xếp')).toBeTruthy()
  })

  it('uses previousLanes when free on hero pick, falls back to role lane, and completes 10/10 in 10 picks', async () => {
    const onChange = vi.fn()
    render(
      <QuickPick
        players={PLAYERS}
        value={[]}
        heroes={HEROES}
        previousLanes={{ a1: 'adc' }}
        onChange={onChange}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()

    const pickHero = (name: string) => {
      const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
      fireEvent.click(within(grid).getByRole('button', { name }))
    }

    // 1. a1 picks Yena (Đấu sĩ -> normally top), but previousLanes['a1'] is adc (free) -> gets adc.
    pickHero('Yena')
    expect(onChange).toHaveBeenLastCalledWith([{ member_id: 'a1', hero: 'Yena', lane: 'adc' }])

    // 2. Auto-advanced to a2 (Sói). Picks Nakroth (Sát thủ -> jungle).
    pickHero('Nakroth')
    // 3. a3 picks Tulen (Pháp sư -> mid).
    pickHero('Tulen')
    // 4. a4 picks Florentino (Đấu sĩ -> top).
    pickHero('Florentino')
    // 5. a5 picks Thane (Đỡ đòn -> top taken, falls back to support).
    pickHero('Thane')

    // 6-10: Team B picks (including cross-team Yena, allowed!).
    pickHero('Yena')
    pickHero('Murad')
    pickHero('Liliana')
    pickHero('Violet')
    pickHero('Alice')

    expect(screen.getByText('10/10 đã xếp')).toBeTruthy()
    expect(onChange).toHaveBeenCalledTimes(10)

    const finalRows = onChange.mock.calls[9][0] as QuickPickRow[]
    expect(finalRows).toHaveLength(10)
    // Verify a1 got previousLane adc, a2 jungle, a3 mid, a4 top, a5 fallback support, and b1 cross-team Yena.
    expect(finalRows.find(r => r.member_id === 'a1')).toEqual({
      member_id: 'a1',
      hero: 'Yena',
      lane: 'adc',
    })
    expect(finalRows.find(r => r.member_id === 'a2')).toEqual({
      member_id: 'a2',
      hero: 'Nakroth',
      lane: 'jungle',
    })
    expect(finalRows.find(r => r.member_id === 'a3')).toEqual({
      member_id: 'a3',
      hero: 'Tulen',
      lane: 'mid',
    })
    expect(finalRows.find(r => r.member_id === 'a4')).toEqual({
      member_id: 'a4',
      hero: 'Florentino',
      lane: 'top',
    })
    expect(finalRows.find(r => r.member_id === 'a5')).toEqual({
      member_id: 'a5',
      hero: 'Thane',
      lane: 'support',
    })
    expect(finalRows.find(r => r.member_id === 'b1')).toEqual({
      member_id: 'b1',
      hero: 'Yena',
      lane: 'top',
    })
  })

  it('disables heroes held by a teammate with holder name and allows same hero on the other team', async () => {
    const onChange = vi.fn()
    render(
      <QuickPick
        players={PLAYERS}
        value={[{ member_id: 'a1', hero: 'Tulen', lane: 'mid' }]}
        heroes={HEROES}
        onChange={onChange}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()

    // Active starts on a2 (Sói, same team as a1 Kaito).
    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    const tulenBtn = within(grid).getByRole('button', { name: /Tulen, Kaito đã chọn/i }) as HTMLButtonElement
    expect(tulenBtn.disabled).toBe(true)
    expect(within(tulenBtn).getByText('Kaito')).toBeTruthy()

    // Switch to b1 (An Nhiên, team B) -> Tulen is enabled!
    const redTeam = screen.getByRole('region', { name: 'Đội Đỏ' })
    fireEvent.click(within(redTeam).getByRole('button', { name: /^An Nhiên,/ }))
    const tulenOnRed = within(grid).getByRole('button', { name: 'Tulen' }) as HTMLButtonElement
    expect(tulenOnRed.disabled).toBe(false)
    fireEvent.click(tulenOnRed)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0]).toEqual([
      { member_id: 'a1', hero: 'Tulen', lane: 'mid' },
      { member_id: 'b1', hero: 'Tulen', lane: 'mid' },
    ])
  })

  it('swaps lane with teammate without emitting duplicate lanes, and undo reverts both', async () => {
    const onChange = vi.fn()
    render(
      <QuickPick
        players={PLAYERS}
        value={[
          { member_id: 'a1', hero: 'Tulen', lane: 'mid' },
          { member_id: 'a2', hero: 'Nakroth', lane: 'jungle' },
        ]}
        heroes={HEROES}
        onChange={onChange}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()

    // Select a2 (Sói, jungle) and click Giữa (mid, held by a1 Kaito).
    const blueTeam = screen.getByRole('region', { name: 'Đội Xanh' })
    fireEvent.click(within(blueTeam).getByRole('button', { name: /^Sói,/ }))
    const lanes = screen.getByRole('group', { name: /Chọn đường cho Sói/i })
    fireEvent.click(within(lanes).getByRole('button', { name: 'Giữa' }))

    expect(onChange).toHaveBeenLastCalledWith([
      { member_id: 'a1', hero: 'Tulen', lane: 'jungle' },
      { member_id: 'a2', hero: 'Nakroth', lane: 'mid' },
    ])

    // Undo reverts both players in a single action and re-emits.
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect(onChange).toHaveBeenLastCalledWith([
      { member_id: 'a1', hero: 'Tulen', lane: 'mid' },
      { member_id: 'a2', hero: 'Nakroth', lane: 'jungle' },
    ])
  })

  it('respects auto-advance toggle on and off', async () => {
    render(
      <QuickPick
        players={PLAYERS}
        value={[]}
        heroes={HEROES}
        onChange={vi.fn()}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()

    const autoCheckbox = screen.getByLabelText('Tự chuyển') as HTMLInputElement
    expect(autoCheckbox.checked).toBe(true)

    // Turn off auto-advance -> stays on Kaito after picking a hero.
    fireEvent.click(autoCheckbox)
    expect(autoCheckbox.checked).toBe(false)

    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    fireEvent.click(within(grid).getByRole('button', { name: 'Yena' }))
    expect(screen.getByRole('region', { name: 'Chọn tướng cho Kaito' })).toBeTruthy()

    // Turn back on -> picking another hero advances to Sói.
    fireEvent.click(autoCheckbox)
    fireEvent.click(within(grid).getByRole('button', { name: 'Florentino' }))
    expect(screen.getByRole('region', { name: 'Chọn tướng cho Sói' })).toBeTruthy()
  })

  it('supports lane suggestions toggle, accent-free search, "/", Enter picking first enabled, Escape clearing, and text-only hero fallback', async () => {
    const onChange = vi.fn()
    render(
      <div>
        <input aria-label="Ô ngoài" />
        <QuickPick
          players={PLAYERS}
          value={[{ member_id: 'a1', hero: 'Tulen', lane: 'mid' }]}
          heroes={HEROES}
          onChange={onChange}
          resetKey="game-1"
        />
      </div>,
    )
    await flushLazyRoleMap()

    // Select a2 and pick Giữa lane -> shows "Gợi ý · Giữa"; the "Tất cả" tab goes back to every hero.
    const lanes = screen.getByRole('group', { name: /Chọn đường cho Sói/i })
    fireEvent.click(within(lanes).getByRole('button', { name: 'Giữa' }))
    expect(screen.getByText('Gợi ý · Giữa')).toBeTruthy()
    const allTab = within(lanes).getByRole('button', { name: 'Tất cả' })
    expect(allTab.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(allTab)
    expect(allTab.getAttribute('aria-pressed')).toBe('true')
    expect(within(lanes).getByRole('button', { name: 'Giữa' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(`Tất cả tướng (${HEROES.length})`)).toBeTruthy()

    // Hero without portrait renders full name, not initials.
    expect(screen.getByRole('button', { name: 'Tướng Không Ảnh' })).toBeTruthy()

    // "/" inside another input must NOT steal focus.
    const outsideInput = screen.getByLabelText('Ô ngoài')
    outsideInput.focus()
    fireEvent.keyDown(outsideInput, { key: '/' })
    expect(document.activeElement).toBe(outsideInput)

    // "/" outside inputs focuses search.
    const searchInput = screen.getByLabelText('Tìm tướng')
    fireEvent.keyDown(document.body, { key: '/' })
    expect(document.activeElement).toBe(searchInput)

    // Escape clears search.
    fireEvent.change(searchInput, { target: { value: 'dieu' } })
    expect((searchInput as HTMLInputElement).value).toBe('dieu')
    fireEvent.keyDown(searchInput, { key: 'Escape' })
    expect((searchInput as HTMLInputElement).value).toBe('')

    // Search "tu" matches Tulen (disabled, held by Kaito) and Tướng Không Ảnh (enabled).
    // Enter must skip disabled Tulen and pick the first enabled hero!
    fireEvent.change(searchInput, { target: { value: 'tu' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    const emitted = onChange.mock.calls.at(-1)?.[0] as QuickPickRow[]
    expect(emitted.find(r => r.member_id === 'a2')?.hero).toBe('Tướng Không Ảnh')

    const calls = onChange.mock.calls.length
    fireEvent.keyDown(searchInput, { key: 'Enter', repeat: true })
    fireEvent.keyDown(searchInput, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledTimes(calls)
  })

  it('renders readOnly with two columns, no centre panel, and no buttons', () => {
    render(
      <QuickPick
        players={PLAYERS}
        value={[
          { member_id: 'a1', hero: 'Yena', lane: 'top' },
          { member_id: 'b1', hero: 'Airi', lane: 'top' },
        ]}
        heroes={HEROES}
        readOnly
        saveState="error"
        onRetry={vi.fn()}
        resetKey="game-1"
      />,
    )

    expect(screen.getByRole('region', { name: 'Đội Xanh' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Đội Đỏ' })).toBeTruthy()
    expect(screen.queryByLabelText('Tìm tướng')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText('2/10 đã xếp')).toBeTruthy()
  })

  it('resets draft, selection, and undo history when resetKey changes without emitting', async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <QuickPick
        players={PLAYERS}
        value={[]}
        heroes={HEROES}
        onChange={onChange}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()

    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    fireEvent.click(within(grid).getByRole('button', { name: 'Yena' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect((screen.getByRole('button', { name: 'Hoàn tác' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByRole('region', { name: 'Chọn tướng cho Sói' })).toBeTruthy()

    rerender(
      <QuickPick
        players={PLAYERS}
        value={[]}
        heroes={HEROES}
        onChange={onChange}
        resetKey="game-2"
      />,
    )

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(screen.getByText('0/10 đã xếp')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Hoàn tác' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('region', { name: 'Chọn tướng cho Kaito' })).toBeTruthy()
  })

  it('does not overwrite unsaved local edits with incoming server value until saveState is saved and value differs from last emitted', async () => {
    const onChange = vi.fn()
    const onRetry = vi.fn()
    const initial: QuickPickRow[] = [{ member_id: 'a1', hero: 'Yena', lane: 'top' }]
    const staleServer: QuickPickRow[] = [{ member_id: 'a1', hero: 'Florentino', lane: 'top' }]
    const freshServer: QuickPickRow[] = [{ member_id: 'a1', hero: 'Murad', lane: 'jungle' }]

    const { rerender } = render(
      <QuickPick
        players={PLAYERS}
        value={initial}
        heroes={HEROES}
        saveState="saved"
        onChange={onChange}
        onRetry={onRetry}
        resetKey="game-1"
      />,
    )
    await flushLazyRoleMap()

    // Edit a2 -> Nakroth (jungle).
    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    fireEvent.click(within(grid).getByRole('button', { name: 'Nakroth' }))
    const emitted = onChange.mock.calls[0][0] as QuickPickRow[]
    expect(emitted).toEqual([
      { member_id: 'a1', hero: 'Yena', lane: 'top' },
      { member_id: 'a2', hero: 'Nakroth', lane: 'jungle' },
    ])

    // While saving, stale server value arrives -> must NOT wipe Nakroth!
    rerender(
      <QuickPick
        players={PLAYERS}
        value={staleServer}
        heroes={HEROES}
        saveState="saving"
        onChange={onChange}
        onRetry={onRetry}
        resetKey="game-1"
      />,
    )
    expect(screen.getByText('Đang lưu…')).toBeTruthy()
    expect(screen.getByText('2/10 đã xếp')).toBeTruthy()

    // On error, stale server value still must NOT wipe local draft, and Retry button works.
    rerender(
      <QuickPick
        players={PLAYERS}
        value={staleServer}
        heroes={HEROES}
        saveState="error"
        onChange={onChange}
        onRetry={onRetry}
        resetKey="game-1"
      />,
    )
    expect(screen.getByText('Chưa lưu được')).toBeTruthy()
    expect(screen.getByText('2/10 đã xếp')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(onRetry).toHaveBeenCalledTimes(1)

    // Server confirms exact emitted rows with saveState='saved' -> keeps local state & undo history.
    rerender(
      <QuickPick
        players={PLAYERS}
        value={emitted}
        heroes={HEROES}
        saveState="saved"
        onChange={onChange}
        onRetry={onRetry}
        resetKey="game-1"
      />,
    )
    expect(screen.getByText('2/10 đã xếp')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Hoàn tác' }) as HTMLButtonElement).disabled).toBe(false)

    // Later, an external server update arrives with saveState='saved' and a different value -> adopted!
    rerender(
      <QuickPick
        players={PLAYERS}
        value={freshServer}
        heroes={HEROES}
        saveState="saved"
        onChange={onChange}
        onRetry={onRetry}
        resetKey="game-1"
      />,
    )
    expect(screen.getByText('1/10 đã xếp')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Kaito, Đội Xanh, Rừng, Murad/i })).toBeTruthy()
  })

  it('clears active player with Xóa tướng and supports actions slot', async () => {
    const onChange = vi.fn()
    render(
      <QuickPick
        players={PLAYERS}
        value={[{ member_id: 'a1', hero: 'Yena', lane: 'top' as GameLane }]}
        heroes={HEROES}
        onChange={onChange}
        resetKey="game-1"
        actions={<button type="button">Phát đội hình</button>}
      />,
    )
    await flushLazyRoleMap()

    expect(screen.getByRole('button', { name: 'Phát đội hình' })).toBeTruthy()

    const blueTeam = screen.getByRole('region', { name: 'Đội Xanh' })
    fireEvent.click(within(blueTeam).getByRole('button', { name: /^Kaito,/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tướng' }))

    expect(onChange).toHaveBeenLastCalledWith([])
    expect(screen.getByText('0/10 đã xếp')).toBeTruthy()
  })

  it('hides global ban toggle when unsupported or readOnly, and defaults to off when supported', async () => {
    const unsupported = computeGlobalBan({ bestOf: 1, currentGameNo: 2, earlierGames: [] })
    const supported = computeGlobalBan({ bestOf: 3, currentGameNo: 2, earlierGames: [] })

    const { rerender } = render(
      <QuickPick players={PLAYERS} value={[]} heroes={HEROES} globalBan={unsupported} resetKey="g-1" />,
    )
    expect(screen.queryByRole('switch', { name: 'Cấm chọn quốc tế' })).toBeNull()

    rerender(
      <QuickPick players={PLAYERS} value={[]} heroes={HEROES} globalBan={supported} readOnly resetKey="g-1" />,
    )
    expect(screen.queryByRole('switch', { name: 'Cấm chọn quốc tế' })).toBeNull()

    rerender(
      <QuickPick players={PLAYERS} value={[]} heroes={HEROES} globalBan={supported} resetKey="g-1" />,
    )
    const sw = screen.getByRole('switch', { name: 'Cấm chọn quốc tế' }) as HTMLInputElement
    expect(sw.checked).toBe(false)
  })

  it('disables same-team used heroes with game label, keeps opponent heroes enabled, and skips disabled heroes on Enter', async () => {
    const onChange = vi.fn()
    const roster = PLAYERS.map(p => ({ member_id: p.id, side: p.side }))
    const globalBan = computeGlobalBan({
      bestOf: 5,
      seriesId: 's1',
      currentGameNo: 3,
      earlierGames: [
        {
          id: 'g1',
          seriesId: 's1',
          gameNo: 1,
          roster,
          assignments: [
            { member_id: 'a1', hero: 'Tulen' },
            { member_id: 'b1', hero: 'Violet' },
          ],
        },
        {
          id: 'g2',
          seriesId: 's1',
          gameNo: 2,
          roster,
          assignments: [
            { member_id: 'a2', hero: 'Tulen' },
            { member_id: 'b2', hero: 'Alice' },
          ],
        },
      ],
    })

    render(
      <QuickPick
        players={PLAYERS}
        value={[]}
        heroes={HEROES}
        onChange={onChange}
        globalBan={globalBan}
        resetKey="g-3"
      />,
    )
    await flushLazyRoleMap()

    // Default off: Tulen is enabled for Team A.
    const grid = screen.getByRole('group', { name: 'Danh sách tướng' })
    expect((within(grid).getByRole('button', { name: 'Tulen' }) as HTMLButtonElement).disabled).toBe(false)

    // Turn on global ban.
    fireEvent.click(screen.getByRole('switch', { name: 'Cấm chọn quốc tế' }))

    // Team A used Tulen in games 1 and 2 -> disabled with label "Đã dùng ván 1, 2".
    const tulenBtn = within(grid).getByRole('button', { name: 'Tulen, Đã dùng ván 1, 2' }) as HTMLButtonElement
    expect(tulenBtn.disabled).toBe(true)
    expect(within(tulenBtn).getByText('Đã dùng ván 1, 2')).toBeTruthy()
    // One row per game, both teams side by side.
    const used = (team: string, game: number) =>
      within(screen.getByRole('list', { name: `Tướng đã dùng của ${team} ở ván ${game}` })).getAllByRole('listitem').map(item => item.title)
    expect(used('Đội Xanh', 1)).toEqual(['Tulen'])
    expect(used('Đội Đỏ', 1)).toEqual(['Violet'])
    expect(used('Đội Xanh', 2)).toEqual(['Tulen'])
    expect(used('Đội Đỏ', 2)).toEqual(['Alice'])

    // Opponent's Violet stays enabled for Team A.
    expect((within(grid).getByRole('button', { name: 'Violet' }) as HTMLButtonElement).disabled).toBe(false)

    // Search "tu" matches disabled Tulen first, then Tướng Không Ảnh -> Enter skips Tulen.
    const searchInput = screen.getByLabelText('Tìm tướng')
    fireEvent.change(searchInput, { target: { value: 'tu' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })
    expect((onChange.mock.calls.at(-1)?.[0] as QuickPickRow[]).find(r => r.member_id === 'a1')?.hero).toBe(
      'Tướng Không Ảnh',
    )

    // Search exact "tulen" (only disabled match) -> Enter picks nothing.
    const callsBefore = onChange.mock.calls.length
    fireEvent.change(searchInput, { target: { value: 'tulen' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledTimes(callsBefore)

    // Switch to Team B (An Nhiên) -> Tulen is enabled, Violet is disabled with "Đã dùng ván 1".
    const redTeam = screen.getByRole('region', { name: 'Đội Đỏ' })
    fireEvent.click(within(redTeam).getByRole('button', { name: /^An Nhiên,/ }))
    fireEvent.change(searchInput, { target: { value: '' } })
    expect((within(grid).getByRole('button', { name: 'Tulen' }) as HTMLButtonElement).disabled).toBe(false)
    const violetRed = within(grid).getByRole('button', { name: 'Violet, Đã dùng ván 1' }) as HTMLButtonElement
    expect(violetRed.disabled).toBe(true)
  })

  it('warns only on pre-existing conflicting players without auto-deleting, and shows game 7 / undeclared notices', async () => {
    const onChange = vi.fn()
    const roster = PLAYERS.map(p => ({ member_id: p.id, side: p.side }))
    const globalBan = computeGlobalBan({
      bestOf: 3,
      seriesId: 's1',
      currentGameNo: 3,
      earlierGames: [
        { id: 'g1', seriesId: 's1', gameNo: 1, roster, assignments: [] },
        {
          id: 'g2',
          seriesId: 's1',
          gameNo: 2,
          roster,
          assignments: [
            { member_id: 'a1', hero: 'Yena' },
            { member_id: 'b1', hero: 'Violet' },
          ],
        },
      ],
    })

    const initial: QuickPickRow[] = [
      { member_id: 'a1', hero: 'Yena', lane: 'top' },
      { member_id: 'a2', hero: 'Violet', lane: 'adc' },
      { member_id: 'b1', hero: 'Yena', lane: 'top' },
    ]

    const { rerender } = render(
      <QuickPick
        players={PLAYERS}
        value={initial}
        heroes={HEROES}
        onChange={onChange}
        globalBan={globalBan}
        resetKey="g-3"
      />,
    )
    await flushLazyRoleMap()

    fireEvent.click(screen.getByRole('switch', { name: 'Cấm chọn quốc tế' }))

    // Never auto-deleted, never called onChange.
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText('3/10 đã xếp')).toBeTruthy()
    expect(screen.getByText('Ván 1 chưa khai tướng nên chưa tính được.')).toBeTruthy()

    // Warning ONLY on a1 (Kaito), NOT on a2 (Sói picking opponent's Violet) or b1 (An Nhiên picking Team A's Yena).
    const blueTeam = screen.getByRole('region', { name: 'Đội Xanh' })
    const redTeam = screen.getByRole('region', { name: 'Đội Đỏ' })
    const kaitoCard = within(blueTeam).getByRole('button', { name: /Kaito, Đội Xanh, Caesar, Yena/i })
    const soiCard = within(blueTeam).getByRole('button', { name: /Sói, Đội Xanh, Rồng, Violet/i })
    const anNhienCard = within(redTeam).getByRole('button', { name: /An Nhiên, Đội Đỏ, Caesar, Yena/i })
    expect(within(kaitoCard).getByText('Đã dùng ván 2')).toBeTruthy()
    expect(within(soiCard).queryByText(/Đã dùng ván/)).toBeNull()
    expect(within(anNhienCard).queryByText(/Đã dùng ván/)).toBeNull()

    // Game 7 of BO7 shows normal-rules badge and disables nothing.
    const bo7Game7 = computeGlobalBan({
      bestOf: 7,
      seriesId: 's1',
      currentGameNo: 7,
      earlierGames: [
        { id: 'g1', seriesId: 's1', gameNo: 1, roster, assignments: [{ member_id: 'a1', hero: 'Yena' }] },
      ],
    })
    rerender(
      <QuickPick
        players={PLAYERS}
        value={initial}
        heroes={HEROES}
        onChange={onChange}
        globalBan={bo7Game7}
        globalBanEnabled
        resetKey="g-7"
      />,
    )
    expect(screen.getByText('Ván 7: cấm chọn thường')).toBeTruthy()
    expect(within(blueTeam).queryByText(/Đã dùng ván/)).toBeNull()
  })

  it('blocks heroes the other team holds when both teams must differ', async () => {
    const onChange = vi.fn()
    const props = {
      players: PLAYERS,
      value: [{ member_id: 'b1', hero: 'Yena', lane: 'top' as GameLane }],
      heroes: HEROES,
      onChange,
      resetKey: 'g-1',
    }
    const { rerender } = render(<QuickPick {...props} uniqueAcrossTeams />)
    await flushLazyRoleMap()

    expect(screen.getByText('Hai đội không được chọn trùng tướng.')).toBeTruthy()
    const search = screen.getByRole('searchbox', { name: 'Tìm tướng' })
    fireEvent.change(search, { target: { value: 'yena' } })
    const yena = screen.getByRole('button', { name: 'Yena, Đội Đỏ đã chọn' }) as HTMLButtonElement
    expect(yena.disabled).toBe(true)
    expect(yena.title).toBe('Yena · Đội Đỏ đã chọn')
    fireEvent.keyDown(search, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()

    rerender(<QuickPick {...props} />)
    expect((screen.getByRole('button', { name: 'Yena' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText('Hai đội không được chọn trùng tướng.')).toBeNull()
  })

  it('warns about an existing cross-team duplicate without removing it', async () => {
    const onChange = vi.fn()
    render(
      <QuickPick
        players={PLAYERS}
        value={[
          { member_id: 'a1', hero: 'Yena', lane: 'top' },
          { member_id: 'b1', hero: 'Yena', lane: 'top' },
        ]}
        heroes={HEROES}
        onChange={onChange}
        uniqueAcrossTeams
        resetKey="g-1"
      />,
    )
    await flushLazyRoleMap()
    expect(within(screen.getByRole('region', { name: 'Đội Xanh' })).getByText('Đội Đỏ cũng chọn')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Đội Đỏ' })).getByText('Đội Xanh cũng chọn')).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('puts the blue side first, marks its first pick and moves the first turn there when sides change', async () => {
    const onChange = vi.fn()
    const props = { players: PLAYERS, value: [], heroes: HEROES, onChange, resetKey: 'g-1', showFirstPick: true }
    const { container, rerender } = render(<QuickPick {...props} />)
    await flushLazyRoleMap()
    const teams = () => [...container.querySelectorAll('.qp-team')].map(node => node.getAttribute('aria-label'))
    expect(teams()).toEqual(['Đội Xanh', 'Đội Đỏ'])
    expect(within(screen.getByRole('region', { name: 'Đội Xanh' })).getByText('Chọn trước')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Chọn tướng cho Kaito' })).toBeTruthy()

    rerender(<QuickPick {...props} blueSide="b" />)
    expect(teams()).toEqual(['Đội Đỏ', 'Đội Xanh'])
    expect(container.querySelector('.qp-team--a')?.getAttribute('aria-label')).toBe('Đội Đỏ')
    expect(within(screen.getByRole('region', { name: 'Đội Đỏ' })).getByText('Chọn trước')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Đội Xanh' })).queryByText('Chọn trước')).toBeNull()
    expect(screen.getByRole('region', { name: 'Chọn tướng cho An Nhiên' })).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
  })
})
