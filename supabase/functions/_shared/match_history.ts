import { fetchMockProviderPayload, type ProviderPayload } from './provider.ts'

export type Json = Record<string, unknown> | unknown[] | string | number | boolean | null
export interface AuthUser { id: string; is_anonymous?: boolean; role?: string }
export interface QueryResult<T> { data: T | null; error: { message: string; code?: string; details?: string; hint?: string } | null }
export interface ListResult<T> { data: T[] | null; error: { message: string; code?: string; details?: string; hint?: string } | null }

export interface SupabaseLike {
  auth: { getUser(token: string): Promise<{ data: { user: AuthUser | null }; error: { message: string } | null }> }
  rpc(name: string, args?: Record<string, unknown>): Promise<{ data: unknown; error: { message: string; code?: string; details?: string; hint?: string } | null }>
  from(table: string): {
    select(cols: string): {
      eq(col: string, value: unknown): {
        maybeSingle<T = unknown>(): Promise<QueryResult<T>>
        single<T = unknown>(): Promise<QueryResult<T>>
        returns<T = unknown>(): Promise<ListResult<T>>
      }
      in(col: string, values: unknown[]): { returns<T = unknown>(): Promise<ListResult<T>> }
    }
    update(values: Record<string, unknown>): {
      eq(col: string, value: unknown): Promise<{ data: unknown; error: { message: string; code?: string } | null }>
    }
  }
}

type ProviderFetch = (args: { game: SeriesGameRow; context: GameContextRow; uid: string | null }) => Promise<ProviderPayload>

function readEnv(name: string): string | undefined {
  const deno = (globalThis as { Deno?: { env?: { get?: (key: string) => string | undefined } } }).Deno
  return deno?.env?.get?.(name)
}

export function getMockAllowedRoomIds(): Set<string> {
  const raw = readEnv('MATCH_HISTORY_MOCK_ROOM_IDS') ?? ''
  return new Set(raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))
}

export function isMockProviderAllowedForRoom(roomId: string): boolean {
  return getMockAllowedRoomIds().has(roomId)
}

export function resolveDefaultProvider(roomId: string): ProviderFetch {
  // Mặc định chặn mock trên prod; chỉ cho phòng test được chỉ định rõ bằng env.
  // Chưa cấu hình provider thật => không import gì.
  if (isMockProviderAllowedForRoom(roomId)) {
    return async ({ game }) => await fetchMockProviderPayload(game)
  }
  throw new HttpError(503, 'PROVIDER_NOT_CONFIGURED', 'Chua cau hinh provider that cho phong nay; mock provider bi chan')
}

export type SyncStatus = 'pending' | 'matched' | 'not_found' | 'needs_review' | 'error'
export interface SyncResponse { status: SyncStatus; uidHits: number | null; resultConflict: boolean; attempts: number }

export class HttpError extends Error {
  status: number
  code: string
  details?: unknown
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...corsHeaders } })
}
export function optionsResponse(): Response { return new Response('ok', { headers: corsHeaders }) }
export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) return jsonResponse({ error: { code: err.code, message: err.message, details: err.details } }, err.status)
  const message = err instanceof Error ? err.message : 'Loi khong xac dinh'
  return jsonResponse({ error: { code: 'INTERNAL', message } }, 500)
}

export function requireBearer(req: Request): string {
  const header = req.headers.get('authorization') || req.headers.get('Authorization')
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'UNAUTHENTICATED', 'Thieu JWT')
  const token = header.slice('Bearer '.length).trim()
  if (!token) throw new HttpError(401, 'UNAUTHENTICATED', 'Thieu JWT')
  return token
}

export async function requireUser(client: SupabaseLike, req: Request): Promise<AuthUser> {
  const token = requireBearer(req)
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'UNAUTHENTICATED', 'JWT khong hop le')
  return data.user
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

export function parseLinkBody(value: unknown): { worldId: number; uid: string; ingameName: string | null } {
  const body = asObject(value)
  const worldId = body.worldId
  const uid = body.uid
  const ingameName = body.ingameName
  if (typeof worldId !== 'number' || !Number.isInteger(worldId) || worldId <= 0) throw new HttpError(400, 'VALIDATION', 'worldId khong hop le')
  if (typeof uid !== 'string' || !/^[0-9]+$/.test(uid)) throw new HttpError(400, 'VALIDATION', 'uid khong hop le')
  let name: string | null = null
  if (ingameName !== undefined) {
    if (typeof ingameName !== 'string') throw new HttpError(400, 'VALIDATION', 'ingameName khong hop le')
    const trimmed = ingameName.trim()
    if (!trimmed || trimmed.length > 40) throw new HttpError(400, 'VALIDATION', 'ingameName khong hop le')
    name = trimmed
  }
  return { worldId, uid, ingameName: name }
}

