import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MAX_LINES, MAX_LINE_LENGTH, readBreakLines, writeBreakLines, type StageRemoteProps } from './control'
import { StageRemote } from './StageRemote'

const NOW = 1_800_000_000_000
const onKey = vi.fn()
const onIntroMode = vi.fn()
const onPause = vi.fn()

function props(status: Partial<StageRemoteProps['status']> = {}, rest: Partial<StageRemoteProps> = {}): StageRemoteProps {
  return {
    status: { scene: 2, auto: true, autoCapable: true, introRunning: false, hasDraft: true, canLineup: true, canResult: true, ...status },
    introMode: 'full', pause: null, onKey, onIntroMode, onPause, ...rest,
  }
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const radio = (name: string) => screen.getByRole('radio', { name })

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('gửi đúng phím cho từng cảnh, phát lại và tự chuyển cảnh', () => {
  render(<StageRemote {...props()} />)
  for (const name of ['Chờ', 'Cấm chọn', 'Mở trận', 'Kết quả', 'Phát lại']) click(name)
  fireEvent.click(screen.getByRole('switch', { name: 'Tự chuyển cảnh', checked: true }))
  expect(onKey.mock.calls.flat()).toEqual(['1', 'b', '2', '3', 'r', 'a'])
  expect(onPause).not.toHaveBeenCalled()
  expect(screen.getAllByRole('button', { pressed: true }).map(el => el.textContent)).toEqual(['Mở trận'])
})

it('ẩn hoặc khóa phần chưa dùng được', () => {
  render(<StageRemote {...props({ scene: 1, hasDraft: false, canLineup: false, canResult: false, autoCapable: false })} />)
  expect(screen.queryByRole('button', { name: 'Cấm chọn' })).toBeNull()
  expect(screen.queryByRole('switch')).toBeNull()
  expect(button('Chờ').disabled).toBe(false)
  expect(button('Mở trận').disabled).toBe(true)
  expect(button('Kết quả').disabled).toBe(true)
  expect(button('Kết quả').title).toBe('Cần kết quả đã xác nhận')
})

it('chỉ cho bỏ qua khi đang giới thiệu và không tạm nghỉ', () => {
  const { rerender } = render(<StageRemote {...props()} />)
  expect(screen.queryByRole('button', { name: 'Bỏ qua giới thiệu' })).toBeNull()
  rerender(<StageRemote {...props({ introRunning: true })} />)
  click('Bỏ qua giới thiệu')
  expect(onKey).toHaveBeenCalledExactlyOnceWith('skip')
  rerender(<StageRemote {...props({ introRunning: true }, { pause: { kind: 'issue', endsAt: null, lines: [] } })} />)
  expect(screen.queryByRole('button', { name: 'Bỏ qua giới thiệu' })).toBeNull()
})

it('chọn kiểu giới thiệu bằng chuột và phím mũi tên', () => {
  render(<StageRemote {...props()} />)
  expect(radio('Đầy đủ').title).toBe('Tối đa 23 giây')
  expect(radio('Đầy đủ').tabIndex).toBe(0)
  expect(radio('Tắt').tabIndex).toBe(-1)
  fireEvent.click(radio('Tắt'))
  expect(onIntroMode).toHaveBeenLastCalledWith('off')
  fireEvent.keyDown(radio('Đầy đủ'), { key: 'ArrowRight' })
  expect(onIntroMode).toHaveBeenLastCalledWith('fast')
  expect(document.activeElement).toBe(radio('Nhanh'))
  fireEvent.keyDown(radio('Đầy đủ'), { key: 'ArrowLeft' })
  expect(onIntroMode).toHaveBeenLastCalledWith('off')
  fireEvent.keyDown(radio('Tắt'), { key: 'Home' })
  expect(onIntroMode).toHaveBeenLastCalledWith('full')
})

it('màn Vui nhộn điền sẵn câu đã lưu, dọn và lưu câu mới', () => {
  writeBreakLines(['Câu cũ'])
  render(<StageRemote {...props()} />)
  expect(button('Tạm nghỉ').getAttribute('aria-expanded')).toBe('false')
  click('Tạm nghỉ')
  expect(button('Tạm nghỉ').getAttribute('aria-expanded')).toBe('true')
  const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Câu của bạn, mỗi dòng một câu' })
  expect(box.value).toBe('Câu cũ')
  fireEvent.change(box, { target: { value: '  Một   câu \n\nHai' } })
  click('Chiếu màn nghỉ')
  expect(onPause).toHaveBeenCalledExactlyOnceWith({ kind: 'fun', endsAt: null, lines: ['Một câu', 'Hai'] })
  expect(readBreakLines()).toEqual(['Một câu', 'Hai'])
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(document.activeElement).toBe(button('Tạm nghỉ'))
})

it('báo trước và cắt câu vượt giới hạn, để trống thì gửi danh sách rỗng', () => {
  render(<StageRemote {...props()} />)
  click('Tạm nghỉ')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: Array(MAX_LINES + 2).fill('a'.repeat(MAX_LINE_LENGTH + 5)).join('\n') } })
  expect(screen.getByText(/Chỉ chiếu 12 câu đầu.*dài hơn 80 ký tự/)).toBeTruthy()
  click('Chiếu màn nghỉ')
  const { lines } = onPause.mock.lastCall![0]
  expect(lines).toHaveLength(MAX_LINES)
  expect(lines[0]).toHaveLength(MAX_LINE_LENGTH)
  click('Tạm nghỉ')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: ' \n ' } })
  click('Chiếu màn nghỉ')
  expect(onPause).toHaveBeenLastCalledWith({ kind: 'fun', endsAt: null, lines: [] })
})

