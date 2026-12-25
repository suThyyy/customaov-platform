import type { GameLane } from '../../../api/supabase/series'
import type { ControlMember, DraftSlot, Lane, LineupDraft } from '../../../broadcast/v2/contract'
import { LANES } from '../../../broadcast/v2/control/lineup/lanes'
import { normalizeHeroKey, searchHeroes } from '../../../broadcast/v2/lineup/heroSearch'
import {
  createLineupDraftState,
  lineupDraftReducer,
  nextEmptySlot,
  type LineupDraftState,
} from '../../../broadcast/v2/lineup/lineupDraft'
import type { HeroRole } from '../../../game-data'

export interface QuickPickPlayer {
  id: string
  name: string
  side: 'a' | 'b'
  slot: number
  avatar?: string
}

export interface QuickPickRow {
  member_id: string
  hero: string | null
  lane: GameLane | null
}

const LANE_ORDER: readonly GameLane[] = LANES.map(item => item.key)

const ROLE_TO_LANES: Readonly<Record<HeroRole, readonly GameLane[]>> = {
  'Xạ thủ': ['adc'],
  'Pháp sư': ['mid'],
  'Sát thủ': ['jungle'],
  'Trợ thủ': ['support'],
  'Đấu sĩ': ['top'],
  'Đỡ đòn': ['top', 'support'],
}

const LANE_TO_ROLES: Readonly<Record<GameLane, readonly HeroRole[]>> = {
  top: ['Đấu sĩ', 'Đỡ đòn'],
  jungle: ['Sát thủ'],
  mid: ['Pháp sư'],
  adc: ['Xạ thủ'],
  support: ['Trợ thủ', 'Đỡ đòn'],
}

/** Sorts players in board order: the team on the blue side by slot, then the other team by slot. */
export function sortQuickPickPlayers(
  players: readonly QuickPickPlayer[],
  blueSide: 'a' | 'b' = 'a',
): QuickPickPlayer[] {
  return [...players].sort((a, b) => {
    if (a.side !== b.side) return a.side === blueSide ? -1 : 1
    return a.slot - b.slot
  })
}

export function toControlMembers(players: readonly QuickPickPlayer[]): ControlMember[] {
  return sortQuickPickPlayers(players).map(player => ({
    memberId: player.id,
    side: player.side,
    slot: player.slot,
    name: player.name,
  }))
}

export function createDraftFromRows(
  players: readonly QuickPickPlayer[],
  rows: readonly QuickPickRow[],
  resetKey: string,
): LineupDraftState {
  const rowByMember = new Map<string, QuickPickRow>()
  for (const row of rows) {
    if (!rowByMember.has(row.member_id)) {
      rowByMember.set(row.member_id, row)
    }
  }
  const ordered = sortQuickPickPlayers(players)
  const draft: LineupDraft = {
    gameRef: resetKey,
    version: 0,
    updatedAt: null,
    slots: ordered.map(player => {
      const row = rowByMember.get(player.id)
      const hero = row?.hero?.trim() ? row.hero.trim() : null
      const lane = row?.lane ?? null
      return { memberId: player.id, hero, lane }
    }),
  }
  return createLineupDraftState(draft)
}

/** Converts draft slots to server payload rows, omitting empty players and stripping any same-team duplicates. */
export function slotsToQuickPickRows(
  slots: readonly DraftSlot[],
  players: readonly QuickPickPlayer[],
): QuickPickRow[] {
  const sideById = new Map<string, 'a' | 'b'>(players.map(p => [p.id, p.side]))
  const usedHeroes = new Set<string>()
  const usedLanes = new Set<string>()
  const rows: QuickPickRow[] = []

  for (const slot of slots) {
    const side = sideById.get(slot.memberId)
    if (!side) continue
    let hero = slot.hero?.trim() ? slot.hero.trim() : null
    let lane: GameLane | null = slot.lane ?? null

    if (hero) {
      const heroKey = `${side}:${normalizeHeroKey(hero)}`
      if (usedHeroes.has(heroKey)) hero = null
      else usedHeroes.add(heroKey)
    }
    if (lane) {
      const laneKey = `${side}:${lane}`
      if (usedLanes.has(laneKey)) lane = null
      else usedLanes.add(laneKey)
    }
    if (hero !== null || lane !== null) {
      rows.push({ member_id: slot.memberId, hero, lane })
    }
  }
  return rows
}

