import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { GameLane } from '../api/supabase/series'
import { HEROES } from '../game-data'
import { StageDock } from './control'
import type { Feed, Frame, Player } from './model'
import { Stage } from './Presentation'

const LANES: GameLane[] = ['top', 'jungle', 'mid', 'adc', 'support']
const players: Player[] = (['a', 'b'] as const).flatMap((side, team) => LANES.map((lane, i) => ({
  name: `${side}${i}`, side, lane, hero: HEROES[team * 5 + i].name,
})))
const current: Frame = { a: { name: 'Đội Xanh' }, b: { name: 'Đội Đỏ' }, number: 1, format: 'BO3', score: '0 – 0', players }
const playing: Feed = { revision: 1, game: 'g1', current, results: new Map(), artSeed: 'room', artTurn: 1 }
const finished: Feed = { ...playing, revision: 2, results: new Map([['g1', { ...current, winner: 'a', title: 'CHIẾN THẮNG' }]]) }

let root: HTMLElement
let dock: HTMLElement
const ui = (feed: Feed, locked: boolean) =>
  <StageDock value={dock}><Stage root={root} feed={feed} draft={null} locked={locked} /></StageDock>
const press = (name: string) => fireEvent.click(within(dock).getByRole('button', { name }))
const choose = (name: string) => fireEvent.click(within(dock).getByRole('radio', { name }))
const scene = () => root.querySelector('main')?.dataset.scene
const phase = () => root.querySelector('.dl-scene') ? 'pair' : root.querySelector('.lb-scene') ? 'team' : undefined
const onBreak = () => root.querySelector('.bk-stage') !== null
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const startBreak = () => { press('Tạm nghỉ'); press('Chiếu màn nghỉ') }

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  root = document.createElement('div')
  dock = document.body.appendChild(document.createElement('div'))
})
afterEach(() => {
  cleanup()
  dock.remove()
  vi.useRealTimers()
})

