import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adminErrorText, platformAdmin as admin, PlatformError } from '../api/platformAdmin'
import { markInboxRead, readCommunityLock, readInbox, readPublicConfig, reportContent, type AnnouncementInput } from '../api/platformPublic'
import { commandCommunity, communityErrorText, createCommunity, openEventRoom, readCommunity } from '../api/community'
import type { CommunityAction, CommunityActor } from '../api/communityTypes'
import { commandRoomV2, createRoomV2, readRoomV2 } from '../api/roomModes'
import type { RoomV2Config } from '../api/roomModesTypes'
import { mock } from '../competition/mock'
import { DEFAULTS } from '../platform/config'
import { HEROES } from '../platform/heroes'

const WHY = 'Lý do kiểm thử'
const code = async (run: Promise<unknown>) => { try { await run } catch (e) { return e instanceof PlatformError ? e.code : (e as Error).message } return 'ok' }
const as = (role: 'user' | 'admin' | 'super_admin') => sessionStorage.setItem('customaov.mockRole', role)
const signIn = (persona = 'suthy') => { localStorage.setItem('customaov.mockLoggedIn', '1'); localStorage.setItem('customaov.community-persona', persona) }
const who = (id: string, role: CommunityActor['role'] = 'user'): CommunityActor => ({ id, name: id, role })
const settings = (change: Partial<typeof DEFAULTS.settings>) => ({ ...DEFAULTS.settings, ...change })
const roomConfig: RoomV2Config = { name: 'Phòng kiểm thử', roomMode: 'NORMAL', bestOf: null, access: 'public', playStyle: 'fun', splitTool: 'random' }
const act = async (id: string, community: string, action: CommunityAction) => commandCommunity(who(id), community, (await readCommunity(who('a-linh'), community)).version, action)
const last = async () => (await admin.audit('', 'all', 1, 0)).items[0]
const news = (change: Partial<AnnouncementInput> = {}): AnnouncementInput => ({ title: 'Tin mới', body: 'Nội dung', level: 1, display: 'bar', audience: 'all', community_id: null, starts_at: new Date().toISOString(), ends_at: null, link: null, dismissible: true, ...change })

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); signIn(); as('super_admin') })

describe('who may use it', () => {
  it('refuses every admin call from anyone else', async () => {
    const calls: (() => Promise<unknown>)[] = [
      () => admin.overview(), () => admin.accounts('', 'all', 10, 0), () => admin.account('a-linh'), () => admin.setRole('a-chi', 'user', 'admin', WHY), () => admin.restrict('a-chi', 'lock', 7, WHY), () => admin.lift('a-long', WHY), () => admin.removeAvatar('a-phuc', 'upload:x', WHY),
      () => admin.invites(), () => admin.createInvite('a@b.vn', WHY), () => admin.revokeInvite('x'), () => admin.config('settings'), () => admin.applyConfig('settings', 1, settings({ open: 6 }), WHY), () => admin.rollbackConfig('settings', 1, 1, WHY),
      () => admin.baseHeroes(), () => admin.uploadAsset('image/png', ''), () => admin.startMaintenance(0, 20, WHY), () => admin.stopMaintenance(), () => admin.reports(), () => admin.targets('room', '', 10, 0), () => admin.moderate('post', 'p-3', 'hide', WHY),
      () => admin.lockCommunity('arena', true, WHY), () => admin.closeRoom('x', WHY), () => admin.cancelTournament('x', 'x', WHY), () => admin.reassign('community', 'arena', 'a-linh', 'a-huyhoang', WHY), () => admin.announcements(),
      () => admin.saveAnnouncement('n1', 0, news()), () => admin.stopAnnouncement('an-1'), () => admin.audit('', 'all', 10, 0),
    ]
    for (const role of ['user', 'admin'] as const) { as(role); for (const call of calls) expect(await code(call())).toBe('not_super_admin') }
  })
  it('asks for a reason before any write', async () => {
    for (const why of ['', '  a ', 'x'.repeat(201)]) expect(await code(admin.setRole('a-chi', 'user', 'admin', why))).toBe('reason_required')
    expect((await admin.account('a-chi')).role).toBe('user')
  })
})

