// Super Admin adapter. Mode `supabase`: customAOV RPCs (docs/PLATFORM_ADMIN_CONTRACT.md). Mode `mock`: src/mocks/platformAdmin.ts.
import { AVATAR_UPLOAD_PATTERN } from '@customaov/contracts'
import type { Change, ConfigKey, ConfigValues } from '../platform/config'
import { platformMessage } from '../platform/errors'
import { setAccountAvatar } from './avatars'
import { DATA_SOURCE } from './source'
import type { Announcement, AnnouncementInput, Maintenance, Restriction, RestrictionKind } from './platformPublic'
import { getSupabaseClient } from './supabase/client'
import { readHeroCatalog } from './supabase/series'

export type AccountRole = 'user' | 'admin' | 'super_admin'
export type AccountFilter = 'all' | AccountRole | 'restricted'
export interface Account { user_id: string; display_name: string; handle: string; avatar_url: string | null; role: AccountRole; joined_at: string; restriction: Restriction | null }
export interface Named { id: string; name: string }
export interface AccountDetail extends Account { is_me: boolean; open_rooms: Named[]; leads: Named[]; deputies: Named[]; tournaments: Named[] }
export interface Page<T> { total: number; items: T[] }
export interface RoleInvite { id: string; email: string; expires_at: string; created_at: string }
export interface Revision<K extends ConfigKey> { version: number; value: ConfigValues[K]; note: string; actor_name: string; created_at: string }
export interface AdminConfig<K extends ConfigKey> { key: K; value: ConfigValues[K]; version: number; revisions: Revision<K>[] }
export type ReportKind = 'post' | 'comment' | 'community'
export interface Report {
  kind: ReportKind; id: string; author_id: string; author_name: string; author_role: AccountRole; author_restricted: boolean; text: string
  community_id: string; community_name: string; count: number; reasons: string[]; last_at: string
}
export type TargetKind = 'community' | 'room' | 'tournament'
export interface Target { id: string; name: string; state: string; count: number; context: string | null; lead_id: string; lead_name: string; lead_locked: boolean }
export type AuditArea = 'acc' | 'mod' | 'ann' | 'cat' | 'ui' | 'set'
export interface AuditEntry { id: string; at: string; actor_name: string; area: AuditArea; summary: string; before: string | null; after: string | null; changes: Change[]; reason: string | null }
export interface Overview {
  counts: { accounts: number; admins: number; communities: number; rooms: number; tournaments: number }
  reports: number; orphans: { kind: 'community' | 'tournament'; id: string; name: string; lead_name: string }[]
  announcements: string[]; maintenance: Maintenance | null; versions: Record<ConfigKey, number>
}

export interface PlatformAdmin {
  overview(): Promise<Overview>
  accounts(query: string, filter: AccountFilter, limit: number, offset: number): Promise<Page<Account>>
  account(id: string): Promise<AccountDetail>
  setRole(id: string, expected: 'user' | 'admin', role: 'user' | 'admin', reason: string): Promise<void>
  restrict(id: string, kind: RestrictionKind, days: 1 | 7 | 30 | null, reason: string): Promise<void>
  lift(id: string, reason: string): Promise<void>
  /** `code` is the uploaded picture on screen; another one is left alone. */
  removeAvatar(id: string, code: string, reason: string): Promise<void>
  invites(): Promise<RoleInvite[]>
  createInvite(email: string, reason: string): Promise<{ id: string; token: string; expires_at: string }>
  revokeInvite(id: string): Promise<void>
  acceptInvite(token: string): Promise<void>
  config<K extends ConfigKey>(key: K): Promise<AdminConfig<K>>
  applyConfig<K extends ConfigKey>(key: K, expected: number, value: ConfigValues[K], reason: string): Promise<number>
  rollbackConfig(key: ConfigKey, expected: number, to: number, reason: string): Promise<number>
  /** Heroes shipped with the server, before `off` and `add` of the catalogue are applied. */
  baseHeroes(): Promise<string[]>
  uploadAsset(mime: string, base64: string): Promise<string>
  startMaintenance(delay: 0 | 15 | 30, minutes: 20 | 60 | 180, reason: string): Promise<void>
  stopMaintenance(): Promise<void>
  reports(): Promise<Report[]>
  targets(kind: TargetKind, query: string, limit: number, offset: number): Promise<Page<Target>>
  moderate(kind: ReportKind, id: string, op: 'hide' | 'dismiss', reason: string): Promise<void>
  lockCommunity(id: string, locked: boolean, reason: string): Promise<void>
  closeRoom(id: string, reason: string): Promise<void>
  cancelTournament(id: string, confirmName: string, reason: string): Promise<void>
  reassign(kind: 'community' | 'tournament', id: string, expected: string, user: string, reason: string): Promise<void>
  announcements(): Promise<Announcement[]>
  saveAnnouncement(id: string, expected: number, value: AnnouncementInput): Promise<void>
  stopAnnouncement(id: string): Promise<void>
  audit(query: string, area: 'all' | AuditArea, limit: number, offset: number): Promise<Page<AuditEntry>>
}