/** Canonical JSON key for comparing server values and emitted drafts regardless of row order or empty rows. */
export function rowsSignature(rows: readonly QuickPickRow[]): string {
  const normalized = rows
    .map(row => ({
      member_id: row.member_id,
      hero: row.hero?.trim() ? row.hero.trim() : null,
      lane: row.lane ?? null,
    }))
    .filter(row => row.hero !== null || row.lane !== null)
    .sort((a, b) => a.member_id.localeCompare(b.member_id))
  return JSON.stringify(normalized)
}

export function completeCount(
  players: readonly QuickPickPlayer[],
  rows: readonly QuickPickRow[],
): number {
  const rowById = new Map<string, QuickPickRow>()
  for (const row of rows) {
    if (!rowById.has(row.member_id)) rowById.set(row.member_id, row)
  }
  let count = 0
  for (const player of players) {
    const row = rowById.get(player.id)
    if (row?.hero?.trim() && row.lane) count += 1
  }
  return count
}

export function missingNames(
  players: readonly QuickPickPlayer[],
  rows: readonly QuickPickRow[],
): string[] {
  const rowById = new Map<string, QuickPickRow>()
  for (const row of rows) {
    if (!rowById.has(row.member_id)) rowById.set(row.member_id, row)
  }
  const missing: string[] = []
  for (const player of sortQuickPickPlayers(players)) {
    const row = rowById.get(player.id)
    if (!row?.hero?.trim() || !row.lane) {
      missing.push(player.name)
    }
  }
  return missing
}

/** Map of normalized hero key -> teammate display name for heroes already picked on the same team. */
export function teammateUsedHeroMap(
  slots: readonly DraftSlot[],
  players: readonly QuickPickPlayer[],
  activeMemberId: string | null,
): Map<string, string> {
  const map = new Map<string, string>()
  if (!activeMemberId) return map
  const activePlayer = players.find(p => p.id === activeMemberId)
  if (!activePlayer) return map

  const slotById = new Map(slots.map(s => [s.memberId, s]))
  for (const player of players) {
    if (player.side !== activePlayer.side || player.id === activeMemberId) continue
    const hero = slotById.get(player.id)?.hero?.trim()
    if (hero) {
      map.set(normalizeHeroKey(hero), player.name)
    }
  }
  return map
}

/** Map of lane -> teammate display name for lanes currently held by teammates on the same team. */
export function teammateLaneHolders(
  slots: readonly DraftSlot[],
  players: readonly QuickPickPlayer[],
  activeMemberId: string | null,
): Map<GameLane, string> {
  const map = new Map<GameLane, string>()
  if (!activeMemberId) return map
  const activePlayer = players.find(p => p.id === activeMemberId)
  if (!activePlayer) return map

  const slotById = new Map(slots.map(s => [s.memberId, s]))
  for (const player of players) {
    if (player.side !== activePlayer.side || player.id === activeMemberId) continue
    const lane = slotById.get(player.id)?.lane
    if (lane) map.set(lane, player.name)
  }
  return map
}

/**
 * Resolves the lane to auto-fill when picking a hero for a player who currently has no lane:
 * 1. previousLanes[memberId] if free in the team
 * 2. Lane suggested by hero role if free in the team
 * 3. First free lane in standard LANES order
 */
export function resolveAutoLane(params: {
  memberId: string
  hero: string
  slots: readonly DraftSlot[]
  players: readonly QuickPickPlayer[]
  previousLanes?: Readonly<Record<string, GameLane>>
  roleMap?: ReadonlyMap<string, HeroRole>
}): GameLane | null {
  const { memberId, hero, slots, players, previousLanes, roleMap } = params
  const activePlayer = players.find(p => p.id === memberId)
  if (!activePlayer) return null

  const takenLanes = new Set<GameLane>()
  const slotById = new Map(slots.map(s => [s.memberId, s]))
  for (const player of players) {
    if (player.side !== activePlayer.side || player.id === memberId) continue
    const lane = slotById.get(player.id)?.lane
    if (lane) takenLanes.add(lane)
  }

  const prevLane = previousLanes?.[memberId]
  if (prevLane && !takenLanes.has(prevLane)) {
    return prevLane
  }

  const role = roleMap?.get(hero) ?? roleMap?.get(normalizeHeroKey(hero)) ?? null
  if (role) {
    for (const candidate of ROLE_TO_LANES[role]) {
      if (!takenLanes.has(candidate)) return candidate
    }
  }

  for (const lane of LANE_ORDER) {
    if (!takenLanes.has(lane)) return lane
  }
  return null
}

