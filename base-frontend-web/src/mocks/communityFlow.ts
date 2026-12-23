// Mock store for the Community flow (docs/project/COMMUNITY_SCOPE.md). Mirrors the customAOV
// RPC rules so the UI behaves the same in mode `mock` and `supabase`. No network.
import { normalizeVi } from '../lib/text'
import {
  COMMUNITY_LIMITS, EVENT_ROOM_OPEN_MINUTES,
  type CommunityAction, type CommunityActor, type CommunityComment, type CommunityEvent, type CommunityEventInput,
  type CommunityJoinMode, type CommunityMember, type CommunityPerson, type CommunityPost, type CommunityPostStatus,
  type CommunityRole, type CommunitySession, type CommunitySessionGame, type CommunitySettings, type CommunitySnapshot,
  type CommunitySummary, type CommunityTier,
} from '../api/communityTypes'

export class CommunityError extends Error {
  code: string
  constructor(code: string) { super(code); this.code = code }
}
const fail = (code: string): never => { throw new CommunityError(code) }

interface Account { id: string; name: string; handle: string; rank: string | null; lane: string | null }
interface CommunityRow {
  id: string; name: string; description: string; rules: string; owner_id: string; join_mode: CommunityJoinMode
  moderated: boolean; deleted: boolean; version: number
  members: { user_id: string; role: CommunityRole; tier: CommunityTier | null; joined_at: string }[]
  requests: { id: string; user_id: string; status: 'pending' | 'rejected'; created_at: string }[]
  invites: { id: string; user_id: string; invited_by: string; created_at: string }[]
}
interface EventRow extends CommunityEvent { community_id: string }
interface PostRow {
  id: string; community_id: string; author_id: string; body: string; announcement: boolean; pinned: boolean
  status: CommunityPostStatus; created_at: string; likes: string[]; comments: CommunityComment[]; reports: { user_id: string; reason: string }[]
}
interface SessionRow extends CommunitySession { community_id: string }
export interface CommunityDemo {
  accounts: Account[]; communities: CommunityRow[]; events: EventRow[]; posts: PostRow[]; sessions: SessionRow[]
  receipts: Record<string, string>; seq: number
}
/** What the Room store knows about an event room: closed or not, and its confirmed games. */
export type RoomOutcome = (roomId: string) => { closed: boolean; games: CommunitySessionGame[] } | null

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const nextId = (s: CommunityDemo, prefix: string) => `${prefix}-${++s.seq}`

/** Local wall-clock time `days` from today, as ISO. Seed dates stay relative to the reviewer's today. */
function at(days: number, hh: number, mm = 0, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hh, mm)
  return d.toISOString()
}

const A = (id: string, name: string, handle: string, rank: string | null, lane: string | null): Account => ({ id, name, handle, rank, lane })
/** The signed-in mock user `suthy` plays the mock's "Minh Anh" (Arena member). */
export const MOCK_SELF = 'suthy'

