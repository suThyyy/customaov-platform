import type { CurrentPlayerRow, OpenRoomMemberRow, QueueEntryRow } from './supabase/types'
import type { GameAssignment, SeriesGame, SeriesRow, Side } from './supabase/series'

export type RoomLifecycleMode = 'NORMAL' | 'COMPETITIVE'
export type RoomV2Phase = 'OPEN' | 'PREPARING' | 'IN_GAME' | 'BETWEEN_GAMES' | 'MATCH_COMPLETE' | 'SERIES_COMPLETE' | 'CLOSED'
export interface RoomV2Config {
  name: string
  roomMode: RoomLifecycleMode
  bestOf: 1 | 3 | 5 | 7 | null
  access: 'public' | 'private'
  playStyle: 'fun' | 'tryhard'
  splitTool: 'random' | 'tier' | 'rank'
}
export interface RoomV2Header {
  id: string; host_user_id: string; room_name: string; invite_code: string
  room_mode: RoomLifecycleMode; lifecycle_contract_version: 2; phase_v2: RoomV2Phase
  status: 'open' | 'closed'; best_of: 1 | 3 | 5 | 7 | null
  visibility: 'public' | 'private'; play_style: 'fun' | 'tryhard'; allocation_mode: 'random' | 'tier' | 'rank'
  version: number; current_round_no: number
  /** Set on rooms opened by open_event_room; their host may run them with platform role `user`. */
  community_event_id?: string | null
}
export interface RoomV2Player {
  game_id: string; member_id: string; display_name: string; slot: number; team: Side
  skill_mode: string | null; skill_value: string | null; skill_score: number | null
}
export type RoomV2Rotation = 'keep' | 'refresh' | 'requeue'
export interface RoomV2Preparation { id: string; room_id: string; series_id: string | null; completed_game_id: string | null; planned_game_no: number; state: 'draft' | 'consumed' | 'discarded'; rotation: RoomV2Rotation | null }
/** `cancelled_at` marks a soft-cancelled Game (migration 10): no winner, never scored, hidden from history. */
export type RoomV2Game = SeriesGame & { cancelled_at?: string | null }
export interface RoomV2State {
  room: RoomV2Header; version: number; members: OpenRoomMemberRow[]; queue: QueueEntryRow[]
  currentPlayers: (CurrentPlayerRow & { preparation_id: string })[]
  preparation: RoomV2Preparation | null
  series: (Omit<SeriesRow, 'best_of'> & { best_of: 1 | 3 | 5 | 7; rules_version: 2; aborted?: boolean; forfeit_loser?: Side | null }) | null
  games: RoomV2Game[]; gamePlayers: RoomV2Player[]
}
/** What an invited account sees before joining; never the member list. */
export interface RoomV2InvitePreview {
  room_id: string; room_name: string; room_mode: RoomLifecycleMode; best_of: 1 | 3 | 5 | 7 | null
  play_style: 'fun' | 'tryhard'; visibility: 'public' | 'private'; status: 'open' | 'closed'; phase: RoomV2Phase
  host_name: string | null; active_members: number; my_status: 'active' | 'left' | 'kicked' | null
}
export interface RoomV2LobbyCode { game_id: string; code: string | null; previous_code: string | null }
export interface RoomV2History extends SeriesGame { round_no: number; best_of: 1 | 3 | 5 | 7 }
export interface RoomV2Detail {
  game: SeriesGame; series: NonNullable<RoomV2State['series']>
  roster: { game_id: string; room_id: string; source_version: 1 | 2; snapshot_origin: string; players: RoomV2Player[] }
  provenance: string; verification: string
  revisions: { id: number; match_id: string | null; winner: Side; reported_at: string; provenance: string; verification: string }[]
}
export type RoomV2Action =
  | { kind: 'fifo' }
  | { kind: 'batch'; people: ({name:string} | {userId:string;communityId:string;name:string})[] }
  | { kind: 'prepare' }
  | { kind: 'add'; name: string }
  | { kind: 'close' }
  | { kind: 'configure'; playStyle: 'fun'|'tryhard'; splitTool: 'random'|'tier'|'rank' }
  | { kind: 'kick'; memberId: string }
  | { kind: 'fill'; preparationId: string; memberId: string; slot: number }
  | { kind: 'swap'; preparationId: string; first: string; second: string }
  | { kind: 'lineup'; preparationId: string; players: { member_id: string; team: Side; skill_mode: string; skill_value: string | null; skill_score: number | null }[] }
  | { kind: 'start'; preparationId: string }
  | { kind: 'assign'; gameId: string; mode: 'automatic' | 'manual'; players?: GameAssignment[] }
  | { kind: 'confirm'; gameId: string; matchId: string; winner: Side; confirm: boolean }
  | { kind: 'rotate'; gameId: string; action: RoomV2Rotation }
  | { kind: 'visibility'; visibility: 'public' | 'private' }
  | { kind: 'format'; roomMode: RoomLifecycleMode; bestOf: 1 | 3 | 5 | 7 | null }
  | { kind: 'upgrade'; bestOf: 3 | 5 | 7 }
  | { kind: 'cancel'; gameId: string }
  | { kind: 'abort' }
  | { kind: 'forfeit'; loser: Side; reason: string; confirm: true }
  | { kind: 'nextSeries'; keepPlayers: boolean }
  | { kind: 'requeue'; memberId: string }
  | { kind: 'lobby'; gameId: string; code: string }
export interface RoomV2Actor { id: string; role: 'guest' | 'user' | 'admin' | 'super_admin' }