describe('accounts', () => {
  it('grants and takes the Admin role, tells the person and records both', async () => {
    await admin.setRole('a-chi', 'user', 'admin', WHY)
    expect((await admin.account('a-chi')).role).toBe('admin')
    expect(await last()).toMatchObject({ area: 'acc', summary: 'Cấp quyền Admin cho Chi Trần', before: 'User', after: 'Admin', reason: WHY })
    expect(await code(admin.setRole('a-chi', 'user', 'admin', WHY))).toBe('role_changed')
    signIn('a-chi')
    expect((await readInbox())!.notifications[0]).toMatchObject({ kind: 'role', read: false })
    await admin.setRole('a-chi', 'admin', 'user', WHY)
    expect((await admin.account('a-chi')).role).toBe('user')
  })
  it('never touches me or another Super Admin', async () => {
    expect(await code(admin.setRole('suthy', 'user', 'admin', WHY))).toBe('cannot_target_self')
    expect(await code(admin.restrict('suthy', 'lock', 7, WHY))).toBe('cannot_target_self')
    expect(await code(admin.setRole('a-huyhoang', 'admin', 'user', WHY))).toBe('cannot_target_super_admin')
    expect(await code(admin.restrict('a-huyhoang', 'mute', null, WHY))).toBe('cannot_target_super_admin')
    expect(await code(admin.restrict('nobody', 'lock', 7, WHY))).toBe('not_found')
  })
  it('locks, refuses to grant while locked, and opens again', async () => {
    await admin.restrict('a-chi', 'lock', 7, WHY)
    expect(await code(admin.restrict('a-chi', 'lock', 1, WHY))).toBe('already_restricted')
    expect(await code(admin.setRole('a-chi', 'user', 'admin', WHY))).toBe('target_restricted')
    expect(await code(createCommunity(who('a-chi'), { name: 'Hội mới', description: '', rules: '', join_mode: 'open', moderated: false }))).toBe('account_locked')
    expect(await code(createRoomV2({ id: 'a-chi', role: 'admin' }, roomConfig, 'r-1'))).toContain('đang bị khóa')
    expect((await admin.accounts('', 'restricted', 50, 0)).items.map(a => a.user_id).sort()).toEqual(['a-chi', 'a-long'])
    await admin.lift('a-chi', WHY)
    expect(await code(admin.lift('a-chi', WHY))).toBe('not_restricted')
    expect(await code(createCommunity(who('a-chi'), { name: 'Hội mới', description: '', rules: '', join_mode: 'open', moderated: false }))).toBe('ok')
  })
  it('removes only the uploaded picture on screen, tells the person and records it', async () => {
    const picture = (await admin.account('a-phuc')).avatar_url!
    expect(await code(admin.removeAvatar('a-phuc', 'avatar:tuong-murad', WHY))).toBe('invalid_input')
    expect(await code(admin.removeAvatar('a-phuc', picture + 'x', WHY))).toBe('avatar_changed')
    expect(await code(admin.removeAvatar('a-huyhoang', picture, WHY))).toBe('cannot_target_super_admin')
    await admin.removeAvatar('a-phuc', picture, WHY)
    expect((await admin.account('a-phuc')).avatar_url).toBeNull()
    expect(await last()).toMatchObject({ area: 'acc', before: 'Ảnh tự tải', after: 'Ảnh mặc định', reason: WHY })
    signIn('a-phuc')
    expect((await readInbox())!.notifications[0]).toMatchObject({ title: 'Ảnh đại diện của bạn đã bị gỡ', body: `Lý do: ${WHY}` })
  })
  it('ends a timed lock by itself', async () => {
    await admin.restrict('a-chi', 'lock', 1, WHY)
    vi.useFakeTimers({ now: Date.now() + 86_400_001, toFake: ['Date'] })
    try { expect((await admin.account('a-chi')).restriction).toBeNull() } finally { vi.useRealTimers() }
  })
  it('a muted person cannot post or comment but can still join events', async () => {
    await admin.restrict('a-kiet', 'mute', null, WHY)
    expect(await code(admin.restrict('a-bo', 'mute', 7, WHY))).toBe('invalid_input')
    expect(await code(act('a-kiet', 'arena', { type: 'create_post', body: 'Chào', announcement: false }))).toBe('account_muted')
    expect(await code(act('a-kiet', 'arena', { type: 'rsvp', event_id: 'ev-friday', kind: 'going' }))).toBe('ok')
  })
  it('searches without accents and pages the result', async () => {
    expect((await admin.accounts('duc huy', 'all', 10, 0)).items.map(a => a.user_id)).toEqual(['a-huy'])
    const all = await admin.accounts('', 'all', 50, 0), first = await admin.accounts('', 'all', 10, 0), second = await admin.accounts('', 'all', 10, 10)
    expect([...first.items, ...second.items].map(a => a.user_id)).toEqual(all.items.slice(0, 20).map(a => a.user_id))
    expect(first.total).toBe(all.total)
    expect(await code(admin.accounts('', 'all', 51, 0))).toBe('invalid_input')
  })
})

