import { beforeEach, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Member } from './Shared'
import { mock } from './mock'
import { formats, matchLabel as label, type Match } from './types'
import { ROOM_DEMO_HEROES } from '../mocks/roomModes'
import { LANES } from '../components/domain/room-modes/roomFlow'
import type { GameAssignment } from '../api/supabase/series'

const host = mock({ id: 'a-linh', name: 'Linh', role: 'user' })
beforeEach(() => localStorage.clear())

it('renders the completed SQL snapshot without a profile or avatar', async () => {
  const event = (await host.events()).find((t) => t.state === 'COMPLETED')!
  const team = (await host.detail(event.id)).registrations[0]
  const enriched = team.roster.find((p) => p.captain)!
  expect(enriched).toMatchObject({ captain: true, display_name: expect.any(String), snapshot_at: expect.any(String) })
  const captain = { account_id: enriched.account_id, captain: enriched.captain! }
  expect(captain).toEqual({ account_id: team.captain_id, captain: true })
  const html = renderToStaticMarkup(<Member p={captain} />)
  expect(html).toContain('Tuyển thủ · a-linh')
  expect(html).toContain('Đội trưởng')
  expect(html).not.toContain('undefined')
  expect(html).toContain('Chưa có dữ liệu')
  expect(html).toMatch(/\/(chi|tuong)-[a-z0-9-]+\.(jpg|png)/)
  expect(renderToStaticMarkup(<Member p={{ ...captain, handle: 'linh' }} />)).toContain('@linh')
})

it('preserves recipients, captain and identity after rename, removal, addition and dissolution', async () => {
  const event = (await host.events()).find((t) => t.state === 'COMPLETED')!
  const snapshot = async () => (await host.detail(event.id)).registrations[0]
  const original = await snapshot()
  const team_id = original.team_id
  const award = await host.awards('a-minz')
  expect(award).toHaveLength(1)
  await host.command({ type: 'edit_team', team_id, version: 0, name: 'Renamed', logo: '' }, 'rename')
  expect(await snapshot()).toEqual(original)
  await host.command({ type: 'kick_member', team_id, version: 1, account_id: 'a-minz' }, 'kick')
  await host.command({ type: 'add_member', team_id, version: 2, account_id: 'suthy' }, 'add')
  expect(await snapshot()).toEqual(original)
  expect(await host.awards('suthy')).toEqual([])
  await host.command({ type: 'dissolve_team', team_id, version: 3, confirm_name: 'Renamed' }, 'delete')
  expect(await snapshot()).toEqual(original)
  expect(await host.awards('a-minz')).toEqual(award)
})

it('does not fill a restricted roster from the live team', async () => {
  const event = (await host.events()).find((t) => t.state === 'COMPLETED')!
  expect((await host.detail(event.id)).registrations[0].roster.length).toBeGreaterThan(0)
  expect((await mock(null).detail(event.id)).registrations[0].roster).toEqual([])
})

it('seeds valid formats and repairs the old missing format without resetting storage', async () => {
  const events = await host.events()
  expect(events).toHaveLength(6)
  for (const event of events) expect(Object.keys(formats)).toContain(event.format)
  const key = 'customaov.competition.v1'
  const saved = JSON.parse(localStorage.getItem(key)!)
  delete saved.events[5].format
  localStorage.setItem(key, JSON.stringify(saved))
  expect(await host.events()).toEqual(events)
})

it('retains historical profile and captain after live edits and reload', async () => {
  const event = (await host.events()).find((t) => t.state === 'COMPLETED')!
  const original = (await host.detail(event.id)).registrations[0]
  const key = 'customaov.competition.v1'
  const saved = JSON.parse(localStorage.getItem(key)!)
  const team = saved.teams.find((t: { id: string }) => t.id === original.team_id)
  Object.assign(team.members[0], { display_name: 'Changed', rank: 'new', lane: 'new', avatar_url: 'https://example.org/new' })
  team.captain_id = team.members[1].account_id
  localStorage.setItem(key, JSON.stringify(saved))
  expect((await host.detail(event.id)).registrations[0]).toEqual(original)
  const html = renderToStaticMarkup(<Member p={{ account_id: 'a', captain: true,
    display_name: null, rank: 'Historical', lane: null, avatar_url: 'https://example.org/old' }} />)
  expect(html).toContain('Historical')
  expect(html).toContain('https://example.org/old')
  expect(html).toContain('Đường: Chưa có dữ liệu')
})

it('maps phases, preferring results, and distinguishes unavailable from legacy', () => {
  const m: Match = { team_a: 'a', team_b: 'b', room_id: 'r', node_id: 'n', tournament_id: 't',
    best_of: 3, score_a: 0, score_b: 0 }
  expect(label(m)).toBe('Đã mở phòng')
  expect(label({ ...m, room_phase: null })).not.toBe('Đã mở phòng')
  for (const [room_phase, name] of Object.entries({ OPEN: 'Đã mở phòng', PREPARING: 'Đang chuẩn bị',
    IN_GAME: 'Đang thi đấu', BETWEEN_GAMES: 'Giữa hai ván', MATCH_COMPLETE: 'Đã kết thúc',
    SERIES_COMPLETE: 'Đã kết thúc', CLOSED: 'Đã đóng phòng' })) expect(label({ ...m, room_phase })).toBe(name)
  for (const result_type of ['PLAYED', 'BYE', 'FORFEIT'] as const)
    expect(label({ ...m, room_phase: 'IN_GAME', result_type })).not.toBe('Đang thi đấu')
})

