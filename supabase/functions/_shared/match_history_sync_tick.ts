import type { ProviderPayload } from './provider.ts'
import {
  HttpError,
  MAX_PROVIDER_RETRIES,
  PROVIDER_BACKOFF_MS,
  corsHeaders,
  errorResponse,
  getGame,
  getLinkedUids,
  isProviderTransientPayload,
  isTransientError,
  jsonResponse,
  optionsResponse,
  resolveDefaultProvider,
  type SupabaseLike,
} from './match_history.ts'

export const JOB_SECRET_HEADER = 'x-match-history-job-secret'

export interface ClaimedRow {
  game_id: string
  room_id: string
  series_id: string
  mode: string
  attempts: number
  sync_status: string
}

export interface SyncTickDeps {
  fetchProvider?: (args: { game: Awaited<ReturnType<typeof getGame>>; uid: string | null }) => Promise<ProviderPayload>
  sleep?: (ms: number) => Promise<void>
  maxRetries?: number
  backoffMs?: number
  limit?: number
  cooldown?: string
}

export interface SyncTickSummary {
  ok: true
  claimed: number
  matched: number
  needs_review: number
  not_found: number
  error: number
  exhausted: number
}

function emptySummary(claimed: number): SyncTickSummary {
  return { ok: true, claimed, matched: 0, needs_review: 0, not_found: 0, error: 0, exhausted: 0 }
}

function recordOutcome(summary: SyncTickSummary, status: unknown): void {
  if (status === 'matched' || status === 'needs_review' || status === 'not_found' || status === 'error' || status === 'exhausted') {
    summary[status] += 1
  }
}

export async function finishAttempt(
  client: SupabaseLike,
  gameId: string,
  status: string,
  errorText: string | null = null,
  attemptsDelta = 0,
): Promise<string> {
  const { data, error } = await client.rpc('match_history_finish_attempt', {
    p_game: gameId,
    p_status: status,
    p_error: errorText,
    p_attempts_delta: attemptsDelta,
  })
  if (error) throw new HttpError(500, 'INTERNAL', 'Khong cap nhat duoc ket qua job', error.message)
  return String(data ?? status)
}

async function fetchProviderPayload(
  client: SupabaseLike,
  row: ClaimedRow,
  uid: string | null,
  deps: SyncTickDeps,
  counter: { attempts: number },
): Promise<{ payload: ProviderPayload | null; error: string | null }> {
  const game = await getGame(client, row.game_id)
  const fetchProvider = deps.fetchProvider ?? ((args) => resolveDefaultProvider(row.room_id)({ game: args.game, context: { game_id: row.game_id, room_id: row.room_id, sync_status: row.sync_status as never, uid_hits: null, attempts: row.attempts }, uid: args.uid }))
  const maxRetries = deps.maxRetries ?? MAX_PROVIDER_RETRIES
  const backoffMs = deps.backoffMs ?? PROVIDER_BACKOFF_MS
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
  let lastError = 'Provider error'
  for (let retry = 0; retry <= maxRetries; retry++) {
    counter.attempts += 1
    try {
      const candidate = await fetchProvider({ game, uid })
      if (isProviderTransientPayload(candidate)) {
        lastError = String((candidate as unknown as Record<string, unknown>).error ?? 'Provider tam thoi khong san sang')
        if (retry < maxRetries) { if (backoffMs > 0) await sleep(backoffMs); continue }
        return { payload: null, error: lastError }
      }
      return { payload: candidate, error: null }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Provider error'
      if (isTransientError(err) && retry < maxRetries) {
        if (backoffMs > 0) await sleep(backoffMs)
        continue
      }
      return { payload: null, error: lastError }
    }
  }
  return { payload: null, error: lastError }
}

