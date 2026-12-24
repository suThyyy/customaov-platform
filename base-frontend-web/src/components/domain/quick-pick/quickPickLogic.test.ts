import { describe, expect, it } from 'vitest'
import { buildHeroRoleMap } from '../../../broadcast/v2/lineup/heroSearch'
import { HEROES, type HeroRole } from '../../../game-data'
import {
  applyClearSlot,
  applyPickHero,
  applyPickLane,
  applyUndo,
  completeCount,
  createDraftFromRows,
  filterQuickPickHeroes,
  missingNames,
  nextIncompletePlayer,
  resolveAutoLane,
  slotsToQuickPickRows,
  type QuickPickPlayer,
  type QuickPickRow,
} from './quickPickLogic'

const PLAYERS: QuickPickPlayer[] = [
  { id: 'a1', name: 'Kaito', side: 'a', slot: 1 },
  { id: 'a2', name: 'Sói', side: 'a', slot: 2 },
  { id: 'a3', name: 'Mây', side: 'a', slot: 3 },
  { id: 'a4', name: 'Rin', side: 'a', slot: 4 },
  { id: 'a5', name: 'Khiên', side: 'a', slot: 5 },
  { id: 'b1', name: 'An Nhiên', side: 'b', slot: 1 },
  { id: 'b2', name: 'Zero', side: 'b', slot: 2 },
  { id: 'b3', name: 'Huy Hoàng', side: 'b', slot: 3 },
  { id: 'b4', name: 'Bơ', side: 'b', slot: 4 },
  { id: 'b5', name: 'Gấu', side: 'b', slot: 5 },
]

const ROLE_MAP: Map<string, HeroRole> = buildHeroRoleMap(HEROES)

