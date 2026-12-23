import { MOCK_TODAY } from './clock'
import rawFixture from './fixtures/lienquan-recent-matches.json'

/**
 * Provider-facing mock for Match History (HUY-66).
 *
 * Placement: frontend mock layer (`src/mocks/`) because this is fixture + mock adapter
 * used by UI/dev flows (`?mock=`). HUY-67/68 will define the app/API zod contracts in
 * `packages/contracts/src/matchHistory.ts`; this file keeps provider payload shapes only.
 */

export type ProviderMatchPlayer = {
  uid: string
  world_id: number
  name: string
  camp: 1 | 2
  result: 'WIN' | 'LOSS'
  win: boolean
  hero_id: number
  hero_name?: string
  skin_id?: number
  hero_level?: number
  player_level?: number
  lane: number
  kill: number
  death: number
  assist: number
  gold: number
  damage_to_hero: number
  damage_taken_from_hero: number
  damage_to_turret: number
  mvp: boolean | null
  is_mvp?: boolean
  mvp_score: number
  mvp_score_raw?: number
  badges?: string[]
  rongyu_flag?: number
  equips?: Array<{ id: number; count: number }>
}

export type ProviderMatch = {
  match_id: string
  desk_id?: number
  desk_seq?: number
  game_type: number
  game_type_name?: string
  map_id?: number
  map_type?: number
  start_time: number
  start_time_vn?: string
  duration_sec: number
  duration_str?: string
  win_camp: 1 | 2
  is_bot_match: boolean
  is_ai_mode: boolean
  is_warm_battle: boolean
  player_count: number
  team_blue: ProviderMatchPlayer[]
  team_red: ProviderMatchPlayer[]
  players?: ProviderMatchPlayer[]
}

export type ProviderMatchHistoryResponse = {
  ok: boolean
  target_uid: string
  logic_world_id: number
  zone_version?: number
  svr_pkg_seq?: number
  reserve?: number
  match_count: number
  matches: ProviderMatch[]
  error?: string
}

export interface ProviderMatchHistoryAdapter {
  fetchRecent(uid: string, worldId: number): Promise<ProviderMatchHistoryResponse>
}

export type MatchHistoryMockOptions = {
  /** Anchor date (YYYY-MM-DD). Defaults to MOCK_TODAY. */
  anchorDate?: string
}

export const MATCH_HISTORY_FIXTURE = rawFixture as unknown as ProviderMatchHistoryResponse

const FIXTURE_LATEST_EPOCH = Math.max(...MATCH_HISTORY_FIXTURE.matches.map((m) => m.start_time))

function clonePayload(payload: ProviderMatchHistoryResponse): ProviderMatchHistoryResponse {
  return JSON.parse(JSON.stringify(payload)) as ProviderMatchHistoryResponse
}

export function resolveAnchorEpoch(anchorDate: string = MOCK_TODAY): number {
  const ms = Date.parse(`${anchorDate}T12:00:00Z`)
  if (Number.isNaN(ms)) throw new Error(`Invalid anchorDate: ${anchorDate}`)
  return Math.floor(ms / 1000)
}

