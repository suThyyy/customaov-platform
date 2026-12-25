import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { DraftView } from '../live-draft/state'
import type { Frame } from './model'
import { DraftStage } from './DraftStage'

const baseFrame: Frame = {
  a: { name: 'Thiên Long' },
  b: { name: 'Hỏa Phượng' },
  number: 3,
  format: 'BO5',
  wins: { a: 1, b: 1 },
  players: [],
}

function makePlayers(prefix: string, heroes: (string | null)[] = [], activeCount = 0) {
  let open = activeCount
  return Array.from({ length: 5 }, (_, i) => {
    const hero = heroes[i] ?? null
    const active = !hero && open > 0
    if (active) open--
    return { name: `${prefix} ${i + 1}`, hero, lane: hero ? ('mid' as const) : null, active }
  })
}

function makeView(patch: Partial<DraftView> = {}): DraftView {
  return {
    turn: { kind: 'ban', tone: 'blue', count: 1, phase: 1 },
    bans: {
      blue: ['Yena', undefined, undefined, undefined],
      red: [null, undefined, undefined, undefined],
    },
    players: {
      blue: makePlayers('Xanh'),
      red: makePlayers('Đỏ'),
    },
    last: null,
    seconds: 30,
    turnStartedAt: 10_000,
    used: [],
    ...patch,
  }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('DraftStage', () => {
  it('hiển thị đủ ba trạng thái ô cấm, ô trống kế tiếp sáng đúng đội và ẩn hàng khi không có lượt cấm', () => {
    const view = makeView({
      turn: { kind: 'ban', tone: 'blue', count: 1, phase: 1 },
      bans: {
        blue: ['Yena', undefined, undefined, undefined],
        red: [null, 'Zip', undefined, undefined],
      },
      last: { kind: 'ban', tone: 'red', hero: 'Zip' },
    })

    const { container, rerender } = render(
      <DraftStage frame={baseFrame} view={view} win={window} reduced={false} />,
    )

    const blueBans = container.querySelectorAll('.ds-col[data-tone="blue"] .ds-ban')
    const redBans = container.querySelectorAll('.ds-col[data-tone="red"] .ds-ban')
    expect(blueBans).toHaveLength(4)
    expect(redBans).toHaveLength(4)

    expect(blueBans[0].getAttribute('data-ban-state')).toBe('hero')
    expect(blueBans[1].getAttribute('data-ban-state')).toBe('empty')
    expect(blueBans[1].getAttribute('data-active')).toBe('true')
    expect(blueBans[2].getAttribute('data-active')).toBeNull()

    expect(redBans[0].getAttribute('data-ban-state')).toBe('skip')
    expect(redBans[1].getAttribute('data-ban-state')).toBe('hero')
    expect(redBans[2].getAttribute('data-ban-state')).toBe('empty')
    expect(redBans[2].getAttribute('data-active')).toBeNull()
    expect(screen.getByText('CẤM')).toBeTruthy()
    expect(screen.getByText('Zip')).toBeTruthy()

    rerender(
      <DraftStage
        frame={baseFrame}
        view={makeView({ bans: { blue: [], red: [] }, turn: { kind: 'pick', tone: 'blue', count: 1, phase: 1 } })}
        win={window}
        reduced={false}
      />,
    )
    expect(container.querySelector('.ds-bans')).toBeNull()
  })

  it('đánh dấu đúng số lượng ô active khi đỏ chọn 2 tướng', () => {
    const view = makeView({
      turn: { kind: 'pick', tone: 'red', count: 2, phase: 1 },
      players: {
        blue: makePlayers('Xanh', ['Lauriel']),
        red: makePlayers('Đỏ', [], 2),
      },
      last: { kind: 'pick', tone: 'blue', hero: 'Lauriel' },
    })

    const { container } = render(
      <DraftStage frame={baseFrame} view={view} win={window} reduced={false} />,
    )

    expect(container.querySelectorAll('.ds-col[data-tone="blue"] .ds-slot[data-active="true"]')).toHaveLength(0)
    expect(container.querySelectorAll('.ds-col[data-tone="red"] .ds-slot[data-active="true"]')).toHaveLength(2)
    expect(screen.getByText('Hỏa Phượng chọn 2 tướng')).toBeTruthy()
  })

  it('đếm ngược bằng win.setInterval, đổi trạng thái dưới 10 giây và dừng ở 0', () => {
    vi.useFakeTimers()
    vi.setSystemTime(10_000)

    const hostSpy = vi.spyOn(window, 'setInterval')
    const timers = new Map<number, () => void>()
    let nextId = 1
    const fakeWin = {
      setInterval: vi.fn((cb: () => void) => {
        const id = nextId++
        timers.set(id, cb)
        return id
      }),
      clearInterval: vi.fn((id: number) => {
        timers.delete(id)
      }),
    } as unknown as Window

    const view = makeView({ seconds: 12, turnStartedAt: 10_000 })
    const { container } = render(
      <DraftStage frame={baseFrame} view={view} win={fakeWin} reduced={false} />,
    )

    expect(fakeWin.setInterval).toHaveBeenCalledTimes(1)
    expect(hostSpy).not.toHaveBeenCalled()

    const clock = () => container.querySelector('.ds-clock')!
    expect(clock().textContent).toBe('12')
    expect(clock().getAttribute('data-urgent')).toBeNull()

    const tickAll = () => {
      for (const cb of [...timers.values()]) cb()
    }

    act(() => {
      vi.setSystemTime(14_000)
      tickAll()
    })
    expect(clock().textContent).toBe('8')
    expect(clock().getAttribute('data-urgent')).toBe('true')

    act(() => {
      vi.setSystemTime(25_000)
      tickAll()
    })
    expect(clock().textContent).toBe('0')
    expect(fakeWin.clearInterval).toHaveBeenCalled()
    expect(timers.size).toBe(0)
  })

  it('hết lượt thì hiển thị ĐÃ CHỌN XONG và ẩn đồng hồ', () => {
    const view = makeView({
      turn: null,
      seconds: 30,
      players: {
        blue: makePlayers('Xanh', ['Veres', 'Nakroth', 'Lauriel', 'Violet', 'Thane']),
        red: makePlayers('Đỏ', ['Yena', 'Volkath', 'Tulen', 'Laville', 'Grakk']),
      },
      last: { kind: 'pick', tone: 'red', hero: 'Grakk' },
    })

    const { container } = render(
      <DraftStage frame={baseFrame} view={view} win={window} reduced={false} />,
    )

    expect(screen.getByText('ĐÃ CHỌN XONG')).toBeTruthy()
    expect(container.querySelector('.ds-clock')).toBeNull()
  })

  it('ảnh lỗi tải vẫn giữ lại tên tướng ở ô chọn, ô cấm và vùng giữa', () => {
    const view = makeView({
      turn: { kind: 'pick', tone: 'red', count: 1, phase: 1 },
      bans: {
        blue: ['Yena', undefined],
        red: [undefined, undefined],
      },
      players: {
        blue: makePlayers('Xanh', ['Lauriel']),
        red: makePlayers('Đỏ', [], 1),
      },
      last: { kind: 'pick', tone: 'blue', hero: 'Lauriel' },
    })

    const { container } = render(
      <DraftStage frame={baseFrame} view={view} win={window} reduced={false} />,
    )

    for (let step = 0; step < 5; step++) {
      const imgs = container.querySelectorAll('img')
      if (imgs.length === 0) break
      imgs.forEach((img) => fireEvent.error(img))
    }

    expect(container.querySelectorAll('img')).toHaveLength(0)
    expect(container.querySelector('.ds-col[data-tone="blue"] .ds-slot-hero')?.textContent).toBe('Lauriel')
    expect(container.querySelector('.ds-last-name strong')?.textContent).toBe('Lauriel')
    expect(container.querySelector('.ds-col[data-tone="blue"] .ds-ban-fallback')?.textContent).toBe('Yena')
  })

  it('used rỗng thì không hiện bảng và từ 4 ván trở lên chia hai cột', () => {
    const { container, rerender } = render(
      <DraftStage frame={baseFrame} view={makeView({ used: [] })} win={window} reduced={false} />,
    )

    expect(container.querySelector('.ds-used')).toBeNull()
    expect(screen.queryByText('TƯỚNG ĐÃ DÙNG')).toBeNull()

    const used = Array.from({ length: 6 }, (_, i) => ({
      gameNo: i + 1,
      heroes: {
        blue: ['Veres', 'Nakroth', 'Lauriel', 'Violet', 'Thane'],
        red: ['Yena', 'Volkath', 'Tulen', 'Laville', 'Grakk'],
      },
    }))

    rerender(
      <DraftStage frame={baseFrame} view={makeView({ used })} win={window} reduced={true} />,
    )

    expect(screen.getByText('TƯỚNG ĐÃ DÙNG')).toBeTruthy()
    expect(container.querySelector('.ds-used')?.classList.contains('ds-used--split')).toBe(true)
    expect(container.querySelectorAll('.ds-used-row')).toHaveLength(6)
    expect(container.querySelector('.ds-stage')?.getAttribute('data-reduced')).toBe('true')
    expect(container.querySelector('.ds-flash')).toBeNull()
  })
})