describe('quickPick pure logic', () => {
  it('completeCount and missingNames only count players with both hero and lane', () => {
    const rows: QuickPickRow[] = [
      { member_id: 'a1', hero: 'Yena', lane: 'top' },
      { member_id: 'a2', hero: 'Nakroth', lane: null },
      { member_id: 'a3', hero: null, lane: 'mid' },
      { member_id: 'b1', hero: 'Tulen', lane: 'mid' },
    ]
    expect(completeCount(PLAYERS, rows)).toBe(2)
    expect(missingNames(PLAYERS, rows)).toEqual([
      'Sói',
      'Mây',
      'Rin',
      'Khiên',
      'Zero',
      'Huy Hoàng',
      'Bơ',
      'Gấu',
    ])
  })

  it('fills lane by role order for all 6 roles, including Đỡ đòn (top then support) and first free fallback', () => {
    const empty = createDraftFromRows(PLAYERS, [], 'g1').draft.slots

    expect(resolveAutoLane({ memberId: 'a1', hero: 'Violet', slots: empty, players: PLAYERS, roleMap: ROLE_MAP })).toBe('adc')
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Tulen', slots: empty, players: PLAYERS, roleMap: ROLE_MAP })).toBe('mid')
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Nakroth', slots: empty, players: PLAYERS, roleMap: ROLE_MAP })).toBe('jungle')
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Alice', slots: empty, players: PLAYERS, roleMap: ROLE_MAP })).toBe('support')
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Yena', slots: empty, players: PLAYERS, roleMap: ROLE_MAP })).toBe('top')
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Thane', slots: empty, players: PLAYERS, roleMap: ROLE_MAP })).toBe('top')

    // Đỡ đòn falls back to support when top is taken by a teammate.
    const topTaken = createDraftFromRows(
      PLAYERS,
      [{ member_id: 'a2', hero: 'Yena', lane: 'top' }],
      'g1',
    ).draft.slots
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Thane', slots: topTaken, players: PLAYERS, roleMap: ROLE_MAP })).toBe('support')

    // When both top and support are taken, falls back to first free lane (jungle).
    const topAndSupTaken = createDraftFromRows(
      PLAYERS,
      [
        { member_id: 'a2', hero: 'Yena', lane: 'top' },
        { member_id: 'a3', hero: 'Alice', lane: 'support' },
      ],
      'g1',
    ).draft.slots
    expect(resolveAutoLane({ memberId: 'a1', hero: 'Thane', slots: topAndSupTaken, players: PLAYERS, roleMap: ROLE_MAP })).toBe('jungle')
  })

  it('prefers previousLanes if free in team, otherwise falls back to role then first free', () => {
    const empty = createDraftFromRows(PLAYERS, [], 'g1').draft.slots
    expect(
      resolveAutoLane({
        memberId: 'a1',
        hero: 'Violet',
        slots: empty,
        players: PLAYERS,
        previousLanes: { a1: 'mid' },
        roleMap: ROLE_MAP,
      }),
    ).toBe('mid')

    // Teammate already holds mid -> ignore previousLanes, use Violet's role (adc).
    const midTaken = createDraftFromRows(
      PLAYERS,
      [{ member_id: 'a2', hero: 'Tulen', lane: 'mid' }],
      'g1',
    ).draft.slots
    expect(
      resolveAutoLane({
        memberId: 'a1',
        hero: 'Violet',
        slots: midTaken,
        players: PLAYERS,
        previousLanes: { a1: 'mid' },
        roleMap: ROLE_MAP,
      }),
    ).toBe('adc')
  })

  it('advances within same team first, then crosses to the other team', () => {
    const partial = createDraftFromRows(
      PLAYERS,
      [
        { member_id: 'a2', hero: 'Nakroth', lane: 'jungle' },
        { member_id: 'a3', hero: 'Tulen', lane: 'mid' },
        { member_id: 'a4', hero: 'Violet', lane: 'adc' },
        { member_id: 'a5', hero: 'Alice', lane: 'support' },
      ],
      'g1',
    ).draft.slots

    // From a3, wraps to a1 (same team) before b1.
    expect(nextIncompletePlayer(partial, PLAYERS, 'a3')).toBe('a1')

    // Once team A is full, moves to b1.
    const teamAFull = createDraftFromRows(
      PLAYERS,
      [
        { member_id: 'a1', hero: 'Yena', lane: 'top' },
        { member_id: 'a2', hero: 'Nakroth', lane: 'jungle' },
        { member_id: 'a3', hero: 'Tulen', lane: 'mid' },
        { member_id: 'a4', hero: 'Violet', lane: 'adc' },
        { member_id: 'a5', hero: 'Alice', lane: 'support' },
      ],
      'g1',
    ).draft.slots
    expect(nextIncompletePlayer(teamAFull, PLAYERS, 'a1')).toBe('b1')
  })

  it('10 hero picks from empty complete all 10 slots with zero same-team duplicates', () => {
    let state = createDraftFromRows(PLAYERS, [], 'g1')
    let activeId: string | null = 'a1'
    const picks = [
      'Yena',
      'Nakroth',
      'Liliana',
      'Violet',
      'Grakk',
      'Yena',
      'Tulen',
      'Krixi',
      'Lauriel',
      'Zata',
    ]

    for (const hero of picks) {
      expect(activeId).not.toBeNull()
      const res = applyPickHero({
        state,
        memberId: activeId!,
        hero,
        players: PLAYERS,
        roleMap: ROLE_MAP,
        autoAdvance: true,
      })
      expect(res.changed).toBe(true)
      state = res.state
      activeId = res.nextActiveId
    }

    const rows = slotsToQuickPickRows(state.draft.slots, PLAYERS)
    expect(completeCount(PLAYERS, rows)).toBe(10)
    expect(missingNames(PLAYERS, rows)).toEqual([])

    for (const side of ['a', 'b'] as const) {
      const teamIds = new Set(PLAYERS.filter(p => p.side === side).map(p => p.id))
      const teamRows = rows.filter(r => teamIds.has(r.member_id))
      expect(new Set(teamRows.map(r => r.lane)).size).toBe(5)
      expect(new Set(teamRows.map(r => r.hero)).size).toBe(5)
    }
  })

  it('swaps lanes with teammate (and clears teammate lane if active had none) and never emits duplicates', () => {
    let state = createDraftFromRows(
      PLAYERS,
      [{ member_id: 'a1', hero: 'Tulen', lane: 'mid' }],
      'g1',
    )

    // a2 has no lane -> takes mid from a1 -> a1 becomes laneless.
    const swap1 = applyPickLane({ state, memberId: 'a2', lane: 'mid', players: PLAYERS })
    expect(swap1.changed).toBe(true)
    state = swap1.state
    const rows1 = slotsToQuickPickRows(state.draft.slots, PLAYERS)
    expect(rows1).toEqual([
      { member_id: 'a1', hero: 'Tulen', lane: null },
      { member_id: 'a2', hero: null, lane: 'mid' },
    ])

    // Undo restores a1 to mid and clears a2.
    const undone = applyUndo(state)
    expect(undone.changed).toBe(true)
    expect(slotsToQuickPickRows(undone.state.draft.slots, PLAYERS)).toEqual([
      { member_id: 'a1', hero: 'Tulen', lane: 'mid' },
    ])

    // Picking a teammate's hero is blocked.
    const dupHero = applyPickHero({
      state: undone.state,
      memberId: 'a2',
      hero: 'Tulen',
      players: PLAYERS,
      roleMap: ROLE_MAP,
      autoAdvance: true,
    })
    expect(dupHero.changed).toBe(false)

    // Clear slot works and is undoable.
    const cleared = applyClearSlot(undone.state, 'a1')
    expect(cleared.changed).toBe(true)
    expect(slotsToQuickPickRows(cleared.state.draft.slots, PLAYERS)).toEqual([])
  })

  it('filters by lane role suggestions, toggles showAll, and searches accent-free ignoring lane', () => {
    const catalog = ['Violet', 'Tulen', 'Điêu Thuyền', 'Yena', 'Thane', 'Alice']

    const midSuggested = filterQuickPickHeroes({
      catalog,
      query: '',
      lane: 'mid',
      showAll: false,
      roleMap: ROLE_MAP,
    })
    expect(midSuggested.isSuggestedView).toBe(true)
    expect(midSuggested.heroes).toEqual(['Tulen', 'Điêu Thuyền'])

    const midAll = filterQuickPickHeroes({
      catalog,
      query: '',
      lane: 'mid',
      showAll: true,
      roleMap: ROLE_MAP,
    })
    expect(midAll.isSuggestedView).toBe(false)
    expect(midAll.heroes).toEqual(catalog)

    const searchResult = filterQuickPickHeroes({
      catalog,
      query: 'dieu thuyen',
      lane: 'adc',
      showAll: false,
      roleMap: ROLE_MAP,
    })
    expect(searchResult.isSearching).toBe(true)
    expect(searchResult.heroes).toEqual(['Điêu Thuyền'])
  })
})
