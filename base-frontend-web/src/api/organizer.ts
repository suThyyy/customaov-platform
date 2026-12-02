import type { Series } from '@customaov/contracts'
import { ApiError } from './client'
import type { TournamentDetail } from './types'

/** "2026-11-20T19:00" → "2026-11-20T19:00:00+07:00" */
export const vietnamIso = (local: string): string => `${local.length === 16 ? `${local}:00` : local}+07:00`

export const WINS_NEEDED: Record<Series, number> = { BO1: 1, BO3: 2, BO5: 3, BO7: 4 }

/** Thể thức BO của giải: API có `series`; thiếu thì đọc từ nhãn "Loại trực tiếp (BO3)" */
export const seriesOf = (d: Pick<TournamentDetail, 'series' | 'formatLabel'>): Series =>
  d.series ?? ((/BO[135]/.exec(d.formatLabel)?.[0] as Series | undefined) ?? 'BO3')

/** Thông báo lỗi cho thao tác BTC: 409 (LOCKED / MATCH_NOT_READY / sai trạng thái) dùng thông điệp của server. */
export function organizerErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Chỉ ban tổ chức mới có quyền thực hiện thao tác này.'
    return error.message || fallback
  }
  return fallback
}
