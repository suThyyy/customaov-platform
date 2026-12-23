import assert from 'node:assert/strict'
import test from 'node:test'

import { handleMatchHistoryRequest, errorResponse, type SupabaseLike } from '../_shared/match_history.ts'

async function call(req: Request, client: SupabaseLike, deps: any = {}) {
  try { return await handleMatchHistoryRequest(req, client, deps) } catch (e) { return errorResponse(e) }
}

type Row = Record<string, unknown>

function makeClient(opts?: {
  userId?: string | null
  authError?: string | null
  roomHostId?: string | null
  game?: Row | null
  context?: Row | null
  link?: Row | null
  match?: Row | null
  rpcImpl?: (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>
}) {
  const calls: { kind: string; name: string; args?: unknown }[] = []
  const state = {
    game: (opts?.game ?? { id: '11111111-1111-4111-8111-111111111111', series_id: '22222222-2222-4222-8222-222222222222', started_at: '2026-11-15T10:00:00Z', ended_at: '2026-11-15T10:20:00Z' }) as Row | null,
    context: (opts?.context ?? { game_id: '11111111-1111-4111-8111-111111111111', room_id: '33333333-3333-4333-8333-333333333333', sync_status: 'pending', uid_hits: null, attempts: 0 }) as Row | null,
    room: { id: '33333333-3333-4333-8333-333333333333', host_user_id: opts?.roomHostId === undefined ? 'user-1' : opts.roomHostId } as Row | null,
    link: (opts?.link ?? null) as Row | null,
    match: (opts?.match ?? null) as Row | null,
  }

  const client: SupabaseLike = {
    auth: {
      async getUser(token: string) {
        calls.push({ kind: 'auth.getUser', name: token })
        if (opts?.authError) return { data: { user: null }, error: { message: opts.authError } }
        if (opts?.userId === null) return { data: { user: null }, error: null }
        return { data: { user: { id: opts?.userId ?? 'user-1' } }, error: null }
      },
    },
    rpc: async (name: string, args?: Record<string, unknown>) => {
      calls.push({ kind: 'rpc', name, args })
      if (opts?.rpcImpl) return opts.rpcImpl(name, args)
      if (name === 'sync_game') {
        state.context = { ...(state.context ?? {}), sync_status: 'matched', uid_hits: 7, attempts: Number(state.context?.attempts ?? 0) + 1 }
        state.link = { game_id: args?.p_game, match_id: '215133_1796501554', blue_team: 'a' }
        return { data: 'matched', error: null }
      }
      return { data: null, error: null }
    },
    from(table: string) {
      return {
        select(_cols: string) {
          return {
            eq(_col: string, _value: unknown) {
              return {
                async maybeSingle<T>() {
                  calls.push({ kind: 'select', name: table, args: { col: _col, value: _value } })
                  const map: Record<string, Row | null> = { game_context: state.context, series_games: state.game, rooms: state.room, game_match_links: state.link, game_matches: state.match }
                  return { data: (map[table] ?? null) as T | null, error: null }
                },
                async single<T>() {
                  return this.maybeSingle<T>()
                },
              }
            },
            in() {
              return { async returns<T>() { return { data: [] as unknown as T[], error: null } } }
            },
          }
        },
        update(values: Record<string, unknown>) {
          return {
            async eq(_col: string, value: unknown) {
              calls.push({ kind: 'update', name: table, args: { values, col: _col, value } })
              if (table === 'game_context' && state.context && state.context.game_id === value) {
                state.context = { ...state.context, ...values }
              }
              return { data: null, error: null }
            },
          }
        },
      }
    },
  }
  return { client, calls, state }
}

function req(path: string, body?: unknown, auth = 'Bearer jwt-token') {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (auth) headers.authorization = auth
  return new Request(`https://example.functions.supabase.co/match-history/${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body ?? {}),
  })
}

const GAME_ID = '11111111-1111-4111-8111-111111111111'

test('rejects missing JWT', async () => {
  const { client } = makeClient()
  const res = await call(new Request('https://example.functions.supabase.co/match-history/link', { method: 'POST', body: '{}' }), client)
  assert.equal(res.status, 401)
})

test('rejects invalid JWT', async () => {
  const { client } = makeClient({ userId: null })
  const res = await call(req('link', { worldId: 1011, uid: '1' }), client)
  assert.equal(res.status, 401)
})

test('link uses JWT user id (ignores client user id) and calls link_game_uid', async () => {
  const { client, calls } = makeClient({ userId: 'user-1' })
  const res = await call(req('link', { worldId: 1011, uid: '999', ingameName: 'Ten', userId: 'evil' }), client)
  assert.equal(res.status, 200)
  const rpc = calls.find((c) => c.kind === 'rpc' && c.name === 'link_game_uid')
  assert.deepEqual(rpc?.args, { p_user: 'user-1', p_world: 1011, p_uid: '999', p_name: 'Ten' })
})

test('unlink uses JWT user id only', async () => {
  const { client, calls } = makeClient({ userId: 'user-2' })
  const res = await call(req('unlink', { userId: 'evil' }), client)
  assert.equal(res.status, 200)
  const rpc = calls.find((c) => c.kind === 'rpc' && c.name === 'unlink_game_uid')
  assert.deepEqual(rpc?.args, { p_user: 'user-2' })
})

test('sync forbidden for non-host', async () => {
  const { client, calls } = makeClient({ userId: 'user-2', roomHostId: 'host-1' })
  const res = await call(req('sync', { gameId: GAME_ID }), client)
  assert.equal(res.status, 403)
  assert.equal(calls.some((c) => c.kind === 'rpc' && c.name === 'sync_game'), false)
})

test('sync by host calls mock provider anchored to game time and sync_game rpc', async () => {
  const { client, calls, state } = makeClient({ userId: 'host-1', roomHostId: 'host-1' })
  let seenAnchor: string | undefined
  const res = await call(req('sync', { gameId: GAME_ID }), client, {
    fetchProvider: async ({ game }) => {
      seenAnchor = game.started_at
      return { ok: true, target_uid: '1', logic_world_id: 1011, match_count: 0, matches: [] }
    },
  })
  assert.equal(res.status, 200)
  const body = await res.json() as any
  assert.equal(body.status, 'matched')
  assert.equal(seenAnchor, '2026-11-15T10:00:00Z')
  const syncCall = calls.find((c) => c.kind === 'rpc' && c.name === 'sync_game')
  assert.equal((syncCall?.args as any).p_game, GAME_ID)
  assert.equal((syncCall?.args as any).p_match_id, null)
  assert.equal((syncCall?.args as any).p_blue_team, null)
  assert.equal(state.context?.sync_status, 'matched')
})

test('sync is idempotent when called repeatedly (rpc called each time, returns matched)', async () => {
  const { client, calls } = makeClient({ userId: 'host-1', roomHostId: 'host-1' })
  const deps = { fetchProvider: async () => ({ ok: true, target_uid: '1', logic_world_id: 1011, match_count: 0, matches: [] }) }
  const r1 = await call(req('sync', { gameId: GAME_ID }), client, deps)
  const r2 = await call(req('sync', { gameId: GAME_ID }), client, deps)
  assert.equal(r1.status, 200)
  assert.equal(r2.status, 200)
  const syncCalls = calls.filter((c) => c.kind === 'rpc' && c.name === 'sync_game')
  assert.equal(syncCalls.length, 2)
  assert.equal((await r2.json() as any).status, 'matched')
})

test('provider error marks game_context error and returns retryable status', async () => {
  const { client, state } = makeClient({ userId: 'host-1', roomHostId: 'host-1' })
  const res = await call(req('sync', { gameId: GAME_ID }), client, {
    fetchProvider: async () => { throw new Error('timeout') },
  })
  assert.equal(res.status, 200)
  const body = await res.json() as any
  assert.equal(body.status, 'error')
  assert.equal(body.attempts, 1)
  assert.equal(state.context?.sync_status, 'error')
  assert.match(String(state.context?.last_error), /timeout/)
})

test('slow provider is awaited (no crash) and returns response', async () => {
  const { client } = makeClient({ userId: 'host-1', roomHostId: 'host-1' })
  const res = await call(req('sync', { gameId: GAME_ID }), client, {
    fetchProvider: async () => {
      await new Promise((r) => setTimeout(r, 30))
      return { ok: true, target_uid: '1', logic_world_id: 1011, match_count: 0, matches: [] }
    },
  })
  assert.equal(res.status, 200)
  assert.equal((await res.json() as any).status, 'matched')
})



