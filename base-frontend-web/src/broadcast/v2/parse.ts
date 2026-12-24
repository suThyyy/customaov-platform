import {
  SCHEMA_VERSION,
  type BroadcastContext,
  type ControlMember,
  type ControlState,
  type DisplaySide,
  type DraftPayload,
  type DraftSlot,
  type Duration,
  type ErrorCode,
  type Lane,
  type LayoutProfile,
  type LineupDraft,
  type LineupPayload,
  type LineupSlot,
  type MatchOption,
  type MatchResult,
  type OutputEnvelope,
  type OutputPresence,
  type OutputState,
  type Presentation,
  type PreviewIssue,
  type PreviewResult,
  type ResultPayload,
  type Scene,
  type ScenePayload,
  type SourceSide,
  type TeamView,
  type WaitingPayload,
  type WaitingSlot,
} from './contract'
import { isErrorCode } from './errors'

export type ParseErrorCode = 'INVALID_TYPE' | 'UNSUPPORTED_SCHEMA' | 'LIMIT_EXCEEDED'

export class BroadcastParseError extends Error {
  readonly code: ParseErrorCode
  readonly path: string

  constructor(code: ParseErrorCode, path: string, message: string) {
    super(message)
    this.name = 'BroadcastParseError'
    this.code = code
    this.path = path
  }
}

export const PARSE_LIMITS = {
  maxTextLength: 200,
  maxIdLength: 128,
  maxWaitingSlots: 32,
  maxLineupSlots: 10,
  maxControlMembers: 32,
  maxWaitingList: 64,
  maxDraftSlots: 32,
  maxMatches: 256,
  maxOutputs: 16,
  maxIssues: 32,
  maxWarnings: 8,
} as const

const SCENES = new Set<Scene>(['WAITING', 'DRAFT_FRAME', 'LINEUP', 'IN_GAME', 'RESULT_FRAME'])
const LANES = new Set<Lane>(['top', 'jungle', 'mid', 'adc', 'support'])
const DISPLAY_SIDES = new Set<DisplaySide>(['blue', 'red'])
const SOURCE_SIDES = new Set<SourceSide>(['a', 'b'])
const DURATIONS = new Set<number>([5, 10, 20, 30])
const DRAFT_LAYOUT_PROFILES = new Set<LayoutProfile>(['safe-16x9', 'direct-16x9', 'cutout-16x9'])
const RESULT_LAYOUT_PROFILES = new Set<LayoutProfile>(['safe-16x9', 'direct-16x9'])
const OUTPUT_STATES = new Set<OutputState>(['rendered', 'hidden', 'suppressed', 'error'])

function fail(code: ParseErrorCode, path: string, message: string): never {
  throw new BroadcastParseError(code, path, `${path}: ${message}`)
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail('INVALID_TYPE', path, 'expected object')
  }
  return value as Record<string, unknown>
}

function asString(value: unknown, path: string, maxLen: number, allowEmpty = true): string {
  if (typeof value !== 'string') fail('INVALID_TYPE', path, 'expected string')
  if (!allowEmpty && value.length === 0) fail('INVALID_TYPE', path, 'expected non-empty string')
  if (value.length > maxLen) fail('LIMIT_EXCEEDED', path, `string length exceeds ${maxLen}`)
  return value
}

function asNullableString(value: unknown, path: string, maxLen: number): string | null {
  if (value === null) return null
  return asString(value, path, maxLen, true)
}

function asIsoDate(value: unknown, path: string): string {
  const s = asString(value, path, PARSE_LIMITS.maxIdLength, false)
  if (!Number.isFinite(Date.parse(s))) fail('INVALID_TYPE', path, 'expected valid ISO timestamp')
  return s
}

function asNullableIsoDate(value: unknown, path: string): string | null {
  if (value === null) return null
  return asIsoDate(value, path)
}

function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail('INVALID_TYPE', path, 'expected boolean')
  return value
}

function asInt(value: unknown, path: string, min = 0): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) {
    fail('INVALID_TYPE', path, `expected integer >= ${min}`)
  }
  return value
}

function asNullableInt(value: unknown, path: string, min = 0): number | null {
  if (value === null) return null
  return asInt(value, path, min)
}

