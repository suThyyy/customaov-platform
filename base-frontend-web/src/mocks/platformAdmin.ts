// Mock of the Super Admin RPCs (customAOV migrations _24 to _26). Same rules and error codes, stored in this browser.
import { authAdapter } from '../api/adapters'
import { communityDemoStore, communityPersona } from '../api/community'
import type { CommunityAction } from '../api/communityTypes'
import type { Account, AccountDetail, AccountRole, AdminConfig, AuditArea, AuditEntry, Page, PlatformAdmin, Report, Revision, RoleInvite, Target } from '../api/platformAdmin'
import { PlatformError } from '../api/platformAdmin'
import type { Announcement, AnnouncementInput, Inbox, Maintenance, Notice, Restriction, RestrictionKind } from '../api/platformPublic'
import { defaultAvatar, sampleUploads } from '../brand/defaults'
import { roomDemoStore } from '../api/roomModes'
import { competitionDemo } from '../competition/mock'
import { normalizeVi } from '../lib/text'
import { checkConfig, CONFIG_NAME, DEFAULTS, diffConfig, type Change, type ConfigKey, type ConfigValues } from '../platform/config'
import { HEROES } from '../platform/heroes'
import { MOCK_SELF, type CommunityDemo } from './communityFlow'

const KEY = 'customaov.platform-admin.v1', ASSET = 'customaov.platform-asset.'
const MINUTE = 60_000, DAY = 86_400_000
/** Stands in for a picture that Phúc T uploaded. */
const SAMPLE_AVATAR = { id: 'a-phuc', code: 'upload:00000000-0000-4000-8000-0000000000f1/00000000-0000-4000-8000-0000000000f2.jpg' }
sampleUploads.set(SAMPLE_AVATAR.code, defaultAvatar(SAMPLE_AVATAR.code))
type StoredRestriction = Restriction & { user_id: string; lifted_at: string | null }
type StoredAnnouncement = Omit<Announcement, 'state' | 'community_name'> & { stopped: boolean }
interface Demo {
  seq: number
  extra: { id: string; name: string; handle: string }[]
  roles: Record<string, AccountRole>
  restrictions: StoredRestriction[]
  avatarRemoved?: boolean
  invites: (RoleInvite & { token: string; reason: string; created_by: string; closed: boolean })[]
  config: { [K in ConfigKey]: { value: ConfigValues[K]; version: number; revisions: Revision<K>[] } }
  maintenance: Maintenance | null
  reports: { kind: 'comment' | 'community'; id: string; user_id: string; reason: string; created_at: string; dismissed: boolean }[]
  locks: Record<string, string>
  hidden: string[]
  announcements: StoredAnnouncement[]
  reads: Record<string, string[]>
  notices: (Notice & { user_id: string })[]
  audit: AuditEntry[]
}

const fail = (code: string, detail?: string): never => { throw new PlatformError(code, detail) }
const iso = (offset = 0) => new Date(Date.now() + offset).toISOString()
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