export function seedCommunityDemo(now = new Date()): CommunityDemo {
  const t = (d: number, h: number, m = 0) => at(d, h, m, now)
  // Day offsets that keep names like "tối thứ Sáu" on the right weekday (0 = Sunday).
  const next = (dow: number) => (dow - now.getDay() + 7) % 7 || 7
  const last = (dow: number) => -((now.getDay() - dow + 7) % 7 || 7)
  const accounts: Account[] = [
    A('a-linh', 'Linh Arena', 'linh.arena', 'cao-thu', 'mid'), A('a-ha', 'Hà Phương', 'ha.phuong', 'dai-cao-thu-iv', 'support'),
    A(MOCK_SELF, 'suthy', 'suthy', 'cao-thu', 'mid'), A('a-minh2', 'Minh Anh', 'minhanh.support', 'kim-cuong-i', 'support'),
    A('a-minz', 'Minz', 'minz.jg', 'chien-than', 'jungle'), A('a-rika', 'Rika', 'rika.aov', 'chien-tuong', 'jungle'),
    A('a-kiet', 'Tuấn Kiệt', 'tuankiet', 'chien-tuong', 'top'), A('a-hieu', 'Hoàng Long', 'hoanglong99', 'dai-cao-thu-iv', 'top'),
    A('a-huy', 'Đức Huy', 'duchuy', 'dai-cao-thu-iii', 'jungle'), A('a-vanhh', 'Vanhh', 'vanhh', 'tinh-anh-i', 'support'),
    A('a-vy', 'Vy Phạm', 'vy.ad', 'tinh-anh-ii', 'adc'), A('a-bo', 'Bơ Lắc', 'bolac', 'tinh-anh-ii', 'mid'),
    A('a-long', 'Long2k', 'long2k', 'tinh-anh-iii', 'mid'), A('a-phuc', 'Phúc T', 'phuct', 'kim-cuong-i', 'adc'),
    A('a-baok', 'Gia Bảo 2k4', 'giabao2k4', 'kim-cuong-ii', 'adc'), A('a-meo', 'Mèo Ú', 'meou', 'kim-cuong-iii', 'support'),
    A('a-tram', 'Ngọc Trâm', 'ngoctram', 'kim-cuong-iii', 'support'), A('a-tine', 'TiNè', 'tine.top', 'bach-kim-i', 'top'),
    A('a-nam', 'Nam Nguyễn', 'nam.jungle', 'tinh-anh-i', 'jungle'), A('a-chi', 'Chi Trần', 'chi.chill', null, null),
    A('a-khoa', 'Khoa Lê', 'khoa.top', 'kim-cuong-i', 'top'), A('a-duc', 'Đức Hoàng', 'duc.sp', 'tinh-anh-iv', 'support'),
    A('a-dang', 'Hải Đăng', 'haidang', 'tinh-anh-iv', 'mid'),
  ]
  const M = (user_id: string, role: CommunityRole, tier: CommunityTier | null) => ({ user_id, role, tier, joined_at: t(-60, 12) })
  const C = (row: Omit<CommunityRow, 'deleted' | 'version' | 'requests' | 'invites'> & Partial<CommunityRow>): CommunityRow =>
    ({ deleted: false, version: 1, requests: [], invites: [], ...row })
  const communities: CommunityRow[] = [
    C({ id: 'arena', name: 'Arena After Hours', description: 'Tắt công việc, bật đồng đội. Hội đánh custom 5v5 đều đặn mỗi tối cho người đi làm.',
      rules: '1. Tôn trọng đồng đội, không đổ lỗi sau trận.\n2. Vào phòng trước giờ hẹn 10 phút để giữ chỗ ván đầu.\n3. Không đăng quảng cáo hay lôi kéo dịch vụ ngoài.',
      owner_id: 'a-linh', join_mode: 'approval', moderated: true,
      members: [M('a-linh', 'owner', 2), M('a-ha', 'admin', 2), M(MOCK_SELF, 'member', 2), M('a-minh2', 'member', 4), M('a-minz', 'member', 1),
        M('a-rika', 'member', 1), M('a-kiet', 'member', 1), M('a-hieu', 'member', 2), M('a-huy', 'member', 2), M('a-vanhh', 'member', 3),
        M('a-vy', 'member', 3), M('a-bo', 'member', 3), M('a-long', 'member', 3), M('a-phuc', 'member', 4), M('a-baok', 'member', 4),
        M('a-meo', 'member', 4), M('a-tram', 'member', 4), M('a-tine', 'member', 5)],
      requests: [{ id: 'rq-1', user_id: 'a-nam', status: 'pending', created_at: t(0, 9, 20) }],
      invites: [{ id: 'iv-1', user_id: 'a-chi', invited_by: 'a-linh', created_at: t(-1, 19) }] }),
    C({ id: 'chill', name: 'Chill & Climb', description: 'Không áp lực thứ hạng. Chỉ cần giữ thái độ tích cực và sẵn sàng vào kèo cùng nhau.',
      rules: '1. Chào đón người chơi mới, góp ý nhẹ nhàng.\n2. Báo trước nếu bận để anh em gọi dự bị.', owner_id: 'a-nam', join_mode: 'open', moderated: false,
      members: [M('a-nam', 'owner', 3), M('a-khoa', 'member', 3), M(MOCK_SELF, 'member', 2), M('a-bo', 'member', 3), M('a-vy', 'member', 3)] }),
    C({ id: 'weekend', name: 'Giao Lưu Cuối Tuần', description: 'Hẹn kèo chiều thứ Bảy và Chủ nhật. Chia đội cân bằng theo Tier, ai báo sớm đều có lượt.',
      rules: '1. Cập nhật đúng đường sở trường để chia đội công bằng.\n2. Tôn trọng điều phối của chủ kèo.', owner_id: 'a-khoa', join_mode: 'approval', moderated: false,
      members: [M('a-khoa', 'owner', 3), M('a-duc', 'admin', 3), M('a-vy', 'member', 3), M('a-phuc', 'member', 4)] }),
    C({ id: 'dragon', name: 'Hội Rồng Đêm', description: 'Nơi luyện tướng mới, thử lối lên đồ và hẹn vài ván nhẹ nhàng sau giờ học.',
      rules: '1. Thử tướng mới thoải mái, không chê bai đồng đội.\n2. Chia sẻ kinh nghiệm rõ ràng, dễ áp dụng.', owner_id: 'a-vy', join_mode: 'open', moderated: false,
      members: [M('a-vy', 'owner', 3), M('a-duc', 'member', 3), M('a-tine', 'member', 5)] }),
    C({ id: 'night', name: 'Night Owls Club', description: 'Hội kín luyện đội hình và đánh kèo BO3 sau 23 giờ. Tập trung phối hợp và rút kinh nghiệm.',
      rules: '1. Giữ kín bài đánh và đội hình tập trong hội.\n2. Báo trước 30 phút nếu không vào kèo được.', owner_id: 'a-minh2', join_mode: 'invite', moderated: true,
      members: [M('a-minh2', 'owner', 4), M('a-linh', 'member', 2), M('a-minz', 'member', 1), M('a-rika', 'member', 1),
        ...['a-duc','a-tram','a-bo','a-long','a-tine','a-vy','a-khoa'].map(id => M(id,'member',3))] }),
  ]
  const E = (id: string, community_id: string, name: string, starts_at: string, format: CommunityEvent['format'], host_id: string, note: string, recurring: boolean, going: string[], reserve: string[]): EventRow =>
    ({ id, community_id, name, starts_at, format, host_id, note, recurring, status: 'scheduled', room_id: null, going, reserve })
  const events: EventRow[] = [
    E('ev-tonight', 'arena', 'Kèo tối nay · Giao hữu sau giờ làm', t(0, 20, 30), 'single', 'a-linh', 'Vào phòng sớm 15 phút để chia đội theo Tier. Ưu tiên vui vẻ, không đổ lỗi.', true,
      ['a-linh', 'a-ha', 'a-minz', 'a-rika', 'a-kiet', 'a-hieu', 'a-huy', 'a-vanhh', 'a-vy', 'a-bo', 'a-long', 'a-baok', 'a-tine', 'a-minh2'], ['a-phuc', 'a-meo', 'a-tram']),
    E('ev-friday', 'arena', 'Kèo custom tối thứ Sáu', t(next(5), 20, 30), 'single', 'a-linh', 'Buổi hẹn cố định mỗi tối thứ Sáu. Đánh 2–3 ván luân phiên cho mọi người đều vào sân.', true,
      ['a-linh', 'a-ha', 'a-minz', 'a-hieu', 'a-vanhh', 'a-vy', 'a-bo', MOCK_SELF, 'a-long', 'a-kiet', 'a-baok'], ['a-meo', 'a-tram']),
    E('ev-sunday', 'arena', 'Kèo BO3 tối Chủ nhật', t(next(0), 20), 'bo3', 'a-ha', 'Đấu loạt BO3, thắng 2 ván trước là thắng. Có thể thay người từ hàng chờ giữa các ván.', false,
      ['a-linh', 'a-minz', 'a-rika', 'a-kiet', 'a-huy', 'a-ha'], ['a-phuc']),
    E('ev-chill-1', 'chill', 'Giao hữu nhẹ tối thứ Tư', t(next(3), 21), 'single', 'a-nam', 'Đánh thoải mái, ưu tiên người mới tập quen vai trò.', true, ['a-nam', 'a-khoa', MOCK_SELF, 'a-bo'], ['a-vy']),
    E('ev-weekend-1', 'weekend', 'Custom chiều thứ Bảy', t(next(6), 15, 30), 'single', 'a-khoa', 'Chia đội cân bằng theo Tier, mở tối đa 2 sảnh nếu đông.', true, ['a-khoa', 'a-duc', 'a-vy', 'a-phuc'], []),
    E('ev-night-1', 'night', 'Luyện BO3 đêm thứ Năm', t(next(4), 23, 15), 'bo3', 'a-minh2', 'Tập bài kiểm soát mục tiêu lớn và đổi đường.', false, ['a-minh2', 'a-linh', 'a-minz', 'a-rika'], []),
  ]
  const G = (game_no: number, winner: 'blue' | 'red', blue: string[], red: string[]): CommunitySessionGame => ({ game_no, winner, blue, red })
  const S = (event_id: string, community_id: string, days: number, name: string, format: CommunityEvent['format'], games: CommunitySessionGame[]): SessionRow =>
    ({ event_id, community_id, room_id: null, name, played_at: t(days, 20, 30), format, games })
  const sessions: SessionRow[] = [
    S('ses-1', 'arena', last(5), 'Kèo custom tối thứ Sáu', 'single', [
      G(1, 'blue', ['a-minz', 'a-linh', 'a-hieu', 'a-vy', 'a-ha'], ['a-rika', MOCK_SELF, 'a-kiet', 'a-baok', 'a-vanhh']),
      G(2, 'blue', ['a-minz', 'a-bo', 'a-hieu', 'a-phuc', 'a-meo'], ['a-rika', 'a-linh', 'a-kiet', 'a-vy', 'a-vanhh']),
      G(3, 'red', ['a-rika', 'a-bo', 'a-hieu', 'a-baok', 'a-meo'], ['a-minz', MOCK_SELF, 'a-kiet', 'a-phuc', 'a-ha'])]),
    S('ses-2', 'arena', last(3), 'Giao hữu giữa tuần', 'single', [
      G(1, 'blue', ['a-huy', 'a-long', 'a-kiet', 'a-vy', 'a-ha'], ['a-rika', 'a-bo', 'a-tine', 'a-phuc', 'a-minh2']),
      G(2, 'red', ['a-rika', 'a-linh', 'a-tine', 'a-phuc', 'a-tram'], ['a-huy', 'a-long', 'a-kiet', 'a-vy', 'a-minh2'])]),
    S('ses-3', 'arena', -11, 'Kèo BO3 cuối tháng', 'bo3', [
      G(1, 'blue', ['a-minz', 'a-linh', 'a-hieu', 'a-baok', 'a-ha'], ['a-rika', 'a-long', 'a-kiet', 'a-phuc', 'a-vanhh']),
      G(2, 'red', ['a-minz', 'a-linh', 'a-hieu', 'a-baok', 'a-ha'], ['a-rika', 'a-long', 'a-kiet', 'a-phuc', 'a-vanhh']),
      G(3, 'blue', ['a-minz', 'a-linh', 'a-hieu', 'a-baok', 'a-ha'], ['a-rika', 'a-long', 'a-kiet', 'a-phuc', 'a-vanhh'])]),
    S('ses-4', 'arena', last(5) - 7, 'Kèo custom tối thứ Sáu', 'single', [
      G(1, 'blue', ['a-huy', 'a-bo', 'a-tine', 'a-vy', 'a-meo'], ['a-minz', MOCK_SELF, 'a-kiet', 'a-baok', 'a-tram']),
      G(2, 'red', ['a-huy', 'a-linh', 'a-tine', 'a-baok', 'a-minh2'], ['a-minz', 'a-bo', 'a-kiet', 'a-vy', 'a-vanhh'])]),
    S('ses-5', 'arena', last(5) - 14, 'Kèo custom tối thứ Sáu', 'single', [
      G(1, 'blue', ['a-rika', 'a-linh', 'a-hieu', 'a-phuc', 'a-ha'], ['a-huy', MOCK_SELF, 'a-tine', 'a-vy', 'a-tram']),
      G(2, 'blue', ['a-rika', 'a-linh', 'a-hieu', 'a-phuc', 'a-meo'], ['a-huy', MOCK_SELF, 'a-tine', 'a-vy', 'a-minh2'])]),
    S('ses-chill-1', 'chill', last(4), 'Giao hữu tối thứ Năm', 'single', [G(1, 'blue', ['a-nam', 'a-khoa', MOCK_SELF, 'a-bo', 'a-vy'], ['a-linh', 'a-ha', 'a-vanhh', 'a-phuc', 'a-meo'])]),
    S('ses-weekend-1', 'weekend', last(6), 'Custom chiều thứ Bảy', 'single', [G(1, 'blue', ['a-khoa', 'a-duc', 'a-vy', 'a-phuc', 'a-long'], ['a-nam', 'a-bo', 'a-meo', 'a-tine', 'a-tram'])]),
    S('ses-night-1', 'night', last(6), 'Luyện BO3 đêm thứ Bảy', 'bo3', [G(1, 'blue', ['a-minh2', 'a-linh', 'a-minz', 'a-rika', 'a-kiet'], ['a-hieu', 'a-huy', 'a-long', 'a-vy', 'a-ha'])]),
  ]
  const P = (id: string, community_id: string, author_id: string, body: string, created_at: string, extra: Partial<PostRow> = {}): PostRow =>
    ({ id, community_id, author_id, body, announcement: false, pinned: false, status: 'published', created_at, likes: [], comments: [], reports: [], ...extra })
  const posts: PostRow[] = [
    P('p-1', 'arena', 'a-linh', 'Nhắc lịch tháng này: hội giữ kèo cố định tối thứ Sáu 20:30 và mở thêm kèo BO3 Chủ nhật nếu đủ 10 người. Anh em nhớ cập nhật rank và đường sở trường trong hồ sơ để chia đội nhanh nhé.', t(0, 8, 30),
      { announcement: true, pinned: true, likes: [MOCK_SELF, 'a-ha', 'a-vy', 'a-minz'], comments: [{ id: 'c-1', author_id: 'a-ha', body: 'Mình đã cập nhật Tier cho 18 thành viên để tối nay mở phòng chia đội luôn.', created_at: t(0, 9, 5) }] }),
    P('p-2', 'arena', MOCK_SELF, 'Buổi thứ Sáu tuần trước đánh ván 3 lật kèo vui quá. Tối nay ai đi đường giữa hoặc đi rừng muốn tập đổi bùa sớm thì hú mình nhé.', t(-1, 21, 10),
      { likes: ['a-linh', 'a-minh2'], comments: [{ id: 'c-2', author_id: 'a-linh', body: 'Tối nay 20:30 vào sớm 10 phút là kịp ghép ván đầu đó.', created_at: t(-1, 21, 35) }, { id: 'c-3', author_id: 'a-minh2', body: 'Mình đi trợ thủ phụ kiểm soát tầm nhìn cho.', created_at: t(-1, 22, 2) }] }),
    P('p-3', 'arena', 'a-vy', 'Ai muốn qua nhóm riêng ngoài hội để kéo hạng cuối mùa có tính phí thì nhắn riêng cho mình nhé.', t(-1, 18, 40),
      { reports: [{ user_id: 'a-minh2', reason: 'Quảng cáo dịch vụ kéo hạng trái nội quy' }] }),
    P('p-4', 'arena', MOCK_SELF, 'Mình tổng hợp vài cách lên đồ đường giữa dễ chơi cho anh em mới quay lại mùa này. Ai cần góp ý thêm thì bình luận bên dưới nhé.', t(0, 10, 15), { status: 'pending' }),
    P('p-5', 'arena', 'a-minh2', 'Góc trợ thủ: ba thời điểm nên giữ chiêu bảo kê xạ thủ thay vì lao lên mở giao tranh trước.', t(0, 10, 40), { status: 'pending' }),
    P('p-6', 'chill', 'a-nam', 'Chào mừng mọi người đến với Chill & Climb. Thứ Tư tuần này 21:00 lại lên kèo nhẹ nhàng nhé.', t(-2, 9), { announcement: true, pinned: true, likes: ['a-khoa', MOCK_SELF] }),
  ]
  return { accounts, communities, events, posts, sessions, receipts: {}, seq: 100 }
}

