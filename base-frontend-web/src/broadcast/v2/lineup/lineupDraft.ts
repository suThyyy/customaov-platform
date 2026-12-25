import type {
  ControlMember,
  DraftSlot,
  Lane,
  LineupDraft,
  PreviewIssue,
  SourceSide,
} from '../contract'
import { normalizeHeroKey } from './heroSearch'

const TEAM_SIZE = 5
const MAX_HISTORY = 50

export interface LineupDraftState {
  draft: LineupDraft
  history: DraftSlot[][]
  replacedMemberIds: string[]
}

export type LineupDraftAction =
  | { type: 'RESET'; draft: LineupDraft }
  | { type: 'ASSIGN_HERO'; memberId: string; hero: string | null }
  | { type: 'ASSIGN_LANE'; memberId: string; lane: Lane | null; members?: readonly ControlMember[] }
  | { type: 'ASSIGN_SLOT'; memberId: string; lane?: Lane | null; hero?: string | null }
  | { type: 'CLEAR_SLOT'; memberId: string }
  | { type: 'CLEAR_ALL' }
  | { type: 'SWAP_HEROES'; memberIdA: string; memberIdB: string; carryLanes?: boolean }
  | { type: 'UNDO' }
  | { type: 'RECONCILE'; members: readonly ControlMember[] }

export interface ReconcileResult {
  draft: LineupDraft
  keptMemberIds: string[]
  addedMemberIds: string[]
  removedMemberIds: string[]
  hasChanges: boolean
}

export interface TeamMissingCount {
  incompleteSlots: number
  missingHeroes: number
  missingLanes: number
  missingMembers: number
}

export interface LineupValidation {
  valid: boolean
  errors: PreviewIssue[]
  warnings: ('DUPLICATE_HERO' | 'DUPLICATE_LANE')[]
  duplicateHeroes: { hero: string; memberIds: string[] }[]
  duplicateLanes: { side: SourceSide; lane: Lane; memberIds: string[] }[]
}

function cloneSlots(slots: readonly DraftSlot[]): DraftSlot[] {
  return slots.map(slot => ({ memberId: slot.memberId, lane: slot.lane, hero: slot.hero }))
}

function projectSlotsToMembers(
  slots: readonly DraftSlot[],
  members: readonly ControlMember[],
): DraftSlot[] {
  const existingByMember = new Map<string, DraftSlot>()
  for (const slot of slots) {
    if (!existingByMember.has(slot.memberId)) {
      existingByMember.set(slot.memberId, slot)
    }
  }
  const seen = new Set<string>()
  const projected: DraftSlot[] = []
  for (const member of members) {
    if (seen.has(member.memberId)) continue
    seen.add(member.memberId)
    const previous = existingByMember.get(member.memberId)
    projected.push(
      previous
        ? { memberId: member.memberId, lane: previous.lane, hero: previous.hero }
        : { memberId: member.memberId, lane: null, hero: null },
    )
  }
  return projected
}

function pruneCompletedReplaced(
  replacedMemberIds: readonly string[],
  slots: readonly DraftSlot[],
): string[] {
  if (replacedMemberIds.length === 0) return []
  const slotByMember = new Map(slots.map(s => [s.memberId, s]))
  return replacedMemberIds.filter(id => {
    const slot = slotByMember.get(id)
    return Boolean(slot && (!slot.lane || !slot.hero))
  })
}

function pushHistory(history: readonly DraftSlot[][], snapshot: readonly DraftSlot[]): DraftSlot[][] {
  const next = [...history, cloneSlots(snapshot)]
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next
}

export function createLineupDraftState(draft: LineupDraft): LineupDraftState {
  return {
    draft: { ...draft, slots: cloneSlots(draft.slots) },
    history: [],
    replacedMemberIds: [],
  }
}

