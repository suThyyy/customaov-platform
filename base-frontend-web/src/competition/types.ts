import type { CommunityPerson } from '../api/communityTypes'
import type { GameAssignment, Side } from '../api/supabase/series'
export type Person = CommunityPerson & {
  account_id: string
  captain?: boolean
  current_team_id?: string
  avatar_url?: string | null
  mock_avatar?: string
  mock_reserve?: boolean
}
export type Team = {
  id: string
  community_id: string
  name: string
  logo: string
  captain_id: string
  members: Person[]
  version: number
  can_manage: boolean
}
type Status = 'approved' | 'pending' | 'rejected'
export type Directory = {
  teams: Team[]
  requests: {
    id: string
    community_id: string
    requester_id: string
    name: string
    logo: string
    reason?: string
    status: Status
  }[]
}
// Completed rosters may contain only the immutable account and captain flag.
export type HistoricalMember = Pick<Person, 'account_id'> & { captain: boolean } &
  Partial<Omit<Person, 'account_id' | 'captain' | 'display_name'>> & {
    display_name?: string | null
    snapshot_at?: string
  }
export type RosterMember = Person | HistoricalMember
export type Registration = {
  id: string
  team_id: string
  team_name: string
  team_logo: string
  status: Status
  roster: RosterMember[]
  captain_id: string | null
}
export type Source =
  | { kind: 'INITIAL'; slot: number; group?: number }
  | { kind: 'WINNER' | 'LOSER'; match: string }
  | { kind: 'BYE' }
  | { kind: 'GROUP_RANK'; group: number; rank: number }
export type Node = { id: string; stage: string; group?: number; sources: Source[] }
export type Graph = {
  initial: Extract<Source, { kind: 'INITIAL' }>[]
  nodes: Node[]
  final: string
  count: number
}
export type Match = {
  node_id: string
  tournament_id: string
  team_a?: string | null
  team_b?: string | null
  winner_id?: string | null
  loser_id?: string | null
  room_id?: string | null
  best_of: number
  scheduled_at?: string | null
  score_a: number
  score_b: number
  result_type?: 'BYE' | 'FORFEIT' | 'PLAYED' | null
  reason?: string
  finalized_at?: string
  series_id?: string
  room_phase?: string | null
}
export function matchLabel(m: Match) {
  if (m.result_type === 'BYE') return 'Miễn đấu'
  if (m.result_type === 'FORFEIT') return 'Xử thua'
  if (m.finalized_at || m.result_type === 'PLAYED') return 'Đã kết thúc'
  if (m.room_phase === 'CLOSED') return 'Đã đóng phòng'
  if (m.room_phase === 'MATCH_COMPLETE' || m.room_phase === 'SERIES_COMPLETE') return 'Đã kết thúc'
  if (m.room_phase === 'OPEN') return 'Đã mở phòng'
  if (m.room_phase === 'PREPARING') return 'Đang chuẩn bị'
  if (m.room_phase === 'IN_GAME') return 'Đang thi đấu'
  if (m.room_phase === 'BETWEEN_GAMES') return 'Giữa hai ván'
  if (m.room_phase === null) return !m.team_a || !m.team_b ? 'Chờ đội' : m.room_id ? 'Chưa có trạng thái phòng' : 'Sẵn sàng'
  if (m.series_id) return 'Loạt trận đang diễn ra'
  if (!m.team_a || !m.team_b) return 'Chờ đội'
  return m.room_id ? 'Đã mở phòng' : 'Sẵn sàng'
}
export type Row = {
  team_id: string
  points: number
  difference: number
  played: number
  wins?: number
  losses?: number
  h2h: number
  tied: number
}
export type Standing = { group: number; standing: { complete: boolean; unresolved: boolean; rows: Row[] } }
export const formats = {
  SE: 'Loại trực tiếp',
  DE: 'Nhánh thắng & nhánh thua',
  GROUP_KNOCKOUT: 'Vòng bảng & loại trực tiếp',
}
export function rosterName(member: RosterMember) {
  return member.display_name?.trim() || (member.handle?.trim() ? '@' + member.handle : 'Tuyển thủ · ' + member.account_id.slice(0, 8))
}
export const scopes = { PUBLIC: 'Liên cộng đồng', INTERNAL: 'Nội bộ', INVITATION: 'Chỉ qua lời mời' }
export const states = {
  DRAFT: 'Bản nháp',
  REGISTRATION_OPEN: 'Đang nhận đội',
  REGISTRATION_CLOSED: 'Đã đóng đăng ký',
  READY: 'Sẵn sàng',
  IN_PROGRESS: 'Đang thi đấu',
  COMPLETED: 'Đã kết thúc',
  CANCELLED: 'Đã hủy',
}
export type Settings = {
  name: string
  description: string
  rules: string
  banner: string
  scope: keyof typeof scopes
  format: keyof typeof formats
  points_per_win: number | null
  starts_at: string | null
  ends_at: string | null
  registration_ends_at: string | null
}
export type EventData = Settings & {
  id: string
  community_id: string
  btc_id: string
  can_manage: boolean
  state: keyof typeof states
  version: number
  graph_version: number
  graph: Graph | null
  placements: Record<string, string>
  locked_at?: string
  champion_team_id?: string
  registrations: Registration[]
  matches: Match[]
  standings: Standing[]
  mock_fixture?: true
  cancelled_at?: string | null
}
/** The list RPC omits detail collections, even when a bracket exists. */
export type EventSummary = Omit<EventData, 'registrations' | 'matches' | 'standings'>
/** Completed and cancelled tournaments never change again. */
export const isOver = (t: Pick<EventData, 'state'>) => t.state === 'COMPLETED' || t.state === 'CANCELLED'
export type Award = {
  tournament_id: string
  account_id: string
  tournament_name: string
  team_name: string
  earned_at: string
}
export type Starter = { side: Side; slot: number; account_id: string }
export type Game = {
  game: { id: string; game_no: number; winner?: Side; match_id?: string | null; assignments: GameAssignment[] }
  roster: { players: {
    member_id: string
    display_name: string
    team: Side
    slot: number
    account_id?: string
    captain?: boolean
    avatar_url?: string | null
    rank?: string | null
    preferred_lane?: string | null
    snapshot_at?: string
  }[] }
}
export type Room = {
  room_id: string
  version: number
  phase: string
  can_manage: boolean
  match: Match
  live_roster: (Person & { side: Side })[]
  preparation: { editable: boolean; players: Starter[] }
  actual_score: { a: number; b: number }
  official_score: { a: number; b: number }
  can_read_games: boolean
  active_game: Game | null
  completed_games: Game[]
  cancelled_games: Game[]
  /** Undefined while the backend has no side selection (migration 30). */
  game_sides?: { game_no: number; blue_side: Side }[]
}
type Review = { decision: 'approve' | 'reject'; reason?: string }
export type Admin =
  | { type: 'publish' | 'open_registration' | 'close_registration' | 'generate' | 'issue_invitation' }
  | ({ type: 'edit_tournament' } & Settings)
  | ({ type: 'review_registration'; registration_id: string } & Review)
  | { type: 'place'; slot: string; team_id: string | null }
  | { type: 'configure_match'; node_id: string; best_of: number; scheduled_at: string | null }