/* ------------------------------ reads ------------------------------ */

const live = (s: CommunityDemo, id: string) => s.communities.find(c => c.id === id && !c.deleted) ?? fail('not_found')
const roleOf = (c: CommunityRow, uid: string | undefined) => (uid ? c.members.find(m => m.user_id === uid)?.role ?? null : null)
const isManager = (c: CommunityRow, uid: string | undefined) => ['owner', 'admin'].includes(roleOf(c, uid) ?? '')
const person = (s: CommunityDemo, id: string): CommunityPerson => {
  const a = s.accounts.find(x => x.id === id)
  return { user_id: id, display_name: a?.name ?? 'Người chơi', handle: a?.handle ?? '', rank: a?.rank ?? null, lane: a?.lane ?? null }
}

function eventView(e: EventRow, outcome?: RoomOutcome): CommunityEvent {
  const o = e.room_id && outcome ? outcome(e.room_id) : null
  return { id: e.id, name: e.name, starts_at: e.starts_at, format: e.format, host_id: e.host_id, note: e.note, recurring: e.recurring,
    status: e.status === 'scheduled' && o?.closed ? 'finished' : e.status, room_id: e.room_id, going: e.going, reserve: e.reserve }
}
function sessionsOf(s: CommunityDemo, c: CommunityRow, outcome?: RoomOutcome): CommunitySession[] {
  const members = new Set(c.members.map(m => m.user_id))
  const fromRooms = s.events.filter(e => e.community_id === c.id && e.room_id && e.status !== 'cancelled').flatMap(e => {
    const o = outcome?.(e.room_id!)
    if (!o?.games.length) return []
    const keep = (ids: string[]) => ids.filter(id => members.has(id))
    return [{ event_id: e.id, room_id: e.room_id, name: e.name, played_at: e.starts_at, format: e.format,
      games: o.games.map(g => ({ ...g, blue: keep(g.blue), red: keep(g.red) })) }]
  })
  const seeded = s.sessions.filter(x => x.community_id === c.id).map(x => ({ event_id: x.event_id, room_id: x.room_id, name: x.name, played_at: x.played_at, format: x.format, games: x.games }))
  return [...fromRooms, ...seeded].sort((a, b) => b.played_at.localeCompare(a.played_at))
}