function asArray(value: unknown, path: string, maxLen: number): unknown[] {
  if (!Array.isArray(value)) fail('INVALID_TYPE', path, 'expected array')
  if (value.length > maxLen) fail('LIMIT_EXCEEDED', path, `array length exceeds ${maxLen}`)
  return value
}

function asEnum<T extends string>(value: unknown, path: string, allowed: Set<T>): T {
  if (typeof value !== 'string' || !allowed.has(value as T)) {
    fail('INVALID_TYPE', path, 'unexpected enum value')
  }
  return value as T
}

function parseSchemaVersion(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    fail('INVALID_TYPE', path, 'expected integer schemaVersion')
  }
  if (value !== SCHEMA_VERSION) {
    fail('UNSUPPORTED_SCHEMA', path, `unsupported schemaVersion ${value}`)
  }
  return value
}

function parseTeamView(raw: unknown, path: string): TeamView {
  const obj = asRecord(raw, path)
  return {
    label: asString(obj.label, `${path}.label`, PARSE_LIMITS.maxTextLength),
    wins: asNullableInt(obj.wins, `${path}.wins`, 0),
    logoKey: asNullableString(obj.logoKey, `${path}.logoKey`, PARSE_LIMITS.maxIdLength),
  }
}

function parsePayloadBase(obj: Record<string, unknown>, path: string) {
  return {
    eventLabel: asString(obj.eventLabel, `${path}.eventLabel`, PARSE_LIMITS.maxTextLength),
    roundLabel: asNullableString(obj.roundLabel, `${path}.roundLabel`, PARSE_LIMITS.maxTextLength),
    gameNumber: asNullableInt(obj.gameNumber, `${path}.gameNumber`, 0),
    bestOf: asNullableInt(obj.bestOf, `${path}.bestOf`, 1),
    blue: parseTeamView(obj.blue, `${path}.blue`),
    red: parseTeamView(obj.red, `${path}.red`),
  }
}

function parseWaitingPayload(raw: unknown, path: string): WaitingPayload {
  const obj = asRecord(raw, path)
  const base = parsePayloadBase(obj, path)
  const mode = obj.mode === 'neutral' || obj.mode === 'teams'
    ? obj.mode
    : fail('INVALID_TYPE', `${path}.mode`, 'expected neutral or teams')
  const capacity = asInt(obj.capacity, `${path}.capacity`, 0)
  if (capacity > PARSE_LIMITS.maxWaitingSlots) {
    fail('LIMIT_EXCEEDED', `${path}.capacity`, `capacity exceeds ${PARSE_LIMITS.maxWaitingSlots}`)
  }
  const slotsRaw = asArray(obj.slots, `${path}.slots`, PARSE_LIMITS.maxWaitingSlots)
  const slots: WaitingSlot[] = slotsRaw.map((item, idx) => {
    const slotPath = `${path}.slots[${idx}]`
    const s = asRecord(item, slotPath)
    const side = s.side === null ? null : asEnum(s.side, `${slotPath}.side`, DISPLAY_SIDES)
    return {
      key: asString(s.key, `${slotPath}.key`, PARSE_LIMITS.maxIdLength, false),
      side,
      name: asString(s.name, `${slotPath}.name`, PARSE_LIMITS.maxTextLength),
    }
  })
  return {
    ...base,
    mode,
    capacity,
    slots,
    reserveCount: asInt(obj.reserveCount, `${path}.reserveCount`, 0),
  }
}

function parseDraftPayload(raw: unknown, path: string): DraftPayload {
  const obj = asRecord(raw, path)
  return {
    ...parsePayloadBase(obj, path),
    layoutProfile: asEnum(obj.layoutProfile, `${path}.layoutProfile`, DRAFT_LAYOUT_PROFILES),
  }
}

function parseDuration(value: unknown, path: string): Duration {
  if (value === null) return null
  if (typeof value !== 'number' || !DURATIONS.has(value)) {
    fail('INVALID_TYPE', path, 'expected 5, 10, 20, 30 or null')
  }
  return value as Duration
}

