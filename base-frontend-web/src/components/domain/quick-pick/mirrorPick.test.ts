import { describe, expect, it } from 'vitest'
import {
  drawUniqueHeroes,
  findMirrorConflicts,
  opponentHeroKeys,
  requiresUniqueHeroes,
} from './mirrorPick'
import type { QuickPickPlayer } from './quickPickLogic'

const PLAYERS: QuickPickPlayer[] = [
  { id: 'a1', name: 'Kaito', side: 'a', slot: 1 },
  { id: 'a2', name: 'Sói', side: 'a', slot: 2 },
  { id: 'b1', name: 'Zero', side: 'b', slot: 1 },
  { id: 'b2', name: 'Bơ', side: 'b', slot: 2 },
]
const slot = (memberId: string, hero: string | null) => ({ memberId, hero, lane: null })
const keep = <T,>(items: T[]) => items
const reverse = <T,>(items: T[]) => [...items].reverse()

describe('requiresUniqueHeroes', () => {
  it('applies to serious rooms only', () => {
    expect(requiresUniqueHeroes('tryhard')).toBe(true)
    expect(requiresUniqueHeroes('fun')).toBe(false)
    expect(requiresUniqueHeroes(null)).toBe(false)
  })
})

describe('opponentHeroKeys', () => {
  it('returns only heroes of the other team, ignoring accents and case', () => {
    const slots = [slot('a1', 'Yena'), slot('b1', 'Điêu Thuyền'), slot('b2', ' ')]
    expect([...opponentHeroKeys(slots, PLAYERS, 'a')]).toHaveLength(1)
    expect([...opponentHeroKeys(slots, PLAYERS, 'b')]).toHaveLength(1)
    expect(opponentHeroKeys(slots, PLAYERS, null).size).toBe(0)
  })
})

describe('findMirrorConflicts', () => {
  it('marks both players holding the same hero across teams', () => {
    const rows = [
      { member_id: 'a1', hero: 'Yena' },
      { member_id: 'a2', hero: 'Murad' },
      { member_id: 'b1', hero: 'yena ' },
    ]
    expect([...findMirrorConflicts(PLAYERS, rows)].sort()).toEqual(['a1', 'b1'])
  })

  it('does not treat a duplicate inside one team as a mirror pick', () => {
    const rows = [{ member_id: 'a1', hero: 'Yena' }, { member_id: 'a2', hero: 'Yena' }]
    expect(findMirrorConflicts(PLAYERS, rows).size).toBe(0)
  })
})

describe('drawUniqueHeroes', () => {
  const need = { a: 2, b: 2 }

  it('never gives both teams the same hero', () => {
    const pool = ['h1', 'h2', 'h3', 'h4']
    const drawn = drawUniqueHeroes({ a: pool, b: pool }, need, keep)!
    expect(new Set([...drawn.a, ...drawn.b]).size).toBe(4)
  })

  it.each([['kept', keep], ['reversed', reverse]])('leaves enough heroes for the other team (%s order)', (_, order) => {
    const drawn = drawUniqueHeroes({ a: ['h1', 'h2', 'h3', 'h4'], b: ['h1', 'h2'] }, need, order)!
    expect([...drawn.a].sort()).toEqual(['h3', 'h4'])
    expect([...drawn.b].sort()).toEqual(['h1', 'h2'])
  })

  it('returns null when the two teams cannot be filled without a duplicate', () => {
    const pool = ['h1', 'h2', 'h3']
    expect(drawUniqueHeroes({ a: pool, b: pool }, need, keep)).toBeNull()
    expect(drawUniqueHeroes({ a: ['h1', 'h2'], b: ['h3'] }, need, keep)).toBeNull()
  })
})