export function parseSyncBody(value: unknown): { gameId: string; matchId?: string; blueTeam?: 'a' | 'b' } {
  const body = asObject(value)
  const gameId = body.gameId
  const matchId = body.matchId
  const blueTeam = body.blueTeam
  if (typeof gameId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(gameId)) {
    throw new HttpError(400, 'VALIDATION', 'gameId khong hop le')
  }
  const hasMatchId = matchId !== undefined
  const hasBlueTeam = blueTeam !== undefined
  if (hasMatchId !== hasBlueTeam) throw new HttpError(400, 'VALIDATION', 'matchId va blueTeam phai di cung nhau')
  if (!hasMatchId) return { gameId }
  if (typeof matchId !== 'string' || !matchId.trim()) throw new HttpError(400, 'VALIDATION', 'matchId khong hop le')
  if (blueTeam !== 'a' && blueTeam !== 'b') throw new HttpError(400, 'VALIDATION', 'blueTeam khong hop le')
  return { gameId, matchId: matchId.trim(), blueTeam }
}

type GameContextRow = { game_id: string; room_id: string; sync_status: SyncStatus | null; uid_hits: number | null; attempts: number }
type RoomRow = { id: string; host_user_id: string | null; competition_tournament_id: string | null }
type TournamentRow = { id: string; btc_id: string | null }
type GamePlayerRow = { game_uid: string | null }
type SeriesGameRow = { id: string; series_id: string; started_at: string; ended_at: string | null }
export interface SyncDeps {
  fetchProvider?: (args: { game: SeriesGameRow; context: GameContextRow; uid: string | null }) => Promise<ProviderPayload>
  now?: () => Date
  maxRetries?: number
  backoffMs?: number
}

export const MAX_PROVIDER_RETRIES = 2
export const PROVIDER_BACKOFF_MS = 150

async function getGameContext(client: SupabaseLike, gameId: string): Promise<GameContextRow> {
  const { data, error } = await client.from('game_context').select('game_id, room_id, sync_status, uid_hits, attempts').eq('game_id', gameId).maybeSingle<GameContextRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc game_context', error.message)
  if (!data) throw new HttpError(404, 'NOT_FOUND', 'Khong tim thay game context')
  return data
}
export async function getGame(client: SupabaseLike, gameId: string): Promise<SeriesGameRow> {
  const { data, error } = await client.from('series_games').select('id, series_id, started_at, ended_at').eq('id', gameId).maybeSingle<SeriesGameRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc game', error.message)
  if (!data) throw new HttpError(404, 'NOT_FOUND', 'Khong tim thay game')
  return data
}
async function getRoom(client: SupabaseLike, roomId: string): Promise<RoomRow> {
  const { data, error } = await client.from('rooms').select('id, host_user_id, competition_tournament_id').eq('id', roomId).maybeSingle<RoomRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc room', error.message)
  if (!data) throw new HttpError(404, 'NOT_FOUND', 'Khong tim thay room')
  return data
}
async function isTournamentBtc(client: SupabaseLike, tournamentId: string, userId: string): Promise<boolean> {
  const { data, error } = await client.from('competition_tournaments').select('id, btc_id').eq('id', tournamentId).maybeSingle<TournamentRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc competition_tournaments', error.message)
  return Boolean(data?.btc_id && data.btc_id === userId)
}
async function assertCanSync(client: SupabaseLike, user: AuthUser, gameId: string): Promise<{ game: SeriesGameRow; context: GameContextRow }> {
  // Cùng nguyên tắc require_room_organizer: không chấp nhận phiên anonymous / khác authenticated.
  if (user.is_anonymous === true || (user.role !== undefined && user.role !== 'authenticated')) {
    throw new HttpError(403, 'FORBIDDEN', 'Can tai khoan organization de sync')
  }
  const [game, context] = await Promise.all([getGame(client, gameId), getGameContext(client, gameId)])
  const room = await getRoom(client, context.room_id)
  const isHost = Boolean(room.host_user_id && room.host_user_id === user.id)
  const isBtc = Boolean(room.competition_tournament_id && await isTournamentBtc(client, room.competition_tournament_id, user.id))
  if (!isHost && !isBtc) throw new HttpError(403, 'FORBIDDEN', 'Chi Host phong hoac BTC giai moi duoc sync game nay')
  return { game, context }
}
export async function getLinkedUids(client: SupabaseLike, gameId: string): Promise<string[]> {
  const { data, error } = await client.from('game_players').select('game_uid').eq('game_id', gameId).returns<GamePlayerRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc game_players', error.message)
  const seen = new Set<string>()
  const uids: string[] = []
  for (const row of data ?? []) {
    const uid = typeof row.game_uid === 'string' ? row.game_uid.trim() : ''
    if (uid && !seen.has(uid)) { seen.add(uid); uids.push(uid) }
  }
  return uids
}

