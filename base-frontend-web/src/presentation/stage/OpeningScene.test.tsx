import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Frame } from '../model'
import { OpeningScene } from './OpeningScene'
import type { SceneArt } from './kit'

const ART: { a: SceneArt; b: SceneArt } = {
  a: { src: 'https://cdn.example.com/ice.jpg', position: '56% 20%' },
  b: { src: 'https://cdn.example.com/fire.jpg', position: '42% 20%' },
}

const baseFrame: Frame = {
  a: { name: 'Thiên Long' },
  b: { name: 'Hỏa Phượng' },
  number: 3,
  format: 'BO5',
  score: '1 – 1',
  players: [],
}

afterEach(() => {
  cleanup()
})

describe('OpeningScene', () => {
  it('renders wait mode with halves, static seam, score, heading, and team blocks', () => {
    const { container } = render(
      <div className="st-stage">
        <OpeningScene frame={baseFrame} art={ART} mode="wait" />
      </div>,
    )

    const root = container.querySelector('.op-scene')!
    expect(root.getAttribute('data-mode')).toBe('wait')
    expect(root.getAttribute('aria-hidden')).toBeNull()
    expect(root.querySelector('style')).toBeTruthy()

    const imgs = container.querySelectorAll<HTMLImageElement>('.op-half .op-pic img')
    expect(imgs).toHaveLength(2)
    expect(imgs[0].getAttribute('src')).toBe(ART.a.src)
    expect(imgs[0].style.objectPosition).toBe(ART.a.position)
    expect(imgs[0].getAttribute('alt')).toBe('')
    expect(imgs[0].getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(imgs[1].getAttribute('src')).toBe(ART.b.src)
    expect(imgs[1].style.objectPosition).toBe(ART.b.position)

    expect(container.querySelector('.st-seam')?.getAttribute('data-charge')).toBe('false')
    expect(screen.getByText('CUSTOMAOV')).toBeTruthy()
    expect(screen.getByText('Ván 3 / BO5')).toBeTruthy()

    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0].textContent).toBe('Sắp bắt đầu')

    expect(container.querySelector('.op-score')?.textContent).toBe('1–1')
    expect(screen.queryByText('VS')).toBeNull()
    expect(screen.getByText('Thiên Long')).toBeTruthy()
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
    expect(container.querySelectorAll('svg.op-mark')).toHaveLength(2)
  })

  it('charges the seam in open mode and keeps all opening content', () => {
    const { container } = render(
      <div className="st-stage">
        <OpeningScene frame={baseFrame} art={ART} mode="open" />
      </div>,
    )

    expect(container.querySelector('.op-scene')?.getAttribute('data-mode')).toBe('open')
    expect(container.querySelector('.st-seam')?.getAttribute('data-charge')).toBe('true')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sắp bắt đầu')
    expect(screen.getByText('Thiên Long')).toBeTruthy()
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
  })

  it('removes everything except the two halves immediately in leave mode without remounting halves', () => {
    const { container, rerender } = render(
      <div className="st-stage">
        <OpeningScene frame={baseFrame} art={ART} mode="open" />
      </div>,
    )

    const halfABefore = container.querySelector('.op-half[data-side="a"]')
    const halfBBefore = container.querySelector('.op-half[data-side="b"]')

    rerender(
      <div className="st-stage">
        <OpeningScene frame={baseFrame} art={ART} mode="leave" />
      </div>,
    )

    const root = container.querySelector('.op-scene')!
    expect(root.getAttribute('data-mode')).toBe('leave')
    expect(root.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelectorAll('.op-half')).toHaveLength(2)
    expect(container.querySelector('.op-half[data-side="a"]')).toBe(halfABefore)
    expect(container.querySelector('.op-half[data-side="b"]')).toBe(halfBBefore)

    expect(container.querySelector('.st-seam')).toBeNull()
    expect(container.querySelector('.st-top')).toBeNull()
    expect(container.querySelector('.op-mid')).toBeNull()
    expect(container.querySelector('.op-team')).toBeNull()
    expect(container.querySelector('h1')).toBeNull()
  })

  it('shows VS in place of score when score is missing or blank', () => {
    const { container, rerender } = render(
      <div className="st-stage">
        <OpeningScene frame={{ ...baseFrame, score: undefined }} art={ART} mode="wait" />
      </div>,
    )

    expect(container.querySelector('.op-score')?.textContent).toBe('VS')
    expect(container.querySelector('.op-score')?.classList.contains('op-vs')).toBe(true)

    rerender(
      <div className="st-stage">
        <OpeningScene frame={{ ...baseFrame, score: '   ' }} art={ART} mode="wait" />
      </div>,
    )
    expect(container.querySelector('.op-score')?.textContent).toBe('VS')
  })

  it('renders URL team logos with fallback on error, and handles very long and unbroken team names', () => {
    const longName = 'Liên Quân Đại Học Bách Khoa Thành Phố Hồ Chí Minh'
    const unbrokenName = 'HoàngTửBóngĐêmSiêuCấp9999'
    const frame: Frame = {
      ...baseFrame,
      format: 'Từng ván',
      a: { name: longName, logo: 'https://cdn.example.com/team-a.png' },
      b: { name: unbrokenName, logo: 'https://cdn.example.com/team-b.png' },
    }

    const { container } = render(
      <div className="st-stage">
        <OpeningScene frame={frame} art={ART} mode="wait" />
      </div>,
    )

    expect(screen.getByText('Ván 3')).toBeTruthy()
    expect(screen.getByText(longName)).toBeTruthy()
    expect(screen.getByText(unbrokenName)).toBeTruthy()

    const logos = container.querySelectorAll<HTMLImageElement>('img.op-mark')
    expect(logos).toHaveLength(2)
    expect(logos[0].getAttribute('src')).toBe('https://cdn.example.com/team-a.png')
    expect(logos[0].getAttribute('alt')).toBe('')
    expect(logos[0].getAttribute('referrerpolicy')).toBe('no-referrer')

    fireEvent.error(logos[0])
    expect(container.querySelectorAll('img.op-mark')).toHaveLength(1)
    expect(container.querySelectorAll('svg.op-mark')).toHaveLength(1)
  })
})
