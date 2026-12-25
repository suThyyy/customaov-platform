import { officialScore } from '../../../platform/forfeit'
import type { RoomV2State } from '../../../api/roomModesTypes'
import type { GameAssignment, GameLane, Side } from '../../../api/supabase/series'
import { teamName, type EventData, type Room as TournamentRoom } from '../../../competition/types'
import type { BroadcastSource, BroadcastSourceMatch } from '../api/mockBroadcast'
import type { Lane, MatchOption } from '../contract'

const VALID_LANES = new Set<Lane>(['top', 'jungle', 'mid', 'adc', 'support'])

function toLane(value: GameLane | string | null | undefined): Lane | null {
  return value && VALID_LANES.has(value as Lane) ? (value as Lane) : null
}

export interface RoomSourceInput {
  state: RoomV2State
  gameNo: number
  isBo: boolean
  bo: number | null
  stage: 'gather' | 'split' | 'ingame' | 'result' | 'closed'
  preparing: boolean
  midway: boolean
  queueIds: string[]
  prepTeams: { member_id: string; team: Side }[]
  roster: { member_id: string; team: Side; slot: number }[]
  assigns: GameAssignment[]
  live: RoomV2State['games'][number] | undefined
  lastPlayed: RoomV2State['games'][number] | undefined
  teamLabel: (side: Side) => string
  authorized?: boolean
}

export function buildRoomBroadcastSource(input: RoomSourceInput): BroadcastSource {
  const {
    state,
    gameNo,
    isBo,
    bo,
    stage,
    preparing,
    midway,
    queueIds,
    prepTeams,
    roster,
    assigns,
    live,
    lastPlayed,
    teamLabel,
    authorized = true,
  } = input

  const roomId = state.room.id
  const series = state.series
  const nameOf = (id: string) => state.members.find((m) => m.id === id)?.display_name ?? 'Người chơi'
  const assignOf = (id: string) => assigns.find((a) => a.member_id === id)

  const tempGameRef = `${roomId}:r${state.room.current_round_no}:${gameNo}`
  const gameRef = series ? `${series.id}:${gameNo}` : tempGameRef
  const previousGameRef = series && gameNo === 1 ? tempGameRef : null

  const split = stage !== 'gather'
  let sourcePlayers: { member_id: string; team: Side; slot: number }[] = []
  if (live) {
    const nextSlot: Record<Side, number> = { a: 0, b: 0 }
    sourcePlayers = [...roster]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        member_id: p.member_id,
        team: p.team,
        slot: nextSlot[p.team]++,
      }))
  } else if (split) {
    const nextSlot: Record<Side, number> = { a: 0, b: 0 }
    sourcePlayers = prepTeams.map((p) => ({
      member_id: p.member_id,
      team: p.team,
      slot: nextSlot[p.team]++,
    }))
  }

  const members: BroadcastSourceMatch['members'] = sourcePlayers.map((p) => {
    const a = assignOf(p.member_id)
    return {
      memberId: p.member_id,
      side: p.team,
      slot: p.slot,
      name: nameOf(p.member_id),
      lane: toLane(a?.lane),
      hero: a?.hero ?? null,
    }
  })

  // Phòng chưa chia (gather): RoomModesConsole truyền queueIds = waiting.slice(10) nên đọc đủ từ state.queue.
  const waitingIds =
    !split && Array.isArray(state.queue) && state.queue.length > 0
      ? [...state.queue]
          .filter(
            (q) =>
              q.status === 'waiting' &&
              state.members.some((m) => m.id === q.member_id && m.status === 'active'),
          )
          .sort((a, b) => a.queue_seq - b.queue_seq)
          .map((q) => q.member_id)
      : queueIds
  const waiting = waitingIds.map((id) => ({ name: nameOf(id) }))

  const lastPlayedRef =
    lastPlayed && series ? `${series.id}:${lastPlayed.game_no}` : tempGameRef
  let result: BroadcastSourceMatch['result'] = null
  if (stage === 'result' && lastPlayed?.winner) {
    result = {
      context: { roomId, gameRef: lastPlayedRef },
      gameNumber: series?.forfeit_loser ? null : lastPlayed.game_no,
      status: isBo && series?.complete && !series.aborted ? 'series_won' : 'game_won',
      winner: series?.forfeit_loser ? (series.forfeit_loser === 'a' ? 'b' : 'a') : lastPlayed.winner,
    }
  } else if (live) {
    result = {
      context: { roomId, gameRef },
      gameNumber: gameNo,
      status: 'pending',
    }
  } else if (lastPlayed?.winner) {
    result = {
      context: { roomId, gameRef: lastPlayedRef },
      gameNumber: lastPlayed.game_no,
      status: 'game_won',
      winner: lastPlayed.winner,
    }
  }

  const score = officialScore(series)
  const winsA = isBo ? (preparing && !midway ? 0 : score.a) : null
  const winsB = isBo ? (preparing && !midway ? 0 : score.b) : null

  return {
    channelId: `room:${roomId}`,
    kind: 'room',
    label: state.room.room_name,
    tournamentId: null,
    authorized,
    matches: [],
    editing: {
      context: { roomId, gameRef },
      previousGameRef,
      roundLabel: null,
      mode: isBo ? 'COMPETITIVE' : 'NORMAL',
      bestOf: isBo ? (bo ?? 3) : null,
      gameNumber: gameNo,
      teams: {
        a: { label: teamLabel('a'), wins: winsA },
        b: { label: teamLabel('b'), wins: winsB },
      },
      members,
      waiting,
      result,
    },
  }
}