export function isTransientError(err: unknown): boolean {
  const code = String((err as { code?: unknown } | null)?.code ?? '')
  if (code === 'PROVIDER_NOT_CONFIGURED') return false
  const status = (err as { status?: unknown } | null)?.status
  if (typeof status === 'number' && (status === 408 || status >= 500)) return true
  if (['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNABORTED', 'ENOTFOUND'].includes(code)) return true
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase()
  return /(timeout|timed out|temporarily|service unavailable|internal|9999|too many requests|rate limit|bad gateway|network)/.test(msg)
}

export function isProviderTransientPayload(payload: ProviderPayload): boolean {
  const p = payload as unknown as Record<string, unknown>
  if (p.ok === false || p.error_code === 9999 || p.code === 9999) return true
  return typeof p.error === 'string' && isTransientError(new Error(p.error))
}


export async function linkUid(client: SupabaseLike, user: AuthUser, body: unknown): Promise<{ ok: true }> {
  const input = parseLinkBody(body)
  const { error } = await client.rpc('link_game_uid', { p_user: user.id, p_world: input.worldId, p_uid: input.uid, p_name: input.ingameName })
  if (error) {
    const msg = error.message || 'Khong lien ket duoc UID'
    const lower = msg.toLowerCase()
    if (lower.includes('doi uid sau') || lower.includes('15 ngay')) throw new HttpError(409, 'CONFLICT', msg)
    throw new HttpError(400, 'VALIDATION', msg)
  }
  return { ok: true }
}

export async function unlinkUid(client: SupabaseLike, user: AuthUser): Promise<{ ok: true }> {
  const { error } = await client.rpc('unlink_game_uid', { p_user: user.id })
  if (error) throw new HttpError(400, 'VALIDATION', error.message || 'Khong go lien ket duoc UID')
  return { ok: true }
}

async function readSyncResult(client: SupabaseLike, gameId: string): Promise<SyncResponse> {
  const context = await getGameContext(client, gameId)
  let resultConflict = false
  const { data: link } = await client.from('game_match_links').select('game_id, match_id, blue_team').eq('game_id', gameId).maybeSingle<{ game_id: string; match_id: string; blue_team: 'a' | 'b' }>()
  if (link) {
    const [{ data: game }, { data: match }] = await Promise.all([
      client.from('series_games').select('id, winner').eq('id', gameId).maybeSingle<{ id: string; winner: 'a' | 'b' | null }>(),
      client.from('game_matches').select('match_id, win_camp').eq('match_id', link.match_id).maybeSingle<{ match_id: string; win_camp: 1 | 2 | null }>(),
    ])
    if (game?.winner && match?.win_camp) {
      const providerWinner = match.win_camp === 1 ? link.blue_team : (link.blue_team === 'a' ? 'b' : 'a')
      resultConflict = providerWinner !== game.winner
    }
  }
  return { status: (context.sync_status ?? 'pending') as SyncStatus, uidHits: context.uid_hits ?? null, resultConflict, attempts: context.attempts ?? 0 }
}

async function markSyncError(client: SupabaseLike, gameId: string, message: string, attemptsDelta = 1): Promise<void> {
  const ctx = await client.from('game_context').select('game_id, attempts').eq('game_id', gameId).maybeSingle<{ game_id: string; attempts: number }>()
  const attempts = (ctx.data?.attempts ?? 0) + Math.max(1, attemptsDelta)
  await client.from('game_context').update({ sync_status: 'error', attempts, checked_at: new Date().toISOString(), last_error: message.slice(0, 500) }).eq('game_id', gameId)
}

