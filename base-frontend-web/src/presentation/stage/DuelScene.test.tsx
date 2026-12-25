import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { Frame, Player } from '../model'
import { DuelScene, type Duel } from './DuelScene'

const baseFrame: Frame = {
  a: { name: 'Thiên Long' },
  b: { name: 'Hỏa Phượng' },
  number: 3,
  format: 'BO5',
  score: '1 – 1',
  players: [],
}

function makePlayer(side: 'a' | 'b', lane: Player['lane'], name: string, hero: string | null, avatar?: string): Player {
  return { side, lane, name, hero, avatar }
}

const fiveDuels: Duel[] = [
  { lane: { key: 'top' }, players: [makePlayer('a', 'top', 'Kaito', 'Yena'), makePlayer('b', 'top', 'Rin', 'Volkath')] },
  { lane: { key: 'jungle' }, players: [makePlayer('a', 'jungle', 'Sói', 'Aoi'), makePlayer('b', 'jungle', 'Zero', 'Nakroth')] },
  { lane: { key: 'mid' }, players: [makePlayer('a', 'mid', 'Mây', 'Tulen'), makePlayer('b', 'mid', 'An Nhiên', 'Krixi')] },
  { lane: { key: 'adc' }, players: [makePlayer('a', 'adc', 'Huy Hoàng', 'Violet'), makePlayer('b', 'adc', 'Bơ', 'Laville')] },
  { lane: { key: 'support' }, players: [makePlayer('a', 'support', 'Khiên', 'Alice'), makePlayer('b', 'support', 'Gấu', 'Grakk')] },
]

afterEach(() => {
  cleanup()
})