describe('Điều khiển trình chiếu từ trang phòng', () => {
  it('phát âm thanh theo cặp, không phát bù khi bật tiếng hoặc giữ hình, nhớ lựa chọn tắt âm', () => {
    const start = vi.fn()
    const disconnect = vi.fn()
    const close = vi.fn(async () => {})
    const param = { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() }
    class Audio {
      currentTime = 0
      close = close
      async resume() {}
      createGain() { return { context: this, gain: param, connect: vi.fn(), disconnect } }
      createOscillator() { return { frequency: param, connect: (node: unknown) => node, start, stop: vi.fn() } }
    }
    vi.stubGlobal('AudioContext', Audio)
    try {
      const view = render(ui(playing, true))
      wait(5_100)
      expect(phase()).toBe('pair')
      start.mockClear()
      wait(3_000)
      expect(start).toHaveBeenCalledTimes(2)
      wait(100)
      disconnect.mockClear()
      press('Tắt âm')
      // Hạ dần về 0 rồi mới ngắt, ngắt ngay sẽ có tiếng lách tách.
      expect(param.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, .02)
      expect(disconnect).not.toHaveBeenCalled()
      wait(50)
      expect(disconnect).toHaveBeenCalledOnce()
      wait(3_000)
      press('Bật âm')
      expect(start).toHaveBeenCalledTimes(2)
      wait(3_000)
      expect(start).toHaveBeenCalledTimes(4)
      press('Bỏ qua giới thiệu')
      wait(60_000)
      expect(start).toHaveBeenCalledTimes(4)
      press('Tắt âm')
      view.unmount()
      expect(close).toHaveBeenCalledOnce()

      render(ui(playing, true))
      wait(9_000)
      expect(within(dock).getByRole('button', { name: 'Bật âm' })).toBeTruthy()
      expect(start).toHaveBeenCalledTimes(4)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('trình duyệt chặn bộ nhớ thì vẫn tắt bật âm được', () => {
    const blocked = () => { throw new Error('blocked') }
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    try {
      render(ui(playing, false))
      press('Tắt âm')
      press('Bật âm')
      expect(within(dock).getByRole('button', { name: 'Tắt âm' })).toBeTruthy()
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })

  it('chưa có ván mới thì khóa Mở trận trên bảng điều khiển, Chờ và Kết quả vẫn bấm được', () => {
    const view = render(ui(finished, true))
    const button = (name: string) => within(dock).getByRole<HTMLButtonElement>('button', { name })
    expect(button('Mở trận').disabled).toBe(false)
    view.rerender(ui({ ...finished, revision: 3, game: undefined, current: { ...current, number: 2, players: [] } }, false))
    expect(button('Mở trận').disabled).toBe(true)
    press('Chờ')
    expect(scene()).toBe('1')
    press('Kết quả')
    expect(scene()).toBe('3')
  })

  it('chuyển cảnh và bỏ qua giới thiệu mà không cần sang cửa sổ trình chiếu', () => {
    render(ui(playing, false))
    press('Mở trận')
    expect(scene()).toBe('2')
    expect(root.querySelector('.op-scene')).not.toBeNull()
    press('Bỏ qua giới thiệu')
    expect(phase()).toBe('team')
    expect(within(dock).queryByRole('button', { name: 'Bỏ qua giới thiệu' })).toBeNull()
    press('Mở trận')
    expect(phase()).toBe('team')
    press('Tắt âm')
    press('Bật âm')
    expect(scene()).toBe('2')
  })

  it('mức Nhanh lướt đủ năm lane trong khoảng 5 giây, mức Tắt vào thẳng bảng đội hình và được nhớ lại', () => {
    const view = render(ui(playing, false))
    choose('Nhanh')
    view.rerender(ui(playing, true))
    expect(phase()).toBe('pair')
    wait(4_500)
    expect(phase()).toBe('pair')
    wait(1_000)
    expect(phase()).toBe('team')

    press('Phát lại')
    expect(phase()).toBe('pair')
    choose('Tắt')
    expect(phase()).toBe('team')
    expect(root.querySelector('.lb-scene')!.getAttribute('data-still')).toBe('true')
    choose('Đầy đủ')
    expect(phase()).toBe('team')
    choose('Tắt')
    cleanup()

    render(ui(playing, true))
    expect(scene()).toBe('2')
    expect(phase()).toBe('team')
  })

  it('nghỉ giữa đoạn giới thiệu thì chạy tiếp đúng chỗ đã dừng', () => {
    render(ui(playing, true))
    wait(3_000)
    startBreak()
    expect(onBreak()).toBe(true)
    wait(60_000)
    press('Tiếp tục')
    expect(onBreak()).toBe(false)
    expect(root.querySelector('.op-scene')).not.toBeNull()
    expect(phase()).toBeUndefined()
    wait(2_200)
    expect(phase()).toBe('pair')
  })

  it('có kết quả trong lúc nghỉ thì giữ màn nghỉ, bấm Tiếp tục mới vào cảnh kết quả', () => {
    const view = render(ui(playing, true))
    startBreak()
    view.rerender(ui(finished, true))
    expect(onBreak()).toBe(true)
    press('Tiếp tục')
    expect(onBreak()).toBe(false)
    expect(scene()).toBe('3')
  })

  it('đang nghỉ mà chọn cảnh thì thoát nghỉ sang cảnh đó; bấm nhầm vào màn hình thì không mất màn nghỉ', () => {
    render(ui(playing, true))
    startBreak()
    wait(400)
    fireEvent.click(root.querySelector('main')!)
    expect(onBreak()).toBe(true)
    press('Mở trận')
    expect(onBreak()).toBe(false)
    expect(scene()).toBe('2')
  })

  it('phím P trong cửa sổ trình chiếu bật và tắt màn nghỉ', () => {
    render(ui(playing, false))
    wait(400)
    fireEvent.keyDown(window, { key: 'p' })
    expect(onBreak()).toBe(true)
    wait(400)
    fireEvent.keyDown(window, { key: 'p' })
    expect(onBreak()).toBe(false)
    expect(screen.getByRole('button', { name: 'Tạm nghỉ' })).toBeTruthy()
  })
})