async function errorSyncResponse(client: SupabaseLike, gameId: string, fallbackAttempts: number): Promise<SyncResponse> {
  const current = await getGameContext(client, gameId).catch(() => null)
  return { status: 'error', uidHits: current?.uid_hits ?? null, resultConflict: false, attempts: current?.attempts ?? fallbackAttempts }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function syncGame(client: SupabaseLike, user: AuthUser, body: unknown, deps: SyncDeps = {}): Promise<SyncResponse> {
  const input = parseSyncBody(body)
  const { game, context } = await assertCanSync(client, user, input.gameId)
  const fetchProvider = deps.fetchProvider ?? resolveDefaultProvider(context.room_id)
  const maxRetries = deps.maxRetries ?? MAX_PROVIDER_RETRIES
  const backoffMs = deps.backoffMs ?? PROVIDER_BACKOFF_MS
  const linkedUids = await getLinkedUids(client, input.gameId)
  // Bỏ qua UID null: không gọi provider khi không có UID liên kết; vẫn gọi sync_game
  // với payload rỗng để game_context chuyển sang not_found thay vì pending mãi.
  const targets: (string | null)[] = linkedUids.length > 0 ? linkedUids : [null]
  const counter = { attempts: 0 }
  let lastError = 'Provider error'
  let synced = false
  let fatal = false

  for (const uid of targets) {
    if (fatal) break
    let payload: ProviderPayload | null = null
    if (uid !== null) {
      for (let retry = 0; retry <= maxRetries; retry++) {
        counter.attempts += 1
        try {
          const candidate = await fetchProvider({ game, context, uid })
          if (isProviderTransientPayload(candidate)) {
            lastError = String((candidate as unknown as Record<string, unknown>).error ?? 'Provider tam thoi khong san sang')
            if (retry < maxRetries) { if (backoffMs > 0) await sleep(backoffMs); continue }
            break
          }
          payload = candidate
          break
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Provider error'
          if (isTransientError(err) && retry < maxRetries) {
            if (backoffMs > 0) await sleep(backoffMs)
            continue
          }
          break
        }
      }
    } else {
      payload = { ok: true, logic_world_id: null, match_count: 0, matches: [] }
    }

    if (!payload) continue

    for (let retry = 0; retry <= maxRetries; retry++) {
      // Lần gọi đầu đã được sync_game tự tăng attempts; chỉ đếm các lần retry RPC.
      if (retry > 0) counter.attempts += 1
      const { error, data } = await client.rpc('sync_game', {
        p_game: input.gameId, p_payload: payload,
        p_match_id: input.matchId ?? null, p_blue_team: input.blueTeam ?? null,
      })
      if (!error) {
        synced = true
        // Dừng ngay khi đã khớp hoặc cần review; không quét tiếp các UID khác.
        if (data === 'matched' || data === 'needs_review') return await readSyncResult(client, input.gameId)
        break
      }
      lastError = error.message || 'sync_game failed'
      // Chỉ retry RPC khi lỗi tạm thời; lỗi validation/quyền dừng hẳn toàn bộ vòng UID.
      if (isTransientError(new Error(lastError)) && retry < maxRetries) {
        if (backoffMs > 0) await sleep(backoffMs)
        continue
      }
      fatal = true
      break
    }
  }

  if (!synced) {
    await markSyncError(client, input.gameId, lastError, counter.attempts)
    return await errorSyncResponse(client, input.gameId, (context.attempts ?? 0) + counter.attempts)
  }
  return await readSyncResult(client, input.gameId)
}

export async function handleMatchHistoryRequest(req: Request, client: SupabaseLike, deps: SyncDeps = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return optionsResponse()
  if (req.method !== 'POST') throw new HttpError(405, 'VALIDATION', 'Method not allowed')
  const url = new URL(req.url)
  const action = url.pathname.split('/').filter(Boolean).pop()
  const body = await req.json().catch(() => ({}))
  const user = await requireUser(client, req)
  switch (action) {
    case 'link': return jsonResponse(await linkUid(client, user, body))
    case 'unlink': return jsonResponse(await unlinkUid(client, user))
    case 'sync': return jsonResponse(await syncGame(client, user, body, deps))
    default: throw new HttpError(404, 'NOT_FOUND', `Unknown action: ${action ?? ''}`)
  }
}