describe('DuelScene', () => {
  it('renders active lane heading, both players, hero names, seam, top bar, and 5 rail cells with states', () => {
    const { container } = render(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={fiveDuels} index={1} durationMs={3000} />
      </div>,
    )

    const root = container.querySelector<HTMLElement>('.dl-scene')!
    expect(root.querySelector('style')).toBeTruthy()
    expect(container.querySelector('.st-seam')?.getAttribute('data-charge')).toBe('false')
    expect(screen.getByText('CUSTOMAOV')).toBeTruthy()
    expect(screen.getByText('Ván 3 / BO5')).toBeTruthy()

    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0].textContent).toContain('Đi rừng')
    expect(headings[0].querySelector('svg')).toBeTruthy()

    const blueImg = container.querySelector<HTMLImageElement>('.dl-half[data-side="a"] .dl-pic img.st-cover')
    const redImg = container.querySelector<HTMLImageElement>('.dl-half[data-side="b"] .dl-pic img.st-cover')
    expect(blueImg?.getAttribute('src')).toBeTruthy()
    expect(blueImg?.getAttribute('alt')).toBe('')
    expect(blueImg?.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(redImg?.getAttribute('src')).toBeTruthy()

    const blueWho = container.querySelector('.dl-who[data-side="a"]')!
    const redWho = container.querySelector('.dl-who[data-side="b"]')!
    expect(blueWho.querySelector('.dl-player')?.textContent).toBe('Sói')
    expect(blueWho.querySelector('.dl-hero')?.textContent).toBe('Aoi')
    expect(redWho.querySelector('.dl-player')?.textContent).toBe('Zero')
    expect(redWho.querySelector('.dl-hero')?.textContent).toBe('Nakroth')

    const cells = container.querySelectorAll('.dl-rail .dl-cell')
    expect(cells).toHaveLength(5)
    expect(Array.from(cells).map(c => c.getAttribute('data-s'))).toEqual(['done', 'on', 'wait', 'wait', 'wait'])
    expect(Array.from(cells).map(c => c.textContent)).toEqual(['Caesar', 'Rừng', 'Giữa', 'Rồng', 'Trợ thủ'])
    expect(root.style.getPropertyValue('--dl-count')).toBe('5')
  })

  it('replays entrance by remounting halves and player blocks when index changes', () => {
    const { container, rerender } = render(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={fiveDuels} index={0} durationMs={3000} />
      </div>,
    )

    const halfA0 = container.querySelector('.dl-half[data-side="a"]')
    const whoA0 = container.querySelector('.dl-who[data-side="a"]')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Đường Caesar')
    expect(whoA0?.querySelector('.dl-player')?.textContent).toBe('Kaito')

    rerender(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={fiveDuels} index={2} durationMs={3000} />
      </div>,
    )

    const halfA2 = container.querySelector('.dl-half[data-side="a"]')
    const whoA2 = container.querySelector('.dl-who[data-side="a"]')
    expect(halfA2).not.toBe(halfA0)
    expect(whoA2).not.toBe(whoA0)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Đường giữa')
    expect(whoA2?.querySelector('.dl-player')?.textContent).toBe('Mây')

    const cells = container.querySelectorAll('.dl-rail .dl-cell')
    expect(Array.from(cells).map(c => c.getAttribute('data-s'))).toEqual(['done', 'done', 'on', 'wait', 'wait'])
  })

  it('scales entrance timings for 1000ms vs 3000ms durationMs', () => {
    const { container, rerender } = render(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={fiveDuels} index={0} durationMs={3000} />
      </div>,
    )

    const root = container.querySelector<HTMLElement>('.dl-scene')!
    expect(root.style.getPropertyValue('--dl-dur')).toBe('3000ms')
    expect(root.style.getPropertyValue('--dl-in')).toBe('550ms')
    expect(root.style.getPropertyValue('--dl-who-delay')).toBe('180ms')
    expect(root.style.getPropertyValue('--dl-who-in')).toBe('550ms')

    rerender(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={fiveDuels} index={0} durationMs={1000} />
      </div>,
    )

    expect(root.style.getPropertyValue('--dl-dur')).toBe('1000ms')
    const inMs = parseInt(root.style.getPropertyValue('--dl-in'), 10)
    const delayMs = parseInt(root.style.getPropertyValue('--dl-who-delay'), 10)
    const whoInMs = parseInt(root.style.getPropertyValue('--dl-who-in'), 10)
    expect(inMs).toBeLessThan(300)
    expect(delayMs + whoInMs).toBeLessThan(400)
  })

  it('renders 1 to 5 rail cells matching the duels list', () => {
    const single = [fiveDuels[2]]
    const { container, rerender } = render(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={single} index={0} durationMs={3000} />
      </div>,
    )

    let cells = container.querySelectorAll('.dl-rail .dl-cell')
    expect(cells).toHaveLength(1)
    expect(cells[0].getAttribute('data-s')).toBe('on')
    expect(cells[0].textContent).toBe('Giữa')
    expect(container.querySelector<HTMLElement>('.dl-scene')?.style.getPropertyValue('--dl-count')).toBe('1')

    const three = fiveDuels.slice(0, 3)
    rerender(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={three} index={2} durationMs={3000} />
      </div>,
    )
    cells = container.querySelectorAll('.dl-rail .dl-cell')
    expect(cells).toHaveLength(3)
    expect(Array.from(cells).map(c => c.getAttribute('data-s'))).toEqual(['done', 'done', 'on'])
    expect(container.querySelector<HTMLElement>('.dl-scene')?.style.getPropertyValue('--dl-count')).toBe('3')
  })

  it('handles long and unbroken player names, avatar-only hero art, and null hero', () => {
    const unbroken = 'HoàngTửBóngĐêm9999'
    const longPlayer = 'Nguyễn Trường Giang Của Đội Tuyển'
    const edgeDuels: Duel[] = [
      {
        lane: { key: 'mid' },
        players: [
          makePlayer('a', 'mid', unbroken, 'Tướng Lạ Chưa Có Tranh', 'https://cdn.example.com/avatar.jpg'),
          makePlayer('b', 'mid', longPlayer, null),
        ],
      },
    ]

    const { container } = render(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={edgeDuels} index={0} durationMs={3000} />
      </div>,
    )

    const blueWho = container.querySelector('.dl-who[data-side="a"]')!
    const redWho = container.querySelector('.dl-who[data-side="b"]')!
    expect(blueWho.querySelector('.dl-player')?.textContent).toBe(unbroken)
    expect(blueWho.querySelector('.dl-hero')?.textContent).toBe('Tướng Lạ Chưa Có Tranh')
    expect(redWho.querySelector('.dl-player')?.textContent).toBe(longPlayer)
    expect(redWho.querySelector('.dl-hero')?.textContent).toBe('Chưa chọn tướng')

    const blueNoArt = container.querySelector<HTMLElement>('.dl-half[data-side="a"] .st-noart')!
    expect(blueNoArt.style.getPropertyValue('--fw')).toBe('460px')
    expect(blueNoArt.querySelector('.st-face')?.getAttribute('src')).toBe('https://cdn.example.com/avatar.jpg')
    expect(blueNoArt.querySelector('.st-blur')?.getAttribute('src')).toBe('https://cdn.example.com/avatar.jpg')

    const redNoArt = container.querySelector<HTMLElement>('.dl-half[data-side="b"] .st-noart')!
    expect(redNoArt.style.getPropertyValue('--fw')).toBe('460px')
    expect(redNoArt.querySelector('.st-wait')?.textContent).toBe('Chưa chọn tướng')
  })

  it('handles empty duels gracefully without throwing', () => {
    const { container } = render(
      <div className="st-stage">
        <DuelScene frame={baseFrame} duels={[]} index={0} durationMs={3000} />
      </div>,
    )

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Đối đầu')
    expect(container.querySelector('.dl-rail')).toBeNull()
  })
})
