// Community adapter. Mode `mock`: local store in src/mocks/communityFlow.ts. Mode `supabase`: customAOV RPCs
// (migrations _11+). Until those are applied, COMMUNITY_RPC_APPLIED stays false and Supabase mode shows
// read-only sample data; Mock never fakes a Supabase session.
import { DATA_SOURCE } from './source'
import { getSupabaseClient } from './supabase/client'
import { createDemoEventRoom, demoRoomOutcome } from './roomModes'
import {
  changeCommunityDemo, CommunityError, createCommunityDemo, listCommunitiesDemo, MOCK_SELF, openEventRoomDemo, readCommunityDemo,
  searchInvitableDemo, seedCommunityDemo, type CommunityDemo,
} from '../mocks/communityFlow'
import type { CommunityAction, CommunityActor, CommunityPerson, CommunitySettings, CommunitySnapshot, CommunitySummary } from './communityTypes'

const KEY = 'customaov.community-flow.v1'
const PERSONA_KEY = 'customaov.community-persona'
const EVENT = 'customaov:community'

/** Flip to true in the release that applies the customAOV Community migrations (Owner approval required). */
const COMMUNITY_RPC_APPLIED = false
const source: 'mock' | 'supabase' = DATA_SOURCE === 'supabase' && COMMUNITY_RPC_APPLIED ? 'supabase' : 'mock'
/** Sample data: Mock mode, or Supabase mode before the Community migrations are applied. */
export const communityIsDemo = source !== 'supabase'
/** Writes are allowed in Mock mode and against real Supabase RPCs, never on sample data inside Supabase mode. */
export const communityCanWrite = DATA_SOURCE === 'mock' || source === 'supabase'

const ERRORS: Record<string, string> = {
  not_signed_in: 'Đăng nhập để tiếp tục.',
  not_authenticated: 'Đăng nhập để tiếp tục.',
  command_mismatch: 'Mã thao tác đã được dùng cho dữ liệu khác.',
  event_closed: 'Kèo đã mở phòng hoặc đã hủy, không đổi được nữa.',
  not_registered: 'Bạn cần đăng ký kèo để vào phòng trước giờ hẹn.',
  target_not_member: 'Người này không còn là thành viên.',
  cannot_target_owner: 'Không áp dụng được với Chủ cộng đồng.',
  not_found: 'Không tìm thấy dữ liệu này. Có thể nó vừa bị xóa.',
  not_member: 'Bạn cần là thành viên cộng đồng.',
  not_manager: 'Chỉ Chủ và Quản trị viên làm được việc này.',
  not_organizer: 'Chỉ quản trị viên tạo được cộng đồng.',
  not_owner: 'Chỉ Chủ cộng đồng làm được việc này.',
  not_allowed: 'Bạn không có quyền làm việc này.',
  already_owner: 'Mỗi tài khoản chỉ làm chủ một cộng đồng.',
  already_member: 'Đã là thành viên cộng đồng.',
  already_requested: 'Đã gửi yêu cầu, đang chờ duyệt.',
  already_invited: 'Người này đã có lời mời đang chờ.',
  already_reported: 'Bạn đã báo cáo bài này.',
  join_mode: 'Cộng đồng không nhận tham gia theo cách này.',
  owner_cannot_leave: 'Chủ cộng đồng không rời được. Muốn dừng thì xóa cộng đồng.',
  stale_version: 'Cộng đồng vừa thay đổi. Đã tải lại, hãy thử lại.',
  payload_mismatch: 'Mã thao tác đã được dùng cho dữ liệu khác.',
  too_early: 'Phòng mở từ 15 phút trước giờ hẹn.',
  invalid_state: 'Trạng thái đã thay đổi. Hãy tải lại.',
  invalid_input: 'Thông tin chưa hợp lệ. Kiểm tra lại các ô.',
}
export const communityErrorText = (e: unknown) => {
  const code = e instanceof CommunityError ? e.code : e instanceof Error ? Object.keys(ERRORS).find(k => e.message.includes(k)) : undefined
  return code ? ERRORS[code] : e instanceof Error ? e.message : 'Không thực hiện được. Hãy thử lại.'
}
export const isStale = (e: unknown) => e instanceof CommunityError ? e.code === 'stale_version' : e instanceof Error && e.message.includes('stale_version')