function summary(s: CommunityDemo, c: CommunityRow, actor: CommunityActor | null, outcome?: RoomOutcome, now = new Date()): CommunitySummary {
  const uid = actor?.role === 'guest' ? undefined : actor?.id
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const localMonth = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
  const evs = s.events.filter(e => e.community_id === c.id && e.status !== 'cancelled')
  const open = evs.find(e => e.room_id && !outcome?.(e.room_id)?.closed)
  const req = uid ? c.requests.find(r => r.user_id === uid) : undefined
  return {
    id: c.id, name: c.name, description: c.description, join_mode: c.join_mode, owner_id: c.owner_id, owner_name: person(s, c.owner_id).display_name,
    member_count: c.members.length, events_this_month: evs.filter(e => localMonth(e.starts_at) === month).length, open_room_id: open?.room_id ?? null,
    my_role: roleOf(c, uid), my_request: req?.status ?? null, my_invite_id: uid ? c.invites.find(i => i.user_id === uid)?.id ?? null : null,
  }
}

export function listCommunitiesDemo(s: CommunityDemo, actor: CommunityActor | null, outcome?: RoomOutcome, now = new Date()): CommunitySummary[] {
  return s.communities.filter(c => !c.deleted).map(c => summary(s, c, actor, outcome, now))
}