export function buildTournamentBroadcastSource(
  t: EventData,
  r: TournamentRoom,
): BroadcastSource {
  const m = r.match
  const g = r.active_game
  const lastCompleted = r.completed_games.at(-1)
  const gameNo = g
    ? g.game.game_no
    : m.finalized_at
      ? Math.max(1, lastCompleted?.game.game_no ?? r.completed_games.length)
      : r.completed_games.length + 1
  const tempRef = `${r.room_id}:r1:${gameNo}`
  const seriesId = `series-${m.node_id}`
  const gameRef = g || r.completed_games.length > 0 ? `${seriesId}:${gameNo}` : tempRef
  const previousGameRef = g && gameNo === 1 ? tempRef : null

  const labelOf = (s: Side) => teamName(t, s === 'a' ? m.team_a : m.team_b)

  const members: BroadcastSourceMatch['members'] = g
    ? g.roster.players.map((p) => {
        const assign = g.game.assignments?.find((a) => a.member_id === p.member_id)
        return {
          memberId: p.account_id ?? p.member_id,
          side: p.team,
          slot: p.slot,
          name: p.display_name,
          lane: toLane(assign?.lane),
          hero: assign?.hero ?? null,
        }
      })
    : r.preparation.players.map((p) => {
        const person = r.live_roster.find((x) => x.account_id === p.account_id)
        return {
          memberId: p.account_id,
          side: p.side,
          slot: p.slot,
          name: person?.display_name ?? 'Tuyển thủ',
          lane: null,
          hero: null,
        }
      })

  let result: BroadcastSourceMatch['result'] = null
  if (m.finalized_at && m.winner_id) {
    const winSide: Side | null =
      m.winner_id === m.team_a ? 'a' : m.winner_id === m.team_b ? 'b' : null
    if (winSide) {
      result = {
        context: {
          roomId: r.room_id,
          gameRef: lastCompleted ? `${seriesId}:${lastCompleted.game.game_no}` : gameRef,
        },
        gameNumber: m.result_type === 'FORFEIT' ? null : (lastCompleted?.game.game_no ?? null),
        status: 'series_won',
        winner: winSide,
      }
    }
  } else if (g) {
    result = {
      context: { roomId: r.room_id, gameRef },
      gameNumber: g.game.game_no,
      status: 'pending',
    }
  } else if (lastCompleted?.game.winner) {
    result = {
      context: { roomId: r.room_id, gameRef: `${seriesId}:${lastCompleted.game.game_no}` },
      gameNumber: lastCompleted.game.game_no,
      status: 'game_won',
      winner: lastCompleted.game.winner,
    }
  }

  const editing: BroadcastSourceMatch = {
    context: { roomId: r.room_id, gameRef },
    previousGameRef,
    roundLabel: m.node_id.split(':').pop() ?? m.node_id,
    mode: 'COMPETITIVE',
    bestOf: m.best_of,
    gameNumber: gameNo,
    teams: {
      a: { label: labelOf('a'), wins: r.official_score.a },
      b: { label: labelOf('b'), wins: r.official_score.b },
    },
    members,
    waiting: [],
    result,
  }

  const matches: MatchOption[] = t.matches.map((item) => ({
    roomId: item.room_id ?? null,
    nodeId: item.node_id,
    label: item.node_id.split(':').pop() ?? item.node_id,
    teamA: item.team_a ? teamName(t, item.team_a) : null,
    teamB: item.team_b ? teamName(t, item.team_b) : null,
    bestOf: item.best_of,
    finalized: Boolean(item.finalized_at),
  }))

  const matchesByRoomId: Record<string, BroadcastSourceMatch> = {
    [r.room_id]: editing,
  }
  for (const item of t.matches) {
    if (!item.room_id || item.room_id === r.room_id) continue
    const itemSeries = `series-${item.node_id}`
    const itemWinSide: Side | null =
      item.winner_id === item.team_a ? 'a' : item.winner_id === item.team_b ? 'b' : null
    matchesByRoomId[item.room_id] = {
      context: { roomId: item.room_id, gameRef: `${itemSeries}:1` },
      roundLabel: item.node_id.split(':').pop() ?? item.node_id,
      mode: 'COMPETITIVE',
      bestOf: item.best_of,
      gameNumber: 1,
      teams: {
        a: { label: item.team_a ? teamName(t, item.team_a) : 'Đội A', wins: 0 },
        b: { label: item.team_b ? teamName(t, item.team_b) : 'Đội B', wins: 0 },
      },
      members: [],
      waiting: [],
      result:
        item.finalized_at && itemWinSide
          ? {
              context: { roomId: item.room_id, gameRef: `${itemSeries}:1` },
              gameNumber: null,
              status: 'series_won',
              winner: itemWinSide,
            }
          : null,
    }
  }

  return {
    channelId: `tournament:${t.id}`,
    kind: 'tournament',
    label: t.name,
    tournamentId: t.id,
    authorized: r.can_manage,
    editing,
    matches,
    matchesByRoomId,
  }
}
