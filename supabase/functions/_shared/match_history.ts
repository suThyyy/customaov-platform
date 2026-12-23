import { fetchMockProviderPayload, type ProviderPayload } from './provider.ts'

export type Json = Record<string, unknown> | unknown[] | string | number | boolean | null
export interface AuthUser { id: string }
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
      }
      in(col: string, values: unknown[]): { returns<T = unknown>(): Promise<ListResult<T>> }
    }
    update(values: Record<string, unknown>): {
      eq(col: string, value: unknown): Promise<{ data: unknown; error: { message: string; code?: string } | null }>
    }
  }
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
type RoomRow = { id: string; host_user_id: string | null }
type SeriesGameRow = { id: string; series_id: string; started_at: string; ended_at: string | null }
export interface SyncDeps { fetchProvider?: (args: { game: SeriesGameRow; context: GameContextRow }) => Promise<ProviderPayload>; now?: () => Date }

async function getGameContext(client: SupabaseLike, gameId: string): Promise<GameContextRow> {
  const { data, error } = await client.from('game_context').select('game_id, room_id, sync_status, uid_hits, attempts').eq('game_id', gameId).maybeSingle<GameContextRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc game_context', error.message)
  if (!data) throw new HttpError(404, 'NOT_FOUND', 'Khong tim thay game context')
  return data
}
async function getGame(client: SupabaseLike, gameId: string): Promise<SeriesGameRow> {
  const { data, error } = await client.from('series_games').select('id, series_id, started_at, ended_at').eq('id', gameId).maybeSingle<SeriesGameRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc game', error.message)
  if (!data) throw new HttpError(404, 'NOT_FOUND', 'Khong tim thay game')
  return data
}
async function getRoomHost(client: SupabaseLike, roomId: string): Promise<RoomRow> {
  const { data, error } = await client.from('rooms').select('id, host_user_id').eq('id', roomId).maybeSingle<RoomRow>()
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong doc duoc room', error.message)
  if (!data) throw new HttpError(404, 'NOT_FOUND', 'Khong tim thay room')
  return data
}
async function assertCanSync(client: SupabaseLike, user: AuthUser, gameId: string): Promise<{ game: SeriesGameRow; context: GameContextRow }> {
  const [game, context] = await Promise.all([getGame(client, gameId), getGameContext(client, gameId)])
  const room = await getRoomHost(client, context.room_id)
  if (!room.host_user_id || room.host_user_id !== user.id) throw new HttpError(403, 'FORBIDDEN', 'Chi host room moi duoc sync game nay')
  return { game, context }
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

async function markSyncError(client: SupabaseLike, gameId: string, message: string): Promise<void> {
  const ctx = await client.from('game_context').select('game_id, attempts').eq('game_id', gameId).maybeSingle<{ game_id: string; attempts: number }>()
  const attempts = (ctx.data?.attempts ?? 0) + 1
  await client.from('game_context').update({ sync_status: 'error', attempts, checked_at: new Date().toISOString(), last_error: message.slice(0, 500) }).eq('game_id', gameId)
}

export async function syncGame(client: SupabaseLike, user: AuthUser, body: unknown, deps: SyncDeps = {}): Promise<SyncResponse> {
  const input = parseSyncBody(body)
  const { game, context } = await assertCanSync(client, user, input.gameId)
  const fetchProvider = deps.fetchProvider ?? ((args) => fetchMockProviderPayload(args.game))
  let payload: ProviderPayload
  try {
    payload = await fetchProvider({ game, context })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Provider error'
    await markSyncError(client, input.gameId, message)
    const current = await getGameContext(client, input.gameId).catch(() => null)
    return { status: 'error', uidHits: current?.uid_hits ?? null, resultConflict: false, attempts: current?.attempts ?? (context.attempts ?? 0) + 1 }
  }

  const { error } = await client.rpc('sync_game', { p_game: input.gameId, p_payload: payload, p_match_id: input.matchId ?? null, p_blue_team: input.blueTeam ?? null })
  if (error) {
    await markSyncError(client, input.gameId, error.message || 'sync_game failed')
    const current = await getGameContext(client, input.gameId).catch(() => null)
    return { status: 'error', uidHits: current?.uid_hits ?? null, resultConflict: false, attempts: current?.attempts ?? (context.attempts ?? 0) + 1 }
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
