import { describe, expect, it } from 'vitest'
import { SKINS } from '../../platform/skins'
import { ART_POOLS, pickIndex, pickPair, resolvePool } from './artPool'

describe('artPool', () => {
  it('configures valid skin paths with unique entries in both pools', () => {
    expect(ART_POOLS.a.length).toBeGreaterThanOrEqual(8)
    expect(ART_POOLS.b.length).toBeGreaterThanOrEqual(8)
    const all = [...ART_POOLS.a, ...ART_POOLS.b]
    for (const entry of all) {
      expect(SKINS[entry.path], `missing skin ${entry.path}`).toBeTruthy()
      expect(entry.position).toMatch(/^\d+%\s+\d+%$/)
    }
    expect(new Set(all.map(e => e.path)).size).toBe(all.length)
  })

  it('keeps pickIndex stable and bounded', () => {
    expect(pickIndex('room-1', 0)).toBe(0)
    expect(pickIndex('room-1', 1)).toBe(0)
    expect(pickIndex('room-1', -4)).toBe(0)
    expect(pickIndex('room-1', Number.NaN)).toBe(0)
    for (let i = 0; i < 50; i++) {
      const seed = `cup-match-${i}`
      const first = pickIndex(seed, 7)
      expect(first).toBeGreaterThanOrEqual(0)
      expect(first).toBeLessThan(7)
      expect(pickIndex(seed, 7)).toBe(first)
    }
  })

  it('keeps pickPair stable across repeated calls and non-integer turns', () => {
    for (const seed of ['', 'room-alpha', 'tournament-final-2026']) {
      for (const turn of [0, 1, 5, 999_999]) {
        expect(pickPair(seed, turn)).toEqual(pickPair(seed, turn))
      }
      expect(pickPair(seed, 2.9)).toEqual(pickPair(seed, 2))
      expect(pickPair(seed, 2.1)).toEqual(pickPair(seed, 2))
      expect(pickPair(seed, -0.4)).toEqual(pickPair(seed, -1))
      expect(pickPair(seed, Number.NaN)).toEqual(pickPair(seed, 0))
    }
  })

  it('changes both sides on every consecutive turn for many seeds', () => {
    for (let s = 0; s < 80; s++) {
      const seed = `series-${s}`
      for (let turn = 0; turn < 25; turn++) {
        const cur = pickPair(seed, turn)
        const next = pickPair(seed, turn + 1)
        expect(next.a.src).not.toBe(cur.a.src)
        expect(next.b.src).not.toBe(cur.b.src)
      }
    }
  })

  it('spreads across every picture and yields many distinct pairs over 200 seeds', () => {
    const usedA = new Set<string>()
    const usedB = new Set<string>()
    const pairs = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const pair = pickPair(`match-seed-${i}`, 0)
      usedA.add(pair.a.src)
      usedB.add(pair.b.src)
      pairs.add(`${pair.a.src}|${pair.b.src}`)
    }
    expect(usedA.size).toBe(ART_POOLS.a.length)
    expect(usedB.size).toBe(ART_POOLS.b.length)
    expect(pairs.size).toBeGreaterThanOrEqual(60)
  })

  it('filters missing files and keeps a fallback when all files are missing', () => {
    const fallback = { src: '/fallback.jpg', position: '50% 20%' }
    const partial = resolvePool(
      [
        { path: 'missing.jpg', position: '50% 20%' },
        { path: 'ok.jpg', position: '40% 20%' },
      ],
      fallback,
      { 'ok.jpg': '/ok.jpg' },
    )
    expect(partial).toEqual([{ src: '/ok.jpg', position: '40% 20%' }])
    expect(resolvePool([{ path: 'missing.jpg', position: '50% 20%' }], fallback, {})).toEqual([fallback])
  })
})
