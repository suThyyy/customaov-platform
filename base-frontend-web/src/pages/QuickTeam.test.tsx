import { act, fireEvent, render, screen, within, cleanup } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '../context/AppContext'
import QuickTeam from './QuickTeam'

afterEach(() => { cleanup(); sessionStorage.clear(); vi.restoreAllMocks() })
const name = (i: number) => screen.getByLabelText(`Tên người chơi ${i}`) as HTMLInputElement

function fillTen() {
  localStorage.setItem('quick.speed','0')
  render(<AppProviders><QuickTeam /></AppProviders>)
  localStorage.removeItem('quick.speed')
  fireEvent.click(screen.getByRole('radio', { name: 'Ngẫu nhiên' }))
  for (let i = 1; i <= 10; i++) fireEvent.change(name(i), { target: { value: `Bạn ${i}` } })
}

it('replays the same ten IDs and returns to the original inputs in instant mode', () => {
  fillTen()
  fireEvent.click(screen.getByRole('button', { name: 'Chia đội' }))
  const ids = () => Array.from(document.querySelectorAll<HTMLElement>('[data-target]'), el => el.dataset.target)
  const order = ids()
  expect(new Set(order).size).toBe(10)
  expect(screen.getAllByRole('list').map(team=>within(team).getAllByRole('listitem').length)).toEqual([5,5])
  fireEvent.click(screen.getByText('Phát lại'))
  expect(ids()).toEqual(order)
  expect(document.querySelector('canvas')).toBeNull()
  fireEvent.click(screen.getByText('Chỉnh danh sách'))
  for(let i=1;i<=10;i++) expect(name(i).value).toBe(`Bạn ${i}`)
})

it('disables splitting for duplicate or incomplete input', () => {
  render(<AppProviders><QuickTeam /></AppProviders>)
  fireEvent.change(name(1), { target: { value: 'An' } })
  fireEvent.change(name(2), { target: { value: ' an ' } })
  expect(screen.getAllByText('Trùng tên')).toHaveLength(2)
  expect((screen.getByRole('button',{name:'Chia đội'}) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText('Có tên trùng nhau')).toBeTruthy()
  fireEvent.change(name(2), { target: { value: 'Bình' } })
  expect((screen.getByRole('button',{name:'Chia đội'}) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(/Còn 2 người chưa chọn Tier/)).toBeTruthy()
})

it('pastes a multi-line list into the rows and reports names past ten', () => {
  render(<AppProviders><QuickTeam /></AppProviders>)
  const lines = Array.from({ length: 12 }, (_, i) => `${i + 1}. Người ${i + 1}`).join('\n')
  fireEvent.paste(name(1), { clipboardData: { getData: () => lines } })
  expect(name(10).value).toBe('Người 10')
  expect(screen.getByText(/Bỏ qua 2 người thừa: Người 11, Người 12\./)).toBeTruthy()
})

it('splits, swaps with undo, marks stale results and clears after confirmation', () => {
  fillTen()
  fireEvent.click(screen.getByRole('button', { name: 'Chia đội' }))
  const region = screen.getByRole('region', { name: 'Kết quả chia đội' })
  const blue = within(region).getByRole('list', { name: 'Đội Xanh' })
  const first = within(blue).getAllByRole('listitem')[0].textContent ?? ''
  fireEvent.click(within(blue).getAllByRole('button', { name: /^Đổi chỗ/ })[0])
  const dialog = screen.getByRole('dialog')
  fireEvent.click(within(dialog).getAllByRole('button').filter(b => b.textContent?.endsWith('Đổi chỗ'))[0])
  expect(screen.getByText('Chỉnh tay')).toBeTruthy()
  expect(within(blue).getAllByRole('listitem')[0].textContent).not.toBe(first)
  fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }))
  expect(within(blue).getAllByRole('listitem')[0].textContent).toBe(first)
  expect(screen.queryByText('Chỉnh tay')).toBeNull()

  fireEvent.click(screen.getByText('Chỉnh danh sách'))
  fireEvent.change(name(1), { target: { value: 'Tên mới' } })
  expect(screen.getByText('Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Chia sẻ đội hình' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Chia lại' }))
  fireEvent.click(screen.getByText('Chỉnh danh sách'))
  expect(screen.queryByText(/Danh sách đã thay đổi/)).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy' }))
  expect(name(1).value).toBe('Tên mới')
  fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa danh sách' }))
  expect(name(1).value).toBe('')
  expect(screen.queryByRole('region', { name: 'Kết quả chia đội' })).toBeNull()
  expect(screen.getByText('Nhập đủ 10 người')).toBeTruthy()
})

it('shares the lineup with the game room id and falls back to a selected preview when copy fails', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  fillTen()
  fireEvent.click(screen.getByRole('button', { name: 'Chia đội' }))
  fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ đội hình' }))
  fireEvent.change(screen.getByLabelText(/ID phòng trong game/), { target: { value: '482913' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sao chép' }))
  expect(await screen.findByText('Đã sao chép đội hình.')).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^Chia đội nhanh · Ngẫu nhiên\nID phòng trong game:482913\n\nĐội Xanh:/))
  writeText.mockRejectedValue(new Error('denied'))
  fireEvent.click(screen.getByRole('button', { name: 'Sao chép' }))
  expect(await screen.findByText(/Không thể tự sao chép/)).toBeTruthy()
})

const lineupIds = () => Array.from(document.querySelectorAll<HTMLElement>('[data-target]'), el => el.dataset.target)
const press = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }))
function reopen() {
  cleanup()
  render(<AppProviders><QuickTeam /></AppProviders>)
}