function parseLineupPayload(raw: unknown, path: string): LineupPayload {
  const obj = asRecord(raw, path)
  const base = parsePayloadBase(obj, path)
  const slotsRaw = asArray(obj.slots, `${path}.slots`, PARSE_LIMITS.maxLineupSlots)
  if (slotsRaw.length !== PARSE_LIMITS.maxLineupSlots) {
    fail('INVALID_TYPE', `${path}.slots`, `expected ${PARSE_LIMITS.maxLineupSlots} lineup slots`)
  }
  const seenKeys = new Set<string>()
  let blueCount = 0
  let redCount = 0
  const slots: LineupSlot[] = slotsRaw.map((item, idx) => {
    const slotPath = `${path}.slots[${idx}]`
    const s = asRecord(item, slotPath)
    const key = asString(s.key, `${slotPath}.key`, PARSE_LIMITS.maxIdLength, false)
    if (seenKeys.has(key)) {
      fail('INVALID_TYPE', `${slotPath}.key`, 'duplicate slot key')
    }
    seenKeys.add(key)
    const side = asEnum(s.side, `${slotPath}.side`, DISPLAY_SIDES)
    if (side === 'blue') blueCount += 1
    else redCount += 1
    return {
      key,
      side,
      name: asString(s.name, `${slotPath}.name`, PARSE_LIMITS.maxTextLength, false),
      lane: asEnum(s.lane, `${slotPath}.lane`, LANES),
      hero: asString(s.hero, `${slotPath}.hero`, PARSE_LIMITS.maxTextLength, false),
    }
  })
  if (blueCount !== 5 || redCount !== 5) {
    fail('INVALID_TYPE', `${path}.slots`, 'expected 5 blue and 5 red slots')
  }
  return {
    ...base,
    slots,
    durationSeconds: parseDuration(obj.durationSeconds, `${path}.durationSeconds`),
    showCountdown: asBoolean(obj.showCountdown, `${path}.showCountdown`),
    introSkipped: asBoolean(obj.introSkipped, `${path}.introSkipped`),
  }
}

function parseMatchResult(raw: unknown, path: string): MatchResult {
  const obj = asRecord(raw, path)
  if (obj.status === 'pending') return { status: 'pending' }
  if (obj.status === 'game_won' || obj.status === 'series_won') {
    return {
      status: obj.status,
      winner: asEnum(obj.winner, `${path}.winner`, DISPLAY_SIDES),
    }
  }
  fail('INVALID_TYPE', `${path}.status`, 'unexpected result status')
}

function parseResultPayload(raw: unknown, path: string): ResultPayload {
  const obj = asRecord(raw, path)
  return {
    ...parsePayloadBase(obj, path),
    layoutProfile: asEnum(obj.layoutProfile, `${path}.layoutProfile`, RESULT_LAYOUT_PROFILES),
    result: parseMatchResult(obj.result, `${path}.result`),
  }
}

export function parseScenePayload(raw: unknown, path = 'scenePayload'): ScenePayload {
  const obj = asRecord(raw, path)
  const scene = asEnum(obj.scene, `${path}.scene`, SCENES)
  switch (scene) {
    case 'WAITING':
      return { scene, payload: parseWaitingPayload(obj.payload, `${path}.payload`) }
    case 'DRAFT_FRAME':
      return { scene, payload: parseDraftPayload(obj.payload, `${path}.payload`) }
    case 'LINEUP':
      return { scene, payload: parseLineupPayload(obj.payload, `${path}.payload`) }
    case 'IN_GAME':
      return { scene, payload: parsePayloadBase(asRecord(obj.payload, `${path}.payload`), `${path}.payload`) }
    case 'RESULT_FRAME':
      return { scene, payload: parseResultPayload(obj.payload, `${path}.payload`) }
  }
}

