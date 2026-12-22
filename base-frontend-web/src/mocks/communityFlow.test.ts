import { describe, expect, it } from 'vitest'
import { changeCommunityDemo, createCommunityDemo, listCommunitiesDemo, MOCK_SELF, openEventRoomDemo, readCommunityDemo, seedCommunityDemo, type CommunityDemo } from './communityFlow'
import type { CommunityAction, CommunityActor } from '../api/communityTypes'

const now = new Date(2026, 11, 10, 20, 0)
const who = (id: string): CommunityActor => ({ id, name: id, role: 'user' })
const seed = () => seedCommunityDemo(now)
const version = (s: CommunityDemo, id: string) => s.communities.find(c => c.id === id)!.version
let n = 0
const act = (s: CommunityDemo, user: string, id: string, action: CommunityAction) => changeCommunityDemo(s, who(user), id, version(s, id), `cmd-${++n}`, action, now)
const code = (fn: () => unknown) => { try { fn() } catch (e) { return (e as { code?: string }).code } return 'ok' }

describe('community mock store', () => {
  it('applies each join mode and lets a rejected user ask again', () => {
    let s = seed()
    expect(code(() => act(s, 'a-chi', 'arena', { type: 'join' }))).toBe('join_mode')
    expect(code(() => act(s, 'a-chi', 'night', { type: 'request' }))).toBe('join_mode')
    s = act(s, 'a-dang', 'chill', { type: 'join' })
    expect(readCommunityDemo(s, who('a-dang'), 'chill', undefined, now).my_role).toBe('member')
    s = act(s, 'a-dang', 'arena', { type: 'request' })
    const req = readCommunityDemo(s, who('a-linh'), 'arena', undefined, now).requests.find(r => r.user_id === 'a-dang')!
    expect(code(() => act(s, MOCK_SELF, 'arena', { type: 'decide_request', request_id: req.id, approve: true }))).toBe('not_manager')
    s = act(s, 'a-ha', 'arena', { type: 'decide_request', request_id: req.id, approve: false })
    expect(readCommunityDemo(s, who('a-dang'), 'arena', undefined, now).my_request).toBe('rejected')
    s = act(s, 'a-dang', 'arena', { type: 'request' })
    expect(readCommunityDemo(s, who('a-dang'), 'arena', undefined, now).my_request).toBe('pending')
  })

  it('accepting an invite joins even an approval-only community', () => {
    const s = seed(), inv = listCommunitiesDemo(s, who('a-chi'), undefined, now).find(c => c.id === 'arena')!.my_invite_id!
    const next = act(s, 'a-chi', 'arena', { type: 'respond_invite', invite_id: inv, accept: true })
    expect(readCommunityDemo(next, who('a-chi'), 'arena', undefined, now).my_role).toBe('member')
  })

  it('limits each account to one owned community, which the owner can only delete', () => {
    const s = seed(), second = { name: 'Hội thứ hai', description: '', rules: '', join_mode: 'open' as const, moderated: false }
    expect(code(() => createCommunityDemo(s, who('a-linh'), 'c1', second, now))).toBe('already_owner')
    expect(code(() => act(s, 'a-linh', 'arena', { type: 'leave' }))).toBe('owner_cannot_leave')
    expect(code(() => act(s, 'a-ha', 'arena', { type: 'delete_community', confirm_name: 'Arena After Hours' }))).toBe('not_owner')
    const deleted = act(s, 'a-linh', 'arena', { type: 'delete_community', confirm_name: 'Arena After Hours' })
    expect(code(() => createCommunityDemo(deleted, who('a-linh'), 'c1', second, now))).toBe('ok')
  })

  it('rejects stale versions and replays a command id without applying it twice', () => {
    const s = seed(), v = version(s, 'chill')
    const once = changeCommunityDemo(s, who('a-dang'), 'chill', v, 'same', { type: 'join' }, now)
    expect(changeCommunityDemo(once, who('a-dang'), 'chill', v, 'same', { type: 'join' }, now)).toBe(once)
    expect(code(() => changeCommunityDemo(once, who('a-khoa'), 'chill', v, 'other', { type: 'rsvp', event_id: 'ev-chill-1', kind: 'going' }, now))).toBe('stale_version')
  })

  it('hides members, posts and sessions from non-members and pending posts from other members', () => {
    const s = seed(), outside = readCommunityDemo(s, who('a-dang'), 'arena', undefined, now)
    expect([outside.members.length, outside.posts.length, outside.sessions.length, outside.events.length]).toEqual([0, 0, 0, 1])
    const other = readCommunityDemo(s, who('a-kiet'), 'arena', undefined, now).posts.map(p => p.id)
    expect(other).not.toContain('p-4')
    expect(readCommunityDemo(s, who(MOCK_SELF), 'arena', undefined, now).posts.map(p => p.id)).toContain('p-4')
    // Only managers see other people's reports.
    expect(readCommunityDemo(s, who('a-kiet'), 'arena', undefined, now).posts.find(p => p.id === 'p-3')!.reports).toEqual([])
    expect(readCommunityDemo(s, who('a-ha'), 'arena', undefined, now).posts.find(p => p.id === 'p-3')!.reports).toHaveLength(1)
  })

  it('queues member posts in a moderated community and auto-pins announcements', () => {
    let s = act(seed(), 'a-kiet', 'arena', { type: 'create_post', body: 'Tối nay ai đi rừng?', announcement: false })
    expect(code(() => act(s, 'a-kiet', 'arena', { type: 'create_post', body: 'Thông báo', announcement: true }))).toBe('not_manager')
    s = act(s, 'a-ha', 'arena', { type: 'create_post', body: 'Lịch mới', announcement: true })
    const posts = readCommunityDemo(s, who('a-ha'), 'arena', undefined, now).posts
    expect(posts.find(p => p.body === 'Tối nay ai đi rừng?')!.status).toBe('pending')
    expect(posts.find(p => p.body === 'Lịch mới')).toMatchObject({ status: 'published', pinned: true })
  })

  it('lets admins kick plain members only', () => {
    const s = seed()
    expect(code(() => act(s, 'a-ha', 'arena', { type: 'kick', user_id: 'a-linh' }))).toBe('not_allowed')
    const next = act(s, 'a-ha', 'arena', { type: 'kick', user_id: 'a-vy' })
    expect(readCommunityDemo(next, who('a-vy'), 'arena', undefined, now).my_role).toBeNull()
    // Kicked members lose their RSVPs.
    expect(next.events.find(e => e.id === 'ev-tonight')!.going).not.toContain('a-vy')
  })

  it('opens the event room from 15 minutes before for RSVPs, any time for the host, once', () => {
    const s = seed(), early = new Date(Date.parse(s.events.find(e => e.id === 'ev-tonight')!.starts_at) - 20 * 60_000)
    const soon = new Date(early.getTime() + 6 * 60_000)
    expect(code(() => openEventRoomDemo(s, who('a-kiet'), 'ev-tonight', 'r1', early))).toBe('too_early')
    expect(code(() => openEventRoomDemo(s, who(MOCK_SELF), 'ev-tonight', 'r1', soon))).toBe('not_allowed')
    const opened = openEventRoomDemo(s, who('a-kiet'), 'ev-tonight', 'r1', soon)
    expect(opened.plan).toMatchObject({ hostId: 'a-linh', format: 'single' })
    // Host is seeded by the room itself; going then reserve follow in RSVP order.
    expect(opened.plan!.players.map(p => p.user_id).slice(0, 2)).toEqual(['a-ha', 'a-minz'])
    expect(opened.plan!.players.map(p => p.user_id).slice(-3)).toEqual(['a-phuc', 'a-meo', 'a-tram'])
    const again = openEventRoomDemo(opened.store, who('a-ha'), 'ev-tonight', 'r2', soon)
    expect([again.roomId, again.plan]).toEqual(['r1', null])
    // Recurring events schedule next week's copy once the room opens.
    const copies = opened.store.events.filter(e => e.name === 'Kèo tối nay · Giao hữu sau giờ làm')
    expect(copies).toHaveLength(2)
    expect(Date.parse(copies[1].starts_at) - Date.parse(copies[0].starts_at)).toBe(7 * 86_400_000)
    expect(openEventRoomDemo(s, who('a-ha'), 'ev-sunday', 'r3', early).roomId).toBe('r3')
  })

  it('checks ordinary hosts at the 15-minute boundary and rechecks access on reuse', () => {
    const s = seed(), event = s.events.find(e => e.id === 'ev-tonight')!
    event.host_id = 'a-kiet'
    const boundary = Date.parse(event.starts_at) - 15 * 60_000
    const open = (id: string, time = boundary, store = s) =>
      openEventRoomDemo(store, who(id), event.id, 'another', new Date(time))
    expect(code(() => open('a-kiet', boundary - 1))).toBe('too_early')
    expect(open('a-linh', boundary - 1).roomId).toBe('another')
    event.reserve.push(...event.going, ...Array.from({length: 60}, (_, i) => 'extra-' + i))
    const opened = openEventRoomDemo(s, who('a-kiet'), event.id, 'original', new Date(boundary))
    const ids = opened.plan!.players.map(p => p.user_id)
    expect(ids).toHaveLength(49)
    expect(new Set(ids).size).toBe(49)
    expect(ids).not.toContain('a-kiet')
    expect(open('a-kiet', boundary, opened.store)).toMatchObject({roomId:'original', plan:null})
    expect(code(() => open(MOCK_SELF, boundary, opened.store))).toBe('not_allowed')
    expect(code(() => open('outsider', boundary, opened.store))).toBe('not_member')
  })

  it('marks an event finished once its room closes and counts its confirmed games', () => {
    const s = openEventRoomDemo(seed(), who('a-linh'), 'ev-friday', 'room-x', now).store
    const outcome = () => ({ closed: true, games: [{ game_no: 1, winner: 'red' as const, blue: ['a-linh', 'guest-1'], red: [MOCK_SELF] }] })
    const snap = readCommunityDemo(s, who(MOCK_SELF), 'arena', outcome, now)
    expect(snap.events.find(e => e.id === 'ev-friday')!.status).toBe('finished')
    expect(snap.sessions[0]).toMatchObject({ event_id: 'ev-friday', games: [{ blue: ['a-linh'], red: [MOCK_SELF] }] })
  })
})