export function reconcile(
  draft: LineupDraft,
  members: readonly ControlMember[],
): ReconcileResult {
  const existingByMember = new Map<string, DraftSlot>()
  for (const slot of draft.slots) {
    if (!existingByMember.has(slot.memberId)) {
      existingByMember.set(slot.memberId, slot)
    }
  }

  const keptMemberIds: string[] = []
  const addedMemberIds: string[] = []
  const nextMemberIds = new Set<string>()
  const nextSlots: DraftSlot[] = []

  for (const member of members) {
    if (nextMemberIds.has(member.memberId)) continue
    nextMemberIds.add(member.memberId)

    const previous = existingByMember.get(member.memberId)
    if (previous) {
      keptMemberIds.push(member.memberId)
      nextSlots.push({
        memberId: member.memberId,
        lane: previous.lane,
        hero: previous.hero,
      })
    } else {
      addedMemberIds.push(member.memberId)
      nextSlots.push({
        memberId: member.memberId,
        lane: null,
        hero: null,
      })
    }
  }

  const removedMemberIds: string[] = []
  for (const memberId of existingByMember.keys()) {
    if (!nextMemberIds.has(memberId)) {
      removedMemberIds.push(memberId)
    }
  }

  return {
    draft: {
      ...draft,
      slots: nextSlots,
    },
    keptMemberIds,
    addedMemberIds,
    removedMemberIds,
    hasChanges: addedMemberIds.length > 0 || removedMemberIds.length > 0,
  }
}

export function lineupDraftReducer(
  state: LineupDraftState,
  action: LineupDraftAction,
): LineupDraftState {
  switch (action.type) {
    case 'RESET':
      return createLineupDraftState(action.draft)

    case 'ASSIGN_HERO': {
      const index = state.draft.slots.findIndex(s => s.memberId === action.memberId)
      if (index < 0) return state
      const current = state.draft.slots[index]
      const nextHero = action.hero?.trim() ? action.hero.trim() : null
      if (current.hero === nextHero) return state

      const nextSlots = cloneSlots(state.draft.slots)
      nextSlots[index] = { ...current, hero: nextHero }
      return {
        ...state,
        draft: { ...state.draft, slots: nextSlots },
        history: pushHistory(state.history, state.draft.slots),
        replacedMemberIds: pruneCompletedReplaced(state.replacedMemberIds, nextSlots),
      }
    }

    case 'ASSIGN_LANE': {
      const index = state.draft.slots.findIndex(s => s.memberId === action.memberId)
      if (index < 0) return state
      const current = state.draft.slots[index]
      if (current.lane === action.lane) return state

      const nextSlots = cloneSlots(state.draft.slots)
      if (action.lane !== null && action.members) {
        const activeMember = action.members.find(m => m.memberId === action.memberId)
        if (activeMember) {
          const sameTeamIds = new Set(
            action.members
              .filter(m => m.side === activeMember.side && m.memberId !== action.memberId)
              .map(m => m.memberId),
          )
          const mateIndex = nextSlots.findIndex(
            s => sameTeamIds.has(s.memberId) && s.lane === action.lane,
          )
          if (mateIndex >= 0) {
            nextSlots[mateIndex] = { ...nextSlots[mateIndex], lane: current.lane }
          }
        }
      }
      nextSlots[index] = { ...current, lane: action.lane }
      return {
        ...state,
        draft: { ...state.draft, slots: nextSlots },
        history: pushHistory(state.history, state.draft.slots),
        replacedMemberIds: pruneCompletedReplaced(state.replacedMemberIds, nextSlots),
      }
    }

    case 'ASSIGN_SLOT': {
      const index = state.draft.slots.findIndex(s => s.memberId === action.memberId)
      if (index < 0) return state
      const current = state.draft.slots[index]
      const nextLane = action.lane !== undefined ? action.lane : current.lane
      const nextHero =
        action.hero !== undefined
          ? action.hero?.trim()
            ? action.hero.trim()
            : null
          : current.hero
      if (current.lane === nextLane && current.hero === nextHero) return state

      const nextSlots = cloneSlots(state.draft.slots)
      nextSlots[index] = { ...current, lane: nextLane, hero: nextHero }
      return {
        ...state,
        draft: { ...state.draft, slots: nextSlots },
        history: pushHistory(state.history, state.draft.slots),
        replacedMemberIds: pruneCompletedReplaced(state.replacedMemberIds, nextSlots),
      }
    }

    case 'CLEAR_SLOT': {
      const index = state.draft.slots.findIndex(s => s.memberId === action.memberId)
      if (index < 0) return state
      const current = state.draft.slots[index]
      if (current.lane === null && current.hero === null) return state

      const nextSlots = cloneSlots(state.draft.slots)
      nextSlots[index] = { memberId: current.memberId, lane: null, hero: null }
      return {
        ...state,
        draft: { ...state.draft, slots: nextSlots },
        history: pushHistory(state.history, state.draft.slots),
      }
    }

    case 'CLEAR_ALL': {
      if (state.draft.slots.every(s => s.lane === null && s.hero === null)) return state
      const nextSlots = state.draft.slots.map(s => ({
        memberId: s.memberId,
        lane: null,
        hero: null,
      }))
      return {
        ...state,
        draft: { ...state.draft, slots: nextSlots },
        history: pushHistory(state.history, state.draft.slots),
      }
    }

    case 'SWAP_HEROES': {
      if (action.memberIdA === action.memberIdB) return state
      const indexA = state.draft.slots.findIndex(s => s.memberId === action.memberIdA)
      const indexB = state.draft.slots.findIndex(s => s.memberId === action.memberIdB)
      if (indexA < 0 || indexB < 0) return state

      const slotA = state.draft.slots[indexA]
      const slotB = state.draft.slots[indexB]
      if (slotA.hero === slotB.hero) return state

      const nextSlots = cloneSlots(state.draft.slots)
      nextSlots[indexA] = { ...slotA, hero: slotB.hero, lane: action.carryLanes ? slotB.lane : slotA.lane }
      nextSlots[indexB] = { ...slotB, hero: slotA.hero, lane: action.carryLanes ? slotA.lane : slotB.lane }
      return {
        ...state,
        draft: { ...state.draft, slots: nextSlots },
        history: pushHistory(state.history, state.draft.slots),
        replacedMemberIds: pruneCompletedReplaced(state.replacedMemberIds, nextSlots),
      }
    }

    case 'UNDO': {
      if (state.history.length === 0) return state
      const previousSlots = cloneSlots(state.history[state.history.length - 1])
      return {
        ...state,
        draft: { ...state.draft, slots: previousSlots },
        history: state.history.slice(0, -1),
        replacedMemberIds: pruneCompletedReplaced(state.replacedMemberIds, previousSlots),
      }
    }

    case 'RECONCILE': {
      const result = reconcile(state.draft, action.members)
      const sameOrder =
        state.draft.slots.length === result.draft.slots.length &&
        state.draft.slots.every((s, i) => s.memberId === result.draft.slots[i].memberId)
      if (!result.hasChanges && sameOrder) return state

      const nextHistory = state.history.map(snapshot =>
        projectSlotsToMembers(snapshot, action.members),
      )
      const mergedReplaced = Array.from(
        new Set([...state.replacedMemberIds, ...result.addedMemberIds]),
      )
      return {
        draft: result.draft,
        history: nextHistory,
        replacedMemberIds: pruneCompletedReplaced(mergedReplaced, result.draft.slots),
      }
    }
  }
}