/** Picks the next incomplete player: same team first (wrapping within team), then the other team. */
export function nextIncompletePlayer(
  slots: readonly DraftSlot[],
  players: readonly QuickPickPlayer[],
  currentMemberId: string | null,
): string | null {
  const ordered = sortQuickPickPlayers(players)
  if (ordered.length === 0) return null

  const slotById = new Map(slots.map(s => [s.memberId, s]))
  const current = currentMemberId ? ordered.find(p => p.id === currentMemberId) : null
  const primarySide: 'a' | 'b' = current?.side ?? 'a'
  const secondarySide: 'a' | 'b' = primarySide === 'a' ? 'b' : 'a'

  const toTeamSlots = (side: 'a' | 'b'): DraftSlot[] =>
    ordered
      .filter(p => p.side === side)
      .map(p => slotById.get(p.id) ?? { memberId: p.id, lane: null, hero: null })

  const sameTeamNext = nextEmptySlot(toTeamSlots(primarySide), current?.id ?? null)
  if (sameTeamNext) return sameTeamNext

  return nextEmptySlot(toTeamSlots(secondarySide), null)
}

export function initialActivePlayerId(
  slots: readonly DraftSlot[],
  players: readonly QuickPickPlayer[],
  blueSide: 'a' | 'b' = 'a',
): string | null {
  const ordered = sortQuickPickPlayers(players, blueSide)
  if (ordered.length === 0) return null
  const firstIncomplete = nextEmptySlot(
    ordered.map(p => slots.find(s => s.memberId === p.id) ?? { memberId: p.id, lane: null, hero: null }),
    null,
  )
  return firstIncomplete ?? ordered[0].id
}

export interface PickHeroOutcome {
  state: LineupDraftState
  changed: boolean
  assignedLane: GameLane | null
  nextActiveId: string | null
}

/**
 * Wraps lineupDraftReducer to enforce team-unique heroes, auto-fill missing lane in one undoable step,
 * and compute the next incomplete player when autoAdvance is enabled.
 */
export function applyPickHero(params: {
  state: LineupDraftState
  memberId: string
  hero: string
  players: readonly QuickPickPlayer[]
  previousLanes?: Readonly<Record<string, GameLane>>
  roleMap?: ReadonlyMap<string, HeroRole>
  blockedHeroes?: ReadonlySet<string>
  autoAdvance: boolean
}): PickHeroOutcome {
  const { state, memberId, hero, players, previousLanes, roleMap, blockedHeroes, autoAdvance } = params
  const heroKey = normalizeHeroKey(hero)
  const usedByTeammate = teammateUsedHeroMap(state.draft.slots, players, memberId)
  if (usedByTeammate.has(heroKey) || blockedHeroes?.has(heroKey)) {
    return { state, changed: false, assignedLane: null, nextActiveId: memberId }
  }

  const currentSlot = state.draft.slots.find(s => s.memberId === memberId)
  if (!currentSlot) {
    return { state, changed: false, assignedLane: null, nextActiveId: memberId }
  }

  const resolvedLane =
    currentSlot.lane ??
    resolveAutoLane({
      memberId,
      hero,
      slots: state.draft.slots,
      players,
      previousLanes,
      roleMap,
    })

  const nextState = lineupDraftReducer(state, {
    type: 'ASSIGN_SLOT',
    memberId,
    hero,
    lane: resolvedLane,
  })

  if (nextState === state) {
    return { state, changed: false, assignedLane: currentSlot.lane, nextActiveId: memberId }
  }

  const nextActiveId = autoAdvance
    ? nextIncompletePlayer(nextState.draft.slots, players, memberId) ?? memberId
    : memberId

  return {
    state: nextState,
    changed: true,
    assignedLane: resolvedLane,
    nextActiveId,
  }
}

