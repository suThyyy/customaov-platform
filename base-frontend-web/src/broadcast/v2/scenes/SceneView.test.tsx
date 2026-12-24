import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  DraftPayload,
  Lane,
  LineupPayload,
  LineupSlot,
  Presentation,
  ResultPayload,
  WaitingPayload,
} from '../contract'
import { getSceneView, resetSceneView } from '../sceneRegistry'
import { CUTOUT_HOLES, buildCutoutClipPath } from './cutoutHoles'
import { collectSceneImageUrls, getSceneStage } from './heroStage'
import { registerScenes } from './registerScenes'
import { SceneView } from './SceneView'

const LANES: readonly Lane[] = ['top', 'jungle', 'mid', 'adc', 'support']

function makeLineupSlots(
  blueHeroes: readonly string[] = ['Florentino', 'Nakroth', 'Tulen', 'Violet', 'Zip'],
  redHeroes: readonly string[] = ['Yena', 'Murad', 'Lauriel', 'Hayate', 'Thane'],
): LineupSlot[] {
  return [
    ...blueHeroes.map((hero, i) => ({
      key: `b-${i}`,
      side: 'blue' as const,
      name: `Xanh ${i + 1}`,
      lane: LANES[i],
      hero,
    })),
    ...redHeroes.map((hero, i) => ({
      key: `r-${i}`,
      side: 'red' as const,
      name: `Đỏ ${i + 1}`,
      lane: LANES[i],
      hero,
    })),
  ]
}

function makeWaitingPresentation(overrides: Partial<WaitingPayload> = {}): Presentation {
  return {
    scene: 'WAITING',
    presentationId: 'p-wait-1',
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: null,
    payload: {
      eventLabel: 'Phòng Tối Thứ Sáu',
      roundLabel: null,
      gameNumber: 2,
      bestOf: 3,
      blue: { label: 'Lôi Đình', wins: 1, logoKey: null },
      red: { label: 'Sói Bạc', wins: 0, logoKey: null },
      mode: 'teams',
      capacity: 10,
      slots: [
        { key: 'b1', side: 'blue', name: 'Minh Khôi' },
        { key: 'r1', side: 'red', name: 'Hoàng Long' },
      ],
      reserveCount: 2,
      ...overrides,
    },
  }
}

function makeDraftPresentation(overrides: Partial<DraftPayload> = {}): Presentation {
  return {
    scene: 'DRAFT_FRAME',
    presentationId: 'p-draft-1',
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: null,
    payload: {
      eventLabel: 'Phòng Tối Thứ Sáu',
      roundLabel: null,
      gameNumber: 2,
      bestOf: 3,
      blue: { label: 'Lôi Đình', wins: 1, logoKey: null },
      red: { label: 'Sói Bạc', wins: 0, logoKey: null },
      layoutProfile: 'cutout-16x9',
      ...overrides,
    },
  }
}

function makeLineupPresentation(
  overrides: Partial<LineupPayload> = {},
  presentationId = 'p-lineup-1',
): Presentation {
  return {
    scene: 'LINEUP',
    presentationId,
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: '2026-12-24T00:00:10.000Z',
    payload: {
      eventLabel: 'Phòng Tối Thứ Sáu',
      roundLabel: null,
      gameNumber: 2,
      bestOf: 3,
      blue: { label: 'Lôi Đình', wins: 1, logoKey: null },
      red: { label: 'Sói Bạc', wins: 0, logoKey: null },
      slots: makeLineupSlots(),
      durationSeconds: 10,
      showCountdown: true,
      introSkipped: false,
      ...overrides,
    },
  }
}

function makeResultPresentation(overrides: Partial<ResultPayload> = {}): Presentation {
  return {
    scene: 'RESULT_FRAME',
    presentationId: 'p-result-1',
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: null,
    payload: {
      eventLabel: 'Phòng Tối Thứ Sáu',
      roundLabel: null,
      gameNumber: 2,
      bestOf: 3,
      blue: { label: 'Lôi Đình', wins: 1, logoKey: null },
      red: { label: 'Sói Bạc', wins: 1, logoKey: null },
      layoutProfile: 'safe-16x9',
      result: { status: 'game_won', winner: 'red' },
      ...overrides,
    },
  }
}

function mockReducedMotion(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  })
}

afterEach(() => {
  cleanup()
  resetSceneView()
  mockReducedMotion(false)
})

