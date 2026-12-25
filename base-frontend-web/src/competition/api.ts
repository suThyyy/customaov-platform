import { DATA_SOURCE } from '../api'
import { openingEnabled } from './eligibility'
import { getSupabaseClient } from '../api/supabase/client'
import type { CommunityActor } from '../api/communityTypes'
import { createMockTournament, deleteMockTournament, mock, subscribeMockCompetition } from './mock'
import { platformMessage } from '../platform/errors'
import type { EventSummary, EventData, Directory, Person, Award, Room, Receipt, Settings } from './types'
export function createFixture(actor: CommunityActor | null, format: Settings['format'], count: number) {
  if (DATA_SOURCE !== 'mock') throw Error('NOT_ALLOWED')
  return createMockTournament(actor, format, count)
}
export function deleteFixture(actor: CommunityActor | null, id: string) {
  if (DATA_SOURCE !== 'mock') throw Error('NOT_ALLOWED')
  deleteMockTournament(actor, id)
}
export const subscribeCompetition = (refresh: () => void) =>
  DATA_SOURCE === 'mock' ? subscribeMockCompetition(refresh) : undefined
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error)
    throw Error(error.code === '40001' ? 'STALE_VERSION' : error.code === '23505' ? 'DUPLICATE' : error.message)
  return data as T
}
// Backend chưa có migration 30 thì phòng vẫn chạy như trước, chỉ không có chọn bên.
let sidesAvailable = true
async function readGameSides(p_room_id: string): Promise<Room['game_sides']> {
  if (!sidesAvailable) return undefined
  const { data, error } = await getSupabaseClient().rpc('read_competition_game_sides', { p_room_id })
  if (!error) return data as Room['game_sides']
  if (error.code !== 'PGRST202' && error.code !== '42883') throw Error(error.message)
  sidesAvailable = false
  return undefined
}
export function competition(actor: CommunityActor | null): ReturnType<typeof mock> {
  if (DATA_SOURCE === 'mock') return mock(actor)
  if (DATA_SOURCE !== 'supabase') throw Error('INVALID_SOURCE')
  return {
    directory: (p_community_id) => rpc<Directory>('read_competition_teams', { p_community_id }),
    search: (p_team_id, p_query) => rpc<Person[]>('search_competition_members', { p_team_id, p_query }),
    events: () => rpc<EventSummary[]>('read_competition', {}),
    detail: (p_tournament_id) => rpc<EventData>('read_competition', { p_tournament_id }),
    awards: (p_account_id) => rpc<Award[]>('read_competition_achievements', { p_account_id }),
    validate: (p_tournament_id, p_token) => rpc('validate_competition_invitation', { p_tournament_id, p_token }),
    command: (p_action, p_command_id) => rpc<Receipt>('command_competition', { p_command_id, p_action }),
    tie: (t, p_group, p_order) =>
      rpc<void>('resolve_competition_tie', { p_tournament_id: t.id, p_version: t.version, p_group, p_order }),
    open: async (p_tournament_id, p_node_id) => {
      if(!openingEnabled) throw Error('CONTRACT_PENDING')
      return rpc<string>('open_competition_room', { p_tournament_id, p_node_id })
    },
    readRoom: async (p_room_id) => {
      const [room, game_sides] = await Promise.all([
        rpc<Room>('read_competition_room', { p_room_id }),
        readGameSides(p_room_id),
      ])
      return { ...room, game_sides }
    },
    lobby: (p_game_id) => rpc('read_game_lobby_code_v2', { p_game_id }),
    async play(room, a, p_command_id) {
      if(!openingEnabled) throw Error('CONTRACT_PENDING')
      const args = { p_room_id: room.room_id, p_version: room.version, p_command_id }
      if (a.type === 'assign' || a.type === 'lobby') {
        const p_game_id = room.active_game?.game.id
        if (!p_game_id) throw Error('STALE_VERSION')
        if (a.type === 'assign')
          await rpc('assign_game_v2', { ...args, p_game_id, p_mode: 'manual', p_players: a.players })
        else await rpc('set_game_lobby_code_v2', { ...args, p_game_id, p_code: a.code })
      } else if (a.type === 'side') await rpc('set_competition_game_side', { ...args, p_blue_side: a.blue_side })
      else await rpc('command_competition_room', { ...args, p_action: a })
    },
  }
}
const errors: Record<string, string> = {
  CONTRACT_PENDING:'Chưa xác minh khóa danh sách toàn giải.',
  INVALID_TOURNAMENT_ROSTER:'Kiểm tra đội trưởng và 5–10 thành viên của từng đội.',
  'Complete assignments first': 'Hãy chọn đủ tướng và đường cho cả 10 người hoặc xóa toàn bộ phân công rồi lưu trước khi xác nhận.',
  'Invalid or duplicate assignment': 'Tướng hoặc đường không hợp lệ hoặc trùng trong đội.',
  'Lobby code access denied': 'Chỉ người được cấp quyền trong ván mới xem được mã phòng.',
  'Invalid lobby code': 'Mã phòng chỉ gồm chữ và số, tối đa 20 ký tự.',
  GRAPH_LOCKED_OR_INVALID_STATE: 'Giải không còn cho phép tạo sơ đồ.',
  INVALID_INITIAL_SLOT: 'Chỉ xếp đội ở vị trí ban đầu.',
  TEAM_NOT_APPROVED: 'Đội chưa được duyệt.',
  GRAPH_EXISTS: 'Cần xử lý sơ đồ hiện tại trước khi mở đăng ký.',
  INVALID_BO: 'Thể thức trận không hợp lệ.',
  ROOM_CLOSED: 'Phòng đã đóng.',
  TOURNAMENT_FINALIZED: 'Giải đã kết thúc.',
  INVALID_GAME_STATE: 'Ván đấu đã thay đổi.',
  INVALID_TIE_ORDER: 'Kiểm tra thứ tự các đội bằng điểm.',
  NOT_TEAM_MEMBER: 'Người chơi không còn trong đội.',
  NOT_FOUND: 'Không tìm thấy nội dung này.',
  NOT_ALLOWED: 'Bạn không có quyền truy cập.',
  NOT_MEMBER: 'Cần tham gia cộng đồng trước.',
  ALREADY_IN_TEAM: 'Người chơi đã có đội trong cộng đồng này.',
  TEAM_FULL: 'Đội đã đủ 10 người.',
  NOT_CAPTAIN: 'Chỉ đội trưởng hiện tại được thao tác.',
  NOT_BTC: 'Chỉ ban tổ chức giải được thao tác.',
  CAPTAIN_HANDOVER_REQUIRED: 'Hãy bàn giao đội trưởng trước.',
  TEAM_DISSOLVED: 'Đội đã giải thể.',
  REGISTRATION_CLOSED: 'Đã đóng đăng ký.',
  REGISTRATION_FINALIZED: 'Đơn đã được xử lý.',
  TOURNAMENT_ACCOUNT_DUPLICATE: 'Một người chơi đã tham gia giải cùng đội khác.',
  INVALID_INVITATION: 'Lời mời sai hoặc đã hết hạn.',
  SCOPE_DENIED: 'Đội không thuộc phạm vi của giải.',
  GRAPH_LOCKED: 'Sơ đồ đã khóa.',
  GRAPH_RESOURCE_LIMIT: 'Sơ đồ vượt khả năng xử lý hiện tại.',
  STALE_VERSION: 'Dữ liệu vừa thay đổi. Hãy kiểm tra lại trước khi xác nhận.',
  STALE_GRAPH: 'Sơ đồ đã thay đổi. Hãy quay về giải.',
  STALE_MATCHUP: 'Cặp đấu đã thay đổi.',
  MATCH_NOT_READY: 'Cặp đấu chưa sẵn sàng.',
  INVALID_LINEUP: 'Đội hình không hợp lệ.',
  INELIGIBLE_STARTER: 'Người chơi đã rời đội.',
  ELIGIBLE_5V5_REQUIRED: 'Chọn đủ 5 người mỗi bên.',
  GAME_IN_PROGRESS: 'Ván đấu đã bắt đầu.',
  SERIES_FINALIZED: 'Trận đã kết thúc.',
  FORFEIT_CONFIRMATION_REQUIRED: 'Hãy nhập lý do và xác nhận xử thua.',
  NO_UNRESOLVED_TIE: 'Không còn thứ hạng cần xử lý.',
  TIE_ORDER_OVERRIDES_SCORE: 'Chỉ đổi vị trí các đội bằng điểm, hiệu số và đối đầu.',
  DUPLICATE: 'Tên hoặc đơn đã tồn tại.',
  PLACEMENTS_INCOMPLETE: 'Cần xếp đủ các đội trước.',
  REQUEST_FINALIZED: 'Yêu cầu đã được xử lý.',
  MATCH_STARTED_OR_MISSING: 'Trận đã bắt đầu hoặc không còn tồn tại.',
  REGISTRATION_SCOPE_IN_USE: 'Không thể đổi phạm vi khi đã có đơn.',
  INVALID_INPUT: 'Kiểm tra lại dữ liệu.',
  INVITATION_REQUIRED: 'Cần có liên kết mời.',
  INVALID_STATE: 'Trạng thái đã thay đổi.',
}
export const message = (e: unknown) =>
  platformMessage(e) || errors[e instanceof Error ? e.message.split(':')[0] : ''] || 'Không thể thực hiện. Kiểm tra kết nối và thử lại.'