function parsePresentation(raw: unknown, path: string): Presentation {
  const obj = asRecord(raw, path)
  const scenePayload = parseScenePayload(obj, path)
  const startsAt = asIsoDate(obj.startsAt, `${path}.startsAt`)
  const expiresAt = asNullableIsoDate(obj.expiresAt, `${path}.expiresAt`)

  if (scenePayload.scene === 'LINEUP') {
    const duration = scenePayload.payload.durationSeconds
    if (duration === null) {
      if (expiresAt !== null) {
        fail('INVALID_TYPE', `${path}.expiresAt`, 'expected null expiresAt when durationSeconds is null')
      }
    } else {
      if (expiresAt === null) {
        fail('INVALID_TYPE', `${path}.expiresAt`, 'expected non-null expiresAt when durationSeconds is set')
      }
      const diffMs = Date.parse(expiresAt) - Date.parse(startsAt)
      if (Math.abs(diffMs - duration * 1000) > 5) {
        fail('INVALID_TYPE', `${path}.expiresAt`, 'expiresAt does not match durationSeconds')
      }
    }
  } else if (expiresAt !== null) {
    fail('INVALID_TYPE', `${path}.expiresAt`, 'only LINEUP presentations may have expiresAt')
  }

  return {
    ...scenePayload,
    presentationId: asString(obj.presentationId, `${path}.presentationId`, PARSE_LIMITS.maxIdLength, false),
    startsAt,
    expiresAt,
  }
}

export function parseOutputEnvelope(raw: unknown): OutputEnvelope {
  const obj = asRecord(raw, 'envelope')
  if (obj.status === 'revoked' || obj.status === 'ended') {
    if (obj.schemaVersion !== undefined) {
      parseSchemaVersion(obj.schemaVersion, 'envelope.schemaVersion')
    }
    return { status: obj.status }
  }
  if (obj.status === 'unchanged') {
    return {
      status: 'unchanged',
      schemaVersion: parseSchemaVersion(obj.schemaVersion, 'envelope.schemaVersion'),
      revision: asInt(obj.revision, 'envelope.revision', 0),
      serverNow: asIsoDate(obj.serverNow, 'envelope.serverNow'),
    }
  }
  if (obj.status === 'ok') {
    return {
      status: 'ok',
      schemaVersion: parseSchemaVersion(obj.schemaVersion, 'envelope.schemaVersion'),
      revision: asInt(obj.revision, 'envelope.revision', 0),
      serverNow: asIsoDate(obj.serverNow, 'envelope.serverNow'),
      presentation: obj.presentation === null ? null : parsePresentation(obj.presentation, 'envelope.presentation'),
    }
  }
  fail('INVALID_TYPE', 'envelope.status', 'unexpected envelope status')
}

function parseContext(raw: unknown, path: string): BroadcastContext {
  const obj = asRecord(raw, path)
  return {
    roomId: asString(obj.roomId, `${path}.roomId`, PARSE_LIMITS.maxIdLength, false),
    gameRef: asString(obj.gameRef, `${path}.gameRef`, PARSE_LIMITS.maxIdLength, false),
  }
}

export function parseLineupDraft(raw: unknown, path = 'draft'): LineupDraft {
  const obj = asRecord(raw, path)
  const slotsRaw = asArray(obj.slots, `${path}.slots`, PARSE_LIMITS.maxDraftSlots)
  const slots: DraftSlot[] = slotsRaw.map((item, idx) => {
    const slotPath = `${path}.slots[${idx}]`
    const s = asRecord(item, slotPath)
    return {
      memberId: asString(s.memberId, `${slotPath}.memberId`, PARSE_LIMITS.maxIdLength, false),
      lane: s.lane === null ? null : asEnum(s.lane, `${slotPath}.lane`, LANES),
      hero: asNullableString(s.hero, `${slotPath}.hero`, PARSE_LIMITS.maxTextLength),
    }
  })
  return {
    gameRef: asString(obj.gameRef, `${path}.gameRef`, PARSE_LIMITS.maxIdLength, false),
    version: asInt(obj.version, `${path}.version`, 0),
    slots,
    updatedAt: asNullableIsoDate(obj.updatedAt, `${path}.updatedAt`),
  }
}

function parseControlResult(raw: unknown, path: string): NonNullable<ControlState['editing']>['result'] {
  if (raw === null) return null
  const obj = asRecord(raw, path)
  const context = parseContext(obj.context, `${path}.context`)
  const gameNumber = asNullableInt(obj.gameNumber, `${path}.gameNumber`, 0)
  if (obj.status === 'pending') {
    return { context, gameNumber, status: 'pending' }
  }
  if (obj.status === 'game_won' || obj.status === 'series_won') {
    return {
      context,
      gameNumber,
      status: obj.status,
      winner: asEnum(obj.winner, `${path}.winner`, SOURCE_SIDES),
    }
  }
  fail('INVALID_TYPE', `${path}.status`, 'unexpected editing result status')
}