export type Action =
  | { type: 'request_team'; community_id: string; name: string; logo: string }
  | ({ type: 'review_team'; request_id: string } & Review)
  | ({ team_id: string; version: number } & (
      | { type: 'edit_team'; name: string; logo: string }
      | { type: 'dissolve_team'; confirm_name: string }
      | { type: 'kick_member' | 'add_member' | 'appoint_captain'; account_id: string }
    ))
  | ({ type: 'create_tournament'; community_id: string } & Settings)
  | { type: 'register_team'; team_id: string; tournament_id: string; token?: string; confirm?: boolean }
  | ({ tournament_id: string; version: number } & Admin)
export type Play =
  | { type: 'lineup'; players: Starter[] }
  | { type: 'start' }
  | { type: 'side'; blue_side: Side }
  | { type: 'result'; winner: Side; match_id: string | null; game_id: string; confirm: true }
  | { type: 'forfeit'; loser_team_id: string; reason: string; confirm: true }
export type Receipt = { team_id?: string; tournament_id?: string; token?: string; replayed?: boolean }
export const teamName = (t: EventData, id?: string | null) =>
  t.registrations.find((r) => r.team_id === id)?.team_name || 'Chờ đối thủ'
export const threshold = (bo: number) => Math.floor(bo / 2) + 1
export const when = (value?: string | null) =>
  value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : 'Chưa xếp lịch'
export const localDate = (v?: string | null) =>
  v ? new Date(+new Date(v) - new Date(v).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''
export const statusText = { approved: 'Đã duyệt', pending: 'Đang chờ duyệt', rejected: 'Từ chối' }