describe('invite links', () => {
  it('works once, for a User only', async () => {
    const { id, token } = await admin.createInvite(' Ten@Email.com ', WHY)
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect((await admin.invites())[0]).toEqual(expect.objectContaining({ id, email: 'ten@email.com' }))
    expect(JSON.stringify(await admin.invites())).not.toContain(token)
    expect(await code(admin.createInvite('ten@email.com', WHY))).toBe('invite_exists')
    expect(await code(admin.acceptInvite(token))).toBe('already_admin')
    as('user')
    await admin.acceptInvite(token)
    expect(sessionStorage.getItem('customaov.mockRole')).toBe('admin')
    as('user')
    expect(await code(admin.acceptInvite(token))).toBe('invite_invalid')
  })
  it('stops after being revoked or after seven days', async () => {
    const one = await admin.createInvite('a@b.vn', WHY), two = await admin.createInvite('c@d.vn', WHY)
    await admin.revokeInvite(one.id)
    expect(await code(admin.revokeInvite(one.id))).toBe('not_found')
    expect(await code(admin.createInvite('khong-phai-email', WHY))).toBe('invalid_email')
    as('user')
    expect(await code(admin.acceptInvite(one.token))).toBe('invite_invalid')
    vi.useFakeTimers({ now: Date.now() + 7 * 86_400_000 + 1, toFake: ['Date'] })
    try { expect(await code(admin.acceptInvite(two.token))).toBe('invite_expired') } finally { vi.useRealTimers() }
  })
})

