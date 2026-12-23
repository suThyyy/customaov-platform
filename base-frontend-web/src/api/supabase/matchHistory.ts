import { getSupabaseClient } from './client'

export interface SyncGameResult {
  status: 'pending' | 'matched' | 'not_found' | 'needs_review' | 'error'
  uidHits: number | null
  resultConflict: boolean
  attempts: number
}

export type SyncTriggerResult =
  | { ok: true; data: SyncGameResult }
  | { ok: false; message: string }

export async function syncGameHistory(gameId: string): Promise<SyncTriggerResult> {
  try {
    const client = getSupabaseClient()
    const { data, error } = await client.functions.invoke('match-history/sync', {
      body: { gameId },
    })
    if (error) {
      const message = (error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string')
        ? (error as { message: string }).message
        : 'Khong dong bo duoc lich su tran'
      return { ok: false, message }
    }
    return { ok: true, data: data as SyncGameResult }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Khong dong bo duoc lich su tran' }
  }
}