export function nextEmptySlot(
  slots: readonly DraftSlot[],
  currentMemberId?: string | null,
): string | null {
  if (slots.length === 0) return null
  const currentIndex = currentMemberId
    ? slots.findIndex(slot => slot.memberId === currentMemberId)
    : -1
  const startIndex = currentIndex >= 0 ? (currentIndex + 1) % slots.length : 0

  for (let offset = 0; offset < slots.length; offset++) {
    const slot = slots[(startIndex + offset) % slots.length]
    if (!slot.hero || !slot.lane) return slot.memberId
  }
  return null
}

export function countMissingByTeam(
  draft: Pick<LineupDraft, 'slots'>,
  members: readonly ControlMember[],
): Record<SourceSide, TeamMissingCount> {
  const slotByMember = new Map<string, DraftSlot>()
  for (const slot of draft.slots) {
    if (!slotByMember.has(slot.memberId)) {
      slotByMember.set(slot.memberId, slot)
    }
  }

  const result: Record<SourceSide, TeamMissingCount> = {
    a: { incompleteSlots: 0, missingHeroes: 0, missingLanes: 0, missingMembers: 0 },
    b: { incompleteSlots: 0, missingHeroes: 0, missingLanes: 0, missingMembers: 0 },
  }

  const counts: Record<SourceSide, number> = { a: 0, b: 0 }
  const seen = new Set<string>()

  for (const member of members) {
    if (seen.has(member.memberId)) continue
    seen.add(member.memberId)
    counts[member.side] += 1

    const slot = slotByMember.get(member.memberId)
    const missingHero = !slot?.hero?.trim()
    const missingLane = !slot?.lane
    if (missingHero) result[member.side].missingHeroes += 1
    if (missingLane) result[member.side].missingLanes += 1
    if (missingHero || missingLane) result[member.side].incompleteSlots += 1
  }

  result.a.missingMembers = Math.max(0, TEAM_SIZE - counts.a)
  result.b.missingMembers = Math.max(0, TEAM_SIZE - counts.b)
  return result
}

