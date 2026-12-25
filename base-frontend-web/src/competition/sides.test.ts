import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Room } from './types'
import { blueTeamOf, gameNoInView } from './sides'
import { tournamentFeed } from '../presentation/model'

const player = (id: string, team: 'a' | 'b') => ({ member_id: id, display_name: id, team, slot: 1 })
const game = (game_no: number, winner?: 'a' | 'b') => ({
  game: { id: `g${game_no}`, game_no, winner, assignments: [] },
  roster: { players: [player('An', 'a'), player('Bo', 'b')] },
})
const room = (over: Partial<Room>): Room => ({
  room_id: 'r', version: 1, phase: 'BETWEEN_GAMES', can_manage: true,
  match: { node_id: 'n', tournament_id: 't', team_a: 'ta', team_b: 'tb', best_of: 5, score_a: 0, score_b: 0 },
  live_roster: [], preparation: { editable: true, players: [] },
  actual_score: { a: 0, b: 0 }, official_score: { a: 0, b: 0 }, can_read_games: true,
  active_game: null, completed_games: [], cancelled_games: [], ...over,
})

describe('blue side of a game', () => {
  it('defaults to team a and carries the last choice over to later games', () => {
    expect(blueTeamOf(room({}), 1)).toBe('a')
    const r = room({ game_sides: [{ game_no: 4, blue_side: 'a' }, { game_no: 2, blue_side: 'b' }] })
    expect([1, 2, 3, 4, 5].map((no) => blueTeamOf(r, no))).toEqual(['a', 'b', 'b', 'a', 'a'])
  })

  it('looks at the running game, then the next one, then the last one of a finished match', () => {
    expect(gameNoInView(room({}))).toBe(1)
    expect(gameNoInView(room({ completed_games: [game(1, 'a')] }))).toBe(2)
    expect(gameNoInView(room({ completed_games: [game(1, 'a')], active_game: game(2) }))).toBe(2)
    const done = room({ completed_games: [game(1, 'a')] })
    expect(gameNoInView({ ...done, match: { ...done.match, finalized_at: 'x' } })).toBe(1)
  })
})

it('draws the presentation from the blue side of each game', () => {
  const r = room({
    completed_games: [game(1, 'a')], active_game: game(2), phase: 'IN_GAME',
    official_score: { a: 1, b: 0 }, game_sides: [{ game_no: 2, blue_side: 'b' }],
  })
  const feed = tournamentFeed(r, { name: 'Team A' }, { name: 'Team B' })
  expect(feed.results.get('g1')).toMatchObject({ a: { name: 'Team A' }, winner: 'a', score: '1 – 0' })
  expect(feed.current).toMatchObject({
    a: { name: 'Team B' }, b: { name: 'Team A' }, score: '0 – 1', wins: { a: 0, b: 1 },
    players: [{ name: 'An', side: 'b' }, { name: 'Bo', side: 'a' }],
  })
})

describe('supabase adapter', () => {
  const rpc = vi.fn()
  beforeEach(() => {
    vi.resetModules()
    rpc.mockReset()
    vi.doMock('../api', () => ({ DATA_SOURCE: 'supabase' }))
    vi.doMock('../api/supabase/client', () => ({ getSupabaseClient: () => ({ rpc }) }))
  })
  const load = async () => (await import('./api')).competition({ id: 'me', name: 'Me', role: 'user' })

  it('keeps working without side selection when the migration is not applied, and asks only once', async () => {
    rpc.mockImplementation(async (name: string) => name === 'read_competition_room'
      ? { data: room({}), error: null }
      : { data: null, error: { code: 'PGRST202', message: 'missing' } })
    const api = await load()
    expect((await api.readRoom('r')).game_sides).toBeUndefined()
    await api.readRoom('r')
    expect(rpc.mock.calls.filter(([name]) => name === 'read_competition_game_sides')).toHaveLength(1)
  })

  it('reads the sides with the room', async () => {
    const sides = [{ game_no: 1, blue_side: 'b' }]
    rpc.mockImplementation(async (name: string) => ({ data: name === 'read_competition_room' ? room({}) : sides, error: null }))
    expect((await (await load()).readRoom('r')).game_sides).toEqual(sides)
  })
})
