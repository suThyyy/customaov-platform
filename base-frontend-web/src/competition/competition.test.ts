import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mock } from './mock'
import { compile, resolve } from './mockGraph'
import { layout, sourceLabel } from './layout'
import type { EventData } from './types'
const actor = (id: string) => mock({ id, name: id, role: 'user' })
beforeEach(() => localStorage.clear())
describe.each(['SE', 'DE', 'GROUP_KNOCKOUT'] as const)('%s', (format) => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 16, 17, 24, 31, 32, 64])(
    'renders dependencies for %i teams',
    (n) => {
      const graph = compile(format, n, 7)
      expect(graph.initial).toHaveLength(n)
      const { cards, edges } = layout(graph)
      expect(cards.length).toBeGreaterThan(0)
      expect(edges.length).toBe(graph.nodes.flatMap((x) => x.sources).filter((s) => 'match' in s).length)
      const prior = new Set<string>()
      for (const node of graph.nodes) {
        for (const s of node.sources) if ('match' in s) expect(prior.has(s.match)).toBe(true)
        prior.add(node.id)
      }
      expect(new Set(cards.map((p) => p.x + ',' + p.y)).size).toBe(cards.length)
      expect(cards.at(-1)?.n.id).toBe(graph.final)
      if (format === 'DE') expect(graph.nodes.filter((x) => x.stage === 'FINAL')).toHaveLength(1)
    },
  )
})
it('does not award unresolved slots a win', () => {
  const graph = compile('SE', 3, 1)
  const event = { graph, placements: {}, matches: graph.nodes.map((n) => ({ node_id: n.id })) } as EventData
  resolve(event)
  expect(event.matches.every((m) => !m.finalized_at)).toBe(true)
  event.placements['1'] = 'blue'
  resolve(event)
  expect(event.matches[0].result_type).toBe('BYE')
  expect(event.matches[2].team_a).toBe('blue')
  expect(event.matches[2].finalized_at).toBeFalsy()
  expect(sourceLabel({ kind: 'BYE' })).not.toBe(sourceLabel({ kind: 'INITIAL', slot: 1 }))
})
it('guards permissions, stale versions, retries, handover and historical titles', async () => {
  const host = actor('a-linh'),
    other = actor('a-ha')
  const team = (await host.directory('arena')).teams.find((x) => x.can_manage)!
  const a = { type: 'edit_team' as const, team_id: team.id, name: 'Tên mới', logo: '', version: 0 }
  await expect(other.command(a, 'bad')).rejects.toThrow('NOT_CAPTAIN')
  await host.command(a, 'edit')
  expect((await host.command(a, 'edit')).replayed).toBe(true)
  await expect(host.command({ ...a, name: 'Đổi' }, 'edit')).rejects.toThrow('COMMAND_MISMATCH')
  await expect(host.command(a, 'stale')).rejects.toThrow('STALE_VERSION')
  await host.command(
    { type: 'appoint_captain', team_id: team.id, version: 1, account_id: team.members[1].account_id },
    'change',
  )
  expect((await host.directory('arena')).teams[0].can_manage).toBe(false)
  expect((await host.awards('a-linh'))[0].team_name).toBe('Hỏa Phượng')
})
it('keeps the actual lineup and score through active forfeit', async () => {
  const api = actor('a-linh'),
    t = await api.detail((await api.events())[1].id)
  const m = t.matches[0],
    id = await api.open(t.id, m.node_id)
  const r = await api.readRoom(id)
  await expect(api.play(r, { type: 'start' }, 'empty')).rejects.toThrow('ELIGIBLE_5V5_REQUIRED')
  const players = (['a', 'b'] as const).flatMap((side) =>
    r.live_roster
      .filter((p) => p.side === side)
      .slice(0, 5)
      .map((p, i) => ({ side, slot: i + 1, account_id: p.account_id })),
  )
  await api.play(r, { type: 'lineup', players }, 'lineup')
  await api.play(await api.readRoom(id), { type: 'start' }, 'start')
  const active = await api.readRoom(id)
  expect(active.active_game?.roster.players).toHaveLength(10)
  await expect(
    api.command(
      { type: 'place', version: (await api.detail(t.id)).version, tournament_id: t.id, team_id: null, slot: '1' },
      'place',
    ),
  ).rejects.toThrow('GRAPH_LOCKED')
  await api.play(
    active,
    { type: 'result', game_id: active.active_game!.game.id, winner: 'a', confirm: true, match_id: null },
    'win',
  )
  await api.play(await api.readRoom(id), { type: 'start' }, 'second')
  const beforeKick = await api.readRoom(id)
  await api.command({ type: 'kick_member', team_id: m.team_a!, version: 0, account_id: 'a-minz' }, 'remove')
  const afterKick = await api.readRoom(id)
  expect((await api.directory('arena')).teams.find(x=>x.id===m.team_a)!.members.some(p=>p.account_id==='a-minz')).toBe(false)
  expect(afterKick.live_roster).toEqual(beforeKick.live_roster)
  expect(afterKick.live_roster.some((p) => p.account_id === 'a-minz')).toBe(true)
  expect(afterKick.active_game?.roster.players.some((p) => p.member_id === 'a-minz')).toBe(true)
  expect(afterKick.active_game).toEqual(beforeKick.active_game)
  expect(afterKick.completed_games).toEqual(beforeKick.completed_games)
  expect((await actor('a-huy').readRoom(id)).can_read_games).toBe(false)
  await api.play(
    await api.readRoom(id),
    { type: 'forfeit', loser_team_id: m.team_a!, reason: 'Vắng mặt', confirm: true },
    'forfeit',
  )
  const done = await api.readRoom(id)
  expect(done.official_score).toEqual({ a: 1, b: 3 })
  expect(done.actual_score).toEqual({ a: 1, b: 0 })
  expect(done.cancelled_games).toHaveLength(1)
})
it('maps generate to command_competition with the supplied receipt', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: { version: 2 } })
  vi.resetModules()
  vi.doMock('../api/source', () => ({ DATA_SOURCE: 'supabase' }))
  vi.doMock('../api/supabase/client', () => ({ getSupabaseClient: () => ({ rpc }) }))
  const { competition } = await import('./api')
  const action = { type: 'generate' as const, tournament_id: 'test', version: 1 }
  await competition(null).command(action, 'receipt')
  expect(rpc).toHaveBeenCalledWith('command_competition', { p_command_id: 'receipt', p_action: action })
  const data = { matches: [{ room_phase: 'IN_GAME' }], registrations: [{ roster: [{ display_name: 'Frozen' }] }] }
  rpc.mockResolvedValueOnce({ data })
  expect(await competition(null).detail('remote')).toEqual(data)
  expect(rpc).toHaveBeenLastCalledWith('read_competition', { p_tournament_id: 'remote' })
  expect(rpc).toHaveBeenCalledTimes(2)
  expect(localStorage.getItem('customaov.competition.v1')).toBeNull()
})
it('rejects an eleventh member', async () => {
  const captain = actor('a-minh2')
  const team = (await captain.directory('night')).teams[0]
  expect(team.members).toHaveLength(10)
  await expect(
    captain.command({ type: 'add_member', team_id: team.id, version: 0, account_id: 'a-khoa' }, 'full'),
  ).rejects.toThrow('TEAM_FULL')
  expect((await captain.directory('night')).teams[0].members).toHaveLength(10)
})
it('requires the invitation and rejects overlapping Accounts', async () => {
  const host = actor('a-linh'),
    member = actor('suthy'),
    chill = actor('a-nam')
  const arena = (await host.directory('arena')).teams[0]
  const other = (await chill.directory('chill')).teams[0]
  await host.command({ type: 'add_member', team_id: arena.id, version: 0, account_id: 'suthy' }, 'add')
  await expect(
    member.command({ type: 'kick_member', team_id: arena.id, version: 1, account_id: 'a-linh' }, 'kick'),
  ).rejects.toThrow('NOT_CAPTAIN')
  await host.command(
    {
      type: 'create_tournament',
      name: 'Night',
      community_id: 'arena',
      description: '',
      banner: '',
      rules: '',
      scope: 'INVITATION',
      format: 'DE',
      starts_at: null,
      ends_at: null,
      registration_ends_at: null,
      points_per_win: null,
    },
    'night',
  )
  const tournament_id = 'night'
  await host.command({ type: 'publish', version: 0, tournament_id }, 'publish')
  const { token } = await host.command({ type: 'issue_invitation', version: 1, tournament_id }, 'invite')
  await expect(chill.validate(tournament_id, 'wrong')).rejects.toThrow('INVALID_INVITATION')
  await expect(chill.validate(tournament_id, token!)).resolves.toMatchObject({ confirmation_required: true })
  for (const [i, x] of [arena, other].entries()) {
    const captain = i ? chill : host
    await captain.command(
      { type: 'register_team', tournament_id, team_id: x.id, token, confirm: true },
      'register' + i,
    )
    const t = await host.detail(tournament_id)
    const approve = host.command(
      {
        type: 'review_registration',
        tournament_id,
        registration_id: t.registrations[i].id,
        decision: 'approve',
        version: t.version,
      },
      'approve' + i,
    )
    if (i) await expect(approve).rejects.toThrow('TOURNAMENT_ACCOUNT_DUPLICATE')
    else await approve
  }
  expect((await host.detail(tournament_id)).registrations[1].status).toBe('pending')
})
it('ties all group members on a cyclic result until the organizer resolves it', async () => {
  const graph = compile('GROUP_KNOCKOUT', 3, 1)
  const placements: Record<string, string> = { 1: 'a', 2: 'b', 3: 'c' }
  const t = {
    graph,
    points_per_win: 3,
    placements,
    matches: graph.nodes.map((n) => ({ node_id: n.id })),
  } as EventData
  resolve(t)
  t.locked_at = 'started'
  for (const [i, m] of t.matches.slice(0, 3).entries())
    Object.assign(m, {
      finalized_at: 'done',
      winner_id: i === 1 ? m.team_b : m.team_a,
      loser_id: i === 1 ? m.team_a : m.team_b,
      score_a: i === 1 ? 0 : 1,
      score_b: i === 1 ? 1 : 0,
    })
  resolve(t)
  expect(t.standings[0].standing.unresolved).toBe(true)
  expect(t.matches[3].team_a).toBeUndefined()
  resolve(t, { 1: ['b', 'c', 'a'] })
  expect(t.matches[3]).toMatchObject({ team_a: 'b', team_b: 'c' })
})