export function readCommunityDemo(s: CommunityDemo, actor: CommunityActor | null, id: string, outcome?: RoomOutcome, now = new Date()): CommunitySnapshot {
  const c = live(s, id), base = summary(s, c, actor, outcome, now), uid = base.my_role ? actor!.id : undefined
  const manager = isManager(c, uid)
  const allEvents = s.events.filter(e => e.community_id === c.id).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(e => eventView(e, outcome))
  if (!uid) {
    const next = allEvents.find(e => e.status === 'scheduled' && e.starts_at >= now.toISOString())
    return { ...base, rules: c.rules, moderated: c.moderated, version: c.version, members: [], people: [person(s, c.owner_id)], requests: [], invites: [],
      events: next ? [{ ...next, going: [], reserve: [], note: next.note }] : [], posts: [], sessions: [] }
  }
  const posts = s.posts.filter(p => p.community_id === c.id && (p.status === 'published' || manager || p.status === 'pending' && p.author_id === uid))
    .map<CommunityPost>(p => ({ id: p.id, author_id: p.author_id, body: p.body, announcement: p.announcement, pinned: p.pinned, status: p.status, created_at: p.created_at,
      like_count: p.likes.length, liked_by_me: p.likes.includes(uid), comments: p.comments, reports: manager ? p.reports : p.reports.filter(r => r.user_id === uid) }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.announcement) - Number(a.announcement) || b.created_at.localeCompare(a.created_at))
  const sessions = sessionsOf(s, c, outcome)
  const ids = new Set<string>([c.owner_id, ...c.members.map(m => m.user_id), ...posts.flatMap(p => [p.author_id, ...p.comments.map(x => x.author_id)]),
    ...sessions.flatMap(x => x.games.flatMap(g => [...g.blue, ...g.red])), ...allEvents.flatMap(e => [e.host_id, ...e.going, ...e.reserve])])
  if (manager) [...c.requests, ...c.invites].forEach(r => ids.add(r.user_id))
  return {
    ...base, rules: c.rules, moderated: c.moderated, version: c.version,
    members: c.members.map<CommunityMember>(m => ({ ...person(s, m.user_id), role: m.role, tier: m.tier, joined_at: m.joined_at })),
    people: [...ids].map(id => person(s, id)),
    requests: manager ? c.requests.filter(r => r.status === 'pending').map(r => ({ ...person(s, r.user_id), id: r.id, created_at: r.created_at })) : [],
    invites: manager ? c.invites.map(i => ({ ...person(s, i.user_id), id: i.id, invited_by: i.invited_by, created_at: i.created_at })) : [],
    events: allEvents, posts, sessions,
  }
}

