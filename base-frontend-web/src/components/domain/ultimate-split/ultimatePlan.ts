import { DEFAULT_TIER_SCORES, splitOptimal5v5 } from '@customaov/team-core'

export type UltimatePreset = 'ilumia' | 'evita'

export interface UltimateDemoPlayer {
  id: string
  name: string
  tier: '1' | '2' | '3' | '4' | '5'
}

export interface UltimatePlanEntry extends UltimateDemoPlayer {
  team: 'blue' | 'red'
  slot: number
  order: number
  revealAt: number
}

export interface UltimatePlan {
  preset: UltimatePreset
  entries: UltimatePlanEntry[]
  castMs: number
  travelMs: number
  staggerMs: number
  revealMs: number
  settleMs: number
  totalMs: number
}

export const ULTIMATE_DEMO_PLAYERS: readonly UltimateDemoPlayer[] = [
  { id: 'ult-01', name: 'Bắp Rang Mid', tier: '1' },
  { id: 'ult-02', name: 'Cá Mập Đi Bộ', tier: '1' },
  { id: 'ult-03', name: 'Trà Đào Full Đá', tier: '2' },
  { id: 'ult-04', name: 'Út Khờ Gánh Team', tier: '2' },
  { id: 'ult-05', name: 'Bún Bò Không Hành', tier: '3' },
  { id: 'ult-06', name: 'Mèo Mướp Đi Rừng', tier: '3' },
  { id: 'ult-07', name: 'Khoai Tây Núp Bụi', tier: '4' },
  { id: 'ult-08', name: 'Cơm Tấm Thêm Trứng', tier: '4' },
  { id: 'ult-09', name: 'Chú Tư Mất Sóng', tier: '5' },
  { id: 'ult-10', name: 'Bé Na Canh Caesar', tier: '5' },
] as const

/** RNG cố định để demo, test và GIF luôn cho cùng một đội hình. */
export function seededRandom(seed = 0xa0f2026): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

export function createUltimateTeams(players: readonly UltimateDemoPlayer[] = ULTIMATE_DEMO_PLAYERS) {
  return splitOptimal5v5(players, {
    mode: 'tier',
    score: player => Number(DEFAULT_TIER_SCORES[player.tier]),
    random: seededRandom(),
  })
}

const TIMING = {
  ilumia: { castMs: 480, travelMs: 420, staggerMs: 70, revealMs: 360, settleMs: 520 },
  evita: { castMs: 620, travelMs: 260, staggerMs: 160, revealMs: 360, settleMs: 480 },
} as const

export function createUltimatePlan(preset: UltimatePreset, reducedMotion = false): UltimatePlan {
  const teams = createUltimateTeams()
  const interleaved = Array.from({ length: 5 }, (_, slot) => [
    { ...teams.teamA[slot], team: 'blue' as const, slot: slot + 1 },
    { ...teams.teamB[slot], team: 'red' as const, slot: slot + 1 },
  ]).flat()
  const timing = TIMING[preset]
  if (reducedMotion) {
    return {
      preset,
      entries: interleaved.map((entry, order) => ({ ...entry, order, revealAt: 0 })),
      castMs: 0,
      travelMs: 0,
      staggerMs: 0,
      revealMs: 0,
      settleMs: 0,
      totalMs: 0,
    }
  }
  const totalMs = timing.castMs + timing.travelMs + (interleaved.length - 1) * timing.staggerMs + timing.revealMs + timing.settleMs
  return {
    preset,
    entries: interleaved.map((entry, order) => ({
      ...entry,
      order,
      revealAt: timing.castMs + timing.travelMs + order * timing.staggerMs,
    })),
    ...timing,
    totalMs,
  }
}

export function ultimateTeamScore(players: readonly UltimateDemoPlayer[]): number {
  return players.reduce((sum, player) => sum + Number(DEFAULT_TIER_SCORES[player.tier]), 0)
}