function formatVn(epochSec: number): string {
  const d = new Date((epochSec + 7 * 3600) * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}

/** Rebase fixture epochs so latest match lands near anchorDate noon UTC (keeps relative spacing). */
export function rebaseMatchHistoryPayload(
  payload: ProviderMatchHistoryResponse = MATCH_HISTORY_FIXTURE,
  options: MatchHistoryMockOptions = {},
): ProviderMatchHistoryResponse {
  const anchorEpoch = resolveAnchorEpoch(options.anchorDate ?? MOCK_TODAY)
  const next = clonePayload(payload)
  next.matches = next.matches.map((m) => {
    const start = anchorEpoch - (FIXTURE_LATEST_EPOCH - m.start_time)
    return { ...m, start_time: start, start_time_vn: formatVn(start) }
  })
  next.match_count = next.matches.length
  return next
}

/** Backward-compatible alias (defaults to MOCK_TODAY). */
export function rebaseToMockToday(
  payload: ProviderMatchHistoryResponse = MATCH_HISTORY_FIXTURE,
  anchorDate: string = MOCK_TODAY,
): ProviderMatchHistoryResponse {
  return rebaseMatchHistoryPayload(payload, { anchorDate })
}

/** Only custom 5v5 matches (game_type=6) — auto-sync happy path. */
export function customMatchesOnly(
  payload: ProviderMatchHistoryResponse = MATCH_HISTORY_FIXTURE,
): ProviderMatchHistoryResponse {
  const next = clonePayload(payload)
  next.matches = next.matches.filter((m) => m.game_type === 6)
  next.match_count = next.matches.length
  return next
}

/** Simulate provider/API failure. */
export function asProviderError(
  message = 'Mock provider timeout',
  payload: ProviderMatchHistoryResponse = MATCH_HISTORY_FIXTURE,
): ProviderMatchHistoryResponse {
  return {
    ok: false,
    target_uid: payload.target_uid,
    logic_world_id: payload.logic_world_id,
    match_count: 0,
    matches: [],
    error: message,
  }
}

/** Make one player UID missing/unlinked scenario (remove uid from one slot). */
export function withMissingUid(
  payload: ProviderMatchHistoryResponse,
  uid: string,
): ProviderMatchHistoryResponse {
  const next = clonePayload(payload)
  for (const m of next.matches) {
    for (const p of [...m.team_blue, ...m.team_red]) {
      if (p.uid === uid) p.uid = `missing-${uid}`
    }
  }
  return next
}

/** Force result conflict by flipping win_camp on target match (host result remains opposite). */
export function withConflict(
  payload: ProviderMatchHistoryResponse,
  matchId: string,
): ProviderMatchHistoryResponse {
  const next = clonePayload(payload)
  const m = next.matches.find((x) => x.match_id === matchId)
  if (!m) throw new Error(`Match not found: ${matchId}`)
  m.win_camp = m.win_camp === 1 ? 2 : 1
  for (const p of m.team_blue) {
    p.win = m.win_camp === 1
    p.result = p.win ? 'WIN' : 'LOSS'
  }
  for (const p of m.team_red) {
    p.win = m.win_camp === 2
    p.result = p.win ? 'WIN' : 'LOSS'
  }
  return next
}

/** Duplicate a match to create two valid candidates (needs_review scenario). */
export function withDuplicateCandidate(
  payload: ProviderMatchHistoryResponse,
  matchId: string,
): ProviderMatchHistoryResponse {
  const next = clonePayload(payload)
  const m = next.matches.find((x) => x.match_id === matchId)
  if (!m) throw new Error(`Match not found: ${matchId}`)
  const dup = clonePayload({ ...next, matches: [m] }).matches[0]
  dup.match_id = `${m.match_id}_DUP`
  dup.desk_seq = (m.desk_seq ?? 0) + 1
  next.matches.unshift(dup)
  next.match_count = next.matches.length
  return next
}

export function createMockMatchHistoryAdapter(
  options: MatchHistoryMockOptions = {},
): ProviderMatchHistoryAdapter {
  return {
    async fetchRecent(_uid: string, _worldId: number): Promise<ProviderMatchHistoryResponse> {
      // mock: ignore uid/worldId, return fixture (real adapter will call provider)
      return rebaseMatchHistoryPayload(MATCH_HISTORY_FIXTURE, options)
    },
  }
}

export const mockMatchHistoryAdapter: ProviderMatchHistoryAdapter = createMockMatchHistoryAdapter()

export const mockMatchHistoryPayload = rebaseMatchHistoryPayload(MATCH_HISTORY_FIXTURE)

/** Convenience: simulate slow provider. */
export async function fetchRecentSlow(
  adapter: ProviderMatchHistoryAdapter,
  uid: string,
  worldId: number,
  delayMs = 1200,
): Promise<ProviderMatchHistoryResponse> {
  await new Promise((r) => setTimeout(r, delayMs))
  return adapter.fetchRecent(uid, worldId)
}