export function searchInvitableDemo(s: CommunityDemo, actor: CommunityActor | null, id: string, query: string): CommunityPerson[] {
  const c = live(s, id)
  if (!isManager(c, actor?.id)) fail('not_manager')
  const q = normalizeVi(query.trim())
  return s.accounts.filter(a => !c.members.some(m => m.user_id === a.id) && !c.invites.some(i => i.user_id === a.id)
    && (!q || normalizeVi(`${a.name} ${a.handle}`).includes(q))).slice(0, 10).map(a => person(s, a.id))
}

/* ----------------------------- commands ---------------------------- */

const length = (v: string, min: number, max: number) => { const n = v.trim().length; if (n < min || n > max) fail('invalid_input'); return v.trim() }
function checkSettings(x: CommunitySettings): CommunitySettings {
  if (!['open', 'approval', 'invite'].includes(x.join_mode)) fail('invalid_input')
  return { name: length(x.name, 3, COMMUNITY_LIMITS.name), description: length(x.description, 0, COMMUNITY_LIMITS.description), rules: length(x.rules, 0, COMMUNITY_LIMITS.rules), join_mode: x.join_mode, moderated: Boolean(x.moderated) }
}
function checkEvent(c: CommunityRow, x: CommunityEventInput): CommunityEventInput {
  if (!['single', 'bo3', 'bo5', 'bo7'].includes(x.format) || Number.isNaN(Date.parse(x.starts_at))) fail('invalid_input')
  if (!c.members.some(m => m.user_id === x.host_id)) fail('invalid_input')
  return { name: length(x.name, 3, COMMUNITY_LIMITS.eventName), starts_at: new Date(x.starts_at).toISOString(), format: x.format, host_id: x.host_id, note: length(x.note, 0, COMMUNITY_LIMITS.eventNote), recurring: Boolean(x.recurring) }
}
function signedIn(actor: CommunityActor | null): string {
  if (!actor || actor.role === 'guest') fail('not_signed_in')
  return actor!.id
}
const ownsAny = (s: CommunityDemo, uid: string) => s.communities.some(c => !c.deleted && c.owner_id === uid)
function receipt(s: CommunityDemo, key: string, payload: string): boolean {
  if (key in s.receipts) { if (s.receipts[key] !== payload) fail('payload_mismatch'); return true }
  return false
}

export function createCommunityDemo(store: CommunityDemo, actor: CommunityActor | null, commandId: string, settings: CommunitySettings, now = new Date()): { store: CommunityDemo; id: string } {
  const uid = signedIn(actor), key = `create:${commandId}`, payload = JSON.stringify([uid, settings])
  if (receipt(store, key, payload)) return { store, id: store.communities.find(c => store.receipts[`id:${commandId}`] === c.id)!.id }
  if (ownsAny(store, uid)) fail('already_owner')
  const x = checkSettings(settings), s = clone(store), id = nextId(s, 'cm')
  s.communities.push({ id, ...x, owner_id: uid, deleted: false, version: 1, members: [{ user_id: uid, role: 'owner', tier: null, joined_at: now.toISOString() }], requests: [], invites: [] })
  if (!s.accounts.some(a => a.id === uid)) s.accounts.push(A(uid, actor!.name, uid, null, null))
  s.receipts[key] = payload; s.receipts[`id:${commandId}`] = id
  return { store: s, id }
}