function parseEditingTeam(raw: unknown, path: string): { label: string; wins: number | null } {
  const obj = asRecord(raw, path)
  return {
    label: asString(obj.label, `${path}.label`, PARSE_LIMITS.maxTextLength),
    wins: asNullableInt(obj.wins, `${path}.wins`, 0),
  }
}

function parseEditing(raw: unknown, path: string): ControlState['editing'] {
  if (raw === null) return null
  const obj = asRecord(raw, path)
  const mode = obj.mode === 'NORMAL' || obj.mode === 'COMPETITIVE'
    ? obj.mode
    : fail('INVALID_TYPE', `${path}.mode`, 'expected NORMAL or COMPETITIVE')
  const teamsObj = asRecord(obj.teams, `${path}.teams`)
  const membersRaw = asArray(obj.members, `${path}.members`, PARSE_LIMITS.maxControlMembers)
  const members: ControlMember[] = membersRaw.map((item, idx) => {
    const memberPath = `${path}.members[${idx}]`
    const m = asRecord(item, memberPath)
    return {
      memberId: asString(m.memberId, `${memberPath}.memberId`, PARSE_LIMITS.maxIdLength, false),
      side: asEnum(m.side, `${memberPath}.side`, SOURCE_SIDES),
      slot: asInt(m.slot, `${memberPath}.slot`, 0),
      name: asString(m.name, `${memberPath}.name`, PARSE_LIMITS.maxTextLength),
    }
  })
  const waitingRaw = asArray(obj.waiting, `${path}.waiting`, PARSE_LIMITS.maxWaitingList)
  const waiting = waitingRaw.map((item, idx) => {
    const wPath = `${path}.waiting[${idx}]`
    const w = asRecord(item, wPath)
    return { name: asString(w.name, `${wPath}.name`, PARSE_LIMITS.maxTextLength) }
  })

  return {
    context: parseContext(obj.context, `${path}.context`),
    roundLabel: asNullableString(obj.roundLabel, `${path}.roundLabel`, PARSE_LIMITS.maxTextLength),
    mode,
    bestOf: asNullableInt(obj.bestOf, `${path}.bestOf`, 1),
    gameNumber: asInt(obj.gameNumber, `${path}.gameNumber`, 0),
    teams: {
      a: parseEditingTeam(teamsObj.a, `${path}.teams.a`),
      b: parseEditingTeam(teamsObj.b, `${path}.teams.b`),
    },
    members,
    waiting,
    result: parseControlResult(obj.result, `${path}.result`),
    draft: parseLineupDraft(obj.draft, `${path}.draft`),
  }
}

