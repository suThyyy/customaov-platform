import { describe, it, expect } from 'vitest'
import { analyze, cleanName, emptyPlayers, fillNames, generate, nextMissing, parseLines, pasteStart, rankDisplayLabel, RANK_CATALOG, score, scoreGap, shareText, swap, teamScore, type QuickPlayer } from './model'

const roster = (): QuickPlayer[] => emptyPlayers().map((p, i) => ({ ...p, name: `Người ${i}`, tier: String((i % 5) + 1), rank: RANK_CATALOG[i][0] }))

describe('Quick Team model', () => {
  it('normalizes whitespace, Unicode and case for duplicate detection', () => {
    const p = roster(); p[0].name = '  MỸ   Anh '; p[1].name = 'mỹ anh'
    expect(cleanName(p[0].name)).toBe('MỸ Anh')
    const info = analyze(p, 'random')
    expect(info.duplicate.slice(0, 3)).toEqual([true, true, false])
    expect(info.valid).toBe(false)
  })

  it('counts missing tier/rank only for named players, but requires all ten to split', () => {
    const p = roster(); p[2].tier = ''; p[3].name = ''; p[3].tier = ''
    const info = analyze(p, 'tier')
    expect(info.missingLevelNamed).toBe(1)
    expect(info.missingLevelAll).toBe(2)
    expect(info.firstEmpty).toBe(3)
    expect(nextMissing(p, 2, 'tier')).toBe(2) // wraps around, skips the unnamed row
    expect(() => generate(p, 'tier')).toThrow()
  })

  it('splits with the smallest possible gap', () => {
    // Tiers 1,1,2,2,3,3,4,4,5,5 => 8+8+4+4+2+2+1+1+0.5+0.5 = 31, best split 15.5 each.
    const p = roster().map((x, i) => ({ ...x, tier: String(Math.floor(i / 2) + 1) }))
    for (let i = 0; i < 5; i++) expect(scoreGap(generate(p, 'tier'))).toBe(0)
    const ranked = roster().map((x, i) => ({ ...x, rank: i === 0 ? 'chien-than' : 'dong-iii' }))
    expect(scoreGap(generate(ranked, 'rank'))).toBe(45 + 4 - 5)
  })

  it('does not repeat the previous Team A when another optimal split exists', () => {
    const p = roster().map(x => ({ ...x, tier: '3' }))
    const first = generate(p, 'tier', undefined, () => 0)
    const next = generate(p, 'tier', first.teamA.map(x => x.id), () => 0)
    expect(next.teamA.map(x => x.id).sort()).not.toEqual(first.teamA.map(x => x.id).sort())
  })

  it('swaps across teams in either order and rejects same-team swaps', () => {
    const result = generate(roster(), 'tier', undefined, () => 0.25), a = result.teamA[0], b = result.teamB[0]
    expect(swap(result, a.id, b.id).teamA[0]).toEqual(b)
    expect(swap(result, b.id, a.id).teamB[0]).toEqual(a)
    expect(() => swap(result, a.id, result.teamA[1].id)).toThrow()
    expect(teamScore(result.teamA, 'tier') + teamScore(result.teamB, 'tier')).toBe(2 * (8 + 4 + 2 + 1 + 0.5))
  })

  it('uses exact catalog endpoints and tier weights', () => {
    expect(RANK_CATALOG).toHaveLength(32); expect(score({ ...roster()[0], rank: 'chien-than' }, 'rank')).toBe(45)
    expect([1, 2, 3, 4, 5].map(t => score({ ...roster()[0], tier: String(t) }, 'tier'))).toEqual([8, 4, 2, 1, 0.5])
    expect(rankDisplayLabel('chien-than')).toBe('Chiến Thần')
    expect(rankDisplayLabel('Chiến thần')).toBe('Chiến Thần')
    expect(rankDisplayLabel('Thách Đấu')).toBe('Thách Đấu')
  })

  it('parses pasted lists: strips numbers and bullets, drops blanks, caps 60 characters', () => {
    expect(parseLines('1. Nam\n2) Hùng\n\n- Thảo  Vy\r\n• Mèo\n10: Gia Bảo\n* x\n+ y')).toEqual(['Nam', 'Hùng', 'Thảo Vy', 'Mèo', 'Gia Bảo', 'x', 'y'])
    expect(parseLines('2026 Champions')).toEqual(['2026 Champions'])
    expect(parseLines('a'.repeat(80))[0]).toHaveLength(60)
  })

  it('fills pasted names from the first empty row and reports overflow', () => {
    const p = emptyPlayers(); p[0].name = 'Có sẵn'
    expect(pasteStart(p, 3)).toBe(1)
    expect(pasteStart(p, 10)).toBe(0)
    const filled = fillNames(p, ['a', 'b', 'c'], 8)
    expect(filled.players.map(x => x.name).slice(8)).toEqual(['a', 'b'])
    expect(filled.placed).toBe(2)
    expect(filled.overflow).toEqual(['c'])
    expect(filled.players[0].name).toBe('Có sẵn')
  })

  it('formats share text like the mock, with optional game room id', () => {
    const result = generate(roster(), 'tier', undefined, () => 0.25)
    const text = shareText(result, true, ' 482913 ').split('\n')
    expect(text.slice(0, 4)).toEqual(['Chia đội nhanh · Theo Tier · Chỉnh tay', 'ID phòng trong game:482913', '', 'Đội Xanh:'])
    expect(text[4]).toBe(`1. ${result.teamA[0].name}`)
    expect(text.slice(9, 11)).toEqual(['', 'Đội Đỏ:'])
    expect(shareText(result, false)).not.toContain('ID phòng')
  })
})