async function game() {
  const t = (await host.events()).find((e) => e.format === 'DE')!
  const m = (await host.detail(t.id)).matches[0]
  const id = await host.open(t.id, m.node_id)
  const read = () => host.readRoom(id)
  const r = await read()
  const players = (['a', 'b'] as const).flatMap((side) =>
    r.live_roster.filter((p) => p.side === side).slice(0, 5)
      .map((p, i) => ({ side, slot: i + 1, account_id: p.account_id })),
  )
  await host.play(r, { type: 'lineup', players }, 'lineup')
  expect((await host.detail(t.id)).matches[0].room_phase).toBe('OPEN')
  await host.play(await read(), { type: 'start' }, 'start')
  const active = (await read()).active_game!
  expect((await host.detail(t.id)).matches[0].room_phase).toBe('IN_GAME')
  expect((await mock(null).detail(t.id)).matches[0].room_phase).toBeNull()
  const rows: GameAssignment[] = active.roster.players.map(({ member_id, slot }) => ({
    member_id, hero: ROOM_DEMO_HEROES[slot - 1], lane: LANES[slot - 1][0],
  }))
  const save = async (players: GameAssignment[]) =>
    host.play(await read(), { type: 'assign', players }, crypto.randomUUID())
  const confirm = async () => host.play(await read(), {
    type: 'result', winner: 'a', match_id: null, game_id: active.game.id, confirm: true,
  }, crypto.randomUUID())
  return { rows, read, save, confirm }
}

it('keeps the START profile when a player changes before confirmation', async () => {
  const { read, confirm } = await game()
  const original = (await read()).active_game!.roster.players[0]
  const key = 'customaov.competition.v1'
  const saved = JSON.parse(localStorage.getItem(key)!)
  for (const t of saved.teams) for (const p of t.members)
    if (p.account_id === original.account_id)
      Object.assign(p, { display_name: 'Changed', rank: 'new', lane: 'new', avatar_url: 'https://example.org/new' })
  localStorage.setItem(key, JSON.stringify(saved))
  expect((await host.directory('arena')).teams.flatMap(t=>t.members).find(p=>p.account_id===original.account_id)?.display_name).toBe('Changed')
  expect((await read()).live_roster.find((p) => p.account_id === original.account_id)?.display_name).toBe(original.display_name)
  await confirm()
  expect((await read()).completed_games[0].roster.players[0]).toEqual(original)
})

it('allows ten complete assignments with mirrored picks on opposing sides', async () => {
  const { rows, read, save, confirm } = await game()
  await save(rows)
  await confirm()
  const completed = (await read()).completed_games[0]
  expect(completed.game.assignments).toEqual(rows)
  expect(completed.roster.players).toHaveLength(10)
  expect(completed.roster.players[0]).toHaveProperty('preferred_lane')
  expect(completed.roster.players.some((p) => p.preferred_lane !== rows.find((a) => a.member_id === p.member_id)?.lane)).toBe(true)
})

it('allows clearing a draft and confirming with an empty array', async () => {
  const { rows, read, save, confirm } = await game()
  await save(rows.slice(0, 1))
  await save([])
  await confirm()
  expect((await read()).completed_games[0].game.assignments).toEqual([])
})

it('keeps partial drafts but rejects incomplete results without scoring', async () => {
  const { rows, read, save, confirm } = await game()
  for (const draft of [rows.slice(1), [{ ...rows[0], hero: null }, ...rows.slice(1)],
    [{ ...rows[0], lane: null }, ...rows.slice(1)]]) {
    await save(draft)
    await expect(confirm()).rejects.toThrow('Complete assignments first')
    const current = await read()
    expect(current.active_game?.game.assignments).toEqual(draft)
    expect(current.actual_score).toEqual({ a: 0, b: 0 })
    expect(current.completed_games).toEqual([])
  }
})

it('rejects repeated members, unknown members, invalid picks and same-side duplicates atomically', async () => {
  const { rows, read, save } = await game()
  await save(rows)
  for (const patch of [
    { member_id: rows[1].member_id }, { member_id: 'guest' }, { hero: 'unknown' },
    { hero: rows[1].hero }, { lane: rows[1].lane },
  ]) {
    await expect(save([{ ...rows[0], ...patch }, ...rows.slice(1)])).rejects.toThrow('Invalid or duplicate assignment')
    expect((await read()).active_game?.game.assignments).toEqual(rows)
  }
})

it('freezes even an unplayed team only at the first successful open',async()=>{
  const t=await host.detail((await host.events()).find(x=>x.format==='DE')!.id)
  const first=t.matches[0],other=t.matches[1],key='customaov.competition.v1'
  const reader=mock({id:'a-linh',role:'user',name:'Linh'})
  const roster=async()=> (await reader.detail(t.id)).registrations.find(x=>x.team_id===other.team_a)!.roster
  function recruit(id:string){
    const store=JSON.parse(localStorage.getItem(key)!)
    const team=store.teams.find((x:{id:string})=>x.id===other.team_a)
    team.members.push({...team.members[1],user_id:id,account_id:id})
    localStorage.setItem(key,JSON.stringify(store))
    return team.members.length
  }
  expect(await roster()).toHaveLength(6)
  expect(recruit('seven')).toBe(7)
  expect(await roster()).toHaveLength(7)
  await expect(host.open(t.id,'missing')).rejects.toThrow()
  expect((await reader.detail(t.id)).locked_at).toBeFalsy()
  const rid=await host.open(t.id,first.node_id)
  expect(await reader.open(t.id,first.node_id)).toBe(rid)
  expect((await reader.detail(t.id)).locked_at).toBeTruthy()
  expect(recruit('eight')).toBe(8)
  expect(await roster()).toHaveLength(7)
  const room=await host.readRoom(await host.open(t.id,other.node_id))
  expect(room.live_roster.filter(p=>p.side==='a')).toHaveLength(7)
})
