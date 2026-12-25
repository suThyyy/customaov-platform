import assert from 'node:assert/strict'
import test from 'node:test'

import { handleMatchHistoryRequest, errorResponse, type AuthUser, type SupabaseLike } from '../_shared/match_history.ts'
import { handleSyncTickRequest, JOB_SECRET_HEADER, type ClaimedRow } from '../_shared/match_history_sync_tick.ts'

const SECRET = 'a'.repeat(64)
const GAME_ID = '11111111-1111-4111-8111-111111111111'

type Row = Record<string, unknown>
type RpcResult = { data: unknown; error: { message: string } | null }

function makeClient(opts?: {
  verify?: RpcResult
  claim?: RpcResult
  matchIds?: string[]
  players?: Row[]
  rpcImpl?: (name: string, args?: Record<string, unknown>) => Promise<RpcResult> | RpcResult
}) {
  const calls: { kind: string; name: string; args?: unknown }[] = []
  const matchIds = opts?.matchIds ?? [SECRET]
  let verifyIndex = 0
  const client: SupabaseLike = {
    auth: {
      async getUser(_token: string): Promise<{ data: { user: AuthUser | null }; error: { message: string } | null }> {
        return { data: { user: null }, error: { message: 'no jwt' } }
      },
    },
    rpc: async (name: string, args?: Record<string, unknown>) => {
      calls.push({ kind: 'rpc', name, args })
      if (opts?.rpcImpl) return opts.rpcImpl(name, args)
      if (name === 'match_history_verify_job_secret') return opts?.verify ?? { data: matchIds[verifyIndex++] === args?.p_secret, error: null }
      if (name === 'match_history_sync_claim_batch') return opts?.claim ?? { data: [], error: null }
      if (name === 'match_history_finish_run') return { data: null, error: null }
      if (name === 'match_history_finish_attempt') return { data: args?.p_status, error: null }
      return { data: null, error: null }
    },
    from(table: string) {
      return {
        select(_cols: string) {
          return {
            eq(_col: string, _value: unknown) {
              const q = {
                async maybeSingle<T>() {
                  calls.push({ kind: 'select', name: table })
                  if (table === 'series_games') {
                    return { data: { id: GAME_ID, series_id: '22222222-2222-4222-8222-222222222222', started_at: '2026-11-15T10:00:00Z', ended_at: '2026-11-15T10:20:00Z' } as unknown as T, error: null }
                  }
                  return { data: null as T | null, error: null }
                },
                async returns<T>() {
                  calls.push({ kind: 'select', name: table })
                  if (table === 'game_players') return { data: (opts?.players ?? [{ game_uid: '7770000001' }]) as unknown as T[], error: null }
                  return { data: [] as unknown as T[], error: null }
                },
              }
              return q
            },
          }
        },
        update(_values: Record<string, unknown>) {
          return { async eq() { return { data: null, error: null } } }
        },
      }
    },
  }
  return { calls, client }
}

const claimedRow: ClaimedRow = {
  game_id: GAME_ID,
  room_id: '33333333-3333-4333-8333-333333333333',
  series_id: '22222222-2222-4222-8222-222222222222',
  mode: 'tournament',
  attempts: 1,
  sync_status: 'error',
}

function tickReq(secret: string | null, method = 'POST') {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (secret !== null) headers[JOB_SECRET_HEADER] = secret
  return new Request(`https://example.functions.supabase.co/match-history/sync-tick`, { method, headers, body: method === 'POST' ? '{}' : undefined })
}

async function call(req: Request, client: SupabaseLike, deps: any = {}) {
  try { return await handleSyncTickRequest(req, client, deps) } catch (e) { return errorResponse(e) }
}

const fast = { backoffMs: 0, sleep: async () => {} }

test('sync-tick rejects missing secret without calling any RPC', async () => {
  const { client, calls } = makeClient()
  const res = await call(tickReq(null), client)
  assert.equal(res.status, 401)
  assert.equal(calls.length, 0)
})

test('sync-tick rejects wrong secret (constant-time DB verify) without claiming', async () => {
  const { client, calls } = makeClient({ matchIds: [SECRET] })
  const res = await call(tickReq('b'.repeat(64)), client)
  assert.equal(res.status, 401)
  assert.deepEqual(calls.map((c) => c.name), ['match_history_verify_job_secret'])
})

test('sync-tick propagates verify RPC failure as 500', async () => {
  const { client } = makeClient({ verify: { data: null, error: { message: 'vault down' } } })
  const res = await call(tickReq(SECRET), client)
  assert.equal(res.status, 500)
})

test('sync-tick with empty claim still closes the run', async () => {
  const { client, calls } = makeClient()
  const res = await call(tickReq(SECRET), client)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json() as any, { ok: true, claimed: 0, matched: 0, needs_review: 0, not_found: 0, error: 0, exhausted: 0 })
  assert.deepEqual(calls.map((c) => c.name), ['match_history_verify_job_secret', 'match_history_sync_claim_batch', 'match_history_finish_run'])
})