describe('configuration', () => {
  it('publishes a version, refuses a stale one and rolls back as a new version', async () => {
    expect(await admin.applyConfig('settings', 1, settings({ open: 7 }), WHY)).toBe(2)
    expect(await code(admin.applyConfig('settings', 1, settings({ open: 8 }), WHY))).toBe('config_changed')
    expect(await code(admin.applyConfig('settings', 2, settings({ open: 7 }), WHY))).toBe('no_change')
    expect((await readPublicConfig())!.settings).toMatchObject({ open: 7 })
    expect(await last()).toMatchObject({ area: 'set', before: 'Phiên bản 1', after: 'Phiên bản 2', changes: [{ path: 'open', from: 5, to: 7 }] })
    expect(await admin.rollbackConfig('settings', 2, 1, WHY)).toBe(3)
    expect(await admin.config('settings')).toMatchObject({ version: 3, value: DEFAULTS.settings })
    expect(await code(admin.rollbackConfig('settings', 3, 9, WHY))).toBe('not_found')
  })
  it('refuses an invalid value and says why', async () => {
    const error = await admin.applyConfig('settings', 1, settings({ open: 99 }), WHY).catch(e => e as PlatformError)
    expect(error).toMatchObject({ code: 'invalid_config' })
    expect(adminErrorText(error)).toContain('Phòng mở cùng lúc của mỗi Admin')
    expect((await admin.config('settings')).version).toBe(1)
  })
  it('switches and limits stop new things only', async () => {
    const host = { id: 'suthy', role: 'admin' as const }
    const open = await createRoomV2(host, roomConfig, 'r-1')
    await admin.applyConfig('settings', 1, settings({ open: 1 }), WHY)
    const count = (await admin.targets('room', '', 50, 0)).items.filter(r => r.lead_id === 'suthy').length
    expect(count).toBeGreaterThan(0)
    expect(await code(createRoomV2(host, roomConfig, 'r-2'))).toBe('Bạn đã mở đủ số phòng cho phép. Hãy đóng bớt phòng cũ.')
    // A retry of the command that already created the room is not a second room.
    expect(await code(createRoomV2(host, roomConfig, 'r-1'))).toBe('ok')
    await admin.applyConfig('settings', 2, settings({ room: false, comm: false, cup: false, de: false, post: 200 }), WHY)
    expect(await code(createRoomV2({ id: 'a-khoa', role: 'admin' }, roomConfig, 'r-3'))).toBe('Tính năng này đang tạm tắt.')
    const s = await readRoomV2(open)
    expect(await code(commandRoomV2(host, open, s.room.version, 'c-1', { kind: 'visibility', visibility: 'private' }))).toBe('ok')
    expect(await code(createCommunity(who('a-chi'), { name: 'Hội mới', description: '', rules: '', join_mode: 'open', moderated: false }))).toBe('feature_off')
    expect(await code(act('a-linh', 'arena', { type: 'create_post', body: 'x'.repeat(201), announcement: false }))).toBe('post_too_long')
    expect(await code(act('a-linh', 'arena', { type: 'create_post', body: 'x'.repeat(200), announcement: false }))).toBe('ok')
  })
  it('opens event rooms only as early as configured', async () => {
    await admin.applyConfig('settings', 1, settings({ early: 5 }), WHY)
    const event = (await readCommunity(who('a-linh'), 'arena')).events.find(e => e.id === 'ev-friday')!, at = (minutes: number) => ({ now: Date.parse(event.starts_at) - minutes * 60_000, toFake: ['Date' as const] })
    vi.useFakeTimers(at(6))
    try {
      expect(await code(openEventRoom(who('a-minz'), 'ev-friday'))).toBe('too_early')
      vi.setSystemTime(at(5).now)
      expect(await code(openEventRoom(who('a-minz'), 'ev-friday'))).toBe('ok')
    } finally { vi.useRealTimers() }
  })
  it('accepts only a real PNG or WebP as logo', async () => {
    const png = btoa('\x89PNG\r\n\x1a\n' + 'x'.repeat(30))
    expect(await admin.uploadAsset('image/png', png)).toMatch(/^[0-9a-f-]{36}$/)
    expect(await code(admin.uploadAsset('image/webp', png))).toBe('invalid_image')
    expect(await code(admin.uploadAsset('image/svg+xml', btoa('<svg onload="x">' + 'x'.repeat(20))))).toBe('invalid_image')
  })
  it('knows the heroes before hiding and adding', async () => { expect(await admin.baseHeroes()).toEqual(HEROES.map(h => h.name)) })
})

describe('maintenance', () => {
  it('blocks everyone but Super Admin, and only after its start', async () => {
    const room = await createRoomV2({ id: 'a-khoa', role: 'admin' }, roomConfig, 'r-1')
    await admin.startMaintenance(15, 20, WHY)
    expect(await code(admin.startMaintenance(0, 20, WHY))).toBe('state_changed')
    expect(await code(act('a-linh', 'arena', { type: 'create_post', body: 'Trước giờ', announcement: false }))).toBe('ok')
    vi.useFakeTimers({ now: Date.now() + 15 * 60_000, toFake: ['Date'] })
    try {
      const refused = await act('a-linh', 'arena', { type: 'create_post', body: 'Trong lúc bảo trì', announcement: false }).catch(e => e)
      expect(communityErrorText(refused)).toContain('đang bảo trì')
      expect(await code(commandRoomV2({ id: 'a-khoa', role: 'admin' }, room, 1, 'c-1', { kind: 'visibility', visibility: 'private' }))).toContain('đang bảo trì')
      expect(await code(act('suthy', 'arena', { type: 'create_post', body: 'Super Admin', announcement: false }))).toBe('ok')
      await admin.stopMaintenance()
      expect(await code(act('a-linh', 'arena', { type: 'create_post', body: 'Xong', announcement: false }))).toBe('ok')
    } finally { vi.useRealTimers() }
    expect(await code(admin.stopMaintenance())).toBe('state_changed')
  })
})