/* ------------------------------ Mock store ------------------------------ */

function load(): CommunityDemo {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const data = JSON.parse(raw) as CommunityDemo; if (Array.isArray(data.communities) && Array.isArray(data.events)) return data }
  } catch { /* Corrupt or blocked storage starts from the seed. */ }
  const seed = seedCommunityDemo()
  try { localStorage.setItem(KEY, JSON.stringify(seed)) } catch { /* In-memory only. */ }
  return seed
}
function save(store: CommunityDemo) {
  try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* In-memory only. */ }
  window.dispatchEvent(new Event(EVENT))
}
const outcome = (roomId: string) => demoRoomOutcome(roomId)

/** Mock-only "Xem với tư cách": which demo account acts. Defaults to the signed-in mock user. */
export function communityPersona(): string {
  if (DATA_SOURCE !== 'mock') return MOCK_SELF
  try { return localStorage.getItem(PERSONA_KEY) || MOCK_SELF } catch { return MOCK_SELF }
}
export function setCommunityPersona(id: string) {
  try { localStorage.setItem(PERSONA_KEY, id) } catch { /* Session only. */ }
  window.dispatchEvent(new Event(EVENT))
}

/* -------------------------------- Supabase ------------------------------- */

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw new Error(error.message || 'invalid_input')
  return data as T
}

/* --------------------------------- API ---------------------------------- */

const demo = () => source !== 'supabase'
const readOnlyActor = (actor: CommunityActor | null) => (DATA_SOURCE === 'mock' ? actor : null)

export async function listCommunities(actor: CommunityActor | null): Promise<CommunitySummary[]> {
  return demo() ? listCommunitiesDemo(load(), readOnlyActor(actor), outcome) : rpc('list_communities', {})
}
export async function readCommunity(actor: CommunityActor | null, id: string): Promise<CommunitySnapshot> {
  return demo() ? readCommunityDemo(load(), readOnlyActor(actor), id, outcome) : rpc('read_community', { p_community_id: id })
}
export async function createCommunity(actor: CommunityActor | null, settings: CommunitySettings): Promise<string> {
  const commandId = crypto.randomUUID()
  if (!communityCanWrite) throw new CommunityError('not_allowed')
  if (demo()) { const r = createCommunityDemo(load(), actor, commandId, settings); save(r.store); return r.id }
  return rpc('create_community', { p_command_id: commandId, p_settings: settings })
}
export async function commandCommunity(actor: CommunityActor | null, id: string, version: number, action: CommunityAction): Promise<void> {
  const commandId = crypto.randomUUID()
  if (!communityCanWrite) throw new CommunityError('not_allowed')
  if (demo()) { save(changeCommunityDemo(load(), actor, id, version, commandId, action)); return }
  await rpc('command_community', { p_community_id: id, p_expected_version: version, p_command_id: commandId, p_action: action })
}
export async function searchInvitable(actor: CommunityActor | null, id: string, query: string): Promise<CommunityPerson[]> {
  return demo() ? searchInvitableDemo(load(), actor, id, query) : rpc('search_invitable_users', { p_community_id: id, p_query: query })
}
/** Opens (or returns) the event's room. Allowed for the host, Owner/Admin, or RSVP'd members from 15 minutes before. */
export async function openEventRoom(actor: CommunityActor | null, eventId: string): Promise<string> {
  const commandId = crypto.randomUUID()
  if (!communityCanWrite) throw new CommunityError('not_allowed')
  if (demo()) {
    const r = openEventRoomDemo(load(), actor, eventId, crypto.randomUUID())
    if (r.plan) createDemoEventRoom(r.plan)
    save(r.store)
    return r.roomId
  }
  return rpc('open_event_room', { p_event_id: eventId, p_command_id: commandId })
}
/** Refresh on local changes (Mock), other tabs and Room changes. */
export function subscribeCommunity(refresh: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (!e.key || e.key === KEY || e.key === PERSONA_KEY || e.key.startsWith('customaov.room-modes')) refresh() }
  window.addEventListener(EVENT, refresh); window.addEventListener('storage', onStorage); window.addEventListener('focus', refresh)
  return () => { window.removeEventListener(EVENT, refresh); window.removeEventListener('storage', onStorage); window.removeEventListener('focus', refresh) }
}
