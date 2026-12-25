import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Frame, Player } from '../model'
import { LineupBoard } from './LineupBoard'

afterEach(cleanup)

const p = (
  name: string,
  side: 'a' | 'b',
  lane: Player['lane'],
  hero: string | null,
): Player => ({ name, side, lane, hero })

const fullFrame: Frame = {
  a: { name: 'Thiên Long' },
  b: { name: 'Hỏa Phượng' },
  number: 3,
  format: 'BO5',
  score: '1 – 1',
  bestOf: 5,
  wins: { a: 1, b: 1 },
  players: [
    p('Khiên', 'a', 'support', 'Alice'),
    p('Kaito', 'a', 'top', 'Yena'),
    p('Sói', 'a', 'jungle', 'Aoi'),
    p('Mây', 'a', 'mid', 'Tulen'),
    p('Huy Hoàng', 'a', 'adc', 'Violet'),
    p('Gấu', 'b', 'support', 'Grakk'),
    p('Rin', 'b', 'top', 'Volkath'),
    p('Zero', 'b', 'jungle', 'Nakroth'),
    p('An Nhiên', 'b', 'mid', 'Krixi'),
    p('Bơ', 'b', 'adc', 'Laville'),
  ],
}

describe('LineupBoard', () => {
  it('hiển thị 10 dải chia hai nửa theo thứ tự đường cùng tỉ số và tiêu đề duy nhất', () => {
    const { container } = render(<LineupBoard frame={fullFrame} />)
    const strips = [...container.querySelectorAll<HTMLElement>('.st-strip')]
    expect(strips).toHaveLength(10)

    const blue = strips.filter(el => el.dataset.side === 'a')
    const red = strips.filter(el => el.dataset.side === 'b')
    expect(blue).toHaveLength(5)
    expect(red).toHaveLength(5)

    // Xếp theo thứ tự đường top -> jungle -> mid -> adc -> support
    expect(blue.map(el => el.querySelector('b')?.textContent)).toEqual([
      'Kaito', 'Sói', 'Mây', 'Huy Hoàng', 'Khiên',
    ])
    expect(red.map(el => el.querySelector('b')?.textContent)).toEqual([
      'Rin', 'Zero', 'An Nhiên', 'Bơ', 'Gấu',
    ])

    // Hai bên rơi song song với độ trễ --i từ 0 đến 4
    expect(blue.map(el => el.style.getPropertyValue('--i'))).toEqual(['0', '1', '2', '3', '4'])
    expect(red.map(el => el.style.getPropertyValue('--i'))).toEqual(['0', '1', '2', '3', '4'])

    // Dải đầu bên xanh thẳng mép trái, cả hai nửa đều chừa đầu cho thanh tiêu đề
    expect(blue[0].style.left).toBe('0px')
    expect(blue[0].style.getPropertyValue('--k0')).toBe('0px')
    expect(red[0].style.left).toBe('966px')
    expect(red[0].style.getPropertyValue('--k0')).toBe('')
    expect(blue[0].style.getPropertyValue('--at')).toBe('150px')

    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getByText('Thiên Long')).toBeTruthy()
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
    expect(screen.getByText('Ván 3 / BO5')).toBeTruthy()
    expect(container.querySelector('.lb-score')?.textContent).toBe('1–1')
    expect(container.querySelector('.lb-scene')?.getAttribute('data-still')).toBeNull()
  })

  it('bật still thì gắn data-still để tắt toàn bộ chuyển động', () => {
    const { container } = render(<LineupBoard frame={fullFrame} still />)
    expect(container.querySelector('.lb-scene')?.getAttribute('data-still')).toBe('true')
  })

  it('mở rộng dải cho kín nửa màn khi một bên có ít hơn 5 người chơi', () => {
    const partial: Frame = {
      ...fullFrame,
      players: [
        p('Kaito', 'a', 'top', 'Yena'),
        p('Sói', 'a', 'jungle', 'Aoi'),
        p('Rin', 'b', 'top', 'Volkath'),
        p('Zero', 'b', 'jungle', 'Nakroth'),
        p('An Nhiên', 'b', 'mid', 'Krixi'),
      ],
    }
    const { container } = render(<LineupBoard frame={partial} />)
    const blue = [...container.querySelectorAll<HTMLElement>('.st-strip[data-side="a"]')]
    const red = [...container.querySelectorAll<HTMLElement>('.st-strip[data-side="b"]')]
    expect(blue).toHaveLength(2)
    expect(red).toHaveLength(3)

    // 950 / 2 = 475 mỗi dải xanh; width CSS = 475 + 80 - 6 = 549
    expect(parseFloat(blue[0].style.left)).toBeCloseTo(0, 1)
    expect(parseFloat(blue[1].style.left)).toBeCloseTo(475, 1)
    expect(parseFloat(blue[0].style.width)).toBeCloseTo(549, 1)

    // 960 / 3 = 320 mỗi dải đỏ; width CSS = 320 + 80 - 6 = 394
    expect(parseFloat(red[0].style.left)).toBeCloseTo(966, 1)
    expect(parseFloat(red[1].style.left)).toBeCloseTo(1286, 1)
    expect(parseFloat(red[2].style.left)).toBeCloseTo(1606, 1)
    expect(parseFloat(red[0].style.width)).toBeCloseTo(394, 1)
  })

  it('giữ nguyên nút DOM của các dải khi sửa tướng trong cùng ván để không phát lại hiệu ứng vào', () => {
    const { container, rerender } = render(<LineupBoard frame={fullFrame} />)
    const sectionBefore = container.querySelector('.lb-scene')
    const stripsBefore = [...container.querySelectorAll('.st-strip')]

    const edited: Frame = {
      ...fullFrame,
      players: fullFrame.players.map(player =>
        player.name === 'Kaito' ? { ...player, hero: 'Florentino' } : player,
      ),
    }
    rerender(<LineupBoard frame={edited} />)

    expect(container.querySelector('.lb-scene')).toBe(sectionBefore)
    const stripsAfter = [...container.querySelectorAll('.st-strip')]
    expect(stripsAfter).toHaveLength(stripsBefore.length)
    stripsAfter.forEach((node, idx) => {
      expect(node).toBe(stripsBefore[idx])
    })
    expect(screen.getByText('Florentino')).toBeTruthy()
    expect(screen.queryByText('Yena')).toBeNull()
  })

  it('xử lý tốt thiếu tỉ số, logo URL, tên dài liền nhau, tướng null và không có người chơi', () => {
    const edge: Frame = {
      a: { name: 'Liên Quân Đại Học Bách Khoa', logo: 'https://cdn.example.com/a.png' },
      b: { name: 'HộiNhữngNgườiThíchĐiRừngSiêuDài99', logo: 'https://cdn.example.com/b.png' },
      number: 1,
      format: 'Từng ván',
      players: [
        p('HoàngTửBóngĐêm9999', 'a', 'top', null),
        p('Mây', 'a', 'mid', 'TướngKhôngCóẢnh'),
      ],
    }
    const { container } = render(<LineupBoard frame={edge} />)
    expect(container.querySelector('.lb-score')).toBeNull()
    expect(screen.getByText('Ván 1')).toBeTruthy()
    expect(screen.getByText('HoàngTửBóngĐêm9999')).toBeTruthy()
    expect(screen.getAllByText('Chưa chọn tướng').length).toBeGreaterThanOrEqual(1)
    expect(container.querySelectorAll('.st-strip[data-side="b"]')).toHaveLength(0)

    const logos = [...container.querySelectorAll<HTMLImageElement>('.lb-mark')]
    expect(logos).toHaveLength(2)
    expect(logos[0].getAttribute('src')).toBe('https://cdn.example.com/a.png')
    expect(logos[0].getAttribute('referrerpolicy')).toBe('no-referrer')

    // Logo lỗi tự chuyển về biểu tượng sói/chim
    fireEvent.error(logos[0])
    expect(container.querySelector('.lb-tm[data-side="a"] svg.lb-mark')).toBeTruthy()
  })
})