it('nghỉ giữa ván mặc định 3 phút, đổi được số phút; sự cố không đếm giờ', () => {
  render(<StageRemote {...props()} />)
  click('Tạm nghỉ')
  fireEvent.click(radio('Nghỉ giữa ván'))
  expect(radio('3 phút').getAttribute('aria-checked')).toBe('true')
  click('Chiếu màn nghỉ')
  expect(onPause).toHaveBeenLastCalledWith({ kind: 'rest', endsAt: NOW + 180_000, lines: [] })
  click('Tạm nghỉ')
  fireEvent.click(radio('10 phút'))
  click('Chiếu màn nghỉ')
  expect(onPause).toHaveBeenLastCalledWith({ kind: 'rest', endsAt: NOW + 600_000, lines: [] })
  click('Tạm nghỉ')
  fireEvent.click(radio('Sự cố'))
  click('Chiếu màn nghỉ')
  expect(onPause).toHaveBeenLastCalledWith({ kind: 'issue', endsAt: null, lines: [] })
})

it('đóng bảng chọn bằng nút Đóng hoặc Escape mà không chiếu gì', () => {
  render(<StageRemote {...props()} />)
  click('Tạm nghỉ')
  click('Đóng')
  expect(screen.queryByRole('textbox')).toBeNull()
  click('Tạm nghỉ')
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(onPause).not.toHaveBeenCalled()
})

it('đang nghỉ: báo rõ, tiếp tục được, bấm cảnh thì hết nghỉ rồi mới chuyển', () => {
  const calls: unknown[] = []
  onPause.mockImplementation(next => calls.push(next))
  onKey.mockImplementation(key => calls.push(key))
  render(<StageRemote {...props({}, { pause: { kind: 'fun', endsAt: null, lines: [] } })} />)
  expect(screen.getByRole('status').textContent).toBe('Đang tạm nghỉ · Vui nhộn')
  expect(screen.queryAllByRole('button', { pressed: true })).toEqual([])
  expect(screen.queryByRole('button', { name: '+1 phút' })).toBeNull()
  click('Tiếp tục')
  click('Kết quả')
  expect(calls).toEqual([null, null, '3'])
})

it('+1 phút cộng vào giờ còn lại, hết giờ thì tính từ bây giờ', () => {
  const rest = { kind: 'rest' as const, lines: [] }
  const { rerender } = render(<StageRemote {...props({}, { pause: { ...rest, endsAt: NOW + 30_000 } })} />)
  click('+1 phút')
  expect(onPause).toHaveBeenLastCalledWith({ ...rest, endsAt: NOW + 90_000 })
  rerender(<StageRemote {...props({}, { pause: { ...rest, endsAt: NOW - 30_000 } })} />)
  click('+1 phút')
  expect(onPause).toHaveBeenLastCalledWith({ ...rest, endsAt: NOW + 60_000 })
})
