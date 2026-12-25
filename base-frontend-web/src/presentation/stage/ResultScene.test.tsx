import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { Frame, Player } from '../model'
import { ResultScene } from './ResultScene'

afterEach(cleanup)

const p = (
  name: string,
  side: 'a' | 'b',
  lane: Player['lane'],
  hero: string | null,
): Player => ({ name, side, lane, hero })

const basePlayers: Player[] = [
  p('Kaito', 'a', 'top', 'Yena'),
  p('Sói', 'a', 'jungle', 'Aoi'),
  p('Mây', 'a', 'mid', 'Tulen'),
  p('Huy Hoàng', 'a', 'adc', 'Violet'),
  p('Khiên', 'a', 'support', 'Alice'),
  p('Rin', 'b', 'top', 'Volkath'),
  p('Zero', 'b', 'jungle', 'Nakroth'),
  p('An Nhiên', 'b', 'mid', 'Krixi'),
  p('Bơ', 'b', 'adc', 'Laville'),
  p('Gấu', 'b', 'support', 'Grakk'),
]

const baseFrame: Frame = {
  a: { name: 'Thiên Long' },
  b: { name: 'Hỏa Phượng' },
  number: 3,
  format: 'BO5',
  score: '2 – 1',
  bestOf: 5,
  wins: { a: 2, b: 1 },
  winner: 'a',
  title: 'CHIẾN THẮNG',
  players: basePlayers,
}

