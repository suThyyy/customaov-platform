import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DEFAULT_LINES, type BreakState } from './control'
import type { Frame } from './model'
import { BreakStage } from './BreakStage'

const NOW = 1_800_000_000_000
const frame: Frame = {
  a: { name: 'Thiên Long' }, b: { name: 'Hỏa Phượng' },
  number: 3, format: 'BO5', score: '1 – 1', players: [],
}
const show = (state: Partial<BreakState>, reduced = false) => {
  const element = (patch: Partial<BreakState>) =>
    <BreakStage state={{ kind: 'fun', endsAt: null, lines: [], ...patch }} frame={frame} win={window} reduced={reduced} />
  const view = render(element(state))
  return { ...view, update: (patch: Partial<BreakState>) => view.rerender(element(patch)) }
}
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('BreakStage', () => {
  it('màn vui nhộn dùng câu có sẵn và đổi câu mỗi 6 giây', () => {
    const { container } = show({})
    expect(container.querySelector('.bk-stage')?.getAttribute('data-kind')).toBe('fun')
    expect(screen.getByText('TẠM NGHỈ')).toBeTruthy()
    expect(screen.getByText(DEFAULT_LINES[0])).toBeTruthy()
    wait(5_900)
    expect(screen.getByText(DEFAULT_LINES[0])).toBeTruthy()
    wait(100)
    expect(screen.getByText(DEFAULT_LINES[1])).toBeTruthy()
    expect(container.querySelectorAll('.bk-line')).toHaveLength(1)
  })

  it('câu của host thay câu có sẵn và quay vòng', () => {
    show({ lines: ['Câu một', 'Câu hai'] })
    expect(screen.getByText('Câu một')).toBeTruthy()
    wait(6_000)
    expect(screen.getByText('Câu hai')).toBeTruthy()
    wait(6_000)
    expect(screen.getByText('Câu một')).toBeTruthy()
  })

  it('video nền tắt tiếng, đổi sau 20 giây, lỗi thì còn ảnh', () => {
    const { container } = show({})
    const video = container.querySelector('video')!
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.autoplay).toBe(true)
    expect(video.getAttribute('poster')).toBe(container.querySelector('.bk-art img')?.getAttribute('src'))
    const first = video.getAttribute('src')
    wait(20_000)
    const second = container.querySelector('video')!
    expect(second.getAttribute('src')).not.toBe(first)
    fireEvent.error(second)
    expect(container.querySelector('video')).toBeNull()
    expect(container.querySelector('.bk-art img')).toBeTruthy()
  })

  it('giảm chuyển động thì không có video, câu vẫn đổi', () => {
    const { container } = show({}, true)
    expect(container.querySelector('video')).toBeNull()
    expect(container.querySelector('.bk-art img')).toBeTruthy()
    expect(container.querySelector('.bk-stage')?.getAttribute('data-reduced')).toBe('true')
    wait(6_000)
    expect(screen.getByText(DEFAULT_LINES[1])).toBeTruthy()
  })

  it('nghỉ giữa ván đếm về 0 rồi giữ SẮP TRỞ LẠI, thêm giờ thì đếm lại', () => {
    const { container, update } = show({ kind: 'rest', endsAt: NOW + 65_000 })
    expect(screen.getByText('NGHỈ GIỮA VÁN')).toBeTruthy()
    expect(screen.getByText('Thiên Long')).toBeTruthy()
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
    expect(screen.getByText('1 – 1')).toBeTruthy()
    expect(screen.getByText('BO5 · Ván 3')).toBeTruthy()
    expect(container.querySelector('video')).toBeNull()
    expect(screen.getByRole('timer').textContent).toBe('01:05')
    wait(5_000)
    expect(screen.getByRole('timer').textContent).toBe('01:00')
    wait(60_000)
    expect(screen.queryByRole('timer')).toBeNull()
    expect(screen.getByText('SẮP TRỞ LẠI')).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)
    wait(30_000)
    expect(screen.getByText('SẮP TRỞ LẠI')).toBeTruthy()
    update({ kind: 'rest', endsAt: Date.now() + 60_000 })
    expect(screen.getByRole('timer').textContent).toBe('01:00')
    wait(1_000)
    expect(screen.getByRole('timer').textContent).toBe('00:59')
  })

  it('nghỉ giữa ván không hẹn giờ thì không có đồng hồ', () => {
    show({ kind: 'rest' })
    expect(screen.queryByRole('timer')).toBeNull()
    expect(screen.getByText('SẮP TRỞ LẠI')).toBeTruthy()
  })

  it('tạm dừng có hai đội, tỉ số và chỉ đếm khi có hẹn giờ', () => {
    const { container, update } = show({ kind: 'issue' })
    expect(screen.getByText('TẠM DỪNG')).toBeTruthy()
    expect(screen.getByText('Trận đấu sẽ tiếp tục ngay.')).toBeTruthy()
    expect(screen.getByText('Thiên Long')).toBeTruthy()
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
    expect(screen.getByText('1 – 1')).toBeTruthy()
    expect(container.querySelector('video')).toBeNull()
    expect(screen.queryByRole('timer')).toBeNull()
    update({ kind: 'issue', endsAt: NOW + 60_000 })
    expect(screen.getByRole('timer').textContent).toBe('01:00')
  })

  it.each(['fun', 'rest'] as const)('hẹn giờ của màn %s chạy trên win và được dọn khi gỡ', (kind) => {
    const ids: number[] = []
    let next = 1
    const setInterval = vi.fn(() => { ids.push(next); return next++ })
    const clearInterval = vi.fn()
    const win = { setInterval, clearInterval } as unknown as Window
    const { unmount } = render(
      <BreakStage state={{ kind, endsAt: NOW + 60_000, lines: [] }} frame={frame} win={win} reduced={false} />,
    )
    expect(setInterval).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    unmount()
    for (const id of ids) expect(clearInterval).toHaveBeenCalledWith(id)
  })
})