export function parseControlState(raw: unknown): ControlState {
  const obj = asRecord(raw, 'controlState')
  if (obj.schemaVersion !== undefined) {
    parseSchemaVersion(obj.schemaVersion, 'controlState.schemaVersion')
  }
  const chObj = asRecord(obj.channel, 'controlState.channel')
  const kind = chObj.kind === 'room' || chObj.kind === 'tournament'
    ? chObj.kind
    : fail('INVALID_TYPE', 'controlState.channel.kind', 'expected room or tournament')
  const chStatus = chObj.status === 'active' || chObj.status === 'ended'
    ? chObj.status
    : fail('INVALID_TYPE', 'controlState.channel.status', 'expected active or ended')

  const matchesRaw = asArray(obj.matches, 'controlState.matches', PARSE_LIMITS.maxMatches)
  const matches: MatchOption[] = matchesRaw.map((item, idx) => {
    const mPath = `controlState.matches[${idx}]`
    const m = asRecord(item, mPath)
    return {
      roomId: asNullableString(m.roomId, `${mPath}.roomId`, PARSE_LIMITS.maxIdLength),
      nodeId: asString(m.nodeId, `${mPath}.nodeId`, PARSE_LIMITS.maxIdLength, false),
      label: asString(m.label, `${mPath}.label`, PARSE_LIMITS.maxTextLength),
      teamA: asNullableString(m.teamA, `${mPath}.teamA`, PARSE_LIMITS.maxTextLength),
      teamB: asNullableString(m.teamB, `${mPath}.teamB`, PARSE_LIMITS.maxTextLength),
      bestOf: asInt(m.bestOf, `${mPath}.bestOf`, 1),
      finalized: asBoolean(m.finalized, `${mPath}.finalized`),
    }
  })

  let published: ControlState['published'] = null
  if (obj.published !== null) {
    const pubObj = asRecord(obj.published, 'controlState.published')
    const stale = pubObj.stale === null
      ? null
      : pubObj.stale === 'ROSTER' || pubObj.stale === 'SCORE' || pubObj.stale === 'RESULT'
        ? pubObj.stale
        : fail('INVALID_TYPE', 'controlState.published.stale', 'unexpected stale value')
    published = {
      context: parseContext(pubObj.context, 'controlState.published.context'),
      presentation: pubObj.presentation === null
        ? null
        : parsePresentation(pubObj.presentation, 'controlState.published.presentation'),
      replayPresentationId: asNullableString(
        pubObj.replayPresentationId,
        'controlState.published.replayPresentationId',
        PARSE_LIMITS.maxIdLength,
      ),
      stale,
    }
  }

  const outputsRaw = asArray(obj.outputs, 'controlState.outputs', PARSE_LIMITS.maxOutputs)
  const outputs: OutputPresence[] = outputsRaw.map((item, idx) => {
    const oPath = `controlState.outputs[${idx}]`
    const o = asRecord(item, oPath)
    return {
      clientId: asString(o.clientId, `${oPath}.clientId`, PARSE_LIMITS.maxIdLength, false),
      lastSeenAt: asIsoDate(o.lastSeenAt, `${oPath}.lastSeenAt`),
      renderedRevision: asInt(o.renderedRevision, `${oPath}.renderedRevision`, 0),
      state: asEnum(o.state, `${oPath}.state`, OUTPUT_STATES),
    }
  })

  return {
    serverNow: asIsoDate(obj.serverNow, 'controlState.serverNow'),
    channel: {
      id: asString(chObj.id, 'controlState.channel.id', PARSE_LIMITS.maxIdLength, false),
      kind,
      label: asString(chObj.label, 'controlState.channel.label', PARSE_LIMITS.maxTextLength),
      status: chStatus,
      revision: asInt(chObj.revision, 'controlState.channel.revision', 0),
      grant: asNullableString(chObj.grant, 'controlState.channel.grant', PARSE_LIMITS.maxIdLength),
    },
    editing: parseEditing(obj.editing, 'controlState.editing'),
    matches,
    published,
    outputs,
  }
}

export function parsePreviewResult(raw: unknown): PreviewResult {
  const obj = asRecord(raw, 'preview')
  const errorsRaw = asArray(obj.errors, 'preview.errors', PARSE_LIMITS.maxIssues)
  const errors: PreviewIssue[] = errorsRaw.map((item, idx) => {
    const iPath = `preview.errors[${idx}]`
    const issue = asRecord(item, iPath)
    if (!isErrorCode(issue.code)) {
      fail('INVALID_TYPE', `${iPath}.code`, 'expected ErrorCode')
    }
    const parsed: PreviewIssue = { code: issue.code as ErrorCode }
    if (issue.memberId !== undefined) {
      parsed.memberId = asString(issue.memberId, `${iPath}.memberId`, PARSE_LIMITS.maxIdLength, false)
    }
    if (issue.missing !== undefined) {
      const mArr = asArray(issue.missing, `${iPath}.missing`, 2)
      parsed.missing = mArr.map((m, mIdx) => {
        if (m !== 'lane' && m !== 'hero') {
          fail('INVALID_TYPE', `${iPath}.missing[${mIdx}]`, 'expected lane or hero')
        }
        return m
      })
    }
    return parsed
  })

  const warningsRaw = asArray(obj.warnings, 'preview.warnings', PARSE_LIMITS.maxWarnings)
  const warnings = warningsRaw.map((w, idx) => {
    if (w !== 'DUPLICATE_HERO' && w !== 'DUPLICATE_LANE') {
      fail('INVALID_TYPE', `preview.warnings[${idx}]`, 'unexpected warning')
    }
    return w
  })

  return {
    sourceVersion: asString(obj.sourceVersion, 'preview.sourceVersion', PARSE_LIMITS.maxIdLength, false),
    content: obj.content === null ? null : parseScenePayload(obj.content, 'preview.content'),
    errors,
    warnings,
  }
}