function seed(): Demo {
  const first = <K extends ConfigKey>(key: K) => ({
    value: clone(DEFAULTS[key]), version: 1,
    revisions: [{ version: 1, value: clone(DEFAULTS[key]), note: 'Giá trị mặc định trong code', actor_name: 'Hệ thống', created_at: iso(-11 * DAY) }],
  })
  const log = (id: number, ago: number, actor_name: string, area: AuditArea, summary: string, before: string | null, after: string | null, reason: string): AuditEntry =>
    ({ id: `a${id}`, at: iso(-ago), actor_name, area, summary, before, after, changes: [], reason })
  return {
    seq: 100,
    extra: [{ id: 'a-huyhoang', name: 'Huy Hoàng', handle: 'huyhoang' }, { id: 'a-thao', name: 'Thảo', handle: 'thaosp' }],
    roles: { 'a-huyhoang': 'super_admin', 'a-linh': 'admin', 'a-nam': 'admin', 'a-khoa': 'admin', 'a-vy': 'admin', 'a-minh2': 'admin' },
    restrictions: [{ user_id: 'a-long', kind: 'lock', days: 7, until: iso(3 * DAY), reason: 'Dùng lời lẽ xúc phạm trong ba bài viết', since: iso(-4 * DAY), lifted_at: null }],
    invites: [],
    config: { settings: first('settings'), catalog: first('catalog'), ui: first('ui'), gamedata: first('gamedata') },
    maintenance: null,
    reports: ['a-linh', 'a-bo', 'a-phuc'].map((user_id, i) => ({ kind: 'community' as const, id: 'dragon', user_id, reason: i ? 'Thu tiền thành viên' : 'Quảng cáo hoặc lừa đảo', created_at: iso(-(i + 2) * 60 * MINUTE), dismissed: false })),
    locks: {}, hidden: [],
    announcements: [
      { id: 'an-1', title: 'Giao diện Thiên Quang đã lên sóng', body: 'Xem tranh mới ở mỗi trang và góp ý cho chúng mình nhé.', level: 1, display: 'bar', audience: 'all', community_id: null, starts_at: iso(-DAY), ends_at: iso(2 * DAY), link: null, dismissible: true, version: 1, stopped: false },
      { id: 'an-2', title: 'Bảo trì ngắn lúc 02:00', body: 'Web tạm dừng khoảng 20 phút để cập nhật.', level: 2, display: 'bar', audience: 'all', community_id: null, starts_at: iso(DAY), ends_at: iso(DAY + 9 * 60 * MINUTE), link: null, dismissible: false, version: 1, stopped: false },
    ],
    reads: {},
    notices: [{ id: 1, user_id: MOCK_SELF, kind: 'community', title: 'Bạn đã được nhận vào Arena After Hours', body: '', link: '/communities/arena', created_at: iso(-2 * DAY), read: false }],
    audit: [
      log(4, DAY, 'suthy', 'ann', 'Đăng thông báo “Giao diện Thiên Quang đã lên sóng”', null, null, 'Báo giao diện mới'),
      log(3, 4 * DAY, 'Huy Hoàng', 'acc', 'Khóa tài khoản Long2k', 'Hoạt động', 'Khóa 7 ngày', 'Dùng lời lẽ xúc phạm trong ba bài viết'),
      log(2, 7 * DAY, 'suthy', 'acc', 'Cấp quyền Admin cho Khoa Lê', 'User', 'Admin', 'Tổ chức giải giao hữu'),
      log(1, 10 * DAY, 'suthy', 'acc', 'Cấp quyền Admin cho Linh Arena', 'User', 'Admin', 'Phụ trách Arena After Hours'),
    ],
  }
}
function load(): Demo {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Demo | null
    if (data?.config?.settings && Array.isArray(data.audit)) return data
  } catch { /* A corrupt demo store starts over from the seed. */ }
  const data = seed()
  save(data, false)
  return data
}
function save(d: Demo, announce = true) {
  localStorage.setItem(KEY, JSON.stringify(d))
  if (announce) window.dispatchEvent(new Event('customaov:platform'))
}

/* -------------------------------- People -------------------------------- */

const myRole = (): AccountRole => {
  try { const r = sessionStorage.getItem('customaov.mockRole'); return r === 'admin' || r === 'super_admin' ? r : 'user' } catch { return 'user' }
}
const roleOf = (d: Demo, id: string): AccountRole => (id === MOCK_SELF ? myRole() : d.roles[id] ?? 'user')
const people = (d: Demo, c: CommunityDemo) => [...c.accounts.map(a => ({ id: a.id, name: a.name, handle: a.handle })), ...d.extra.filter(x => !c.accounts.some(a => a.id === x.id))]
const nameOf = (d: Demo, id: string) => people(d, communityDemoStore.load()).find(p => p.id === id)?.name ?? id
const restrictionOf = (d: Demo, id: string) => d.restrictions.find(r => r.user_id === id && !r.lifted_at && (!r.until || Date.parse(r.until) > Date.now()))
const avatarOf = (d: Demo, id: string) => (id === SAMPLE_AVATAR.id && !d.avatarRemoved ? SAMPLE_AVATAR.code : null)
const publicRestriction = (r?: StoredRestriction): Restriction | null => (r ? { kind: r.kind, days: r.days, until: r.until, reason: r.reason, since: r.since } : null)
const restrictionLabel = (r: Pick<Restriction, 'kind' | 'days'>) => (r.kind === 'mute' ? 'Cấm đăng' : r.days ? `Khóa ${r.days} ngày` : 'Khóa vĩnh viễn')
const maintenanceOn = (d: Demo) => Boolean(d.maintenance && Date.parse(d.maintenance.starts_at) <= Date.now())

function begin(): Demo { if (myRole() !== 'super_admin') fail('not_super_admin'); return load() }
const reason = (v: string) => { const t = v.trim(); if (t.length < 3 || t.length > 200) fail('reason_required'); return t }
function log(d: Demo, area: AuditArea, summary: string, before: string | null = null, after: string | null = null, why: string | null = null, changes: Change[] = []) {
  d.audit.unshift({ id: `a${++d.seq}`, at: iso(), actor_name: nameOf(d, MOCK_SELF), area, summary, before, after, changes, reason: why })
}
function notify(d: Demo, user_id: string, kind: string, title: string, body = '', link: string | null = null) {
  d.notices.unshift({ id: ++d.seq, user_id, kind, title, body, link, created_at: iso(), read: false })
}
function target(d: Demo, id: string): AccountRole {
  if (id === MOCK_SELF) fail('cannot_target_self')
  if (!people(d, communityDemoStore.load()).some(p => p.id === id)) fail('not_found')
  const role = roleOf(d, id)
  if (role === 'super_admin') fail('cannot_target_super_admin')
  return role
}
function paged<T>(all: T[], limit: number, offset: number): Page<T> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50 || !Number.isInteger(offset) || offset < 0) fail('invalid_input')
  return { total: all.length, items: clone(all.slice(offset, offset + limit)) }
}
const matches = (query: string, ...fields: (string | null)[]) => normalizeVi(fields.filter(Boolean).join('\n')).includes(normalizeVi(query.trim()))

