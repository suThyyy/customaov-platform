import type { BroadcastContext, DraftSlot, Lane, MatchOption, SourceSide } from '../contract'

export interface BroadcastSourceTeam {
  label: string
  wins: number | null
  logoKey?: string | null
}

export interface BroadcastSourceMember {
  memberId: string
  side: SourceSide
  slot: number
  name: string
  /** Đường/tướng đã xếp sẵn trong phòng (dùng cho nháp version 0). */
  lane?: Lane | null
  hero?: string | null
}

export interface BroadcastSourceMatch {
  context: BroadcastContext
  /** gameRef tiền nhiệm trước khi START tạo series, dùng chuyển nháp một lần dưới khóa. */
  previousGameRef?: string | null
  roundLabel: string | null
  mode: 'NORMAL' | 'COMPETITIVE'
  bestOf: number | null
  gameNumber: number
  teams: Record<SourceSide, BroadcastSourceTeam>
  members: BroadcastSourceMember[]
  waiting: { name: string }[]
  reserveCount?: number
  capacity?: number
  result: ({ context: BroadcastContext; gameNumber: number | null } & (
    | { status: 'pending' }
    | { status: 'game_won' | 'series_won'; winner: SourceSide }
  )) | null
  initialDraftSlots?: DraftSlot[]
}

export interface BroadcastSource {
  channelId: string
  kind: 'room' | 'tournament'
  label: string
  /** Khác null nếu phòng thuộc giải -> open({ roomId }) trả ROOM_IN_TOURNAMENT. */
  tournamentId?: string | null
  editing: BroadcastSourceMatch | null
  matches: MatchOption[]
  matchesByRoomId?: Record<string, BroadcastSourceMatch>
  authorized?: boolean
}

export type BroadcastSourceTarget =
  | { roomId: string }
  | { tournamentId: string }
  | { channelId: string; roomId?: string | null }

export type GetBroadcastSource = (target: BroadcastSourceTarget) => BroadcastSource | null | undefined