describe('moderation', () => {
  it('hides a reported post for good and tells the author', async () => {
    const report = (await admin.reports()).find(r => r.kind === 'post')!
    await admin.moderate('post', report.id, 'hide', WHY)
    expect((await admin.reports()).some(r => r.id === report.id)).toBe(false)
    expect(await code(admin.moderate('post', report.id, 'hide', WHY))).toBe('state_changed')
    as('admin')
    expect(await code(act('a-linh', report.community_id, { type: 'moderate_post', post_id: report.id, op: 'unhide' }))).toBe('platform_hidden')
    signIn(report.author_id)
    expect((await readInbox())!.notifications[0]).toMatchObject({ kind: 'moderation', body: `Lý do: ${WHY}` })
  })
  it('collects comment reports from members and drops them when dismissed', async () => {
    const post = (await readCommunity(who('suthy'), 'arena')).posts.find(p => p.comments.some(c => c.author_id !== 'suthy'))!, comment = post.comments.find(c => c.author_id !== 'suthy')!
    await reportContent('comment', comment.id, 'Xúc phạm')
    await reportContent('comment', comment.id, 'Xúc phạm nặng')
    expect((await admin.reports()).find(r => r.id === comment.id)).toMatchObject({ kind: 'comment', count: 1, reasons: ['Xúc phạm nặng'] })
    await admin.moderate('comment', comment.id, 'dismiss', WHY)
    expect((await admin.reports()).some(r => r.id === comment.id)).toBe(false)
    signIn('a-chi')
    expect(await code(reportContent('comment', comment.id, 'Người ngoài'))).toBe('not_member')
    expect(await code(admin.moderate('community', 'dragon', 'hide', WHY))).toBe('invalid_input')
  })
  it('locks a community: people leave and read, nobody adds anything', async () => {
    await admin.lockCommunity('arena', true, WHY)
    expect(await readCommunityLock('arena')).toBe(WHY)
    expect(await code(admin.lockCommunity('arena', true, WHY))).toBe('state_changed')
    as('admin')
    for (const action of [{ type: 'create_post', body: 'x', announcement: false }, { type: 'rsvp', event_id: 'ev-friday', kind: 'going' }] as CommunityAction[]) expect(await code(act('a-linh', 'arena', action))).toBe('community_locked')
    expect(await code(act('a-kiet', 'arena', { type: 'leave' }))).toBe('ok')
    as('super_admin')
    await admin.lockCommunity('arena', false, WHY)
    expect(await readCommunityLock('arena')).toBeNull()
    expect(await code(act('a-linh', 'arena', { type: 'create_post', body: 'x', announcement: false }))).toBe('ok')
  })
  it('closes a room for good', async () => {
    const id = await createRoomV2({ id: 'a-khoa', role: 'admin' }, roomConfig, 'r-1')
    await admin.closeRoom(id, WHY)
    expect((await readRoomV2(id)).room).toMatchObject({ status: 'closed', phase_v2: 'CLOSED' })
    expect(await code(admin.closeRoom(id, WHY))).toBe('state_changed')
    expect((await admin.targets('room', '', 50, 0)).items.some(r => r.id === id)).toBe(false)
  })
  it('cancels a tournament only with its exact name, then freezes it', async () => {
    const host = mock({ id: 'a-linh', name: 'Linh', role: 'admin' }), cup = (await admin.targets('tournament', '', 50, 0)).items.find(t => t.lead_id === 'a-linh' && t.state !== 'CANCELLED')!
    expect(await code(admin.cancelTournament(cup.id, 'sai tên', WHY))).toBe('confirm_mismatch')
    await admin.cancelTournament(cup.id, ` ${cup.name} `, WHY)
    const after = await host.detail(cup.id)
    expect(after.state).toBe('CANCELLED')
    expect(await code(host.command({ type: 'open_registration', tournament_id: cup.id, version: after.version } as never, 'c-1'))).toBe('TOURNAMENT_CANCELLED')
    expect(await code(admin.cancelTournament(cup.id, cup.name, WHY))).toBe('state_changed')
    expect(await code(admin.reassign('tournament', cup.id, 'a-linh', 'a-khoa', WHY))).toBe('state_changed')
  })
  it('hands a community and a tournament to someone eligible', async () => {
    expect(await code(admin.reassign('community', 'arena', 'a-linh', 'a-chi', WHY))).toBe('lead_not_eligible')
    expect(await code(admin.reassign('community', 'arena', 'a-linh', 'a-nam', WHY))).toBe('already_owner')
    expect(await code(admin.reassign('community', 'arena', 'a-ha', 'a-huyhoang', WHY))).toBe('state_changed')
    await admin.reassign('community', 'arena', 'a-linh', 'a-huyhoang', WHY)
    const members = (await readCommunity(who('a-ha'), 'arena')).members
    expect(members.filter(m => m.role === 'owner').map(m => m.user_id)).toEqual(['a-huyhoang'])
    expect(members.find(m => m.user_id === 'a-linh')?.role).toBe('member')
    const cup = (await admin.targets('tournament', '', 50, 0)).items.find(t => t.lead_id === 'a-linh' && t.state !== 'CANCELLED')!
    await admin.reassign('tournament', cup.id, 'a-linh', 'a-khoa', WHY)
    expect((await mock({ id: 'a-khoa', name: 'Khoa', role: 'admin' }).detail(cup.id)).can_manage).toBe(true)
  })
  it('shows leaders who are locked as work to do', async () => {
    await admin.restrict('a-linh', 'lock', null, WHY)
    expect((await admin.overview()).orphans.map(o => o.id)).toContain('arena')
  })
})