describe('ResultScene', () => {
  it('đội xanh thắng: dải tranh bên trái, chữ bên phải, đội đỏ ở dải dưới', () => {
    const { container } = render(<ResultScene frame={baseFrame} />)
    const scene = container.querySelector('.rs-scene')
    expect(scene?.getAttribute('data-win')).toBe('a')
    expect(scene?.getAttribute('data-side')).toBe('a')

    const strips = [...container.querySelectorAll<HTMLElement>('.st-strip')]
    expect(strips).toHaveLength(5)
    expect(strips.every(el => el.dataset.side === 'a')).toBe(true)
    expect(strips[0].style.left).toBe('0px')
    expect(strips[0].style.getPropertyValue('--k0')).toBe('0px')
    expect(strips.map(el => el.style.getPropertyValue('--i'))).toEqual(['0', '1', '2', '3', '4'])

    const top = container.querySelector<HTMLElement>('.st-top')
    expect(top?.style.left).toBe('auto')
    expect(top?.style.width).toBe('560px')

    const lose = container.querySelector('.rs-lose')
    expect(lose?.getAttribute('data-side')).toBe('b')
    expect(lose?.textContent).toContain('Hỏa Phượng')
    expect(lose?.querySelectorAll('li')).toHaveLength(5)

    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelector('.rs-win')?.textContent).toBe('Chiếnthắng')
    expect(container.querySelector('.rs-sub')).toBeNull()
  })

  it('đội đỏ thắng: dải tranh bên phải, chữ bên trái, đội xanh ở dải dưới', () => {
    const redWin: Frame = {
      ...baseFrame,
      winner: 'b',
      score: '1 – 2',
      wins: { a: 1, b: 2 },
    }
    const { container } = render(<ResultScene frame={redWin} />)
    const scene = container.querySelector('.rs-scene')
    expect(scene?.getAttribute('data-win')).toBe('b')
    expect(scene?.getAttribute('data-side')).toBe('b')

    const strips = [...container.querySelectorAll<HTMLElement>('.st-strip')]
    expect(strips).toHaveLength(5)
    expect(strips.every(el => el.dataset.side === 'b')).toBe(true)
    expect(strips[0].style.left).toBe('690px')
    expect(strips[0].style.getPropertyValue('--k0')).toBe('')
    expect(strips.map(el => el.style.getPropertyValue('--i'))).toEqual(['4', '3', '2', '1', '0'])

    const top = container.querySelector<HTMLElement>('.st-top')
    expect(top?.style.right).toBe('auto')
    expect(top?.style.width).toBe('560px')

    const lose = container.querySelector('.rs-lose')
    expect(lose?.getAttribute('data-side')).toBe('a')
    expect(lose?.textContent).toContain('Thiên Long')
  })

  it('tiêu đề CHIẾN THẮNG CHUNG CUỘC giữ hai dòng lớn và thêm dòng chung cuộc nhỏ hơn', () => {
    const { container } = render(
      <ResultScene frame={{ ...baseFrame, title: 'CHIẾN THẮNG CHUNG CUỘC' }} />,
    )
    expect(container.querySelector('.rs-scene')?.classList.contains('rs-long')).toBe(true)
    const lines = [...container.querySelectorAll('.rs-win span')].map(el => el.textContent)
    expect(lines).toEqual(['Chiến', 'thắng', 'chung cuộc'])
    expect(container.querySelector('.rs-sub')?.textContent).toBe('chung cuộc')
  })

  it.each([
    { bestOf: 1, wins: { a: 1, b: 0 }, expected: 1 },
    { bestOf: 3, wins: { a: 2, b: 1 }, expected: 2 },
    { bestOf: 5, wins: { a: 2, b: 1 }, expected: 3 },
    { bestOf: 7, wins: { a: 4, b: 3 }, expected: 4 },
  ])('BO$bestOf vẽ $expected ô điểm mỗi bên và sáng đúng số ván thắng', ({ bestOf, wins, expected }) => {
    const { container } = render(
      <ResultScene frame={{ ...baseFrame, bestOf, wins, score: `${wins.a} – ${wins.b}` }} />,
    )
    const rowA = container.querySelector('.rs-pips > div[data-side="a"]')!
    const rowB = container.querySelector('.rs-pips > div[data-side="b"]')!
    expect(rowA.querySelectorAll('.rs-pip')).toHaveLength(expected)
    expect(rowB.querySelectorAll('.rs-pip')).toHaveLength(expected)
    expect(rowA.querySelectorAll('.rs-pip[data-on]')).toHaveLength(wins.a)
    expect(rowB.querySelectorAll('.rs-pip[data-on]')).toHaveLength(wins.b)
  })

  it('ẩn ô điểm khi thiếu bestOf hoặc wins, và ẩn cả tỉ số khi thiếu score', () => {
    const noBestOf = render(<ResultScene frame={{ ...baseFrame, bestOf: null }} />)
    expect(noBestOf.container.querySelector('.rs-score')).toBeTruthy()
    expect(noBestOf.container.querySelector('.rs-pips')).toBeNull()
    noBestOf.unmount()

    const noWins = render(<ResultScene frame={{ ...baseFrame, wins: undefined }} />)
    expect(noWins.container.querySelector('.rs-score')).toBeTruthy()
    expect(noWins.container.querySelector('.rs-pips')).toBeNull()
    noWins.unmount()

    const noScore = render(<ResultScene frame={{ ...baseFrame, score: undefined }} />)
    expect(noScore.container.querySelector('.rs-sc2')).toBeNull()
    expect(noScore.container.querySelector('.rs-pips')).toBeNull()
    expect(noScore.container.querySelector('.rs-txt')?.getAttribute('data-noscore')).toBe('true')
    expect(noScore.container.querySelector('.rs-bar')).toBeTruthy()
  })

  it('mở rộng dải người thắng khi ít hơn 5 người chơi', () => {
    const few: Frame = {
      ...baseFrame,
      players: [
        p('Kaito', 'a', 'top', 'Yena'),
        p('Sói', 'a', 'jungle', 'Aoi'),
        p('Rin', 'b', 'top', 'Volkath'),
      ],
    }
    const { container } = render(<ResultScene frame={few} />)
    const strips = [...container.querySelectorAll<HTMLElement>('.st-strip')]
    expect(strips).toHaveLength(2)
    // 1180 / 2 = 590 mỗi dải; slant = round(912 * 80 / 1080) = 68; width CSS = 590 + 68 - 6 = 652
    expect(parseFloat(strips[0].style.left)).toBeCloseTo(0, 1)
    expect(parseFloat(strips[1].style.left)).toBeCloseTo(590, 1)
    expect(parseFloat(strips[0].style.width)).toBeCloseTo(652, 1)
    expect(container.querySelectorAll('.rs-lose-list li')).toHaveLength(1)
  })

  it('không có người chơi nào được lưu vẫn hiển thị huy hiệu đội thắng và thanh đội thua đẹp', () => {
    const empty: Frame = {
      ...baseFrame,
      a: { name: 'Thiên Long', logo: 'https://cdn.example.com/win.png' },
      b: { name: 'Hỏa Phượng', logo: 'https://cdn.example.com/lose.png' },
      players: [],
    }
    const { container } = render(<ResultScene frame={empty} />)
    expect(container.querySelectorAll('.st-strip')).toHaveLength(0)
    const crestImg = container.querySelector<HTMLImageElement>('.rs-crest-mark')
    expect(crestImg?.getAttribute('src')).toBe('https://cdn.example.com/win.png')
    expect(crestImg?.getAttribute('referrerpolicy')).toBe('no-referrer')

    const loseMark = container.querySelector<HTMLImageElement>('.rs-lose-mark')
    expect(loseMark?.getAttribute('src')).toBe('https://cdn.example.com/lose.png')
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
  })

  it('xử lý tên rất dài liền nhau, tướng null và tướng thiếu tranh lớn', () => {
    const edge: Frame = {
      ...baseFrame,
      a: { name: 'LiênQuânĐạiHọcBáchKhoaHàNội9999' },
      b: { name: 'Hội Những Người Thích Đi Rừng' },
      players: [
        p('HoàngTửBóngĐêm9999', 'a', 'top', null),
        p('Mây', 'a', 'mid', 'TướngKhôngCóTranh'),
        p('RinKhôngNgủĐược9999', 'b', 'top', null),
      ],
    }
    render(<ResultScene frame={edge} />)
    expect(screen.getByText('LiênQuânĐạiHọcBáchKhoaHàNội9999')).toBeTruthy()
    expect(screen.getByText('HoàngTửBóngĐêm9999')).toBeTruthy()
    expect(screen.getByText('RinKhôngNgủĐược9999')).toBeTruthy()
    expect(screen.getAllByText('Chưa chọn tướng').length).toBeGreaterThanOrEqual(2)
  })
})
