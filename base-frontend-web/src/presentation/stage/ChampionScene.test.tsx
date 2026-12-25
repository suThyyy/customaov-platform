import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import * as heroArt from '../../broadcast/v2/lineup/heroArt'
import { SKINS } from '../../platform/skins'
import type { Frame, Player } from '../model'
import { pickIndex } from './artPool'
import { ChampionScene } from './ChampionScene'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const FALLBACK_URL = SKINS['04-Dau-truong/29-Florentino-Quan-Quan.jpg']

const p = (
  name: string,
  side: 'a' | 'b',
  lane: Player['lane'],
  hero: string | null,
): Player => ({ name, side, lane, hero })

const baseFrame: Frame = {
  a: { name: 'Thiên Long' },
  b: { name: 'Hỏa Phượng' },
  number: 5,
  format: 'BO5',
  score: '3 – 2',
  bestOf: 5,
  wins: { a: 3, b: 2 },
  winner: 'a',
  title: 'NHÀ VÔ ĐỊCH',
  players: [
    p('Kaito', 'a', 'top', 'Yena'),
    p('Sói', 'a', 'jungle', 'Aoi'),
    p('Mây', 'a', 'mid', 'Tulen'),
    p('Huy Hoàng', 'a', 'adc', 'Violet'),
    p('Khiên', 'a', 'support', 'Alice'),
    p('Rin', 'b', 'top', 'Volkath'),
  ],
}