async function syncClaimedGame(
  client: SupabaseLike,
  row: ClaimedRow,
  deps: SyncTickDeps,
): Promise<string> {
  const linkedUids = await getLinkedUids(client, row.game_id)
  const targets: (string | null)[] = linkedUids.length > 0 ? linkedUids : [null]
  const counter = { attempts: 0 }
  let lastError = 'Provider error'
  let anyRpcSuccess = false

  for (const uid of targets) {
    const { payload, error } = await fetchProviderPayload(client, row, uid, deps, counter)
    if (!payload) {
      lastError = error ?? lastError
      continue
    }

    const maxRetries = deps.maxRetries ?? MAX_PROVIDER_RETRIES
    const backoffMs = deps.backoffMs ?? PROVIDER_BACKOFF_MS
    const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
    for (let retry = 0; retry <= maxRetries; retry++) {
      if (retry > 0) counter.attempts += 1
      const { data, error: rpcError } = await client.rpc('sync_game', {
        p_game: row.game_id,
        p_payload: payload,
        p_match_id: null,
        p_blue_team: null,
      })
      if (!rpcError) {
        anyRpcSuccess = true
        const status = String(data ?? 'not_found')
        if (status === 'matched' || status === 'needs_review') {
          // sync_game đã tự tăng attempts 1 lần; không cộng delta.
          return await finishAttempt(client, row.game_id, status)
        }
        if (status === 'error') {
          lastError = 'sync_game tra ve error'
          break
        }
        break // not_found: thử UID tiếp theo
      }
      lastError = rpcError.message || 'sync_game failed'
      if (isTransientError(new Error(lastError)) && retry < maxRetries) {
        if (backoffMs > 0) await sleep(backoffMs)
        continue
      }
      // Lỗi không tạm thời / quyền: dừng ván này, vẫn xử lý các ván khác.
      return await finishAttempt(client, row.game_id, 'error', lastError, Math.max(1, counter.attempts))
    }
  }

  if (anyRpcSuccess) {
    return await finishAttempt(client, row.game_id, 'not_found')
  }
  // Provider lỗi trước khi gọi được sync_game: vẫn tiêu 1 lượt thử để job có giới hạn.
  return await finishAttempt(client, row.game_id, 'error', lastError, Math.max(1, counter.attempts))
}

export async function handleSyncTickRequest(
  req: Request,
  client: SupabaseLike,
  deps: SyncTickDeps = {},
): Promise<Response> {
  if (req.method === 'OPTIONS') return optionsResponse()
  if (req.method !== 'POST') throw new HttpError(405, 'VALIDATION', 'Method not allowed')

  const secret = req.headers.get(JOB_SECRET_HEADER) ?? req.headers.get(JOB_SECRET_HEADER.toUpperCase())
  if (!secret) throw new HttpError(401, 'UNAUTHENTICATED', 'Thieu job secret')

  // Xác thực bằng secret trong Vault (constant-time ở DB), KHÔNG dùng JWT người dùng.
  const { data: verified, error: verifyError } = await client.rpc('match_history_verify_job_secret', { p_secret: secret })
  if (verifyError) throw new HttpError(500, 'INTERNAL', 'Khong xac thuc duoc job secret', verifyError.message)
  if (verified !== true) throw new HttpError(401, 'UNAUTHENTICATED', 'Job secret khong hop le')

  const { data: claimedData, error: claimError } = await client.rpc('match_history_sync_claim_batch', {
    p_limit: deps.limit ?? 10,
    p_cooldown: deps.cooldown ?? '2 minutes',
  })
  if (claimError) throw new HttpError(500, 'INTERNAL', 'Khong claim duoc lo van dong bo', claimError.message)

  const claimed: ClaimedRow[] = Array.isArray(claimedData) ? (claimedData as ClaimedRow[]) : []
  const summary = emptySummary(claimed.length)
  let runError: string | null = null
  try {
    for (const row of claimed) {
      try {
        const status = await syncClaimedGame(client, row, deps)
        recordOutcome(summary, status)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Sync tick game error'
        runError = message
        const status = await finishAttempt(client, row.game_id, 'error', message, 1)
        recordOutcome(summary, status)
      }
    }
  } finally {
    const { error: finishError } = await client.rpc('match_history_finish_run', { p_error: runError })
    if (finishError) {
      // Không nuốt lỗi nhả lease: cron sẽ retry ở tick sau, nhưng cần báo rõ.
      console.error('match_history_finish_run failed:', finishError.message)
    }
  }
  return jsonResponse(summary)
}

export { corsHeaders, errorResponse }