/* ------------------------------ Moderation ------------------------------ */

const openCommunity = (c: CommunityDemo, id: string) => c.communities.find(x => x.id === id && !x.deleted)
function reportRows(d: Demo, c: CommunityDemo): Report[] {
  const row = (kind: Report['kind'], id: string, author_id: string, text: string, community_id: string, rows: { reason: string; at: string }[]): Report => ({
    kind, id, author_id, author_name: nameOf(d, author_id), author_role: roleOf(d, author_id), author_restricted: Boolean(restrictionOf(d, author_id)), text,
    community_id, community_name: openCommunity(c, community_id)!.name, count: rows.length, reasons: [...new Set(rows.map(r => r.reason))], last_at: rows.map(r => r.at).sort().pop()!,
  })
  const open = d.reports.filter(r => !r.dismissed).map(r => ({ ...r, at: r.created_at })), of = (kind: string, id: string) => open.filter(r => r.kind === kind && r.id === id)
  const posts = c.posts.filter(p => p.status === 'published' && openCommunity(c, p.community_id))
  return [
    ...posts.filter(p => p.reports.length).map(p => row('post', p.id, p.author_id, p.body, p.community_id, p.reports.map(r => ({ reason: r.reason, at: p.created_at })))),
    ...posts.flatMap(p => p.comments.filter(m => of('comment', m.id).length).map(m => row('comment', m.id, m.author_id, m.body, p.community_id, of('comment', m.id)))),
    ...c.communities.filter(x => !x.deleted && !d.locks[x.id] && of('community', x.id).length).map(x => row('community', x.id, x.owner_id, x.description, x.id, of('community', x.id))),
  ].sort((a, b) => b.count - a.count || b.last_at.localeCompare(a.last_at))
}
const cancelledOrDone = (state: string) => state === 'COMPLETED' || state === 'CANCELLED'
function targetRows(d: Demo, kind: string): Target[] {
  const c = communityDemoStore.load()
  const lead = (id: string) => ({ lead_id: id, lead_name: nameOf(d, id), lead_locked: restrictionOf(d, id)?.kind === 'lock' })
  if (kind === 'community') return c.communities.filter(x => !x.deleted).map(x => ({ id: x.id, name: x.name, state: d.locks[x.id] ? 'LOCKED' : 'ACTIVE', count: x.members.length, context: null, ...lead(x.owner_id) }))
    .sort((a, b) => a.state.localeCompare(b.state))
  if (kind === 'room') return Object.values(roomDemoStore.loadWithSamples().rooms).filter(s => s.room.status === 'open').map(s => ({
    id: s.room.id, name: s.room.room_name, state: s.room.phase_v2, count: s.queue.filter(q => q.status === 'waiting' || q.status === 'selected').length,
    context: c.communities.find(x => c.events.some(e => e.id === s.room.community_event_id && e.community_id === x.id))?.name ?? null, ...lead(s.room.host_user_id),
    lead_name: s.members.find(m => m.user_id === s.room.host_user_id)?.display_name ?? nameOf(d, s.room.host_user_id),
  }))
  if (kind === 'tournament') return competitionDemo.list().filter(t => t.state !== 'COMPLETED').map(t => ({
    id: t.id, name: t.name, state: t.state, count: t.registrations.filter(r => r.status === 'approved').length, context: openCommunity(c, t.community_id)?.name ?? null, ...lead(t.btc_id),
  })).sort((a, b) => Number(a.state === 'CANCELLED') - Number(b.state === 'CANCELLED'))
  return fail('invalid_input')
}

/* ----------------------------- Announcements ---------------------------- */

function announcementView(a: StoredAnnouncement): Announcement {
  const { stopped, ...rest } = a, now = Date.now()
  return { ...rest, community_name: a.community_id ? openCommunity(communityDemoStore.load(), a.community_id)?.name ?? null : null,
    state: stopped || a.ends_at && Date.parse(a.ends_at) <= now ? 'ended' : Date.parse(a.starts_at) > now ? 'scheduled' : 'live' }
}
function checkAnnouncement(v: AnnouncementInput): AnnouncementInput {
  const title = v.title.trim(), body = v.body.trim(), link = v.link?.trim() || null
  if (link && !/^(\/([^/\\\s]\S*)?|https:\/\/[^\s/]+\.\S+)$/.test(link)) fail('invalid_link')
  if (!title || title.length > 80 || !body || body.length > 300 || (link?.length ?? 0) > 300 || Number.isNaN(Date.parse(v.starts_at))
    || v.display === 'modal' && v.level !== 3 || (v.audience === 'community') !== Boolean(v.community_id)) fail('invalid_input')
  if (v.ends_at && Date.parse(v.ends_at) <= Math.max(Date.parse(v.starts_at), Date.now())) fail('invalid_period')
  return { ...v, title, body, link }
}