export function validateLineupDraft(
  draft: Pick<LineupDraft, 'slots'>,
  members: readonly ControlMember[],
): LineupValidation {
  const errors: PreviewIssue[] = []
  const memberById = new Map<string, ControlMember>()
  const duplicateMemberIds = new Set<string>()
  const sideCounts: Record<SourceSide, number> = { a: 0, b: 0 }

  for (const member of members) {
    if (memberById.has(member.memberId)) {
      duplicateMemberIds.add(member.memberId)
      continue
    }
    memberById.set(member.memberId, member)
    sideCounts[member.side] += 1
  }

  const slotByMember = new Map<string, DraftSlot>()
  for (const slot of draft.slots) {
    if (slotByMember.has(slot.memberId)) {
      duplicateMemberIds.add(slot.memberId)
      continue
    }
    slotByMember.set(slot.memberId, slot)
    if (!memberById.has(slot.memberId)) {
      errors.push({ code: 'INVALID_LINEUP', memberId: slot.memberId })
    }
  }

  for (const memberId of duplicateMemberIds) {
    errors.push({ code: 'INVALID_LINEUP', memberId })
  }

  if (sideCounts.a !== TEAM_SIZE || sideCounts.b !== TEAM_SIZE) {
    errors.push({ code: 'INVALID_LINEUP' })
  }

  const heroOwners = new Map<string, { label: string; memberIds: string[] }>()
  const laneOwners: Record<SourceSide, Map<Lane, string[]>> = {
    a: new Map(),
    b: new Map(),
  }

  for (const member of memberById.values()) {
    const slot = slotByMember.get(member.memberId)
    const missing: ('lane' | 'hero')[] = []
    const hero = slot?.hero?.trim() || null
    const lane = slot?.lane ?? null

    if (!lane) missing.push('lane')
    if (!hero) missing.push('hero')
    if (missing.length > 0) {
      errors.push({ code: 'INCOMPLETE_LINEUP', memberId: member.memberId, missing })
    }

    if (hero) {
      const key = normalizeHeroKey(hero)
      const entry = heroOwners.get(key)
      if (entry) {
        entry.memberIds.push(member.memberId)
      } else {
        heroOwners.set(key, { label: hero, memberIds: [member.memberId] })
      }
    }

    if (lane) {
      const list = laneOwners[member.side].get(lane)
      if (list) {
        list.push(member.memberId)
      } else {
        laneOwners[member.side].set(lane, [member.memberId])
      }
    }
  }

  const duplicateHeroes: { hero: string; memberIds: string[] }[] = []
  for (const entry of heroOwners.values()) {
    if (entry.memberIds.length > 1) {
      duplicateHeroes.push({ hero: entry.label, memberIds: entry.memberIds })
    }
  }

  const duplicateLanes: { side: SourceSide; lane: Lane; memberIds: string[] }[] = []
  for (const side of ['a', 'b'] as const) {
    for (const [lane, memberIds] of laneOwners[side].entries()) {
      if (memberIds.length > 1) {
        duplicateLanes.push({ side, lane, memberIds })
      }
    }
  }

  const warnings: ('DUPLICATE_HERO' | 'DUPLICATE_LANE')[] = []
  if (duplicateHeroes.length > 0) warnings.push('DUPLICATE_HERO')
  if (duplicateLanes.length > 0) warnings.push('DUPLICATE_LANE')

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    duplicateHeroes,
    duplicateLanes,
  }
}