export function applyPickLane(params: {
  state: LineupDraftState
  memberId: string
  lane: Lane
  players: readonly QuickPickPlayer[]
}): { state: LineupDraftState; changed: boolean } {
  const { state, memberId, lane, players } = params
  const nextState = lineupDraftReducer(state, {
    type: 'ASSIGN_LANE',
    memberId,
    lane,
    members: toControlMembers(players),
  })
  return { state: nextState, changed: nextState !== state }
}

/** Đổi tướng giữa hai đồng đội: có người đang đúng đường quen của mình thì giữ đường, không thì đường đi theo tướng. */
export function keepsOwnLanes(
  idA: string, laneA: GameLane | null | undefined,
  idB: string, laneB: GameLane | null | undefined,
  previousLanes?: Readonly<Record<string, GameLane>>,
): boolean {
  if (!laneA || !laneB) return false
  return previousLanes?.[idA] === laneA || previousLanes?.[idB] === laneB
}

export function applySwapHeroes(params: {
  state: LineupDraftState
  memberIdA: string
  memberIdB: string
  players: readonly QuickPickPlayer[]
  previousLanes?: Readonly<Record<string, GameLane>>
}): { state: LineupDraftState; changed: boolean; carryLanes: boolean } {
  const { state, memberIdA, memberIdB, players, previousLanes } = params
  const sideOf = (id: string) => players.find(p => p.id === id)?.side
  const laneOf = (id: string) => state.draft.slots.find(slot => slot.memberId === id)?.lane
  const carryLanes = !keepsOwnLanes(memberIdA, laneOf(memberIdA), memberIdB, laneOf(memberIdB), previousLanes)
  if (!sideOf(memberIdA) || sideOf(memberIdA) !== sideOf(memberIdB)) return { state, changed: false, carryLanes }
  const nextState = lineupDraftReducer(state, { type: 'SWAP_HEROES', memberIdA, memberIdB, carryLanes })
  return { state: nextState, changed: nextState !== state, carryLanes }
}

export function applyClearSlot(
  state: LineupDraftState,
  memberId: string,
): { state: LineupDraftState; changed: boolean } {
  const nextState = lineupDraftReducer(state, { type: 'CLEAR_SLOT', memberId })
  return { state: nextState, changed: nextState !== state }
}

export function applyUndo(state: LineupDraftState): { state: LineupDraftState; changed: boolean } {
  const nextState = lineupDraftReducer(state, { type: 'UNDO' })
  return { state: nextState, changed: nextState !== state }
}

export interface FilteredHeroes {
  heroes: string[]
  totalCount: number
  isSearching: boolean
  isSuggestedView: boolean
  hasSuggestionsForLane: boolean
}

export function filterQuickPickHeroes(params: {
  catalog: readonly string[]
  query: string
  lane: GameLane | null
  showAll: boolean
  roleMap?: ReadonlyMap<string, HeroRole>
}): FilteredHeroes {
  const { catalog, query, lane, showAll, roleMap } = params
  const allResults = searchHeroes(catalog, '', { roles: roleMap })
  const totalCount = allResults.length
  const trimmedQuery = query.trim()

  if (trimmedQuery) {
    const matched = searchHeroes(catalog, trimmedQuery, { roles: roleMap })
    return {
      heroes: matched.map(item => item.name),
      totalCount,
      isSearching: true,
      isSuggestedView: false,
      hasSuggestionsForLane: false,
    }
  }

  if (lane && roleMap) {
    const allowedRoles = LANE_TO_ROLES[lane]
    const suggested = allResults
      .filter(item => item.role !== null && allowedRoles.includes(item.role))
      .map(item => item.name)
    if (suggested.length > 0) {
      return {
        heroes: showAll ? allResults.map(item => item.name) : suggested,
        totalCount,
        isSearching: false,
        isSuggestedView: !showAll,
        hasSuggestionsForLane: true,
      }
    }
  }

  return {
    heroes: allResults.map(item => item.name),
    totalCount,
    isSearching: false,
    isSuggestedView: false,
    hasSuggestionsForLane: false,
  }
}