export function changeCommunityDemo(store: CommunityDemo, actor: CommunityActor | null, id: string, expectedVersion: number, commandId: string, action: CommunityAction, now = new Date()): CommunityDemo {
  const uid = signedIn(actor), key = `${id}:${commandId}`, payload = JSON.stringify([uid, action])
  if (receipt(store, key, payload)) return store
  if (live(store, id).version !== expectedVersion) fail('stale_version')
  const s = clone(store), c = live(s, id), role = roleOf(c, uid), manager = isManager(c, uid), stamp = now.toISOString()
  if (!s.accounts.some(a => a.id === uid)) s.accounts.push(A(uid, actor!.name, uid, null, null))
  const member = () => { if (!role) fail('not_member') }
  const needManager = () => { if (!manager) fail('not_manager') }
  const needOwner = () => { if (role !== 'owner') fail('not_owner') }
  const target = (user: string) => c.members.find(m => m.user_id === user) ?? fail('not_found')
  const post = (pid: string) => s.posts.find(p => p.id === pid && p.community_id === c.id) ?? fail('not_found')
  const event = (eid: string) => s.events.find(e => e.id === eid && e.community_id === c.id) ?? fail('not_found')
  const addMember = (user: string) => {
    c.members.push({ user_id: user, role: 'member', tier: null, joined_at: stamp })
    c.requests = c.requests.filter(r => r.user_id !== user); c.invites = c.invites.filter(i => i.user_id !== user)
  }
  const dropRsvps = (user: string) => s.events.forEach(e => { if (e.community_id === c.id && e.status === 'scheduled') { e.going = e.going.filter(x => x !== user); e.reserve = e.reserve.filter(x => x !== user) } })
  switch (action.type) {
    case 'update_settings': needManager(); Object.assign(c, checkSettings(action.settings)); break
    case 'delete_community': needOwner(); if (action.confirm_name.trim() !== c.name) fail('invalid_input'); c.deleted = true; break
    case 'join': if (role) fail('already_member'); if (c.join_mode !== 'open') fail('join_mode'); addMember(uid); break
    case 'request': {
      if (role) fail('already_member'); if (c.join_mode !== 'approval') fail('join_mode')
      if (c.requests.some(r => r.user_id === uid && r.status === 'pending')) fail('already_requested')
      c.requests = c.requests.filter(r => r.user_id !== uid); c.requests.push({ id: nextId(s, 'rq'), user_id: uid, status: 'pending', created_at: stamp }); break
    }
    case 'cancel_request': if (!c.requests.some(r => r.user_id === uid && r.status === 'pending')) fail('not_found'); c.requests = c.requests.filter(r => r.user_id !== uid); break
    case 'leave': member(); if (role === 'owner') fail('owner_cannot_leave'); c.members = c.members.filter(m => m.user_id !== uid); dropRsvps(uid); break
    case 'decide_request': {
      needManager(); const r = c.requests.find(x => x.id === action.request_id && x.status === 'pending') ?? fail('not_found')
      if (action.approve) addMember(r.user_id); else r.status = 'rejected'; break
    }
    case 'invite': {
      needManager(); if (!s.accounts.some(a => a.id === action.user_id)) fail('not_found')
      if (c.members.some(m => m.user_id === action.user_id)) fail('already_member'); if (c.invites.some(i => i.user_id === action.user_id)) fail('already_invited')
      c.invites.push({ id: nextId(s, 'iv'), user_id: action.user_id, invited_by: uid, created_at: stamp }); break
    }
    case 'revoke_invite': needManager(); if (!c.invites.some(i => i.id === action.invite_id)) fail('not_found'); c.invites = c.invites.filter(i => i.id !== action.invite_id); break
    case 'respond_invite': {
      const inv = c.invites.find(i => i.id === action.invite_id && i.user_id === uid) ?? fail('not_found')
      if (action.accept) addMember(uid); else c.invites = c.invites.filter(i => i !== inv); break
    }
    case 'set_role': { needOwner(); const m = target(action.user_id); if (m.role === 'owner' || !['admin', 'member'].includes(action.role)) fail('invalid_input'); m.role = action.role; break }
    case 'set_tier': needManager(); if (action.tier !== null && ![1, 2, 3, 4, 5].includes(action.tier)) fail('invalid_input'); target(action.user_id).tier = action.tier; break
    case 'kick': {
      needManager(); const m = target(action.user_id)
      if (m.role === 'owner' || m.user_id === uid || role === 'admin' && m.role !== 'member') fail('not_allowed')
      c.members = c.members.filter(x => x !== m); dropRsvps(m.user_id); break
    }
    case 'create_post': {
      member(); if (action.announcement && !manager) fail('not_manager')
      s.posts.push({ id: nextId(s, 'p'), community_id: c.id, author_id: uid, body: length(action.body, 1, COMMUNITY_LIMITS.post), announcement: action.announcement,
        pinned: action.announcement, status: c.moderated && !manager ? 'pending' : 'published', created_at: stamp, likes: [], comments: [], reports: [] }); break
    }
    case 'moderate_post': {
      const p = post(action.post_id)
      if (action.op === 'delete' && p.author_id === uid) { s.posts = s.posts.filter(x => x !== p); break }
      needManager()
      if (action.op === 'approve') { if (p.status !== 'pending') fail('invalid_state'); p.status = 'published' }
      else if (action.op === 'reject' || action.op === 'delete') s.posts = s.posts.filter(x => x !== p)
      else if (action.op === 'pin' || action.op === 'unpin') { if (p.status !== 'published') fail('invalid_state'); p.pinned = action.op === 'pin' }
      else if (action.op === 'hide') { if (p.status !== 'published') fail('invalid_state'); p.status = 'hidden'; p.pinned = false }
      else if (action.op === 'unhide') { if (p.status !== 'hidden') fail('invalid_state'); p.status = 'published' }
      else if (action.op === 'dismiss_reports') p.reports = []
      break
    }
    case 'report_post': {
      member(); const p = post(action.post_id); if (p.status !== 'published' || p.author_id === uid) fail('not_allowed')
      if (p.reports.some(r => r.user_id === uid)) fail('already_reported')
      p.reports.push({ user_id: uid, reason: length(action.reason, 1, COMMUNITY_LIMITS.report) }); break
    }
    case 'like_post': {
      member(); const p = post(action.post_id); if (p.status !== 'published') fail('invalid_state')
      p.likes = p.likes.filter(x => x !== uid); if (action.like) p.likes.push(uid); break
    }
    case 'comment': {
      member(); const p = post(action.post_id); if (p.status !== 'published') fail('invalid_state')
      p.comments.push({ id: nextId(s, 'c'), author_id: uid, body: length(action.body, 1, COMMUNITY_LIMITS.comment), created_at: stamp }); break
    }
    case 'delete_comment': {
      member(); const p = post(action.post_id), cm = p.comments.find(x => x.id === action.comment_id) ?? fail('not_found')
      if (cm.author_id !== uid && !manager) fail('not_allowed'); p.comments = p.comments.filter(x => x !== cm); break
    }
    case 'create_event': {
      needManager(); const x = checkEvent(c, action.event)
      s.events.push({ id: nextId(s, 'ev'), community_id: c.id, ...x, status: 'scheduled', room_id: null, going: [], reserve: [] }); break
    }
    case 'update_event': {
      needManager(); const e = event(action.event_id); if (e.status !== 'scheduled' || e.room_id) fail('invalid_state')
      Object.assign(e, checkEvent(c, action.event)); break
    }
    case 'cancel_event': { needManager(); const e = event(action.event_id); if (e.status !== 'scheduled' || e.room_id) fail('invalid_state'); e.status = 'cancelled'; break }
    case 'rsvp': {
      member(); const e = event(action.event_id); if (e.status !== 'scheduled') fail('invalid_state')
      e.going = e.going.filter(x => x !== uid); e.reserve = e.reserve.filter(x => x !== uid)
      if (action.kind === 'going') e.going.push(uid); else if (action.kind === 'reserve') e.reserve.push(uid)
      break
    }
    default: fail('invalid_input')
  }
  c.version++
  s.receipts[key] = payload
  return s
}

