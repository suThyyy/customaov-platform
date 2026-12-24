import { describe, expect, it } from 'vitest'
import heroIds from '../../game-data/hero-ids.json'
import { HEROES } from './index'

describe('hero_id của game', () => {
  it('chỉ trỏ tới tướng có thật, mỗi số dùng một lần', () => {
    const known = new Set(HEROES.map(hero => hero.id))
    const entries = Object.entries(heroIds)
    expect(entries.length).toBeGreaterThanOrEqual(59)
    expect(entries.filter(([slug]) => !known.has(slug))).toEqual([])
    expect(new Set(entries.map(([, id]) => id)).size).toBe(entries.length)
    for (const [, id] of entries) expect(Number.isInteger(id) && id > 0).toBe(true)
  })
})