export class PlatformError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(code: string, detail?: string) { super(code); this.name = 'PlatformError'; this.code = code; this.detail = detail }
}

const MESSAGES: Record<string, string> = {
  not_ready: 'Máy chủ chưa có chức năng quản trị. Cần cập nhật database trước.',
  network: 'Mất kết nối nên chưa rõ kết quả. Kiểm tra lại dữ liệu trước khi làm lại.',
  not_authenticated: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  not_super_admin: 'Bạn không còn quyền Super Admin.',
  mfa_required: 'Cần xác thực hai lớp lại để tiếp tục.',
  reason_required: 'Nhập lý do từ 3 đến 200 ký tự.',
  invalid_input: 'Thông tin chưa hợp lệ. Kiểm tra lại các ô.',
  not_found: 'Không tìm thấy dữ liệu này. Có thể nó vừa bị xóa.',
  role_changed: 'Quyền của tài khoản vừa thay đổi. Đã tải lại, hãy kiểm tra trước khi làm tiếp.',
  cannot_target_self: 'Bạn không tự đổi quyền hay khóa chính mình.',
  cannot_target_super_admin: 'Không đổi quyền hay khóa được Super Admin trên web.',
  target_restricted: 'Mở khóa tài khoản trước khi cấp quyền Admin.',
  already_restricted: 'Tài khoản này đang bị khóa rồi.',
  avatar_changed: 'Người này vừa đổi ảnh khác. Đã tải lại, hãy kiểm tra trước khi làm tiếp.',
  avatar_file_exists: 'Chưa xóa được file ảnh nên ảnh vẫn còn. Hãy thử lại.',
  not_restricted: 'Tài khoản này không còn bị khóa.',
  invalid_email: 'Nhập đúng địa chỉ email.',
  already_admin: 'Tài khoản này đã có quyền Admin.',
  invite_exists: 'Email này đang có một link chưa dùng. Thu hồi link cũ trước khi tạo link mới.',
  invite_invalid: 'Link không đúng, đã dùng hoặc đã bị thu hồi.',
  invite_expired: 'Link đã hết hạn. Hãy xin link mới.',
  invite_email_mismatch: 'Link này dành cho email khác. Hãy đăng nhập đúng tài khoản được mời.',
  invite_email_unverified: 'Hãy xác minh email trước khi nhận quyền.',
  config_changed: 'Có người vừa áp dụng bản khác. Thay đổi của bạn đã được giữ lại trên bản mới, hãy xem lại rồi áp dụng.',
  no_change: 'Không có gì thay đổi so với bản đang dùng.',
  invalid_config: 'Có giá trị chưa hợp lệ nên chưa áp dụng.',
  invalid_image: 'Ảnh không hợp lệ. Dùng PNG hoặc WebP, tối đa 1 MB.',
  state_changed: 'Trạng thái vừa thay đổi. Đã tải lại, hãy kiểm tra trước khi làm tiếp.',
  tournament_room: 'Phòng này thuộc một giải. Hãy xử lý ở mục Giải đấu.',
  confirm_mismatch: 'Tên giải chưa khớp.',
  lead_not_eligible: 'Người này không có quyền Admin hoặc đang bị khóa.',
  already_owner: 'Người này đã là Trưởng một cộng đồng khác. Mỗi người chỉ làm Trưởng một nơi.',
  cannot_report_self: 'Bạn không báo cáo được nội dung của chính mình.',
  not_member: 'Bạn cần là thành viên cộng đồng.',
  report_limit: 'Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai.',
  invalid_link: 'Link phải bắt đầu bằng / hoặc https://',
  invalid_period: 'Giờ kết thúc phải sau giờ bắt đầu và sau lúc này.',
  announcement_ended: 'Thông báo này đã kết thúc.',
}
export function adminErrorText(error: unknown): string {
  const code = error instanceof PlatformError ? error.code : error instanceof Error ? error.message : ''
  const text = Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code] : platformMessage(code)
  if (code === 'invalid_config' && error instanceof PlatformError && error.detail) return `${text} (${error.detail})`
  return text ?? 'Không thực hiện được. Hãy thử lại.'
}
export const errorCode = (error: unknown) => (error instanceof PlatformError ? error.code : '')

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  let result
  try { result = await getSupabaseClient().rpc(name, args) } catch { throw new PlatformError('network') }
  const { data, error, status } = result
  if (!error) return data as T
  if (error.code === 'PGRST202') throw new PlatformError('not_ready')
  if (error.code === 'PGRST301' || error.code === 'PGRST303' || status === 401) throw new PlatformError('not_authenticated')
  if (!error.code && !status) throw new PlatformError('network')
  const code = error.message?.trim() ?? ''
  if (code === 'not_super_admin') window.dispatchEvent(new Event('customaov:permission-denied'))
  if (code === 'mfa_required') window.dispatchEvent(new Event('customaov:mfa-required'))
  throw new PlatformError(code, error.details || undefined)
}

