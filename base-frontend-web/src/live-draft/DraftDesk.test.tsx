import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { QuickPickPlayer, QuickPickRow } from '../components/domain/quick-pick'
import { DraftDesk } from './DraftDesk'
import { DEFAULT_CONFIG, type DraftMode } from './order'
import { writeDraftConfig } from './storage'
import { useLiveDraft } from './useLiveDraft'

const players: QuickPickPlayer[] = (['a', 'b'] as const).flatMap(side =>
  [1, 2, 3, 4, 5].map(slot => ({ id: side + slot, name: side.toUpperCase() + slot, side, slot })))
const heroes = Array.from({ length: 24 }, (_, i) => 'Tướng ' + String(i + 1).padStart(2, '0'))
const locks = vi.fn()

function Desk({ initial = [], fixedSides }: { initial?: QuickPickRow[]; fixedSides?: boolean }) {
  const [rows, setRows] = useState(initial)
  const session = useLiveDraft({ roomId: 'r', gameId: 'g1', players, rows, onRows: setRows, enabled: true })
  return <DraftDesk session={session} players={players} heroes={heroes} value={rows} onChange={setRows} resetKey="g1" fixedSides={fixedSides} showFirstPick
    onLockedChange={locks} actions={<button type="button">Hủy ván</button>} />
}
const use = (mode: DraftMode) => writeDraftConfig('r', { ...DEFAULT_CONFIG, mode })
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pick = (count: number, from = 1) => {
  for (let i = from; i < from + count; i++) {
    fireEvent.click(within(screen.getByRole('group', { name: 'Danh sách tướng' })).getByRole('button', { name: heroes[i - 1] }))
  }
}

beforeEach(() => { localStorage.clear(); locks.mockClear() })
afterEach(cleanup)