describe('announcements', () => {
  it('reaches only its audience, only while it runs', async () => {
    const later = new Date(Date.now() + 3_600_000).toISOString()
    await admin.saveAnnouncement('n-admins', 0, news({ title: 'Cho Admin', audience: 'admins' }))
    await admin.saveAnnouncement('n-arena', 0, news({ title: 'Cho Arena', audience: 'community', community_id: 'arena' }))
    await admin.saveAnnouncement('n-late', 0, news({ title: 'Hẹn giờ', starts_at: later }))
    const titles = async () => (await readInbox())!.announcements.map(a => a.title)
    expect(await titles()).toEqual(expect.arrayContaining(['Cho Admin', 'Cho Arena']))
    expect(await titles()).not.toContain('Hẹn giờ')
    signIn('a-chi')
    expect(await titles()).not.toContain('Cho Admin')
    expect(await titles()).not.toContain('Cho Arena')
    localStorage.removeItem('customaov.mockLoggedIn')
    expect(await titles()).toEqual(['Giao diện Thiên Quang đã lên sóng'])
    await admin.stopAnnouncement('an-1')
    expect(await titles()).toEqual([])
    expect(await code(admin.stopAnnouncement('an-1'))).toBe('announcement_ended')
  })
  it('refuses unsafe links, wrong periods and stale edits', async () => {
    for (const link of ['javascript:alert(1)', '//evil.vn', '/\\evil.vn', 'http://a.vn']) expect(await code(admin.saveAnnouncement('n1', 0, news({ link }))), link).toBe('invalid_link')
    expect(await code(admin.saveAnnouncement('n1', 0, news({ ends_at: new Date(Date.now() - 1).toISOString() })))).toBe('invalid_period')
    expect(await code(admin.saveAnnouncement('n1', 0, news({ display: 'modal' })))).toBe('invalid_input')
    expect(await code(admin.saveAnnouncement('n1', 0, news({ audience: 'community' })))).toBe('invalid_input')
    await admin.saveAnnouncement('n1', 0, news())
    await admin.saveAnnouncement('n1', 1, news({ title: 'Sửa' }))
    expect(await code(admin.saveAnnouncement('n1', 1, news({ title: 'Cũ' })))).toBe('state_changed')
  })
  it('remembers what was read', async () => {
    const before = (await readInbox())!
    await markInboxRead(before.announcements.map(a => a.id), before.notifications.map(n => n.id))
    const after = (await readInbox())!
    expect([...after.announcements, ...after.notifications].every(x => x.read)).toBe(true)
  })
})

it('closes a sample room and the public list follows', async () => {
  const { readMockRooms } = await import('../api/mock')
  const sample = (await admin.targets('room', '', 50, 0)).items.find(r => r.lead_id === 'suthy')!
  expect(sample).toMatchObject({ lead_name: 'suthy', count: 10 })
  const status = () => readMockRooms().find(r => r.id === sample.id)!.status, before = status()
  await admin.closeRoom(sample.id, WHY)
  expect((await admin.targets('room', '', 50, 0)).items.some(r => r.id === sample.id)).toBe(false)
  expect(status()).not.toBe(before)
})