describe('SceneView', () => {
  it('registers SceneView via registerScenes', () => {
    expect(getSceneView()).not.toBe(SceneView)
    registerScenes()
    expect(getSceneView()).toBe(SceneView)
  })

  it('selects the right scene for WAITING, DRAFT_FRAME, LINEUP, and RESULT_FRAME', () => {
    const waiting = render(
      <SceneView presentation={makeWaitingPresentation({ mode: 'neutral', slots: [] })} elapsedMs={0} remainingMs={null} />,
    )
    expect(waiting.container.querySelector('.obss-stage')?.getAttribute('data-scene')).toBe('WAITING')
    expect(waiting.container.querySelector('.obss-sc-wait.obss-is-neutral')).not.toBeNull()
    expect(waiting.container.textContent).toContain('Đang chờ người chơi vào phòng')
    waiting.unmount()

    const draft = render(
      <SceneView presentation={makeDraftPresentation({ layoutProfile: 'cutout-16x9' })} elapsedMs={0} remainingMs={null} />,
    )
    expect(draft.container.querySelector('.obss-sc-frame--draft.obss-is-cutout')).not.toBeNull()
    expect(draft.container.querySelectorAll('.obss-cx-f')).toHaveLength(CUTOUT_HOLES.length)
    expect(draft.container.querySelectorAll('.obss-cx-no')).toHaveLength(10)
    draft.unmount()

    const lineup = render(
      <SceneView presentation={makeLineupPresentation()} elapsedMs={6000} remainingMs={4000} />,
    )
    expect(lineup.container.querySelector('.obss-sc-lineup')).not.toBeNull()
    expect(lineup.container.querySelectorAll('.obss-lc')).toHaveLength(10)
    lineup.unmount()

    const result = render(
      <SceneView presentation={makeResultPresentation()} elapsedMs={0} remainingMs={null} />,
    )
    expect(result.container.querySelector('.obss-sc-frame--result')).not.toBeNull()
    expect(result.container.querySelector('.obss-rs--game.obss-rs--red')).not.toBeNull()
  })

  it('drives LINEUP phases strictly from elapsedMs without timers and restores mid-stream on reload', () => {
    const p10 = makeLineupPresentation({ durationSeconds: 10 })
    const { container, rerender } = render(
      <SceneView presentation={p10} elapsedMs={200} remainingMs={9800} />,
    )
    const section = () => container.querySelector('.obss-sc-lineup')!

    expect(section().getAttribute('data-phase')).toBe('enter')
    expect(section().getAttribute('data-pair')).toBe('-1')
    expect(container.querySelector('[data-remaining]')?.textContent).toBe('10')

    rerender(<SceneView presentation={p10} elapsedMs={500} remainingMs={9500} />)
    expect(section().getAttribute('data-phase')).toBe('pair')
    expect(section().getAttribute('data-pair')).toBe('0')

    rerender(<SceneView presentation={p10} elapsedMs={3600} remainingMs={6400} />)
    expect(section().getAttribute('data-phase')).toBe('pair')
    expect(section().getAttribute('data-pair')).toBe('3')
    expect(container.querySelector('[data-remaining]')?.textContent).toBe('7')

    rerender(<SceneView presentation={p10} elapsedMs={7000} remainingMs={3000} />)
    expect(section().getAttribute('data-phase')).toBe('team')
    expect(section().getAttribute('data-pair')).toBe('-1')
    expect(container.querySelector('[data-remaining]')?.textContent).toBe('3')

    // Simulated OBS page reload mid-way at 7000ms: lands straight in team phase and settled
    cleanup()
    const reloaded = render(
      <SceneView
        presentation={makeLineupPresentation({ durationSeconds: 10 }, 'p-lineup-reload')}
        elapsedMs={7000}
        remainingMs={3000}
      />,
    )
    const stage = reloaded.container.querySelector('.obss-stage') as HTMLElement
    expect(stage.classList.contains('obss-is-settled')).toBe(true)
    expect(stage.style.getPropertyValue('--obss-elapsed')).toBe('7000ms')
    expect(reloaded.container.querySelector('.obss-sc-lineup')?.getAttribute('data-phase')).toBe('team')
  })

  it('supports 20s overview phase, introSkipped, and null duration hold without countdown', () => {
    const p20 = makeLineupPresentation({ durationSeconds: 20 }, 'p-20')
    const { container, rerender } = render(
      <SceneView presentation={p20} elapsedMs={2000} remainingMs={18000} />,
    )
    expect(container.querySelector('.obss-sc-lineup')?.getAttribute('data-phase')).toBe('overview')

    rerender(<SceneView presentation={makeLineupPresentation({ durationSeconds: 20, introSkipped: true }, 'p-20')} elapsedMs={200} remainingMs={19800} />)
    expect(container.querySelector('.obss-sc-lineup')?.getAttribute('data-phase')).toBe('team')

    rerender(<SceneView presentation={makeLineupPresentation({ durationSeconds: null, showCountdown: true }, 'p-hold')} elapsedMs={8000} remainingMs={null} />)
    expect(container.querySelector('.obss-sc-lineup')?.getAttribute('data-duration')).toBe('hold')
    expect(container.querySelector('.obss-ln-timer')).toBeNull()
  })

  it('jumps straight to final team state under prefers-reduced-motion', () => {
    mockReducedMotion(true)
    const { container } = render(
      <SceneView presentation={makeLineupPresentation({ durationSeconds: 20 }, 'p-rm')} elapsedMs={100} remainingMs={19900} />,
    )
    expect(container.querySelector('.obss-stage')?.classList.contains('obss-is-settled')).toBe(true)
    expect(container.querySelector('.obss-sc-lineup')?.getAttribute('data-phase')).toBe('team')
  })

  it('hides score, BO label, win target, and "Ván" when wins, bestOf, or gameNumber are null', () => {
    const nullCommon = {
      roundLabel: null,
      gameNumber: null,
      bestOf: null,
      blue: { label: 'Đội Xanh', wins: null, logoKey: null },
      red: { label: 'Đội Đỏ', wins: null, logoKey: null },
    }

    for (const profile of ['safe-16x9', 'direct-16x9', 'cutout-16x9'] as const) {
      const view = render(
        <SceneView
          presentation={makeDraftPresentation({ ...nullCommon, layoutProfile: profile })}
          elapsedMs={0}
          remainingMs={null}
        />,
      )
      const text = view.container.textContent ?? ''
      expect(text).not.toMatch(/\bnull\b/i)
      expect(text).not.toMatch(/BO\d*/i)
      expect(text).not.toMatch(/Ván|VÁN/)
      expect(text).not.toContain('thắng loạt')
      expect(view.container.querySelector('.obss-score')).toBeNull()
      expect(view.container.querySelector('.obss-dp-wins')).toBeNull()
      expect(view.container.querySelector('.obss-cx-wins')).toBeNull()
      view.unmount()
    }

    // BO1 also hides the "Ai thắng N ván trước là thắng loạt" line
    const bo1 = render(
      <SceneView
        presentation={makeDraftPresentation({ layoutProfile: 'safe-16x9', bestOf: 1, gameNumber: 1 })}
        elapsedMs={0}
        remainingMs={null}
      />,
    )
    expect(bo1.container.querySelector('.obss-fx-rule')).toBeNull()
    bo1.unmount()

    const waitView = render(
      <SceneView presentation={makeWaitingPresentation(nullCommon)} elapsedMs={0} remainingMs={null} />,
    )
    expect(waitView.container.textContent).not.toMatch(/\bnull\b|BO|VÁN|Ván/i)
    expect(waitView.container.querySelector('.obss-score')).toBeNull()
    expect(waitView.container.querySelector('.obss-vs')?.textContent).toBe('VS')
    waitView.unmount()

    const lineupView = render(
      <SceneView presentation={makeLineupPresentation(nullCommon)} elapsedMs={6000} remainingMs={4000} />,
    )
    expect(lineupView.container.textContent).not.toMatch(/\bnull\b|BO|VÁN|Ván/i)
    expect(lineupView.container.querySelector('.obss-score')).toBeNull()
    expect(lineupView.container.querySelector('.obss-lh-vs')?.textContent).toBe('VS')
    lineupView.unmount()

    const resultWinNoScore = render(
      <SceneView
        presentation={makeResultPresentation({
          ...nullCommon,
          layoutProfile: 'direct-16x9',
          result: { status: 'game_won', winner: 'blue' },
        })}
        elapsedMs={0}
        remainingMs={null}
      />,
    )
    expect(resultWinNoScore.container.textContent).not.toMatch(/\bnull\b|BO|VÁN|Ván/i)
    expect(resultWinNoScore.container.querySelector('.obss-rs-side')).toBeNull()
    expect(resultWinNoScore.container.querySelector('.obss-dp-wins')).toBeNull()
  })

  it('renders pending RESULT_FRAME neutrally and omits "ván" when gameNumber is null', () => {
    const withGame = render(
      <SceneView
        presentation={makeResultPresentation({
          gameNumber: 2,
          result: { status: 'pending' },
        })}
        elapsedMs={0}
        remainingMs={null}
      />,
    )
    const strip = withGame.container.querySelector('.obss-rs')!
    expect(strip.classList.contains('obss-rs--pending')).toBe(true)
    expect(strip.classList.contains('obss-rs--blue')).toBe(false)
    expect(strip.classList.contains('obss-rs--red')).toBe(false)
    expect(strip.getAttribute('data-winner')).toBeNull()
    expect(withGame.container.querySelector('.obss-rs-title')?.textContent).toBe('Kết quả ván 2')
    expect(withGame.container.textContent).toContain('Đang chờ xác nhận')
    withGame.unmount()

    const withoutGame = render(
      <SceneView
        presentation={makeResultPresentation({
          gameNumber: null,
          bestOf: null,
          blue: { label: 'A', wins: null, logoKey: null },
          red: { label: 'B', wins: null, logoKey: null },
          result: { status: 'pending' },
        })}
        elapsedMs={0}
        remainingMs={null}
      />,
    )
    expect(withoutGame.container.querySelector('.obss-rs-title')?.textContent).toBe('Kết quả')
    expect(withoutGame.container.textContent).not.toMatch(/ván|VÁN/i)
  })

  it('falls back hero art from splash to portrait to name card, including on image load error', () => {
    expect(getSceneStage('Florentino')).not.toBeNull()
    expect(getSceneStage('Capheny')).not.toBeNull()
    expect(getSceneStage('Heino')).not.toBeNull()

    const slots = makeLineupSlots(
      ['Florentino', 'Capheny', 'Heino', 'Violet', 'Zip'],
      ['Yena', 'Murad', 'Ngộ Không', 'Hayate', 'Thane'],
    )
    const { container } = render(
      <SceneView presentation={makeLineupPresentation({ slots })} elapsedMs={6000} remainingMs={4000} />,
    )

    const cards = container.querySelectorAll('.obss-lc')
    // Card 0: Florentino -> splash img directly inside .obss-lc-art
    const floImg = cards[0].querySelector('.obss-lc-art > img.obss-art') as HTMLImageElement | null
    expect(floImg).not.toBeNull()
    for (const i of [1, 2, 7]) {
      fireEvent.error(cards[i].querySelector('.obss-lc-art > img.obss-art')!)
      const portrait = cards[i].querySelector('.obss-lc-art .obss-art--portrait img')
      expect(portrait).not.toBeNull()
      fireEvent.error(portrait!)
    }
    expect(cards[2].querySelector('.obss-art--name span')?.textContent).toBe('Heino')
    expect(cards[7].querySelector('.obss-art--name span')?.textContent).toBe('Ngộ Không')

    // If a splash image fails at runtime, cascade splash -> portrait -> name card
    fireEvent.error(floImg!)
    const floPortrait = cards[0].querySelector('.obss-lc-art .obss-art--portrait img') as HTMLImageElement | null
    expect(floPortrait).not.toBeNull()
    fireEvent.error(floPortrait!)
    expect(cards[0].querySelector('.obss-lc-art .obss-art--name span')?.textContent).toBe('Florentino')
  })

  it('plays the in-game intro once, then keeps only the score bars', () => {
    const draft = makeDraftPresentation()
    if (draft.scene !== 'DRAFT_FRAME') throw new Error('unexpected scene')
    const inGame: Presentation = { ...draft, scene: 'IN_GAME', presentationId: 'p-ingame', payload: draft.payload }

    const intro = render(<SceneView presentation={inGame} elapsedMs={2500} remainingMs={null} />)
    expect(intro.container.querySelector('.obss-stage')?.classList.contains('obss-is-settled')).toBe(false)
    expect(intro.container.querySelector('.obss-ig-intro')?.textContent).toContain('Lôi Đình')
    intro.unmount()

    const settled = render(<SceneView presentation={inGame} elapsedMs={6000} remainingMs={null} />)
    expect(settled.container.querySelector('.obss-stage')?.classList.contains('obss-is-settled')).toBe(true)
    expect(settled.container.querySelector('.obss-ig-bar--top')?.textContent).toContain('Sói Bạc')
    expect(collectSceneImageUrls(inGame)).toHaveLength(2)
  })

  it('uses single-source CUTOUT_HOLES and collects preload URLs per scene', () => {
    expect(CUTOUT_HOLES).toHaveLength(13)
    // Tâm ô cấm đo từ ảnh game: 4 ô đấu giải nằm trong lỗ, ô thứ 5 của đấu rank nằm ngoài.
    const banCenters = { blue: [89, 158, 227, 295, 363], red: [1830, 1762, 1692, 1624, 1556] } as const
    for (const side of ['blue', 'red'] as const) {
      const ban = CUTOUT_HOLES.find((h) => h.id === `ban-${side}`)!
      const inside = banCenters[side].map((c) => c - 26 >= ban.x && c + 26 <= ban.x + ban.w)
      expect(inside).toEqual([true, true, true, true, false])
    }
    const clip = buildCutoutClipPath(CUTOUT_HOLES)
    expect(clip.startsWith("path(evenodd,'M0 0H1920V1080H0Z")).toBe(true)

    const cutoutUrls = collectSceneImageUrls(makeDraftPresentation({ layoutProfile: 'cutout-16x9' }))
    expect(cutoutUrls).toHaveLength(1)

    const directUrls = collectSceneImageUrls(makeDraftPresentation({ layoutProfile: 'direct-16x9' }))
    expect(directUrls).toHaveLength(0)

    const lineupUrls = collectSceneImageUrls(makeLineupPresentation())
    expect(lineupUrls.length).toBeGreaterThanOrEqual(11)
  })
})