const remote: PlatformAdmin = {
  overview: () => call('read_platform_overview'),
  accounts: (p_query, p_filter, p_limit, p_offset) => call('list_platform_accounts', { p_query, p_filter, p_limit, p_offset }),
  account: p_target => call('read_platform_account', { p_target }),
  setRole: (p_target, p_expected_role, p_role, p_reason) => call('set_platform_role', { p_target, p_expected_role, p_role, p_reason }),
  restrict: (p_target, p_kind, p_days, p_reason) => call('restrict_account', { p_target, p_kind, p_days, p_reason }),
  lift: (p_target, p_reason) => call('lift_restriction', { p_target, p_reason }),
  async removeAvatar(p_target, p_expected, p_reason) {
    const path = AVATAR_UPLOAD_PATTERN.exec(p_expected)?.[1]
    if (!path) throw new PlatformError('invalid_input')
    // Only the Storage API can delete the file. If that fails, the RPC refuses with avatar_file_exists.
    await getSupabaseClient().storage.from('avatars').remove([path]).catch(() => { throw new PlatformError('network') })
    await call('remove_account_avatar', { p_target, p_expected, p_reason })
    setAccountAvatar(p_target)
  },
  invites: () => call('list_role_invites'),
  createInvite: (p_email, p_reason) => call('create_role_invite', { p_email, p_reason }),
  revokeInvite: p_id => call('revoke_role_invite', { p_id }),
  acceptInvite: p_token => call('accept_role_invite', { p_token }),
  config: p_key => call('read_app_config_admin', { p_key }),
  applyConfig: (p_key, p_expected_version, p_value, p_reason) => call('apply_app_config', { p_key, p_expected_version, p_value, p_reason }),
  rollbackConfig: (p_key, p_expected_version, p_to, p_reason) => call('rollback_app_config', { p_key, p_expected_version, p_to, p_reason }),
  async baseHeroes() {
    const [{ value }, visible] = await Promise.all([call<AdminConfig<'catalog'>>('read_app_config_admin', { p_key: 'catalog' }), readHeroCatalog()])
    const added = new Set(value.add.map(h => h.name))
    return [...new Set([...visible, ...value.off])].filter(h => !added.has(h))
  },
  uploadAsset: (p_mime, p_base64) => call('upload_app_asset', { p_mime, p_base64 }),
  startMaintenance: (p_delay_minutes, p_minutes, p_reason) => call('start_maintenance', { p_delay_minutes, p_minutes, p_reason }),
  stopMaintenance: () => call('stop_maintenance'),
  reports: () => call('list_platform_reports'),
  targets: (p_kind, p_query, p_limit, p_offset) => call('list_platform_targets', { p_kind, p_query, p_limit, p_offset }),
  moderate: (p_kind, p_id, p_op, p_reason) => call('moderate_content', { p_kind, p_id, p_op, p_reason }),
  lockCommunity: (p_id, p_locked, p_reason) => call('set_community_lock', { p_id, p_locked, p_reason }),
  closeRoom: (p_id, p_reason) => call('close_room_as_platform', { p_id, p_reason }),
  cancelTournament: (p_id, p_confirm_name, p_reason) => call('cancel_tournament_as_platform', { p_id, p_confirm_name, p_reason }),
  reassign: (p_kind, p_id, p_expected, p_user, p_reason) => call('reassign_lead', { p_kind, p_id, p_expected, p_user, p_reason }),
  announcements: () => call('list_announcements'),
  saveAnnouncement: (p_id, p_expected_version, p_value) => call('save_announcement', { p_id, p_expected_version, p_value }),
  stopAnnouncement: p_id => call('stop_announcement', { p_id }),
  audit: (p_query, p_area, p_limit, p_offset) => call('list_admin_audit', { p_query, p_area, p_limit, p_offset }),
}

/** The mock is loaded only in mode `mock`; there is no fallback from one source to the other. */
export const platformAdmin: PlatformAdmin = DATA_SOURCE === 'supabase' ? remote : new Proxy({} as PlatformAdmin, {
  get: (_, method: string) => async (...args: unknown[]) => {
    if (DATA_SOURCE !== 'mock') throw new PlatformError('not_ready')
    const { adminDemo } = await import('../mocks/platformAdmin')
    return (adminDemo as unknown as Record<string, (...a: unknown[]) => unknown>)[method](...args)
  },
})
