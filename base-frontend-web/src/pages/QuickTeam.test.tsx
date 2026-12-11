import { fireEvent, render, screen, within, cleanup } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '../context/AppContext'
import QuickTeam from './QuickTeam'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const name = (i: number) => screen.getByLabelText(`Tên người chơi ${i}`) as HTMLInputElement

function fillTen() {
  render(<AppProviders><QuickTeam /></AppProviders>)
  fireEvent.click(screen.getByRole('radio', { name: 'Ngẫu nhiên' }))
  for (let i = 1; i <= 10; i++) fireEvent.change(name(i), { target: { value: `Bạn ${i}` } })
}

it('validates on click instead of disabling the split button', async () => {
  render(<AppProviders><QuickTeam /></AppProviders>)
  fireEvent.change(name(1), { target: { value: 'An' } })
  fireEvent.change(name(2), { target: { value: ' an ' } })
  expect(screen.getAllByText('Trùng tên')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Chia đội' }))
  expect(await screen.findByText('Có tên trùng nhau. Hãy sửa lại trước khi chia đội.')).toBeTruthy()
  fireEvent.change(name(2), { target: { value: 'Bình' } })
  fireEvent.click(screen.getByRole('button', { name: 'Chia đội' }))
  expect(await screen.findByText('Thiếu 8 người để đủ 10.')).toBeTruthy()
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

  fireEvent.change(name(1), { target: { value: 'Tên mới' } })
  expect(screen.getByText('Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.')).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Chia sẻ đội hình' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(within(region).getByRole('button', { name: 'Chia lại' }))
  expect(screen.queryByText(/Danh sách đã thay đổi/)).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy' }))
  expect(name(1).value).toBe('Tên mới')
  fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa danh sách' }))
  expect(name(1).value).toBe('')
  expect(screen.queryByRole('region', { name: 'Kết quả chia đội' })?.textContent).toContain('Nhập đủ 10 người')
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
