import { describe, expect, it } from 'vitest'
import type { CommunityActor, CommunityEvent, CommunitySession, CommunitySnapshot } from '../../../api/communityTypes'
import { MOCK_SELF, readCommunityDemo, seedCommunityDemo } from '../../../mocks/communityFlow'
import { assignHeroes, heroesOf } from './heroCards'
import { comingEvents, entrantsOf, monthOf, nightFocus, playerNight, resultOf, resultText, shareEventText, shareResultText } from './matchNight'

const now = new Date(2026, 11, 10, 18, 0)
const actor: CommunityActor = { id: MOCK_SELF, name: MOCK_SELF, role: 'user' }
const arena = (): CommunitySnapshot => readCommunityDemo(seedCommunityDemo(now), actor, 'arena', undefined, now)
const later = (hours: number) => new Date(now.getTime() + hours * 3_600_000)
const event = (over: Partial<CommunityEvent>): CommunityEvent => ({ ...arena().events[0], going: [], reserve: [], ...over })
const session = (over: Partial<CommunitySession>): CommunitySession => ({ ...arena().sessions[0], ...over })

describe('hero cards', () => {
  it('gives every member of the sample community a different hero with a picture', () => {
    const snap = arena(), cards = snap.members.map(m => heroesOf(snap).get(m.user_id)!)
    expect(new Set(cards.map(c => c.hero)).size).toBe(snap.members.length)
    expect(cards.every(c => c.src && c.faceY > 0 && c.faceY < 50)).toBe(true)
  })
  it('keeps earlier heroes when someone joins later', () => {
    const people = arena().members
    const before = assignHeroes(people), after = assignHeroes([...people, { user_id: 'new-mid', lane: 'mid' }, { user_id: 'no-lane', lane: null }])
    for (const p of people) expect(after.get(p.user_id)).toEqual(before.get(p.user_id))
    expect(after.get('no-lane')?.src).toBeTruthy()
  })
  it('repeats a hero only after the lane has run out', () => {
    const cards = [...assignHeroes(Array.from({ length: 12 }, (_, i) => ({ user_id: `j${i}`, lane: 'jungle' }))).values()].map(c => c.hero)
    expect(new Set(cards.slice(0, 6)).size).toBe(6)
    expect(new Set(cards.slice(6)).size).toBe(6)
  })
})

describe('overview focus', () => {
  it('puts the host first and never counts them twice', () => {
    expect(entrantsOf(event({ host_id: 'h', going: ['a', 'h', 'b'] }))).toEqual(['h', 'a', 'b'])
  })
  it('leads with an open room, then a fresh result, then the next event', () => {
    const snap = arena(), next = comingEvents(snap, now)[0]
    expect(nightFocus({ ...snap, sessions: [] }, now)).toEqual({ kind: 'next', event: next })
    const played = session({ played_at: later(-3).toISOString() }), far = event({ id: 'far', starts_at: later(48).toISOString() })
    expect(nightFocus({ ...snap, events: [far], sessions: [played] }, now)).toEqual({ kind: 'recap', session: played, next: far })
    const open = event({ id: 'open', room_id: 'r1' })
    expect(nightFocus({ ...snap, events: [far, open], sessions: [played] }, now)).toEqual({ kind: 'open', event: open })
  })
  it('drops the result once it is old or the next event is close', () => {
    const snap = arena(), old = session({ played_at: later(-13).toISOString() }), fresh = session({ played_at: later(-4).toISOString() })
    const soon = event({ id: 'soon', starts_at: later(2).toISOString() })
    expect(nightFocus({ ...snap, events: [soon], sessions: [fresh] }, now)?.kind).toBe('next')
    expect(nightFocus({ ...snap, events: [], sessions: [old] }, now)).toBeNull()
  })
  it('stops treating an event nobody opened as next', () => {
    const snap = { ...arena(), events: [event({ id: 'missed', starts_at: later(-7).toISOString() }), event({ id: 'late', starts_at: later(-1).toISOString() })] }
    expect(comingEvents(snap, now).map(e => e.id)).toEqual(['late'])
  })
})

describe('results', () => {
  const game = (game_no: number, winner: 'blue' | 'red') => ({ game_no, winner, blue: [MOCK_SELF, 'a'], red: ['b', 'c'] })
  it('adds up a BO and only shows the last of separate games', () => {
    const bo3 = session({ format: 'bo3', games: [game(1, 'blue'), game(2, 'red'), game(3, 'red')] })
    expect(resultOf(bo3)).toMatchObject({ series: true, blue: 1, red: 2, winner: 'red' })
    expect(resultText(bo3)).toBe('Đội Đỏ thắng 2–1')
    expect(resultText({ ...bo3, games: bo3.games.slice(0, 2) })).toBe('Hòa 1–1')
    const single = { ...bo3, format: 'single' as const, games: [game(1, 'red'), game(2, 'red'), game(3, 'blue')] }
    expect(resultOf(single)).toMatchObject({ series: false, winner: 'blue', last: { game_no: 3 } })
    expect(resultText(single)).toBe('3 ván đã đấu')
    expect(resultOf({ ...bo3, games: [] })).toBeNull()
  })
  it('counts one player across the night', () => {
    const s = session({ games: [game(1, 'blue'), game(2, 'red')] })
    expect(playerNight(s, MOCK_SELF)).toEqual({ games: 2, wins: 1 })
    expect(playerNight(s, undefined)).toEqual({ games: 0, wins: 0 })
  })
  it('matches the month ranking and leaves out people without games', () => {
    const snap = arena()
    expect(monthOf({ ...snap, sessions: [session({ played_at: now.toISOString(), games: [game(1, 'blue')] })] }, MOCK_SELF, now)).toEqual({ rank: 1, wins: 1, games: 1 })
    expect(monthOf({ ...snap, sessions: [] }, MOCK_SELF, now)).toBeNull()
  })
})

describe('share text', () => {
  it('says how many seats are left, or how many people wait', () => {
    const snap = arena()
    const text = (going: string[]) => shareEventText(snap, event({ id: 'e1', name: 'Kèo thử', host_id: 'h', format: 'bo3', going }), 'https://x.test', now).split('\n')
    expect(text(['a', 'b'])[0]).toBe('Kèo thử · BO3')
    expect(text(['a', 'b'])[2]).toBe('Còn 7 chỗ')
    expect(text(Array.from({ length: 11 }, (_, i) => `p${i}`))[2]).toBe('Đã đủ 10 người, 2 người chờ lượt')
    expect(text([])[3]).toBe('https://x.test/communities/arena?event=e1')
  })
  it('always says the result was typed in by the host', () => {
    const snap = arena()
    expect(shareResultText(snap, snap.sessions[0], 'https://x.test', now)).toContain('Kết quả do chủ phòng nhập, chưa xác minh từ game.')
  })
})