/** Players for a new event room, in RSVP order: going first, then reserve. */
export interface EventRoomPlan { roomId: string; eventId: string; name: string; hostId: string; hostName: string; format: CommunityEvent['format']; players: { user_id: string; name: string }[] }

/** open_event_room: returns the plan when a new room must be created, else the existing room id. */
export function openEventRoomDemo(store: CommunityDemo, actor: CommunityActor | null, eventId: string, newRoomId: string, now = new Date(), openMinutes = EVENT_ROOM_OPEN_MINUTES): { store: CommunityDemo; roomId: string; plan: EventRoomPlan | null } {
  const uid = signedIn(actor)
  const ev = store.events.find(e => e.id === eventId) ?? fail('not_found')
  const c = live(store, ev.community_id)
  if (!roleOf(c, uid)) fail('not_member')
  const rsvped = ev.going.includes(uid) || ev.reserve.includes(uid)
  const manager = isManager(c, uid)
  if (!manager && ev.host_id !== uid && !rsvped) fail('not_allowed')
  if (ev.room_id) return { store, roomId: ev.room_id, plan: null }
  if (ev.status !== 'scheduled') fail('invalid_state')
  if (!manager && Date.parse(ev.starts_at) - now.getTime() > openMinutes * 60_000) fail('too_early')
  const s = clone(store), e = s.events.find(x => x.id === eventId)!
  e.room_id = newRoomId
  if (e.recurring) {
    const next = new Date(Date.parse(e.starts_at) + 7 * 86_400_000).toISOString()
    if (!s.events.some(x => x.community_id === e.community_id && x.name === e.name && x.starts_at === next))
      s.events.push({ ...clone(e), id: nextId(s, 'ev'), starts_at: next, status: 'scheduled', room_id: null, going: [], reserve: [] })
  }
  live(s, e.community_id).version++
  const ids = [...e.going, ...e.reserve].filter((id, i, all) => all.indexOf(id) === i && id !== e.host_id).slice(0,49)
  return { store: s, roomId: newRoomId, plan: { roomId: newRoomId, eventId, name: e.name, hostId: e.host_id, hostName: person(s, e.host_id).display_name, format: e.format,
    players: ids.map(id => ({ user_id: id, name: person(s, id).display_name })) } }
}

/** Mock-only personas for reviewing every role ("Xem với tư cách"). */
export const COMMUNITY_PERSONAS: { id: string; label: string }[] = [
  { id: MOCK_SELF, label: 'suthy · thành viên Arena' },
  { id: 'a-linh', label: 'Linh · chủ Arena' },
  { id: 'a-ha', label: 'Hà · quản trị Arena' },
  { id: 'a-minh2', label: 'Minh Anh · chủ Night Owls' },
  { id: 'a-minz', label: 'Minz · thành viên Arena' },
  { id: 'a-huy', label: 'Huy · thành viên Arena' },
  { id: 'a-nam', label: 'Nam · chủ Chill & Climb, chờ duyệt Arena' },
  { id: 'a-chi', label: 'Chi · người mới, có 1 lời mời' },
]
export const personaName = (s: CommunityDemo, id: string) => person(s, id).display_name
