import {
  SCHEMA_VERSION,
  type BroadcastApi,
  type BroadcastContext,
  type Command,
  type ControlState,
  type DisplaySide,
  type DraftSlot,
  type Lane,
  type LineupDraft,
  type LineupPayload,
  type LineupSlot,
  type OutputPresence,
  type OutputState,
  type OutputTransport,
  type Presentation,
  type PreviewIssue,
  type PreviewRequest,
  type PreviewResult,
  type Scene,
  type ScenePayload,
  type SourceSide,
  type TeamView,
  type WaitingSlot,
} from '../contract'
import { featureOn } from '../../../platform/store'
import { BroadcastApiError } from '../errors'
import type { BroadcastSource, BroadcastSourceMatch, GetBroadcastSource } from './source'

export type { BroadcastSource, BroadcastSourceMatch, BroadcastSourceTarget, GetBroadcastSource } from './source'

const CHANNEL_PREFIX = 'customaov.broadcast.v2.channel.'
const GRANT_PREFIX = 'customaov.broadcast.v2.grant.'
const PRESENCE_PREFIX = 'customaov.broadcast.v2.presence.'
const OUTPUT_TTL_MS = 60_000
const MAX_OUTPUTS = 8
const MAX_COMMAND_RECEIPTS = 50
const VALID_OUTPUT_STATES = new Set<OutputState>(['rendered', 'hidden', 'suppressed', 'error'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STORAGE_MUTEXES = new WeakMap<Storage, Map<string, Promise<void>>>()

interface SourceSnapshot {
  context: BroadcastContext
  bestOf: number | null
  teams: Record<SourceSide, { label: string; wins: number | null }>
  membersKey: string
  waitingKey: string
  resultKey: string
}

interface StoredPublished {
  context: BroadcastContext
  presentation: Presentation | null
  replayPresentationId: string | null
  replayPayload: LineupPayload | null
  snapshot: SourceSnapshot
}

type RoomSlotSnapshot = Record<string, { lane: Lane | null; hero: string | null }>

interface StoredChannel {
  id: string
  kind: 'room' | 'tournament'
  label: string
  status: 'active' | 'ended'
  revision: number
  grant: string | null
  published: StoredPublished | null
  drafts: Record<string, LineupDraft>
  /** Room assignments captured when a draft was saved, so newer room edits supersede old saved drafts. */
  draftRoomSnapshots?: Record<string, RoomSlotSnapshot>
  commands: Record<string, { fingerprint: string }>
  commandOrder: string[]
  outputs: OutputPresence[]
}

export interface MockBroadcastOptions {
  getSource: GetBroadcastSource
  now?: () => number
  storage?: Storage
  uuid?: () => string
}

function stableHash(value: unknown): string {
  const str = JSON.stringify(value)
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01000193)
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

function sameContext(a: BroadcastContext, b: BroadcastContext): boolean {
  return a.roomId === b.roomId && a.gameRef === b.gameRef
}

function mapSide(side: SourceSide, swapSides: boolean): DisplaySide {
  if (!swapSides) return side === 'a' ? 'blue' : 'red'
  return side === 'a' ? 'red' : 'blue'
}

function buildTeamViews(
  match: BroadcastSourceMatch,
  swapSides: boolean,
): { blue: TeamView; red: TeamView } {
  const aSide: TeamView = {
    label: match.teams.a.label,
    wins: match.bestOf === null ? null : match.teams.a.wins,
    logoKey: match.teams.a.logoKey ?? null,
  }
  const bSide: TeamView = {
    label: match.teams.b.label,
    wins: match.bestOf === null ? null : match.teams.b.wins,
    logoKey: match.teams.b.logoKey ?? null,
  }
  return swapSides ? { blue: bSide, red: aSide } : { blue: aSide, red: bSide }
}

function extractRoomSlots(match: BroadcastSourceMatch): DraftSlot[] {
  return match.initialDraftSlots
    ? match.initialDraftSlots.map((s) => ({
        memberId: s.memberId,
        lane: s.lane ?? null,
        hero: s.hero ? s.hero.trim() : null,
      }))
    : match.members.map((m) => ({
        memberId: m.memberId,
        lane: m.lane ?? null,
        hero: m.hero ? m.hero.trim() : null,
      }))
}

function captureRoomSlotSnapshot(match: BroadcastSourceMatch): RoomSlotSnapshot {
  const snap: RoomSlotSnapshot = {}
  for (const s of extractRoomSlots(match)) {
    snap[s.memberId] = { lane: s.lane, hero: s.hero }
  }
  return snap
}

function hasNewerRoomAssignments(
  match: BroadcastSourceMatch,
  roomSnapshot: RoomSlotSnapshot | undefined,
): boolean {
  const roomSlots = extractRoomSlots(match)
  if (!roomSnapshot) {
    // Legacy draft saved before Quick Pick: any room assignment supersedes it.
    return roomSlots.some((s) => s.lane !== null || Boolean(s.hero))
  }
  for (const slot of roomSlots) {
    const prev = roomSnapshot[slot.memberId] ?? { lane: null, hero: null }
    if (prev.lane !== slot.lane || prev.hero !== slot.hero) {
      return true
    }
  }
  return false
}

function buildMigratedDraft(
  record: StoredChannel,
  match: BroadcastSourceMatch,
): LineupDraft | null {
  if (record.drafts[match.context.gameRef]) return null
  if (!match.previousGameRef || match.members.length === 0) return null
  const prevDraft = record.drafts[match.previousGameRef]
  if (!prevDraft) return null
  if (hasNewerRoomAssignments(match, record.draftRoomSnapshots?.[match.previousGameRef])) {
    return null
  }

  const prevSlotMap = new Map(prevDraft.slots.map((s) => [s.memberId, s]))
  const migratedSlots: DraftSlot[] = match.members.map((m) => {
    const prev = prevSlotMap.get(m.memberId)
    return prev
      ? { memberId: m.memberId, lane: prev.lane, hero: prev.hero }
      : { memberId: m.memberId, lane: null, hero: null }
  })

  return {
    gameRef: match.context.gameRef,
    version: prevDraft.version,
    slots: migratedSlots,
    updatedAt: prevDraft.updatedAt,
  }
}

function migrateDraftInRecord(
  record: StoredChannel,
  match: BroadcastSourceMatch,
): boolean {
  const migrated = buildMigratedDraft(record, match)
  if (!migrated || !match.previousGameRef) return false
  record.drafts[match.context.gameRef] = migrated
  delete record.drafts[match.previousGameRef]
  if (record.draftRoomSnapshots?.[match.previousGameRef]) {
    record.draftRoomSnapshots[match.context.gameRef] =
      record.draftRoomSnapshots[match.previousGameRef]
    delete record.draftRoomSnapshots[match.previousGameRef]
  }
  return true
}

function resolveInitialDraft(
  match: BroadcastSourceMatch,
  stored: LineupDraft | undefined,
  roomSnapshot?: RoomSlotSnapshot,
): LineupDraft {
  if (
    stored &&
    stored.gameRef === match.context.gameRef &&
    !hasNewerRoomAssignments(match, roomSnapshot)
  ) {
    return stored
  }
  return {
    gameRef: match.context.gameRef,
    version: 0,
    slots: extractRoomSlots(match),
    updatedAt: null,
  }
}

function findMatchForContext(
  source: BroadcastSource,
  context: BroadcastContext,
): BroadcastSourceMatch | null {
  if (source.editing) {
    if (sameContext(source.editing.context, context)) return source.editing
    if (source.editing.result && sameContext(source.editing.result.context, context)) {
      return source.editing
    }
  }
  if (source.matchesByRoomId) {
    const byRoom = source.matchesByRoomId[context.roomId]
    if (byRoom) {
      if (sameContext(byRoom.context, context)) return byRoom
      if (byRoom.result && sameContext(byRoom.result.context, context)) return byRoom
    }
  }
  return null
}

function findMatchByRoomId(
  source: BroadcastSource,
  roomId: string,
): BroadcastSourceMatch | null {
  if (source.editing && source.editing.context.roomId === roomId) {
    return source.editing
  }
  if (source.matchesByRoomId?.[roomId]) {
    return source.matchesByRoomId[roomId]
  }
  return null
}

function serializeMembers(members: BroadcastSourceMatch['members']): string {
  return JSON.stringify(members.map((m) => [m.memberId, m.side, m.slot, m.name]))
}

function serializeWaiting(match: BroadcastSourceMatch): string {
  return JSON.stringify({
    waiting: match.waiting.map((w) => w.name),
    reserveCount: match.reserveCount ?? (match.members.length > 0 ? match.waiting.length : 0),
  })
}

function serializeResultForStale(result: BroadcastSourceMatch['result']): string {
  if (!result) return 'null'
  if (result.status === 'pending') return JSON.stringify({ status: 'pending' })
  return JSON.stringify({ status: result.status, winner: result.winner })
}

function isStartGameRefTransition(
  match: BroadcastSourceMatch,
  publishedGameRef: string,
): boolean {
  if (match.previousGameRef === publishedGameRef) return true
  return /^[^:]+:r\d+:1$/.test(publishedGameRef) && /^[^:]+:1$/.test(match.context.gameRef)
}

function snapshotMatch(match: BroadcastSourceMatch, context: BroadcastContext): SourceSnapshot {
  const resultForCtx = match.result && sameContext(match.result.context, context) ? match.result : null
  return {
    context,
    bestOf: match.bestOf,
    teams: {
      a: { label: match.teams.a.label, wins: match.teams.a.wins },
      b: { label: match.teams.b.label, wins: match.teams.b.wins },
    },
    membersKey: serializeMembers(match.members),
    waitingKey: serializeWaiting(match),
    resultKey: serializeResultForStale(resultForCtx),
  }
}

function computeStale(
  source: BroadcastSource,
  published: StoredPublished | null,
  nowMs: number,
): 'ROSTER' | 'SCORE' | 'RESULT' | null {
  if (!published || !published.presentation || isExpired(published.presentation, nowMs)) {
    return null
  }
  const match = findMatchByRoomId(source, published.context.roomId)
  if (!match) return null

  const scene = published.presentation.scene
  const snapshot = published.snapshot

  if (scene === 'RESULT_FRAME') {
    const resultForCtx =
      match.result && sameContext(match.result.context, published.context) ? match.result : null
    if (resultForCtx && serializeResultForStale(resultForCtx) !== snapshot.resultKey) {
      return 'RESULT'
    }
  }

  if (
    match.bestOf !== snapshot.bestOf ||
    match.teams.a.label !== snapshot.teams.a.label ||
    match.teams.a.wins !== snapshot.teams.a.wins ||
    match.teams.b.label !== snapshot.teams.b.label ||
    match.teams.b.wins !== snapshot.teams.b.wins ||
    (scene !== 'RESULT_FRAME' &&
      match.context.gameRef !== published.context.gameRef &&
      !isStartGameRefTransition(match, published.context.gameRef))
  ) {
    return 'SCORE'
  }

  if (scene === 'WAITING' || scene === 'LINEUP') {
    if (serializeMembers(match.members) !== snapshot.membersKey) {
      return 'ROSTER'
    }
    if (scene === 'WAITING' && serializeWaiting(match) !== snapshot.waitingKey) {
      return 'ROSTER'
    }
  }

  return null
}

function buildPreview(
  source: BroadcastSource,
  match: BroadcastSourceMatch,
  draft: LineupDraft,
  request: PreviewRequest,
): PreviewResult {
  const { blue, red } = buildTeamViews(match, request.swapSides)
  const isResultScene = request.scene === 'RESULT_FRAME'
  const base = {
    eventLabel: source.label,
    roundLabel: match.roundLabel,
    gameNumber: isResultScene ? (match.result?.gameNumber ?? null) : match.gameNumber,
    bestOf: match.bestOf,
    blue,
    red,
  }

  const hasTeams = match.members.length > 0
  const capacity = match.capacity ?? 10
  const reserveCount = match.reserveCount ?? (hasTeams ? match.waiting.length : 0)
  const waitingMode = hasTeams ? 'teams' : 'neutral'

  const normalizedForHash = {
    context: request.context,
    scene: request.scene,
    swapSides: request.swapSides,
    layoutProfile: request.layoutProfile,
    durationSeconds: request.durationSeconds,
    showCountdown: request.showCountdown,
    base,
    waitingMode,
    capacity,
    reserveCount,
    members: match.members.map((m) => [m.memberId, m.side, m.slot, m.name]),
    waiting: match.waiting.map((w) => w.name),
    result: match.result,
    draft: request.scene === 'LINEUP' ? { version: draft.version, slots: draft.slots } : null,
  }
  const sourceVersion = stableHash(normalizedForHash)

  if (request.scene === 'WAITING') {
    const slots: WaitingSlot[] = hasTeams
      ? match.members.map((m, idx) => ({
          key: `slot-${idx}`,
          side: mapSide(m.side, request.swapSides),
          name: m.name,
        }))
      : match.waiting.map((w, idx) => ({
          key: `slot-${idx}`,
          side: null,
          name: w.name,
        }))
    const content: ScenePayload = {
      scene: 'WAITING',
      payload: {
        ...base,
        mode: waitingMode,
        capacity,
        slots,
        reserveCount,
      },
    }
    return { sourceVersion, content, errors: [], warnings: [] }
  }

  if (request.scene === 'DRAFT_FRAME') {
    return {
      sourceVersion,
      content: {
        scene: 'DRAFT_FRAME',
        payload: { ...base, layoutProfile: request.layoutProfile },
      },
      errors: [],
      warnings: [],
    }
  }

  if (request.scene === 'IN_GAME') {
    return { sourceVersion, content: { scene: 'IN_GAME', payload: base }, errors: [], warnings: [] }
  }

  if (request.scene === 'RESULT_FRAME') {
    if (!match.result) {
      return {
        sourceVersion,
        content: null,
        errors: [{ code: 'NOT_FOUND' }],
        warnings: [],
      }
    }
    const resultPayload =
      match.result.status === 'pending'
        ? { status: 'pending' as const }
        : { status: match.result.status, winner: mapSide(match.result.winner, request.swapSides) }
    return {
      sourceVersion,
      content: {
        scene: 'RESULT_FRAME',
        payload: {
          ...base,
          layoutProfile: request.layoutProfile,
          result: resultPayload,
        },
      },
      errors: [],
      warnings: [],
    }
  }

  // LINEUP
  const errors: PreviewIssue[] = []
  const warningsSet = new Set<'DUPLICATE_HERO' | 'DUPLICATE_LANE'>()
  const memberIds = new Set<string>()
  let countA = 0
  let countB = 0
  for (const m of match.members) {
    if (memberIds.has(m.memberId)) {
      errors.push({ code: 'INVALID_LINEUP', memberId: m.memberId })
      break
    }
    memberIds.add(m.memberId)
    if (m.side === 'a') countA++
    else countB++
  }

  if (errors.length === 0 && (match.members.length !== 10 || countA !== 5 || countB !== 5)) {
    errors.push({ code: 'INVALID_LINEUP' })
  }

  const slotMap = new Map(draft.slots.map((s) => [s.memberId, s]))
  const lineupSlots: LineupSlot[] = []
  const seenLanes: Record<SourceSide, Set<string>> = { a: new Set(), b: new Set() }
  const seenHeroes: Record<SourceSide, Set<string>> = { a: new Set(), b: new Set() }

  const sortedMembers = [...match.members].sort((x, y) => {
    if (x.side !== y.side) return x.side < y.side ? -1 : 1
    return x.slot - y.slot
  })

  sortedMembers.forEach((m, idx) => {
    const slot = slotMap.get(m.memberId)
    const missing: ('lane' | 'hero')[] = []
    if (!slot?.lane) missing.push('lane')
    if (!slot?.hero || !slot.hero.trim()) missing.push('hero')
    if (missing.length > 0) {
      errors.push({ code: 'INCOMPLETE_LINEUP', memberId: m.memberId, missing })
      return
    }
    const lane = slot!.lane!
    const hero = slot!.hero!.trim()
    if (seenLanes[m.side].has(lane)) warningsSet.add('DUPLICATE_LANE')
    seenLanes[m.side].add(lane)
    const heroKey = hero.toLowerCase()
    if (seenHeroes[m.side].has(heroKey)) warningsSet.add('DUPLICATE_HERO')
    seenHeroes[m.side].add(heroKey)

    const displaySide = mapSide(m.side, request.swapSides)
    lineupSlots.push({
      key: `${displaySide}-${idx % 5}`,
      side: displaySide,
      name: m.name,
      lane,
      hero,
    })
  })

  const warnings = Array.from(warningsSet)
  if (errors.length > 0) {
    return { sourceVersion, content: null, errors, warnings }
  }

  return {
    sourceVersion,
    content: {
      scene: 'LINEUP',
      payload: {
        ...base,
        slots: lineupSlots,
        durationSeconds: request.durationSeconds,
        showCountdown: request.showCountdown,
        introSkipped: false,
      },
    },
    errors: [],
    warnings,
  }
}

function commandFingerprint(cmd: Command): string {
  return JSON.stringify(cmd)
}

function isExpired(pres: Presentation | null, nowMs: number): boolean {
  if (!pres || pres.expiresAt === null) return false
  return Date.parse(pres.expiresAt) <= nowMs
}

function pruneOutputs(outputs: OutputPresence[], nowMs: number): OutputPresence[] {
  return outputs
    .filter((o) => nowMs - Date.parse(o.lastSeenAt) <= OUTPUT_TTL_MS)
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, MAX_OUTPUTS)
}

export function createMockBroadcast(
  options: MockBroadcastOptions,
): BroadcastApi & OutputTransport {
  const getSource = options.getSource
  const now = options.now ?? (() => Date.now())
  const uuid = options.uuid ?? (() => crypto.randomUUID())

  function getStorage(): Storage {
    return options.storage ?? globalThis.localStorage
  }

  function withLock<T>(channelId: string, fn: () => T): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
    if (locks && typeof locks.request === 'function') {
      return locks.request(`${CHANNEL_PREFIX}${channelId}`, () => fn())
    }
    const storage = getStorage()
    let map = STORAGE_MUTEXES.get(storage)
    if (!map) {
      map = new Map<string, Promise<void>>()
      STORAGE_MUTEXES.set(storage, map)
    }
    const prev = map.get(channelId) ?? Promise.resolve()
    let release!: () => void
    const current = new Promise<void>((resolve) => {
      release = resolve
    })
    map.set(channelId, current)
    return prev.then(() => {
      try {
        return fn()
      } finally {
        if (map.get(channelId) === current) {
          map.delete(channelId)
        }
        release()
      }
    })
  }

  function loadChannel(channelId: string): StoredChannel | null {
    const raw = getStorage().getItem(`${CHANNEL_PREFIX}${channelId}`)
    if (!raw) return null
    return JSON.parse(raw) as StoredChannel
  }

  function clearPresenceForGrant(grant: string | null): void {
    if (!grant) return
    const storage = getStorage()
    const prefix = `${PRESENCE_PREFIX}${grant}.`
    const keysToRemove: string[] = []
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)
      if (k && k.startsWith(prefix)) keysToRemove.push(k)
    }
    for (const k of keysToRemove) {
      storage.removeItem(k)
    }
  }

  function loadOutputsForGrant(grant: string | null, nowMs: number): OutputPresence[] {
    if (!grant) return []
    const storage = getStorage()
    const prefix = `${PRESENCE_PREFIX}${grant}.`
    const items: OutputPresence[] = []
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)
      if (!k || !k.startsWith(prefix)) continue
      const raw = storage.getItem(k)
      if (!raw) continue
      try {
        items.push(JSON.parse(raw) as OutputPresence)
      } catch {
        // ignore malformed entry
      }
    }
    return pruneOutputs(items, nowMs)
  }

  function saveChannel(record: StoredChannel, prevGrant: string | null): void {
    const storage = getStorage()
    if (prevGrant && prevGrant !== record.grant) {
      storage.removeItem(`${GRANT_PREFIX}${prevGrant}`)
      clearPresenceForGrant(prevGrant)
    }
    if (record.grant) {
      storage.setItem(`${GRANT_PREFIX}${record.grant}`, record.id)
    }
    storage.setItem(`${CHANNEL_PREFIX}${record.id}`, JSON.stringify(record))
  }

  function hideWhenSwitchedOff(record: StoredChannel): void {
    if (featureOn('obs') || !record.published?.presentation) return
    record.revision += 1
    record.published = { ...record.published, presentation: null, replayPresentationId: null, replayPayload: null }
    saveChannel(record, record.grant)
  }

  function requireAuthorizedSource(
    target: { roomId: string } | { tournamentId: string } | { channelId: string; roomId?: string | null },
  ): BroadcastSource {
    const source = getSource(target)
    if (!source) throw new BroadcastApiError('NOT_FOUND')
    if (source.authorized === false) throw new BroadcastApiError('FORBIDDEN')
    return source
  }

  function resolveEditingMatch(
    source: BroadcastSource,
    roomId: string | null,
  ): BroadcastSourceMatch | null {
    if (roomId === null) return source.editing
    if (source.editing && source.editing.context.roomId === roomId) return source.editing
    const fromMap = source.matchesByRoomId?.[roomId]
    if (fromMap) return fromMap
    throw new BroadcastApiError('NOT_FOUND')
  }

  function buildControlState(
    record: StoredChannel,
    source: BroadcastSource,
    editingMatch: BroadcastSourceMatch | null,
    nowMs: number,
  ): ControlState {
    const serverNow = new Date(nowMs).toISOString()
    const outputs = loadOutputsForGrant(record.grant, nowMs)

    const editing: ControlState['editing'] = editingMatch
      ? {
          context: editingMatch.context,
          roundLabel: editingMatch.roundLabel,
          mode: editingMatch.mode,
          bestOf: editingMatch.bestOf,
          gameNumber: editingMatch.gameNumber,
          teams: {
            a: { label: editingMatch.teams.a.label, wins: editingMatch.teams.a.wins },
            b: { label: editingMatch.teams.b.label, wins: editingMatch.teams.b.wins },
          },
          members: editingMatch.members.map((m) => ({
            memberId: m.memberId,
            side: m.side,
            slot: m.slot,
            name: m.name,
          })),
          waiting: editingMatch.waiting.map((w) => ({ name: w.name })),
          result: editingMatch.result ? { ...editingMatch.result } : null,
          draft: resolveInitialDraft(
            editingMatch,
            record.drafts[editingMatch.context.gameRef],
            record.draftRoomSnapshots?.[editingMatch.context.gameRef],
          ),
        }
      : null

    let published: ControlState['published'] = null
    if (record.published) {
      const expired = isExpired(record.published.presentation, nowMs)
      const activePres = expired ? null : record.published.presentation
      const sameReplayGame = editingMatch
        ? record.published.context.gameRef === editingMatch.context.gameRef
        : true
      const replayPresentationId = sameReplayGame ? record.published.replayPresentationId : null
      published = {
        context: record.published.context,
        presentation: activePres,
        replayPresentationId,
        stale: computeStale(source, record.published, nowMs),
      }
    }

    return {
      serverNow,
      channel: {
        id: record.id,
        kind: record.kind,
        label: source.label,
        status: record.status,
        revision: record.revision,
        grant: record.grant,
      },
      editing,
      matches: source.matches,
      published,
      outputs,
    }
  }

  function recordCommandReceipt(record: StoredChannel, commandId: string, fingerprint: string): void {
    record.commands[commandId] = { fingerprint }
    record.commandOrder.push(commandId)
    while (record.commandOrder.length > MAX_COMMAND_RECEIPTS) {
      const oldest = record.commandOrder.shift()
      if (oldest) delete record.commands[oldest]
    }
  }

  function checkContextForScene(
    match: BroadcastSourceMatch,
    scene: Scene,
    context: BroadcastContext,
    layoutProfile?: PreviewRequest['layoutProfile'],
  ): void {
    if (scene === 'RESULT_FRAME' && layoutProfile === 'cutout-16x9') {
      throw new BroadcastApiError('INVALID_REQUEST')
    }
    if (scene === 'RESULT_FRAME') {
      if (!match.result || !sameContext(match.result.context, context)) {
        throw new BroadcastApiError('CONTEXT_CHANGED')
      }
      return
    }
    if (!sameContext(match.context, context)) {
      throw new BroadcastApiError('CONTEXT_CHANGED')
    }
  }

  return {
    async open(target) {
      const initialSource = requireAuthorizedSource(target)
      if ('roomId' in target && initialSource.tournamentId) {
        throw new BroadcastApiError('ROOM_IN_TOURNAMENT', { tournamentId: initialSource.tournamentId })
      }
      return withLock(initialSource.channelId, () => {
        const source = requireAuthorizedSource(target)
        if ('roomId' in target && source.tournamentId) {
          throw new BroadcastApiError('ROOM_IN_TOURNAMENT', { tournamentId: source.tournamentId })
        }
        const nowMs = now()
        let record = loadChannel(source.channelId)
        let dirty = false
        if (!record) {
          record = {
            id: source.channelId,
            kind: source.kind,
            label: source.label,
            status: 'active',
            revision: 0,
            grant: null,
            published: null,
            drafts: {},
            commands: {},
            commandOrder: [],
            outputs: [],
          }
          dirty = true
        }
        if (source.editing && migrateDraftInRecord(record, source.editing)) {
          dirty = true
        }
        if (dirty) {
          saveChannel(record, null)
        }
        return buildControlState(record, source, source.editing, nowMs)
      })
    },

    async readControl(channelId, roomId) {
      const initialSource = requireAuthorizedSource({ channelId, roomId })
      const initialRecord = loadChannel(channelId)
      if (!initialRecord) throw new BroadcastApiError('NOT_FOUND')
      const initialMatch = resolveEditingMatch(initialSource, roomId)
      if (
        initialMatch?.previousGameRef &&
        initialMatch.members.length > 0 &&
        !initialRecord.drafts[initialMatch.context.gameRef] &&
        initialRecord.drafts[initialMatch.previousGameRef]
      ) {
        return withLock(channelId, () => {
          const source = requireAuthorizedSource({ channelId, roomId })
          const record = loadChannel(channelId)
          if (!record) throw new BroadcastApiError('NOT_FOUND')
          const match = resolveEditingMatch(source, roomId)
          if (match && migrateDraftInRecord(record, match)) {
            saveChannel(record, record.grant)
          }
          return buildControlState(record, source, match, now())
        })
      }
      return buildControlState(initialRecord, initialSource, initialMatch, now())
    },

    async preview(channelId, request) {
      const source = requireAuthorizedSource({ channelId, roomId: request.context.roomId })
      const record = loadChannel(channelId)
      if (!record) throw new BroadcastApiError('NOT_FOUND')
      const match = resolveEditingMatch(source, request.context.roomId)
      if (!match) throw new BroadcastApiError('NOT_FOUND')
      checkContextForScene(match, request.scene, request.context, request.layoutProfile)
      const draft =
        buildMigratedDraft(record, match) ??
        resolveInitialDraft(
          match,
          record.drafts[match.context.gameRef],
          record.draftRoomSnapshots?.[match.context.gameRef],
        )
      return buildPreview(source, match, draft, request)
    },

    async saveDraft(channelId, draftInput) {
      requireAuthorizedSource({ channelId })
      return withLock(channelId, () => {
        const source = requireAuthorizedSource({ channelId })
        const nowMs = now()
        const record = loadChannel(channelId)
        if (!record) throw new BroadcastApiError('NOT_FOUND')
        const match =
          source.editing && source.editing.context.gameRef === draftInput.gameRef
            ? source.editing
            : Object.values(source.matchesByRoomId ?? {}).find(
                (m) => m.context.gameRef === draftInput.gameRef,
              ) ?? null
        if (!match) throw new BroadcastApiError('CONTEXT_CHANGED')

        migrateDraftInRecord(record, match)

        const validMembers = new Set(match.members.map((m) => m.memberId))
        const seen = new Set<string>()
        for (const slot of draftInput.slots) {
          if (!validMembers.has(slot.memberId)) {
            throw new BroadcastApiError('ROSTER_CHANGED', { memberIds: [slot.memberId] })
          }
          if (seen.has(slot.memberId)) {
            throw new BroadcastApiError('INVALID_LINEUP', { memberId: slot.memberId })
          }
          seen.add(slot.memberId)
        }

        const current = resolveInitialDraft(
          match,
          record.drafts[draftInput.gameRef],
          record.draftRoomSnapshots?.[draftInput.gameRef],
        )
        if (draftInput.version !== current.version) {
          throw new BroadcastApiError('REVISION_CONFLICT', { revision: current.version })
        }

        const saved: LineupDraft = {
          gameRef: draftInput.gameRef,
          version: current.version + 1,
          slots: draftInput.slots.map((s) => ({
            memberId: s.memberId,
            lane: s.lane,
            hero: s.hero ? s.hero.trim() : null,
          })),
          updatedAt: new Date(nowMs).toISOString(),
        }
        record.drafts[draftInput.gameRef] = saved
        if (!record.draftRoomSnapshots) record.draftRoomSnapshots = {}
        record.draftRoomSnapshots[draftInput.gameRef] = captureRoomSlotSnapshot(match)
        saveChannel(record, record.grant)
        return saved
      })
    },

    async command(channelId, cmd) {
      const roomId = cmd.action === 'PUBLISH' ? cmd.context.roomId : undefined
      requireAuthorizedSource({ channelId, roomId })
      return withLock(channelId, () => {
        const source = requireAuthorizedSource({ channelId, roomId })
        const nowMs = now()
        const record = loadChannel(channelId)
        if (!record) throw new BroadcastApiError('NOT_FOUND')
        hideWhenSwitchedOff(record)

        let match = resolveEditingMatch(source, roomId ?? null)
        let migrated = false
        if (match) {
          migrated = migrateDraftInRecord(record, match)
        }

        const fingerprint = commandFingerprint(cmd)
        const existingReceipt = record.commands[cmd.commandId]
        if (existingReceipt) {
          if (existingReceipt.fingerprint !== fingerprint) {
            if (migrated) saveChannel(record, record.grant)
            throw new BroadcastApiError('COMMAND_REUSED')
          }
          if (migrated) saveChannel(record, record.grant)
          return buildControlState(record, source, match, nowMs)
        }

        if (record.status === 'ended' && cmd.action !== 'REOPEN' && cmd.action !== 'HIDE') {
          if (migrated) saveChannel(record, record.grant)
          throw new BroadcastApiError('CHANNEL_ENDED')
        }

        if (cmd.action !== 'HIDE' && cmd.expectedRevision !== record.revision) {
          if (migrated) saveChannel(record, record.grant)
          throw new BroadcastApiError('REVISION_CONFLICT', { revision: record.revision })
        }

        const prevGrant = record.grant

        switch (cmd.action) {
          case 'HIDE': {
            record.revision += 1
            record.published = record.published
              ? {
                  ...record.published,
                  presentation: null,
                  replayPresentationId: null,
                  replayPayload: null,
                }
              : null
            break
          }

          case 'ISSUE_LINK': {
            record.revision += 1
            record.grant = uuid()
            record.published = null
            record.outputs = []
            break
          }

          case 'REVOKE_LINK': {
            record.revision += 1
            record.grant = null
            record.published = null
            record.outputs = []
            break
          }

          case 'END': {
            record.revision += 1
            record.status = 'ended'
            record.grant = null
            record.published = null
            record.outputs = []
            break
          }

          case 'REOPEN': {
            if (record.status !== 'ended') {
              throw new BroadcastApiError('INVALID_REQUEST')
            }
            record.revision += 1
            record.status = 'active'
            record.grant = null
            break
          }

          case 'PUBLISH': {
            if (!featureOn('obs')) throw new BroadcastApiError('FEATURE_OFF')
            match = resolveEditingMatch(source, cmd.context.roomId)
            if (!match) throw new BroadcastApiError('NOT_FOUND')
            migrateDraftInRecord(record, match)
            checkContextForScene(match, cmd.scene, cmd.context, cmd.layoutProfile)
            const draft = resolveInitialDraft(
              match,
              record.drafts[match.context.gameRef],
              record.draftRoomSnapshots?.[match.context.gameRef],
            )
            const previewResult = buildPreview(source, match, draft, cmd)
            if (previewResult.sourceVersion !== cmd.sourceVersion) {
              throw new BroadcastApiError('SOURCE_CHANGED')
            }
            if (previewResult.errors.length > 0 || !previewResult.content) {
              const first = previewResult.errors[0]
              throw new BroadcastApiError(first?.code ?? 'INVALID_REQUEST', previewResult.errors)
            }

            const presentationId = uuid()
            const startsAt = new Date(nowMs).toISOString()
            const expiresAt =
              previewResult.content.scene === 'LINEUP' &&
              previewResult.content.payload.durationSeconds !== null
                ? new Date(nowMs + previewResult.content.payload.durationSeconds * 1000).toISOString()
                : null

            const presentation: Presentation = {
              ...previewResult.content,
              presentationId,
              startsAt,
              expiresAt,
            }

            record.revision += 1
            record.published = {
              context: cmd.context,
              presentation,
              replayPresentationId: presentation.scene === 'LINEUP' ? presentationId : null,
              replayPayload: presentation.scene === 'LINEUP' ? presentation.payload : null,
              snapshot: snapshotMatch(match, cmd.context),
            }
            break
          }

          case 'REPLAY': {
            const pub = record.published
            if (
              !pub ||
              !pub.replayPresentationId ||
              pub.replayPresentationId !== cmd.presentationId ||
              !pub.replayPayload
            ) {
              throw new BroadcastApiError('NOTHING_TO_REPLAY')
            }
            const targetMatch = findMatchForContext(source, pub.context)
            if (!targetMatch || targetMatch.context.gameRef !== pub.context.gameRef) {
              throw new BroadcastApiError('NOTHING_TO_REPLAY')
            }
            const presentationId = uuid()
            const startsAt = new Date(nowMs).toISOString()
            const duration = pub.replayPayload.durationSeconds
            const expiresAt =
              duration !== null ? new Date(nowMs + duration * 1000).toISOString() : null
            const nextPayload: LineupPayload = { ...pub.replayPayload, introSkipped: false }
            const presentation: Presentation = {
              scene: 'LINEUP',
              payload: nextPayload,
              presentationId,
              startsAt,
              expiresAt,
            }
            record.revision += 1
            record.published = {
              ...pub,
              presentation,
              replayPresentationId: presentationId,
              replayPayload: nextPayload,
            }
            break
          }

          case 'SKIP_INTRO': {
            const pres = record.published?.presentation
            if (
              !pres ||
              pres.scene !== 'LINEUP' ||
              pres.presentationId !== cmd.presentationId ||
              isExpired(pres, nowMs)
            ) {
              throw new BroadcastApiError('INVALID_REQUEST')
            }
            record.revision += 1
            record.published = {
              ...record.published!,
              presentation: {
                ...pres,
                payload: { ...pres.payload, introSkipped: true },
              },
            }
            break
          }
        }

        recordCommandReceipt(record, cmd.commandId, fingerprint)
        saveChannel(record, prevGrant)
        return buildControlState(record, source, match, nowMs)
      })
    },

    async read(grant, knownRevision, ack, signal) {
      if (signal.aborted) {
        throw new DOMException('Aborted', 'AbortError')
      }
      if (!UUID_RE.test(grant)) {
        return { status: 'revoked' }
      }
      const channelId = getStorage().getItem(`${GRANT_PREFIX}${grant}`)
      if (!channelId) {
        return { status: 'revoked' }
      }

      return withLock(channelId, () => {
        if (signal.aborted) {
          throw new DOMException('Aborted', 'AbortError')
        }
        const record = loadChannel(channelId)
        if (!record || record.grant !== grant) {
          return { status: 'revoked' }
        }
        if (record.status === 'ended') {
          return { status: 'ended' }
        }
        hideWhenSwitchedOff(record)

        const nowMs = now()
        const serverNow = new Date(nowMs).toISOString()

        if (
          ack &&
          typeof ack.clientId === 'string' &&
          ack.clientId.length > 0 &&
          Number.isInteger(ack.renderedRevision) &&
          ack.renderedRevision >= 0 &&
          ack.renderedRevision <= record.revision &&
          VALID_OUTPUT_STATES.has(ack.state)
        ) {
          const storage = getStorage()
          if (storage.getItem(`${GRANT_PREFIX}${grant}`) === channelId) {
            const presenceKey = `${PRESENCE_PREFIX}${grant}.${ack.clientId}`
            let existing: OutputPresence | null = null
            const existingRaw = storage.getItem(presenceKey)
            if (existingRaw) {
              try {
                existing = JSON.parse(existingRaw) as OutputPresence
              } catch {
                existing = null
              }
            }
            if (!existing || ack.renderedRevision >= existing.renderedRevision) {
              const entry: OutputPresence = {
                clientId: ack.clientId,
                lastSeenAt: serverNow,
                renderedRevision: ack.renderedRevision,
                state: ack.state,
              }
              storage.setItem(presenceKey, JSON.stringify(entry))
            }
          }
        }

        const rawPres = record.published?.presentation ?? null
        const expired = isExpired(rawPres, nowMs)
        const effectivePres = expired ? null : rawPres

        if (knownRevision === record.revision && !expired) {
          return {
            status: 'unchanged',
            schemaVersion: SCHEMA_VERSION,
            revision: record.revision,
            serverNow,
          }
        }

        return {
          status: 'ok',
          schemaVersion: SCHEMA_VERSION,
          revision: record.revision,
          serverNow,
          presentation: effectivePres,
        }
      })
    },
  }
}
