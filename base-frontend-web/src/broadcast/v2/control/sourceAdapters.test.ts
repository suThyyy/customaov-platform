import { describe, expect, it } from 'vitest'
import type { EventData, Room as TournamentRoom } from '../../../competition/types'
import { buildTournamentBroadcastSource } from './sourceAdapters'

function makeEvent(): EventData {
  return {
    id: 'tour-1',
    slug: 'cup-test',
    name: 'Cúp Test',
    format: 'single_elim',
    matches: [
      {
        node_id: 'qf1',
        room_id: 'room-t1',
        team_a: 'ta',
        team_b: 'tb',
        best_of: 3,
        scheduled_at: '2026-12-24T12:00:00.000Z',
      },
    ],
    registrations: [
      { team_id: 'ta', team_name: 'Đội Xanh', team_logo: null, roster: [] },
      { team_id: 'tb', team_name: 'Đội Đỏ', team_logo: null, roster: [] },
    ],
    standings: [],
  } as unknown as EventData
}

function makeRoom(overrides: Partial<TournamentRoom> = {}): TournamentRoom {
  return {
    room_id: 'room-t1',
    version: 1,
    phase: 'PREPARING',
    can_manage: true,
    match: {
      node_id: 'qf1',
      room_id: 'room-t1',
      team_a: 'ta',
      team_b: 'tb',
      best_of: 3,
      scheduled_at: '2026-12-24T12:00:00.000Z',
    },
    live_roster: [],
    preparation: { editable: true, players: [] },
    actual_score: { a: 0, b: 0 },
    official_score: { a: 0, b: 0 },
    can_read_games: true,
    active_game: null,
    completed_games: [],
    cancelled_games: [],
    ...overrides,
  } as unknown as TournamentRoom
}

describe('buildTournamentBroadcastSource', () => {
  it('đồng bộ gameRef và gameNumber khi đang đấu, giữa hai ván, và khi đã chốt', () => {
    const t = makeEvent()

    // Giữa hai ván (đã xong ván 1, chưa chạy ván 2) -> ván 2.
    const betweenGames = buildTournamentBroadcastSource(
      t,
      makeRoom({
        completed_games: [{ game: { game_no: 1, winner: 'a' } } as never],
      }),
    )
    expect(betweenGames.editing?.gameNumber).toBe(2)
    expect(betweenGames.editing?.context.gameRef).toBe('series-qf1:2')
    expect(betweenGames.editing?.result?.gameNumber).toBe(1)

    // Đang đấu ván 2 -> ván 2.
    const active = buildTournamentBroadcastSource(
      t,
      makeRoom({
        completed_games: [{ game: { game_no: 1, winner: 'a' } } as never],
        active_game: { game: { game_no: 2, assignments: [] }, roster: { players: [] } } as never,
      }),
    )
    expect(active.editing?.gameNumber).toBe(2)
    expect(active.editing?.context.gameRef).toBe('series-qf1:2')

    // Đã chốt sau 2 ván -> ván cuối (2).
    const finalized = buildTournamentBroadcastSource(
      t,
      makeRoom({
        match: {
          node_id: 'qf1',
          room_id: 'room-t1',
          team_a: 'ta',
          team_b: 'tb',
          best_of: 3,
          scheduled_at: '2026-12-24T12:00:00.000Z',
          finalized_at: '2026-12-24T13:00:00.000Z',
          winner_id: 'ta',
        } as never,
        completed_games: [
          { game: { game_no: 1, winner: 'a' } } as never,
          { game: { game_no: 2, winner: 'a' } } as never,
        ],
      }),
    )
    expect(finalized.editing?.gameNumber).toBe(2)
    expect(finalized.editing?.context.gameRef).toBe('series-qf1:2')

    // Đã chốt (bỏ cuộc, 0 ván xong) -> tối thiểu 1.
    const forfeit = buildTournamentBroadcastSource(
      t,
      makeRoom({
        match: {
          node_id: 'qf1',
          room_id: 'room-t1',
          team_a: 'ta',
          team_b: 'tb',
          best_of: 3,
          scheduled_at: '2026-12-24T12:00:00.000Z',
          finalized_at: '2026-12-24T13:00:00.000Z',
          winner_id: 'ta',
          result_type: 'FORFEIT',
        } as never,
        completed_games: [],
      }),
    )
    expect(forfeit.editing?.gameNumber).toBe(1)
    expect(forfeit.editing?.context.gameRef).toBe('room-t1:r1:1')
  })
})
