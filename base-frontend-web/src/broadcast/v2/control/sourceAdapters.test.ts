import { describe, expect, it } from 'vitest'
import type { RoomV2State } from '../../../api/roomModesTypes'
import type { EventData, Room as TournamentRoom } from '../../../competition/types'
import { buildRoomBroadcastSource, buildTournamentBroadcastSource } from './sourceAdapters'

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

describe('buildRoomBroadcastSource', () => {
  it('đếm slot riêng từng đội khi prepTeams xen kẽ và giữ đúng thứ tự khi live dùng roster', () => {
    const members = [
      { id: 'a1', display_name: 'Vanhh' },
      { id: 'b1', display_name: 'suthy' },
      { id: 'a2', display_name: 'Minz' },
      { id: 'b2', display_name: 'Hieukm' },
      { id: 'a3', display_name: 'Rika' },
      { id: 'b3', display_name: 'KhoaNeo' },
      { id: 'a4', display_name: 'Long2k' },
      { id: 'b4', display_name: 'TiNè' },
      { id: 'a5', display_name: 'PhucT' },
      { id: 'b5', display_name: 'Nanm' },
    ]
    const state = {
      room: { id: 'room-1', room_name: 'Phòng Test', current_round_no: 1 },
      series: null,
      members,
    } as unknown as RoomV2State

    const prepTeams = members.map((m, i) => ({
      member_id: m.id,
      team: (i % 2 === 0 ? 'a' : 'b') as 'a' | 'b',
    }))

    const splitSrc = buildRoomBroadcastSource({
      state,
      gameNo: 1,
      isBo: false,
      bo: null,
      stage: 'split',
      preparing: true,
      midway: false,
      queueIds: [],
      prepTeams,
      roster: [],
      assigns: [],
      live: undefined,
      lastPlayed: undefined,
      teamLabel: s => (s === 'a' ? 'Đội Xanh' : 'Đội Đỏ'),
    })

    const teamA = splitSrc.editing!.members.filter(m => m.side === 'a')
    const teamB = splitSrc.editing!.members.filter(m => m.side === 'b')
    expect(teamA.map(m => [m.name, m.slot])).toEqual([
      ['Vanhh', 0],
      ['Minz', 1],
      ['Rika', 2],
      ['Long2k', 3],
      ['PhucT', 4],
    ])
    expect(teamB.map(m => [m.name, m.slot])).toEqual([
      ['suthy', 0],
      ['Hieukm', 1],
      ['KhoaNeo', 2],
      ['TiNè', 3],
      ['Nanm', 4],
    ])

    // Nhánh live dùng roster (kể cả khi slot trong DB là 1..10 hoặc xen kẽ)
    const liveSrc = buildRoomBroadcastSource({
      state,
      gameNo: 1,
      isBo: true,
      bo: 3,
      stage: 'ingame',
      preparing: false,
      midway: false,
      queueIds: [],
      prepTeams: [],
      roster: [
        { member_id: 'a2', team: 'a', slot: 2 },
        { member_id: 'b2', team: 'b', slot: 7 },
        { member_id: 'a1', team: 'a', slot: 1 },
        { member_id: 'b1', team: 'b', slot: 6 },
      ],
      assigns: [],
      live: { id: 'g1', game_no: 1 } as never,
      lastPlayed: undefined,
      teamLabel: s => (s === 'a' ? 'Đội Xanh' : 'Đội Đỏ'),
    })

    expect(liveSrc.editing!.members.filter(m => m.side === 'a').map(m => [m.name, m.slot])).toEqual([
      ['Vanhh', 0],
      ['Minz', 1],
    ])
    expect(liveSrc.editing!.members.filter(m => m.side === 'b').map(m => [m.name, m.slot])).toEqual([
      ['suthy', 0],
      ['Hieukm', 1],
    ])
  })

  it('giữ đủ người trong phòng chưa chia (gather) kể cả khi queueIds chỉ chứa người từ suất 11 trở đi', () => {
    const state = {
      room: { id: 'room-gather', room_name: 'Phòng Chờ', current_round_no: 1, phase_v2: 'OPEN' },
      series: null,
      members: [
        { id: 'm1', display_name: 'Chủ phòng', status: 'active' },
        { id: 'm2', display_name: 'Người 1', status: 'active' },
        { id: 'm3', display_name: 'Người 2', status: 'active' },
        { id: 'm4', display_name: 'Đã rời', status: 'left' },
      ],
      queue: [
        { member_id: 'm3', status: 'waiting', queue_seq: 3 },
        { member_id: 'm1', status: 'waiting', queue_seq: 1 },
        { member_id: 'm2', status: 'waiting', queue_seq: 2 },
        { member_id: 'm4', status: 'waiting', queue_seq: 4 },
      ],
    } as unknown as RoomV2State

    const src = buildRoomBroadcastSource({
      state,
      gameNo: 1,
      isBo: false,
      bo: null,
      stage: 'gather',
      preparing: false,
      midway: false,
      queueIds: [],
      prepTeams: [],
      roster: [],
      assigns: [],
      live: undefined,
      lastPlayed: undefined,
      teamLabel: s => (s === 'a' ? 'Đội Xanh' : 'Đội Đỏ'),
    })

    expect(src.editing!.members).toEqual([])
    expect(src.editing!.waiting).toEqual([
      { name: 'Chủ phòng' },
      { name: 'Người 1' },
      { name: 'Người 2' },
    ])
  })

  it.each([
    { isBo: false, bo: null, status: 'game_won' },
    { isBo: true, bo: 1, status: 'series_won' },
    { isBo: true, bo: 3, status: 'series_won' },
  ])('ván chốt loạt (bo=$bo) lên sóng là $status', ({ isBo, bo, status }) => {
    const src = buildRoomBroadcastSource({
      state: {
        room: { id: 'room-1', room_name: 'Phòng Test', current_round_no: 1 },
        series: { id: 's1', complete: true, aborted: false, blue_wins: 1, red_wins: 0 },
        members: [],
      } as unknown as RoomV2State,
      gameNo: 1,
      isBo,
      bo,
      stage: 'result',
      preparing: false,
      midway: false,
      queueIds: [],
      prepTeams: [],
      roster: [],
      assigns: [],
      live: undefined,
      lastPlayed: { game_no: 1, winner: 'a' } as never,
      teamLabel: s => (s === 'a' ? 'Đội Xanh' : 'Đội Đỏ'),
    })
    expect(src.editing!.result).toMatchObject({ status, winner: 'a' })
  })
})