it('keeps the list, mode and both lineups after leaving the page', () => {
  fillTen()
  press('Chia đội')
  const first = lineupIds()
  press('Chia lại')
  const second = lineupIds()
  expect(second).not.toEqual(first)
  reopen()
  expect(lineupIds()).toEqual(second)
  press('Đội hình trước')
  expect(lineupIds()).toEqual(first)
  press('Chỉnh danh sách')
  for (let i = 1; i <= 10; i++) expect(name(i).value).toBe(`Bạn ${i}`)
  expect(screen.getByRole('radio', { name: 'Ngẫu nhiên' }).getAttribute('aria-checked')).toBe('true')
})

it('switches between the last two lineups after a mistaken split', () => {
  fillTen()
  press('Chia đội')
  expect(screen.queryByRole('button', { name: 'Đội hình trước' })).toBeNull()
  const first = lineupIds()
  press('Chia lại')
  const second = lineupIds()
  press('Đội hình trước')
  expect(lineupIds()).toEqual(first)
  press('Đội hình trước')
  expect(lineupIds()).toEqual(second)
})

it('can undo a swap after the message has disappeared', () => {
  vi.useFakeTimers()
  try {
    fillTen()
    press('Chia đội')
    const before = lineupIds()
    fireEvent.click(screen.getAllByRole('button', { name: /^Đổi chỗ/ })[0])
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button').filter(b => b.textContent?.endsWith('Đổi chỗ'))[0])
    act(() => { vi.advanceTimersByTime(7000) })
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull()
    press('Đội hình trước')
    expect(lineupIds()).toEqual(before)
    expect(screen.queryByText('Chỉnh tay')).toBeNull()
  } finally { vi.useRealTimers() }
})

it('goes back to the lineup from the list and warns when the list changed', () => {
  fillTen()
  press('Chia đội')
  const before = lineupIds()
  press('Chỉnh danh sách')
  press('Xem lại đội hình')
  expect(lineupIds()).toEqual(before)
  expect(screen.queryByText(/Danh sách đã thay đổi/)).toBeNull()
  press('Chỉnh danh sách')
  fireEvent.change(name(1), { target: { value: '' } })
  press('Xem lại đội hình')
  expect(screen.getByText(/Danh sách đã thay đổi/)).toBeTruthy()
  press('Chia lại')
  expect(screen.queryByRole('region', { name: 'Kết quả chia đội' })).toBeNull()
  expect(screen.getByText('Thiếu 1 người để đủ 10.')).toBeTruthy()
})

it('forgets everything once the list is cleared', () => {
  fillTen()
  press('Chia đội')
  press('Chỉnh danh sách')
  press('Xóa danh sách')
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa danh sách' }))
  reopen()
  expect(name(1).value).toBe('')
  expect(screen.queryByRole('button', { name: 'Xem lại đội hình' })).toBeNull()
})

it('does not cover the page with a message after pasting a full list', () => {
  render(<AppProviders><QuickTeam /></AppProviders>)
  const lines = Array.from({ length: 10 }, (_, i) => `Người ${i + 1}`).join('\n')
  fireEvent.paste(name(1), { clipboardData: { getData: () => lines } })
  expect(name(10).value).toBe('Người 10')
  expect(screen.queryByRole('button', { name: 'Đóng thông báo' })).toBeNull()
})
