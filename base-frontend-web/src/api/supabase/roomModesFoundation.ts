import { getSupabaseClient } from './client'
import { throwSupabase } from './errors'

/** Capability negotiation and sealed per-Game roster reads. Mutations live in roomModes.ts. */
export type RoomMode = 'NORMAL' | 'COMPETITIVE'
export type PlannedBestOf = 1 | 3 | 5 | 7
export interface RoomModesCapabilities {
  schema_version: 1 | 2
  lifecycle_contract_version: 1 | 2
  room_mode: RoomMode | null
  game_roster_snapshots: boolean
  v2_mutations_enabled: boolean
  normal_enabled: boolean
  between_game_preparation: boolean
  immutable_results_enabled: boolean
  create_best_of: readonly PlannedBestOf[]
  planned_best_of: readonly PlannedBestOf[]
  hero_lane_timing: 'legacy' | 'post_start_until_result_confirmation'
  hero_lane_integration_ready: boolean
}
export interface GameRosterPlayer {
  game_id: string
  member_id: string
  display_name: string
  slot: number
  team: 'a' | 'b'
  skill_mode: string | null
  skill_value: string | null
  skill_score: number | null
}
export interface GameRosterSnapshot {
  game_id: string
  room_id: string
  snapshot_origin: 'legacy_series_backfill' | 'legacy_start_capture' | 'game_start_v2'
  source_version: 1 | 2
  captured_at: string
  players: GameRosterPlayer[]
}

const legacyCapabilities = (): RoomModesCapabilities => ({
  schema_version: 1, lifecycle_contract_version: 1, room_mode: null,
  game_roster_snapshots: false, v2_mutations_enabled: false, normal_enabled: false,
  between_game_preparation: false, immutable_results_enabled: false,
  create_best_of: [3, 5, 7], planned_best_of: [1, 3, 5, 7], hero_lane_timing: 'legacy', hero_lane_integration_ready: false,
})
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object')
const exactArray = (value: unknown, expected: number[]) => Array.isArray(value)
  && value.length === expected.length && value.every((item, i) => item === expected[i])

export async function readRoomModesCapabilities(roomId?: string): Promise<RoomModesCapabilities> {
  if (roomId !== undefined && !roomId.trim()) throw new Error('Mã phòng không hợp lệ.')
  const { data, error } = await getSupabaseClient().rpc('read_room_capabilities', { p_room_id: roomId ?? null })
  if (error) {
    // An older Backend is a real v1 contract, never sample/mock data. Network,
    // permission and malformed-response failures must remain visible.
    if ((error.code === 'PGRST202' || error.code === '42883')
      && /read_room_capabilities/.test(error.message ?? '')) return legacyCapabilities()
    throwSupabase(error)
  }
  const active = record(data) && data.lifecycle_contract_version === 2 && data.v2_mutations_enabled === true
    && data.normal_enabled === true && data.between_game_preparation === true && data.immutable_results_enabled === true
    && data.hero_lane_integration_ready === true && exactArray(data.create_best_of, [1,3,5,7])
  const legacyActive=record(data)&&data.lifecycle_contract_version===1&&data.v2_mutations_enabled===false
    &&data.normal_enabled===true&&data.between_game_preparation===true&&data.immutable_results_enabled===true
    &&data.hero_lane_integration_ready===true&&exactArray(data.create_best_of,[1,3,5,7])
  const paused=record(data)&&data.v2_mutations_enabled===false&&data.normal_enabled===false
    &&data.between_game_preparation===false&&data.immutable_results_enabled===true&&data.hero_lane_integration_ready===false
    &&exactArray(data.create_best_of,[3,5,7])
  if (!record(data) || data.schema_version !== 2 || ![1,2].includes(Number(data.lifecycle_contract_version))
    || ![null, 'NORMAL', 'COMPETITIVE'].includes(data.room_mode as RoomMode | null)
    || data.game_roster_snapshots !== true || data.hero_lane_timing !== 'post_start_until_result_confirmation'
    || !active && !legacyActive && !paused && (data.lifecycle_contract_version !== 1 || data.v2_mutations_enabled !== false
      || data.hero_lane_integration_ready !== false || data.normal_enabled !== false || data.between_game_preparation !== false
      || data.immutable_results_enabled !== false || !exactArray(data.create_best_of, [3,5,7]))
    || !exactArray(data.planned_best_of, [1, 3, 5, 7])) {
    throw new Error('Hợp đồng Room Modes chưa tương thích. Vui lòng tải lại hoặc liên hệ quản trị viên.')
  }
  return data as unknown as RoomModesCapabilities
}

export async function readGameRosterSnapshot(gameId: string): Promise<GameRosterSnapshot> {
  if (!gameId.trim()) throw new Error('Mã trận không hợp lệ.')
  const { data, error } = await getSupabaseClient().rpc('read_game_roster', { p_game_id: gameId })
  if (error) throwSupabase(error)
  if (!record(data) || data.game_id !== gameId || typeof data.room_id !== 'string'
    || !(data.source_version === 1 && ['legacy_series_backfill', 'legacy_start_capture'].includes(String(data.snapshot_origin))
      || data.source_version === 2 && data.snapshot_origin === 'game_start_v2') || typeof data.captured_at !== 'string'
    || !Array.isArray(data.players) || data.players.length !== 10) {
    throw new Error('Không thể đọc đội hình đã lưu của trận.')
  }
  const members = new Set<string>()
  const slots = new Set<number>()
  let blue = 0
  for (const row of data.players) {
    if (!record(row) || row.game_id !== gameId || typeof row.member_id !== 'string'
      || typeof row.display_name !== 'string' || !Number.isInteger(row.slot)
      || Number(row.slot) < 1 || Number(row.slot) > 10 || !['a', 'b'].includes(String(row.team))
      || !(row.skill_mode === null || typeof row.skill_mode === 'string')
      || !(row.skill_value === null || typeof row.skill_value === 'string')
      || !(row.skill_score === null || typeof row.skill_score === 'number' && Number.isFinite(row.skill_score))
      || members.has(row.member_id) || slots.has(Number(row.slot))) {
      throw new Error('Đội hình đã lưu không hợp lệ.')
    }
    members.add(row.member_id)
    slots.add(Number(row.slot))
    if (row.team === 'a') blue++
  }
  if (blue !== 5) throw new Error('Đội hình đã lưu không đủ 5v5.')
  return data as unknown as GameRosterSnapshot
}
