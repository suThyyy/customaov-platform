import { describe, expect, it } from 'vitest'
import { DEFAULT_TIER_SCORES, splitOptimal5v5 } from '@customaov/team-core'
import {
  ULTIMATE_DEMO_PLAYERS,
  createUltimatePlan,
  createUltimateTeams,
  seededRandom,
} from './ultimatePlan'

describe('ultimatePlan', () => {
  it.each(['ilumia', 'evita'] as const)('%s lộ đủ 10 slot đúng một lần', preset => {
    const plan = createUltimatePlan(preset)
    expect(plan.entries).toHaveLength(10)
    expect(plan.entries.map(entry => entry.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(new Set(plan.entries.map(entry => `${entry.team}-${entry.slot}`)).size).toBe(10)
    expect(plan.entries.map(entry => entry.revealAt)).toEqual([...plan.entries.map(entry => entry.revealAt)].sort((a, b) => a - b))
  })

  it.each(['ilumia', 'evita'] as const)('%s kết thúc dưới 4 giây', preset => {
    const plan = createUltimatePlan(preset)
    expect(plan.totalMs).toBeLessThanOrEqual(4000)
    expect(plan.totalMs).toBeGreaterThan(0)
  })

  it('reduced-motion bỏ toàn bộ thời gian chờ và vẫn giữ đủ kết quả', () => {
    const plan = createUltimatePlan('evita', true)
    expect(plan.totalMs).toBe(0)
    expect(plan.entries).toHaveLength(10)
    expect(plan.entries.every(entry => entry.revealAt === 0)).toBe(true)
  })

  it('đội mẫu khớp trực tiếp với team-core ở mode tier và RNG cố định', () => {
    const expected = splitOptimal5v5(ULTIMATE_DEMO_PLAYERS, {
      mode: 'tier',
      score: player => Number(DEFAULT_TIER_SCORES[player.tier]),
      random: seededRandom(),
    })
    const actual = createUltimateTeams()
    expect(actual.teamA.map(player => player.id)).toEqual(expected.teamA.map(player => player.id))
    expect(actual.teamB.map(player => player.id)).toEqual(expected.teamB.map(player => player.id))
    expect(actual.mode).toBe('tier')
  })
})