test('sync-tick syncs BTC tournament game without any user JWT', async () => {
  const { client, calls } = makeClient({
    claim: { data: [claimedRow], error: null },
    rpcImpl: (name, args) => {
      if (name === 'match_history_verify_job_secret') return { data: args?.p_secret === SECRET, error: null }
      if (name === 'match_history_sync_claim_batch') return { data: [claimedRow], error: null }
      if (name === 'sync_game') return { data: 'matched', error: null }
      if (name === 'match_history_finish_attempt') return { data: args?.p_status, error: null }
      if (name === 'match_history_finish_run') return { data: null, error: null }
      return { data: null, error: null }
    },
  })
  const res = await call(tickReq(SECRET), client, {
    ...fast,
    fetchProvider: async () => ({ ok: true, logic_world_id: 9999, match_count: 1, matches: [{ match_id: 'M-1' }] }),
  })
  assert.equal(res.status, 200)
  const body = await res.json() as any
  assert.equal(body.claimed, 1)
  assert.equal(body.matched, 1)
  const syncCall = calls.find((c) => c.name === 'sync_game')
  assert.equal((syncCall?.args as any).p_match_id, null)
  assert.equal((syncCall?.args as any).p_blue_team, null)
  const finish = calls.find((c) => c.name === 'match_history_finish_attempt')
  assert.equal((finish?.args as any).p_attempts_delta, 0)
  assert.equal(calls.some((c) => c.name === 'match_history_finish_run'), true)
})

test('sync-tick retries provider transient errors and consumes one attempt on failure', async () => {
  const { client, calls } = makeClient({ claim: { data: [claimedRow], error: null } })
  let providerCalls = 0
  const res = await call(tickReq(SECRET), client, {
    ...fast,
    fetchProvider: async () => { providerCalls += 1; throw new Error('timeout') },
  })
  assert.equal(res.status, 200)
  assert.equal((await res.json() as any).error, 1)
  assert.equal(providerCalls, 3)
  const finish = calls.find((c) => c.name === 'match_history_finish_attempt')
  assert.equal((finish?.args as any).p_status, 'error')
  assert.equal((finish?.args as any).p_attempts_delta, 3)
  assert.match(String((finish?.args as any).p_error), /timeout/)
})

test('sync-tick not_found is terminal without consuming extra attempt delta', async () => {
  const { client, calls } = makeClient({ claim: { data: [claimedRow], error: null } })
  const res = await call(tickReq(SECRET), client, {
    ...fast,
    fetchProvider: async () => ({ ok: true, logic_world_id: 9999, match_count: 0, matches: [] }),
  })
  assert.equal(res.status, 200)
  assert.equal((await res.json() as any).not_found, 1)
  const finish = calls.find((c) => c.name === 'match_history_finish_attempt')
  assert.equal((finish?.args as any).p_status, 'not_found')
  assert.equal((finish?.args as any).p_attempts_delta, 0)
})

test('sync-tick continues to next game when one game handler throws, and always releases lease', async () => {
  const second: ClaimedRow = { ...claimedRow, game_id: '11111111-1111-4111-8111-111111111199' }
  let throwsOnce = true
  const { client, calls } = makeClient({
    claim: { data: [claimedRow, second], error: null },
    rpcImpl: (name, args) => {
      if (name === 'match_history_verify_job_secret') return { data: args?.p_secret === SECRET, error: null }
      if (name === 'match_history_sync_claim_batch') return { data: [claimedRow, second], error: null }
      if (name === 'match_history_finish_run') return { data: null, error: null }
      if (name === 'match_history_finish_attempt') return { data: args?.p_status, error: null }
      if (name === 'sync_game' && args?.p_game === GAME_ID && throwsOnce) {
        throwsOnce = false
        throw new Error('unexpected game failure')
      }
      return { data: 'matched', error: null }
    },
  })
  const res = await call(tickReq(SECRET), client, {
    ...fast,
    fetchProvider: async () => ({ ok: true, logic_world_id: 9999, match_count: 1, matches: [{ match_id: 'M-1' }] }),
  })
  assert.equal(res.status, 200)
  assert.equal(calls.filter((c) => c.name === 'match_history_finish_run').length, 1)
  assert.equal(calls.filter((c) => c.name === 'match_history_finish_attempt').length, 2)
})

test('sync-tick method validation', async () => {
  const { client } = makeClient()
  assert.equal((await call(tickReq(SECRET, 'GET'), client)).status, 405)
  assert.equal((await call(tickReq(null, 'OPTIONS'), client)).status, 200)
})

test('existing user endpoints still require JWT (no bypass from secret)', async () => {
  const { client } = makeClient()
  try {
    const res = await handleMatchHistoryRequest(new Request('https://example.functions.supabase.co/match-history/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json', [JOB_SECRET_HEADER]: SECRET },
      body: JSON.stringify({ gameId: GAME_ID }),
    }), client)
    assert.equal(res.status, 401)
  } catch (e) {
    assert.equal(errorResponse(e).status, 401)
  }
})