it('chế độ Nhanh chỉ có Quick Pick như trước', () => {
  render(<Desk />)
  expect(screen.getByRole('radio', { name: 'Nhanh' }).getAttribute('aria-checked')).toBe('true')
  expect(screen.queryByRole('button', { name: 'Bắt đầu cấm chọn' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Chốt đội hình' })).toBeTruthy()
})

it('cấm chọn xong thì mở Quick Pick và chờ host bấm chốt', () => {
  use('standard')
  render(<Desk />)
  click('Bắt đầu cấm chọn')
  expect(screen.queryByRole('button', { name: 'Chốt đội hình' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Hủy ván' })).toBeTruthy()
  pick(18)
  expect(locks).not.toHaveBeenCalledWith(true)
  expect(screen.getByText('10/10 đã xếp')).toBeTruthy()
  click('Chốt đội hình')
  expect(locks).toHaveBeenLastCalledWith(true)
})

const heroOf = (player: string) => screen.getByRole('button', { name: new RegExp(`^${player}, Đội`) }).getAttribute('aria-label')

it('chọn sai thì xóa đúng người đó, chọn lại, các lượt sau giữ nguyên; tải lại vẫn hoàn tác được', () => {
  use('turns')
  const { unmount } = render(<Desk />)
  click('Bắt đầu cấm chọn')
  pick(5)
  click('Xóa tướng của B1')
  expect(screen.getByRole('status').textContent).toBe('Đội Đỏ chọn')
  pick(1, 20)
  expect(heroOf('B1')).toContain('Tướng 20')
  expect(heroOf('A3')).toContain('Tướng 05')
  click('Xóa tướng của A1')
  unmount()
  render(<Desk />)
  click('Hoàn tác')
  expect(heroOf('A1')).toContain('Tướng 01')
})

it('đi hết lượt vẫn sửa được ô cấm, không mất phần đã sửa ở Quick Pick', () => {
  use('standard')
  render(<Desk />)
  expect(screen.queryByText('Đã đi hết lượt cấm chọn')).toBeNull()
  click('Bắt đầu cấm chọn')
  pick(18)
  expect(screen.queryByRole('button', { name: 'Bắt đầu cấm chọn' })).toBeNull()
  click('Xóa tướng của A1')
  pick(1, 20)
  click('Cấm lại ô 1 của Đội Xanh, đang là Tướng 01')
  expect(screen.getByRole('status').textContent).toBe('Đội Xanh cấm')
  pick(1, 22)
  expect(heroOf('A1')).toContain('Tướng 20')
  expect(screen.getByRole('button', { name: /Đội Xanh, đang là Tướng 22/ })).toBeTruthy()
  click('Quay lại lượt cuối')
  expect(screen.getByRole('status').textContent).toMatch(/cấm|chọn/)
})

it('đổi tướng giữa đồng đội khi đã xong và cả khi đã chốt, đội hình vẫn chốt', () => {
  use('turns')
  render(<Desk />)
  click('Bắt đầu cấm chọn')
  pick(10)
  const before = [heroOf('B1'), heroOf('B2')].map(label => label!.split(', ').at(-1))
  click('Đổi tướng của B1')
  click(/^A1, Đội Xanh/)
  expect(heroOf('B1')).toContain(before[0]!)
  click('Đổi tướng của B1')
  click(`Đưa ${before[0]} cho B2`)
  expect(heroOf('B1')).toContain(before[1]!)
  click('Chốt đội hình')
  expect(screen.queryByRole('button', { name: 'Quay lại lượt cuối' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Xóa tướng của B1' })).toBeNull()
  click('Đổi tướng của B1')
  click(`Đưa ${before[1]} cho B2`)
  expect(heroOf('B1')).toContain(before[0]!)
  const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
  const [b1, b2] = ['B1', 'B2'].map(name => screen.getByRole('button', { name: new RegExp(`^${name}, `) }))
  fireEvent.dragStart(b1, { dataTransfer })
  fireEvent.dragOver(b2, { dataTransfer })
  fireEvent.drop(b2, { dataTransfer })
  expect(heroOf('B1')).toContain(before[1]!)
  expect(locks).toHaveBeenLastCalledWith(true)
})

it('làm lại cấm chọn thì mở lại phần chọn chế độ và hỏi trước khi xóa', () => {
  use('turns')
  render(<Desk />)
  click('Bắt đầu cấm chọn')
  pick(10)
  click('Làm lại cấm chọn')
  click('Bắt đầu cấm chọn')
  click('Xóa và bắt đầu')
  expect(screen.getByRole('status').textContent).toBe('Đội Xanh chọn')
  expect(heroOf('A1')).toContain('chưa chọn')
})

it('tướng đã bị cấm vẫn bị khóa khi sửa ở Quick Pick', () => {
  use('standard')
  render(<Desk />)
  click('Bắt đầu cấm chọn')
  pick(18)
  const banned = screen.getByRole('button', { name: heroes[0] + ', Đã bị cấm' }) as HTMLButtonElement
  expect(banned.disabled).toBe(true)
  expect(screen.getByText('Hai đội không được chọn trùng tướng.')).toBeTruthy()
})

it('tải lại trang sau khi đã đủ đội hình thì coi như đã chốt, như trước', () => {
  const lanes = ['top', 'jungle', 'mid', 'adc', 'support'] as const
  render(<Desk initial={players.map((p, i) => ({ member_id: p.id, hero: heroes[i], lane: lanes[p.slot - 1] }))} />)
  expect(locks).toHaveBeenLastCalledWith(true)
  expect(screen.getByRole('button', { name: 'Sửa đội hình' })).toBeTruthy()
})

it('chọn nhầm đội đi trước thì sửa được khi chưa đi lượt nào, kể cả sau Làm lại từ đầu', () => {
  use('turns')
  const { container } = render(<Desk />)
  const turnText = () => container.querySelector('.ld-turn-text')?.textContent
  click('Đội Đỏ')
  click('Bắt đầu cấm chọn')
  expect(turnText()).toContain('Đội Đỏ chọn')
  click('Đội Xanh')
  expect(turnText()).toContain('Đội Xanh chọn')
  click('Đội Đỏ')
  pick(1)
  expect(turnText()).toContain('Đội Xanh chọn 2 tướng')
  expect(screen.queryByRole('group', { name: 'Đội đi trước' })).toBeNull()
  click('Làm lại từ đầu')
  click('Xác nhận làm lại')
  expect(screen.getByRole('group', { name: 'Đội đi trước' })).toBeTruthy()
  pick(10)
  const first = container.querySelector('.qp-first-pick')
  expect(first?.closest('.qp-team')?.getAttribute('aria-label')).toBe('Đội Đỏ')
})

it('phòng đã có nút Đổi bên thì không hỏi đội đi trước nữa', () => {
  use('turns')
  render(<Desk fixedSides />)
  expect(screen.queryByRole('group', { name: 'Đội đi trước' })).toBeNull()
})
