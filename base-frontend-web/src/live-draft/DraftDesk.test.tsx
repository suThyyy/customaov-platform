import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

function Desk({ initial = [] }: { initial?: QuickPickRow[] }) {
  const [rows, setRows] = useState(initial)
  const session = useLiveDraft({ roomId: 'r', gameId: 'g1', players, rows, onRows: setRows, enabled: true })
  return <DraftDesk session={session} players={players} heroes={heroes} value={rows} onChange={setRows} resetKey="g1"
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

it('hoàn tác lượt cuối mở lại bảng lượt; sửa ở Quick Pick rồi thì không lùi được nữa', async () => {
  use('turns')
  render(<Desk />)
  click('Bắt đầu cấm chọn')
  pick(10)
  click('Hoàn tác lượt cuối')
  expect(screen.getByText('Đội Đỏ chọn')).toBeTruthy()
  pick(1, 10)
  await act(async () => { click(/^A1, Đội Xanh/) })
  pick(1, 20)
  expect(screen.queryByRole('button', { name: 'Hoàn tác lượt cuối' })).toBeNull()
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
