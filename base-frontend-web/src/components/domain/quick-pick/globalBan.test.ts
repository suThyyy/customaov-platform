import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeHeroKey } from '../../../broadcast/v2/lineup/heroSearch'
import {
  availableHeroesForSide,
  computeGlobalBan,
  findGlobalBanConflicts,
  formatUndeclaredGamesNotice,
  formatUsedGamesLabel,
  getGlobalBanStorageKey,
  readGlobalBanSetting,
  writeGlobalBanSetting,
  type GlobalBanGameInput,
  type GlobalBanRosterPlayer,
} from './globalBan'
import type { QuickPickPlayer } from './quickPickLogic'

const ROSTER: GlobalBanRosterPlayer[] = [
  { member_id: 'a1', side: 'a' },
  { member_id: 'a2', side: 'a' },
  { member_id: 'a3', side: 'a' },
  { member_id: 'a4', side: 'a' },
  { member_id: 'a5', side: 'a' },
  { member_id: 'b1', side: 'b' },
  { member_id: 'b2', side: 'b' },
  { member_id: 'b3', side: 'b' },
  { member_id: 'b4', side: 'b' },
  { member_id: 'b5', side: 'b' },
]

const PLAYERS: QuickPickPlayer[] = ROSTER.map((p, i) => ({
  id: p.member_id,
  name: `P${i + 1}`,
  side: p.side,
  slot: (i % 5) + 1,
}))

function game(
  gameNo: number,
  picksA: string[],
  picksB: string[],
  extra: Partial<GlobalBanGameInput> = {},
): GlobalBanGameInput {
  return {
    id: `g-${gameNo}`,
    seriesId: 'series-1',
    gameNo,
    roster: ROSTER,
    assignments: [
      ...picksA.map((hero, i) => ({ member_id: `a${i + 1}`, hero })),
      ...picksB.map((hero, i) => ({ member_id: `b${i + 1}`, hero })),
    ],
    ...extra,
  }
}