describe('ChampionScene', () => {
  it('hiển thị Vô địch, tên đội, tỉ số, đội thua và 5 tuyển thủ đội thắng cùng tranh tướng chọn theo seed', () => {
    const seed = 'match-final-42'
    const { container } = render(<ChampionScene frame={baseFrame} seed={seed} />)

    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Vô địch')
    expect(screen.getByText('Thiên Long')).toBeTruthy()
    expect(container.querySelector('.ch-score')?.textContent).toBe('3–2')
    expect(screen.getByText('Thắng Hỏa Phượng')).toBeTruthy()
    expect(screen.getByText('Ván 5 / BO5')).toBeTruthy()

    const items = [...container.querySelectorAll('.ch-list li')]
    expect(items).toHaveLength(5)
    expect(items.map(li => li.querySelector('.ch-player-name')?.textContent)).toEqual([
      'Kaito', 'Sói', 'Mây', 'Huy Hoàng', 'Khiên',
    ])

    const expectedHeroes = ['Yena', 'Aoi', 'Tulen', 'Violet', 'Alice']
    const expectedArt = heroArt.getHeroStage(expectedHeroes[pickIndex(seed, expectedHeroes.length)])!
    const bgImg = container.querySelector<HTMLImageElement>('.ch-art > img')!
    expect(bgImg.getAttribute('src')).toBe(expectedArt.src)
    expect(bgImg.getAttribute('alt')).toBe('')
    expect(bgImg.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(bgImg.style.objectPosition).toBe(expectedArt.position)
  })

  it('hoạt động đúng khi đội đỏ vô địch', () => {
    const redChamp: Frame = {
      ...baseFrame,
      winner: 'b',
      score: '2 – 3',
      players: [
        p('Kaito', 'a', 'top', 'Yena'),
        p('Rin', 'b', 'top', 'Volkath'),
        p('Zero', 'b', 'jungle', 'Nakroth'),
      ],
    }
    const { container } = render(<ChampionScene frame={redChamp} seed="red-seed" />)
    expect(container.querySelector('.ch-scene')?.getAttribute('data-side')).toBe('b')
    expect(screen.getByText('Hỏa Phượng')).toBeTruthy()
    expect(screen.getByText('Thắng Thiên Long')).toBeTruthy()
    expect(container.querySelectorAll('.ch-list li')).toHaveLength(2)

    const validUrls = [heroArt.getHeroStage('Volkath')?.src, heroArt.getHeroStage('Nakroth')?.src]
    const bgImg = container.querySelector<HTMLImageElement>('.ch-art > img')!
    expect(validUrls).toContain(bgImg.getAttribute('src'))
  })

  it('dùng ảnh Florentino Quán Quân khi không tướng nào có tranh hoặc chưa lưu người chơi', () => {
    const noArt: Frame = {
      ...baseFrame,
      players: [
        p('Kaito', 'a', 'top', null),
        p('Sói', 'a', 'jungle', 'TướngKhôngTồnTại'),
      ],
    }
    const first = render(<ChampionScene frame={noArt} seed="empty-art" />)
    expect(first.container.querySelector<HTMLImageElement>('.ch-art > img')?.getAttribute('src')).toBe(FALLBACK_URL)
    expect(screen.getByText('Chưa chọn tướng')).toBeTruthy()
    first.unmount()

    const noPlayers: Frame = { ...baseFrame, players: [] }
    const second = render(<ChampionScene frame={noPlayers} seed="no-players" />)
    expect(second.container.querySelector<HTMLImageElement>('.ch-art > img')?.getAttribute('src')).toBe(FALLBACK_URL)
    expect(second.container.querySelector('.ch-list')).toBeNull()
  })

  it('bỏ qua tướng chỉ có ảnh chân dung nhỏ và tự về ảnh mặc định khi ảnh nền lỗi', () => {
    vi.spyOn(heroArt, 'getHeroPortrait').mockImplementation(name =>
      name === 'PortraitOnly' ? 'https://cdn.example.com/small.webp' : null,
    )
    vi.spyOn(heroArt, 'getHeroStage').mockImplementation(name =>
      name === 'PortraitOnly'
        ? { src: 'https://cdn.example.com/small.webp', position: '50% 30%' }
        : name === 'BigHero'
          ? { src: 'https://cdn.example.com/big.jpg', position: '60% 20%' }
          : null,
    )

    const onlySmall: Frame = {
      ...baseFrame,
      players: [p('Mây', 'a', 'mid', 'PortraitOnly')],
    }
    const first = render(<ChampionScene frame={onlySmall} seed="small" />)
    expect(first.container.querySelector<HTMLImageElement>('.ch-art > img')?.getAttribute('src')).toBe(FALLBACK_URL)
    first.unmount()

    const mixed: Frame = {
      ...baseFrame,
      players: [
        p('Mây', 'a', 'mid', 'PortraitOnly'),
        p('Kaito', 'a', 'top', 'BigHero'),
      ],
    }
    const second = render(<ChampionScene frame={mixed} seed="mixed" />)
    const img = second.container.querySelector<HTMLImageElement>('.ch-art > img')!
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/big.jpg')

    fireEvent.error(img)
    expect(second.container.querySelector<HTMLImageElement>('.ch-art > img')?.getAttribute('src')).toBe(FALLBACK_URL)
  })

  it('xử lý tốt thiếu tỉ số và tên rất dài liền nhau', () => {
    const edge: Frame = {
      ...baseFrame,
      a: { name: 'LiênQuânĐạiHọcBáchKhoaHàNội9999' },
      b: { name: 'HộiNhữngNgườiThíchĐiRừngSiêuDài99' },
      score: undefined,
      players: [
        p('HoàngTửBóngĐêm9999', 'a', 'top', null),
        p('Nguyễn Trường Giang', 'a', 'jungle', 'Aoi'),
      ],
    }
    const { container } = render(<ChampionScene frame={edge} seed="edge" />)
    expect(container.querySelector('.ch-score')).toBeNull()
    expect(screen.getByText('LiênQuânĐạiHọcBáchKhoaHàNội9999')).toBeTruthy()
    expect(screen.getByText('Thắng HộiNhữngNgườiThíchĐiRừngSiêuDài99')).toBeTruthy()
    expect(screen.getByText('HoàngTửBóngĐêm9999')).toBeTruthy()
    expect(screen.getByText('Chưa chọn tướng')).toBeTruthy()
  })
})