/* ----------------------------- Configuration ---------------------------- */

const BASE_HEROES = HEROES.map(h => h.name)
function commit<K extends ConfigKey>(d: Demo, key: K, expected: number, value: ConfigValues[K], why: string, rollback?: number): number {
  const slot = d.config[key]
  if (slot.version !== expected) fail('config_changed')
  const problems = checkConfig(key, value, BASE_HEROES)
  if (problems.length) fail('invalid_config', problems[0])
  const changes = diffConfig(slot.value, value)
  if (!changes.length) fail('no_change')
  const version = slot.version + 1
  slot.value = clone(value); slot.version = version
  slot.revisions.unshift({ version, value: clone(value), note: why, actor_name: nameOf(d, MOCK_SELF), created_at: iso() })
  log(d, key === 'settings' ? 'set' : key === 'ui' ? 'ui' : 'cat', rollback ? `Quay lại phiên bản ${rollback} của ${CONFIG_NAME[key]}` : `Áp dụng ${changes.length} thay đổi ${CONFIG_NAME[key]}`,
    `Phiên bản ${version - 1}`, `Phiên bản ${version}`, why, key === 'gamedata' ? [] : changes)
  save(d)
  return version
}

const demo = {
  async overview() {
    const d = begin(), c = communityDemoStore.load(), cups = targetRows(d, 'tournament').filter(t => t.state !== 'CANCELLED'), groups = targetRows(d, 'community').filter(x => x.state === 'ACTIVE')
    const orphan = (kind: 'community' | 'tournament') => (x: Target) => ({ kind, id: x.id, name: x.name, lead_name: x.lead_name })
    return {
      counts: { accounts: people(d, c).length, admins: people(d, c).filter(p => roleOf(d, p.id) === 'admin').length, communities: groups.length, rooms: targetRows(d, 'room').length, tournaments: cups.filter(t => t.state !== 'DRAFT').length },
      reports: reportRows(d, c).length,
      orphans: [...groups.filter(x => x.lead_locked).map(orphan('community')), ...cups.filter(x => x.lead_locked).map(orphan('tournament'))],
      announcements: d.announcements.map(announcementView).filter(a => a.state === 'live').map(a => a.title),
      maintenance: d.maintenance,
      versions: { settings: d.config.settings.version, catalog: d.config.catalog.version, ui: d.config.ui.version, gamedata: d.config.gamedata.version },
    }
  },
  async accounts(query, filter, limit, offset) {
    const d = begin(), rows = people(d, communityDemoStore.load()).map<Account>(p => ({
      user_id: p.id, display_name: p.name, handle: p.handle, avatar_url: avatarOf(d, p.id), role: roleOf(d, p.id), joined_at: iso(-30 * DAY), restriction: publicRestriction(restrictionOf(d, p.id)) }))
    return paged(rows.filter(a => (filter === 'all' || filter === a.role || filter === 'restricted' && a.restriction) && matches(query, a.display_name, a.handle))
      .sort((a, b) => a.display_name.localeCompare(b.display_name, 'vi')), limit, offset)
  },
  async account(id): Promise<AccountDetail> {
    const d = begin(), c = communityDemoStore.load(), p = people(d, c).find(x => x.id === id) ?? fail('not_found')
    const named = (x: { id: string; name: string }) => ({ id: x.id, name: x.name }), groups = c.communities.filter(x => !x.deleted)
    return {
      user_id: p.id, display_name: p.name, handle: p.handle, avatar_url: avatarOf(d, id), role: roleOf(d, id), joined_at: iso(-30 * DAY), restriction: publicRestriction(restrictionOf(d, id)), is_me: id === MOCK_SELF,
      open_rooms: targetRows(d, 'room').filter(r => r.lead_id === id).map(named), leads: groups.filter(x => x.owner_id === id).map(named),
      deputies: groups.filter(x => x.members.some(m => m.user_id === id && m.role === 'admin')).map(named),
      tournaments: competitionDemo.list().filter(t => t.btc_id === id && !cancelledOrDone(t.state)).map(named),
    }
  },
  async setRole(id, expected, role, why) {
    const d = begin(), note = reason(why), previous = target(d, id)
    if (previous !== expected || previous === role) fail('role_changed')
    if (role === 'admin' && restrictionOf(d, id)) fail('target_restricted')
    d.roles[id] = role
    log(d, 'acc', `${role === 'admin' ? 'Cấp quyền Admin cho' : 'Thu quyền Admin của'} ${nameOf(d, id)}`, previous === 'admin' ? 'Admin' : 'User', role === 'admin' ? 'Admin' : 'User', note)
    if (role === 'admin') notify(d, id, 'role', 'Bạn đã có quyền Admin', 'Bạn tạo được phòng, cộng đồng và giải đấu.', '/rooms/new')
    else notify(d, id, 'role', 'Quyền Admin của bạn đã được thu lại', `Lý do: ${note}`)
    save(d)
  },
  async restrict(id, kind: RestrictionKind, days, why) {
    const d = begin(), note = reason(why)
    if (kind === 'mute' && days !== null || days !== null && ![1, 7, 30].includes(days)) fail('invalid_input')
    target(d, id)
    if (restrictionOf(d, id)) fail('already_restricted')
    const until = days ? iso(days * DAY) : null, row: StoredRestriction = { user_id: id, kind, days, until, reason: note, since: iso(), lifted_at: null }
    d.restrictions = [...d.restrictions.filter(r => r.user_id !== id), row]
    log(d, 'acc', `Khóa tài khoản ${nameOf(d, id)}`, 'Hoạt động', restrictionLabel(row) + (until ? `, tới ${new Date(until).toLocaleDateString('vi-VN')}` : ''), note)
    notify(d, id, 'restriction', kind === 'mute' ? 'Bạn đang bị cấm đăng' : 'Tài khoản của bạn đang bị khóa', `Lý do: ${note}`)
    save(d)
  },
  async lift(id, why) {
    const d = begin(), note = reason(why), row = restrictionOf(d, id) ?? fail('not_restricted')
    row.lifted_at = iso()
    log(d, 'acc', `Mở khóa tài khoản ${nameOf(d, id)}`, restrictionLabel(row), 'Hoạt động', note)
    notify(d, id, 'restriction', 'Tài khoản của bạn đã được mở lại')
    save(d)
  },
  async removeAvatar(id, code, why) {
    const d = begin(), note = reason(why)
    target(d, id)
    if (!code.startsWith('upload:')) fail('invalid_input')
    if (avatarOf(d, id) !== code) fail('avatar_changed')
    d.avatarRemoved = true
    log(d, 'acc', `Gỡ ảnh đại diện của ${nameOf(d, id)}`, 'Ảnh tự tải', 'Ảnh mặc định', note)
    notify(d, id, 'restriction', 'Ảnh đại diện của bạn đã bị gỡ', `Lý do: ${note}`)
    save(d)
  },
  async invites() { return begin().invites.filter(i => !i.closed && Date.parse(i.expires_at) > Date.now()).map(({ id, email, expires_at, created_at }) => ({ id, email, expires_at, created_at })) },
  async createInvite(address, why) {
    const d = begin(), note = reason(why), email = address.trim().toLowerCase()
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('invalid_email')
    if (d.invites.some(i => i.email === email && !i.closed && Date.parse(i.expires_at) > Date.now())) fail('invite_exists')
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
    const row = { id: crypto.randomUUID(), email, token, reason: note, created_by: MOCK_SELF, expires_at: iso(7 * DAY), created_at: iso(), closed: false }
    d.invites.unshift(row)
    log(d, 'acc', `Tạo link cấp quyền Admin cho ${email}`, null, null, note)
    save(d)
    return { id: row.id, token, expires_at: row.expires_at }
  },
  async revokeInvite(id) {
    const d = begin(), row = d.invites.find(i => i.id === id && !i.closed) ?? fail('not_found')
    row.closed = true
    log(d, 'acc', `Thu hồi link cấp quyền của ${row.email}`, 'Đang chờ nhận', 'Đã thu hồi')
    save(d)
  },
  async acceptInvite(token) {
    const d = load(), row = d.invites.find(i => i.token === token && !i.closed) ?? fail('invite_invalid')
    if (Date.parse(row.expires_at) <= Date.now()) fail('invite_expired')
    if (myRole() !== 'user') fail('already_admin')
    if (restrictionOf(d, MOCK_SELF)) fail('account_restricted')
    row.closed = true
    sessionStorage.setItem('customaov.mockRole', 'admin')
    log(d, 'acc', `${nameOf(d, MOCK_SELF)} nhận quyền Admin qua link`, 'User', 'Admin', row.reason)
    save(d)
  },
  async config<K extends ConfigKey>(key: K): Promise<AdminConfig<K>> { const slot = begin().config[key]; return { key, value: slot.value, version: slot.version, revisions: slot.revisions.slice(0, 20) } },
  async applyConfig(key, expected, value, why) { const d = begin(); return commit(d, key, expected, value, reason(why)) },
  async rollbackConfig(key, expected, to, why) {
    const d = begin(), note = reason(why), revision = d.config[key].revisions.find(r => r.version === to) ?? fail('not_found')
    return commit(d, key, expected, revision.value, note, to)
  },
  async baseHeroes() { begin(); return BASE_HEROES },
  async uploadAsset(mime, base64) {
    begin()
    const head = atob(base64.slice(0, 24))
    if (!(mime === 'image/png' && head.startsWith('\x89PNG') || mime === 'image/webp' && head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') || base64.length > 1_400_000) fail('invalid_image')
    const id = crypto.randomUUID()
    try { localStorage.setItem(ASSET + id, `data:${mime};base64,${base64}`) } catch { fail('invalid_image') }
    return id
  },
  async startMaintenance(delay, minutes, why) {
    const d = begin(), note = reason(why)
    if (d.maintenance) fail('state_changed')
    d.maintenance = { starts_at: iso(delay * MINUTE), minutes }
    log(d, 'set', 'Bật bảo trì', 'Hoạt động bình thường', delay ? `Bảo trì sau ${delay} phút` : 'Đang bảo trì', note)
    save(d)
  },
  async stopMaintenance() {
    const d = begin()
    if (!d.maintenance) fail('state_changed')
    d.maintenance = null
    log(d, 'set', 'Tắt bảo trì', 'Bảo trì', 'Hoạt động bình thường')
    save(d)
  },
  async reports() { return reportRows(begin(), communityDemoStore.load()) },
  async targets(kind, query, limit, offset) { return paged(targetRows(begin(), kind).filter(t => matches(query, t.name)), limit, offset) },
  async moderate(kind, id, op, why) {
    const d = begin(), c = communityDemoStore.load(), note = reason(why), row = reportRows(d, c).find(r => r.kind === kind && r.id === id)
    if (op === 'hide' && kind === 'community') fail('invalid_input')
    if (!row) return fail('state_changed')
    const label = { post: 'bài viết', comment: 'bình luận', community: 'cộng đồng' }[kind], group = openCommunity(c, row.community_id)!
    for (const p of c.posts) {
      if (kind === 'post' && p.id === id) { p.reports = []; if (op === 'hide') { p.status = 'hidden'; p.pinned = false; d.hidden.push(id) } }
      if (kind === 'comment' && op === 'hide') p.comments = p.comments.filter(m => m.id !== id)
    }
    d.reports.forEach(r => { if (r.kind === kind && r.id === id) r.dismissed = true })
    if (op === 'hide') {
      notify(d, row.author_id, 'moderation', `${kind === 'post' ? 'Bài viết' : 'Bình luận'} của bạn đã bị ẩn`, `Lý do: ${note}`, `/communities/${group.id}`)
      if (group.owner_id !== row.author_id) notify(d, group.owner_id, 'moderation', `Một ${label} trong ${group.name} đã bị ẩn`, `Lý do: ${note}`, `/communities/${group.id}`)
    }
    group.version++
    log(d, 'mod', op === 'hide' ? `Ẩn ${label} của ${row.author_name} ở ${group.name}` : kind === 'community' ? `Bỏ qua báo cáo cộng đồng ${group.name}` : `Bỏ qua báo cáo ${label} ở ${group.name}`,
      op === 'hide' ? row.text.slice(0, 200) : null, op === 'hide' ? 'Đã ẩn' : null, note)
    communityDemoStore.save(c); save(d)
  },
  async lockCommunity(id, locked, why) {
    const d = begin(), c = communityDemoStore.load(), note = reason(why), group = openCommunity(c, id) ?? fail('not_found')
    if (Boolean(d.locks[id]) === locked) fail('state_changed')
    if (locked) { d.locks[id] = note; d.reports.forEach(r => { if (r.kind === 'community' && r.id === id) r.dismissed = true }) } else delete d.locks[id]
    group.members.filter(m => m.role !== 'member').forEach(m => notify(d, m.user_id, 'moderation', `${group.name} ${locked ? 'đã bị khóa' : 'đã được mở lại'}`, `Lý do: ${note}`, `/communities/${id}`))
    group.version++
    log(d, 'mod', `${locked ? 'Khóa' : 'Mở lại'} cộng đồng ${group.name}`, locked ? 'Hoạt động' : 'Đã khóa', locked ? 'Đã khóa' : 'Hoạt động', note)
    save(d); communityDemoStore.save(c)
  },
  async closeRoom(id, why) {
    const d = begin(), note = reason(why), rooms = roomDemoStore.loadWithSamples(), s = rooms.rooms[id] ?? fail('not_found')
    if (s.room.status !== 'open') fail('state_changed')
    const playing = s.room.phase_v2 === 'IN_GAME'
    s.members.filter(m => m.status === 'active' && m.user_id).forEach(m => notify(d, m.user_id!, 'moderation', `Phòng ${s.room.room_name} đã bị đóng`, `Lý do: ${note}`))
    s.games.forEach(g => { if (!g.ended_at) { g.ended_at = iso(); g.cancelled_at = iso() } })
    if (s.series && !s.series.complete) { s.series.complete = true; s.series.aborted = true }
    s.preparation = null; s.currentPlayers = []
    s.queue.forEach(q => { if (q.status === 'waiting' || q.status === 'selected') q.status = 'removed' })
    s.room.status = 'closed'; s.room.phase_v2 = 'CLOSED'; s.room.version++; s.version = s.room.version
    log(d, 'mod', `Đóng phòng ${s.room.room_name}`, playing ? 'Đang đấu' : 'Đang mở', 'Đã đóng', note)
    roomDemoStore.save(rooms); save(d)
  },
  async cancelTournament(id, confirmName, why) {
    const d = begin(), note = reason(why), t = competitionDemo.list().find(x => x.id === id) ?? fail('not_found')
    if (cancelledOrDone(t.state)) fail('state_changed')
    if (confirmName.trim() !== t.name.trim()) fail('confirm_mismatch')
    competitionDemo.cancel(id)
    new Set([t.btc_id, ...t.registrations.filter(r => r.status !== 'rejected').flatMap(r => r.captain_id ?? [])]).forEach(u => notify(d, u, 'moderation', `Giải ${t.name} đã bị hủy`, `Lý do: ${note}`))
    log(d, 'mod', `Hủy giải ${t.name}`, 'Đang chạy', 'Đã hủy', note)
    save(d)
  },
  async reassign(kind, id, expected, user, why) {
    const d = begin(), note = reason(why), c = communityDemoStore.load()
    if (roleOf(d, user) === 'user' || restrictionOf(d, user)) fail('lead_not_eligible')
    let name: string
    if (kind === 'community') {
      const group = openCommunity(c, id) ?? fail('not_found')
      if (group.owner_id !== expected || group.owner_id === user) fail('state_changed')
      if (c.communities.some(x => !x.deleted && x.owner_id === user)) fail('already_owner')
      group.members.forEach(m => { if (m.role === 'owner') m.role = 'member' })
      const member = group.members.find(m => m.user_id === user)
      if (member) member.role = 'owner'; else group.members.push({ user_id: user, role: 'owner', tier: null, joined_at: iso() })
      if (!c.accounts.some(a => a.id === user)) { const p = people(d, c).find(x => x.id === user)!; c.accounts.push({ ...p, rank: null, lane: null }) }
      group.requests = group.requests.filter(r => r.user_id !== user); group.invites = group.invites.filter(i => i.user_id !== user)
      group.owner_id = user; group.version++; name = group.name
      communityDemoStore.save(c)
    } else {
      const t = competitionDemo.list().find(x => x.id === id) ?? fail('not_found')
      if (t.btc_id !== expected || t.btc_id === user || cancelledOrDone(t.state)) fail('state_changed')
      competitionDemo.reassign(id, user); name = t.name
    }
    notify(d, user, 'lead', `Bạn phụ trách ${name}`, `Super Admin đã giao cho bạn. Lý do: ${note}`, `/${kind === 'community' ? 'communities' : 'tournaments'}/${id}`)
    notify(d, expected, 'lead', `Bạn không còn phụ trách ${name}`, `Lý do: ${note}`)
    log(d, 'mod', `Đổi người phụ trách ${name}`, nameOf(d, expected), nameOf(d, user), note)
    save(d)
  },
  async announcements() { return begin().announcements.map(announcementView).sort((a, b) => b.starts_at.localeCompare(a.starts_at)) },
  async saveAnnouncement(id, expected, input) {
    const d = begin(), value = checkAnnouncement(input), old = d.announcements.find(a => a.id === id)
    if (value.community_id && !openCommunity(communityDemoStore.load(), value.community_id)) fail('not_found')
    const before = old?.title ?? null
    if (!old) { if (expected !== 0) fail('not_found'); d.announcements.push({ ...value, id, version: 1, stopped: false }) } else {
      if (old.version !== expected) fail('state_changed')
      if (announcementView(old).state === 'ended') fail('announcement_ended')
      Object.assign(old, value, { version: old.version + 1 })
    }
    log(d, 'ann', `${old ? 'Sửa' : Date.parse(value.starts_at) > Date.now() ? 'Hẹn giờ' : 'Đăng'} thông báo “${value.title}”`, before, old ? value.title : null)
    save(d)
  },
  async stopAnnouncement(id) {
    const d = begin(), a = d.announcements.find(x => x.id === id) ?? fail('not_found'), { state } = announcementView(a)
    if (state === 'ended') fail('announcement_ended')
    a.stopped = true; a.version++
    log(d, 'ann', `Dừng thông báo “${a.title}”`, state === 'live' ? 'Đang hiện' : 'Đã hẹn giờ', 'Đã kết thúc')
    save(d)
  },
  async audit(query, area, limit, offset) { return paged(begin().audit.filter(x => (area === 'all' || x.area === area) && matches(query, x.summary, x.actor_name, x.reason)), limit, offset) },
} satisfies PlatformAdmin
export const adminDemo: PlatformAdmin = demo

/* ---------------------------- Visitor-facing ---------------------------- */

const me = () => (authAdapter.initial().loggedIn ? communityPersona() : null)
export function publicConfigDemo() {
  const { settings, catalog, ui } = load().config
  return { settings: { value: settings.value }, catalog: { value: catalog.value }, ui: { value: ui.value } }
}
export function assetDemo(id: string): string | null { return localStorage.getItem(ASSET + id) }
export const communityLockDemo = (id: string): string | null => load().locks[id] ?? null
export function inboxDemo(): Inbox {
  const d = load(), id = me(), role = id ? roleOf(d, id) : null, c = communityDemoStore.load()
  const announcements = d.announcements.map(announcementView).filter(a => !d.announcements.find(x => x.id === a.id)!.stopped && a.state !== 'scheduled'
    && (a.audience === 'all' || id && (a.audience === 'signed_in' || a.audience === 'admins' && role !== 'user'
      || a.audience === 'community' && openCommunity(c, a.community_id ?? '')?.members.some(m => m.user_id === id))))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, 30).map(a => ({ ...a, read: Boolean(id && d.reads[id]?.includes(a.id)) }))
  return { now: iso(), maintenance: d.maintenance, restriction: id ? publicRestriction(restrictionOf(d, id)) : null, announcements,
    notifications: d.notices.filter(n => n.user_id === id).slice(0, 30).map(({ id, kind, title, body, link, created_at, read }) => ({ id, kind, title, body, link, created_at, read })) }
}
export function markInboxDemo(announcements: string[], notifications: number[]) {
  const d = load(), id = me()
  if (!id) fail('not_authenticated')
  d.reads[id!] = [...new Set([...(d.reads[id!] ?? []), ...announcements])]
  d.notices.forEach(n => { if (n.user_id === id && notifications.includes(n.id)) n.read = true })
  save(d, false)
}
export function reportContentDemo(kind: 'comment' | 'community', id: string, why: string) {
  const d = load(), user = me(), c = communityDemoStore.load(), text = why.trim()
  if (!user) return fail('not_authenticated')
  if (!text || text.length > 200) fail('invalid_input')
  if (kind === 'comment') {
    const p = c.posts.find(x => x.status === 'published' && x.comments.some(m => m.id === id)) ?? fail('not_found'), group = openCommunity(c, p.community_id) ?? fail('not_found')
    if (!group.members.some(m => m.user_id === user)) fail('not_member')
    if (p.comments.find(m => m.id === id)!.author_id === user) fail('cannot_report_self')
  } else if ((openCommunity(c, id) ?? fail('not_found')).owner_id === user) fail('cannot_report_self')
  d.reports = [...d.reports.filter(r => !(r.kind === kind && r.id === id && r.user_id === user)), { kind, id, user_id: user, reason: text, created_at: iso(), dismissed: false }]
  save(d)
}

/* ------------- Guards the other mock stores call before a write ------------- */

/** `result` marks recording the result of a Game that is already running, still allowed during maintenance. */
export function assertCanWrite(user: string | undefined, result = false) {
  if (!user) return
  const d = load()
  if (restrictionOf(d, user)?.kind === 'lock') fail('account_locked')
  if (maintenanceOn(d) && roleOf(d, user) !== 'super_admin' && !result) fail('maintenance')
}
export function assertCommunityAction(user: string | undefined, communityId: string, action: CommunityAction) {
  assertCanWrite(user)
  const d = load(), { type } = action
  if (user && restrictionOf(d, user)?.kind === 'mute' && (type === 'create_post' || type === 'comment')) fail('account_muted')
  if (type === 'create_post' && action.body.trim().length > d.config.settings.value.post) fail('post_too_long')
  if (type === 'moderate_post' && action.op === 'unhide' && d.hidden.includes(action.post_id) && roleOf(d, user ?? '') !== 'super_admin') fail('platform_hidden')
  const allowed = ['leave', 'kick', 'cancel_request', 'revoke_invite', 'delete_comment', 'report_post'].includes(type)
    || type === 'moderate_post' && ['delete', 'reject', 'dismiss_reports'].includes(action.op) || type === 'decide_request' && !action.approve
    || type === 'respond_invite' && !action.accept || type === 'rsvp' && action.kind === 'none'
  if (!allowed) assertCommunityOpen(user, communityId)
}
export function assertCommunityOpen(user: string | undefined, communityId: string) {
  const d = load()
  if (d.locks[communityId] && roleOf(d, user ?? '') !== 'super_admin') fail('community_locked')
}
export function assertCanCreateCommunity(user: string | undefined) {
  assertCanWrite(user)
  if (!load().config.settings.value.comm) fail('feature_off')
}
export function assertCanCreateRoom(user: string) {
  assertCanWrite(user)
  const { room, open } = load().config.settings.value
  if (!room) fail('feature_off')
  if (Object.values(roomDemoStore.load().rooms).filter(s => s.room.host_user_id === user && s.room.status === 'open' && !s.room.community_event_id).length >= open) fail('room_limit')
}
export function assertTournamentFormat(format: string, creating: boolean) {
  const { cup, se, de, gk } = load().config.settings.value
  if (creating && !cup) fail('feature_off')
  if (!{ SE: se, DE: de, GROUP_KNOCKOUT: gk }[format]) fail('format_off')
}
export const eventRoomMinutesDemo = () => load().config.settings.value.early
export const broadcastOnDemo = () => load().config.settings.value.obs