describe('globalBan pure logic', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('only supports BO3, BO5 and BO7', () => {
    const g1 = game(1, ['Yena'], ['Tulen'])
    expect(computeGlobalBan({ bestOf: null, seriesId: 'series-1', currentGameNo: 2, earlierGames: [g1] }).supported).toBe(false)
    expect(computeGlobalBan({ bestOf: 1, seriesId: 'series-1', currentGameNo: 2, earlierGames: [g1] }).supported).toBe(false)
    expect(computeGlobalBan({ bestOf: 3, seriesId: 'series-1', currentGameNo: 2, earlierGames: [g1] }).supported).toBe(true)
    expect(computeGlobalBan({ bestOf: 5, seriesId: 'series-1', currentGameNo: 2, earlierGames: [g1] }).supported).toBe(true)
    expect(computeGlobalBan({ bestOf: 7, seriesId: 'series-1', currentGameNo: 2, earlierGames: [g1] }).supported).toBe(true)
  })

  it('tracks used heroes per team so same team is blocked and opponent heroes stay available', () => {
    const res = computeGlobalBan({
      bestOf: 3,
      seriesId: 'series-1',
      currentGameNo: 2,
      earlierGames: [game(1, ['Điêu Thuyền', 'Nakroth'], ['Tulen', 'Violet'])],
    })

    expect(res.supported).toBe(true)
    expect(res.isGame7Normal).toBe(false)
    expect(res.undeclaredGameNos).toEqual([])

    const dieuKey = normalizeHeroKey('dieu thuyen')
    expect(res.usedBySide.a.get(dieuKey)).toEqual({
      key: dieuKey,
      hero: 'Điêu Thuyền',
      gameNos: [1],
    })
    expect(res.usedBySide.a.has(normalizeHeroKey('Tulen'))).toBe(false)
    expect(res.usedBySide.b.has(dieuKey)).toBe(false)
    expect(res.usedBySide.b.get(normalizeHeroKey('tulen'))?.gameNos).toEqual([1])
  })

  it('collects all relevant game numbers when a hero was used in multiple earlier games', () => {
    const res = computeGlobalBan({
      bestOf: 5,
      seriesId: 'series-1',
      currentGameNo: 4,
      earlierGames: [
        game(1, ['Yena'], ['Violet']),
        game(2, ['Nakroth'], ['Tulen']),
        game(3, ['yena'], ['Alice']),
      ],
    })

    const entry = res.usedBySide.a.get(normalizeHeroKey('Yena'))
    expect(entry?.gameNos).toEqual([1, 3])
    expect(formatUsedGamesLabel(entry!.gameNos)).toBe('Đã dùng ván 1, 3')
    expect(formatUsedGamesLabel([1])).toBe('Đã dùng ván 1')
  })

  it('returns to normal rules in game 7 of a BO7, while game 5 of a BO5 still applies', () => {
    const earlierSix = [1, 2, 3, 4, 5, 6].map(n =>
      game(n, [`HeroA${n}`], [`HeroB${n}`]),
    )

    const bo7Game7 = computeGlobalBan({
      bestOf: 7,
      seriesId: 'series-1',
      currentGameNo: 7,
      earlierGames: earlierSix,
    })
    expect(bo7Game7.supported).toBe(true)
    expect(bo7Game7.isGame7Normal).toBe(true)
    expect(bo7Game7.usedBySide.a.size).toBe(0)
    expect(bo7Game7.usedBySide.b.size).toBe(0)
    expect(bo7Game7.undeclaredGameNos).toEqual([])

    const bo7Game6 = computeGlobalBan({
      bestOf: 7,
      seriesId: 'series-1',
      currentGameNo: 6,
      earlierGames: earlierSix.slice(0, 5),
    })
    expect(bo7Game6.isGame7Normal).toBe(false)
    expect(bo7Game6.usedBySide.a.size).toBe(5)

    const bo5Game5 = computeGlobalBan({
      bestOf: 5,
      seriesId: 'series-1',
      currentGameNo: 5,
      earlierGames: earlierSix.slice(0, 4),
    })
    expect(bo5Game5.supported).toBe(true)
    expect(bo5Game5.isGame7Normal).toBe(false)
    expect(bo5Game5.usedBySide.a.size).toBe(4)
    expect(bo5Game5.usedBySide.b.size).toBe(4)
  })

  it('ignores cancelled games and games from another series', () => {
    const res = computeGlobalBan({
      bestOf: 3,
      seriesId: 'series-2',
      currentGameNo: 3,
      currentGameId: 'g-3',
      earlierGames: [
        game(1, ['Yena'], ['Violet'], { id: 'old-1', seriesId: 'series-1' }),
        game(1, ['Nakroth'], ['Tulen'], { id: 's2-1', seriesId: 'series-2' }),
        game(2, ['Florentino'], ['Alice'], { id: 's2-2-cancel', seriesId: 'series-2', cancelled: true }),
        game(3, ['Murad'], ['Krixi'], { id: 'g-3', seriesId: 'series-2' }),
      ],
    })

    expect(res.usedListBySide.a.map(e => e.hero)).toEqual(['Nakroth'])
    expect(res.usedListBySide.b.map(e => e.hero)).toEqual(['Tulen'])
    expect(res.undeclaredGameNos).toEqual([])
  })

  it('reports earlier games lacking declarations and formats the Vietnamese notice', () => {
    const res = computeGlobalBan({
      bestOf: 5,
      seriesId: 'series-1',
      currentGameNo: 3,
      earlierGames: [
        game(1, [], []),
        game(2, ['Yena'], ['Violet']),
      ],
    })

    expect(res.undeclaredGameNos).toEqual([1])
    expect(formatUndeclaredGamesNotice(res.undeclaredGameNos)).toBe(
      'Ván 1 chưa khai tướng nên chưa tính được.',
    )
    expect(res.usedListBySide.a.map(e => e.hero)).toEqual(['Yena'])
    expect(formatUndeclaredGamesNotice([])).toBeNull()
  })

  it('finds conflicts only on players breaking their own team rule and filters random pools per side', () => {
    const gb = computeGlobalBan({
      bestOf: 3,
      seriesId: 'series-1',
      currentGameNo: 2,
      earlierGames: [game(1, ['Điêu Thuyền', 'Nakroth'], ['Tulen'])],
    })

    const conflicts = findGlobalBanConflicts(
      PLAYERS,
      [
        { member_id: 'a1', hero: 'dieu thuyen' },
        { member_id: 'a2', hero: 'Tulen' },
        { member_id: 'b1', hero: 'Điêu Thuyền' },
        { member_id: 'b2', hero: 'Tulen' },
      ],
      gb,
      true,
    )

    expect([...conflicts.keys()]).toEqual(['a1', 'b2'])
    expect(conflicts.get('a1')?.gameNos).toEqual([1])
    expect(conflicts.get('b2')?.gameNos).toEqual([1])
    expect(findGlobalBanConflicts(PLAYERS, [{ member_id: 'a1', hero: 'Điêu Thuyền' }], gb, false).size).toBe(0)

    const catalog = ['Điêu Thuyền', 'Nakroth', 'Tulen', 'Violet']
    expect(availableHeroesForSide(catalog, 'a', gb, true)).toEqual(['Tulen', 'Violet'])
    expect(availableHeroesForSide(catalog, 'b', gb, true)).toEqual(['Điêu Thuyền', 'Nakroth', 'Violet'])
    expect(availableHeroesForSide(catalog, 'a', gb, false)).toEqual(catalog)
  })

  it('persists per-room setting in localStorage with default off and tolerates blocked storage', () => {
    expect(getGlobalBanStorageKey('room-1')).toBe('customaov.quick-pick.global-ban.room:room-1')
    expect(readGlobalBanSetting('room-1')).toBe(false)

    writeGlobalBanSetting('room-1', true)
    expect(localStorage.getItem('customaov.quick-pick.global-ban.room:room-1')).toBe('1')
    expect(readGlobalBanSetting('room-1')).toBe(true)
    expect(readGlobalBanSetting('room-2')).toBe(false)

    writeGlobalBanSetting('room-1', false)
    expect(localStorage.getItem('customaov.quick-pick.global-ban.room:room-1')).toBe('0')
    expect(readGlobalBanSetting('room-1')).toBe(false)

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readGlobalBanSetting('room-1')).toBe(false)
    expect(() => writeGlobalBanSetting('room-1', true)).not.toThrow()
  })
})
