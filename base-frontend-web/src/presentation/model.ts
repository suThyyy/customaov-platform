import { officialScore } from '../platform/forfeit'
import type { GameAssignment, Side } from '../api/supabase/series'
import type { RoomV2State } from '../api/roomModesTypes'
import type { Room } from '../competition/types'
import { blueTeamOf, otherSide } from '../competition/sides'
import { LANES } from '../broadcast/v2/control/lineup/lanes'
import { formatLabel, formatOf, seriesGameNumber, stageOf } from '../components/domain/room-modes/roomFlow'
import type { DraftView } from '../live-draft/state'
import type { IntroMode } from './control'

export type Player = Pick<GameAssignment, 'hero' | 'lane'> & { name: string; side: Side; avatar?: string }
export type Team = { name: string; logo?: string }
export type Frame = {
  a: Team; b: Team; number: number; format: string; score?: string; players: Player[]
  bestOf?: number | null; wins?: Record<Side, number>
  winner?: Side; title?: string
}
// Identifiers are used only in the host window, never in the rendered view.
export type Feed = { revision: number; current: Frame; game?: string; results: Map<string, Frame> }

const avatars = Object.values(import.meta.glob<string>('../../asset/avatar/chi-*.jpg', {
  eager: true, import: 'default', query: '?url',
}))
export function chibi(id: string) {
  let hash = 0
  for (const char of id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  return avatars[hash % avatars.length]
}

// Strip credentials, signed links and fragments from the set of permitted media.
function publicImage(url?: string | null) {
  if (!url) return undefined
  try {
    const value = new URL(url, location.origin)
    if (value.protocol === 'https:' && !value.username && !value.password && !value.search && !value.hash)
      return value.href
  } catch { return undefined }
}

function lineup(players: { member_id: string; display_name: string; team: Side; avatar_url?: string | null }[], picks: GameAssignment[]) {
  return players.map(p => {
    const pick = picks.find(row => row.member_id === p.member_id)
    return { name: p.display_name, side: p.team, hero: pick?.hero ?? null, lane: pick?.lane ?? null,
      avatar: publicImage(p.avatar_url) }
  })
}

export function roomFeed(s: RoomV2State, a: Team, b: Team): Feed {
  const stage = stageOf(s)
  const series = s.series
  const score = officialScore(series)
  const bo = formatOf(s.room)
  const prep = stage === 'split' || stage === 'gather'
  const latest = s.games.at(-1)
  const game = !prep && latest && !latest.cancelled_at ? latest.id : undefined
  const base = { a: { name: a.name }, b: { name: b.name }, format: formatLabel(bo), bestOf: bo }
  const results = new Map<string, Frame>()
  const wins = { a: 0, b: 0 }
  const games = s.games.filter(g => g.series_id === series?.id && !g.cancelled_at)
  for (const g of games) {
    if (!g.winner || !g.ended_at) continue
    wins[g.winner]++
    const final = series?.complete && !series.aborted && !series.forfeit_loser && games.at(-1)?.id === g.id && series.best_of > 1
    results.set(g.id, { ...base, number: g.game_no, winner: g.winner,
      title: final ? 'CHIẾN THẮNG CHUNG CUỘC' : 'CHIẾN THẮNG',
      score: series && series.best_of > 1 && wins.a + wins.b === g.game_no ? wins.a + ' – ' + wins.b : undefined,
      players: lineup(s.gamePlayers.filter(p => p.game_id === g.id), g.assignments) })
  }
  return { revision: s.version, game, results, current: { ...base, number: seriesGameNumber(s),
    wins: bo && series && !prep ? score : undefined,
    score: bo && series && (!prep || s.preparation?.series_id === series.id) ? score.a + ' – ' + score.b : undefined,
    players: game && latest ? lineup(s.gamePlayers.filter(p => p.game_id === game), latest.assignments) : [] } }
}

/** Màn trình chiếu luôn vẽ `a` ở bên xanh, nên đổi chỗ hai đội khi đội b ở bên xanh. */
function mirrored(frame: Frame): Frame {
  return { ...frame, a: frame.b, b: frame.a, score: frame.score?.split(' – ').reverse().join(' – '),
    wins: frame.wins && { a: frame.wins.b, b: frame.wins.a },
    winner: frame.winner && otherSide(frame.winner),
    players: frame.players.map(p => ({ ...p, side: otherSide(p.side) })) }
}

export function tournamentFeed(r: Room, a: Team, b: Team, champion?: string | null, preparing = false): Feed {
  const base = { a: {name:a.name, logo:publicImage(a.logo)}, b: {name:b.name, logo:publicImage(b.logo)}, format: 'BO' + r.match.best_of, bestOf: r.match.best_of }
  const results = new Map<string, Frame>()
  const wins = { a: 0, b: 0 }
  const score = r.official_score.a + ' – ' + r.official_score.b
  const last = r.completed_games.at(-1)
  const onSides = (frame: Frame) => (blueTeamOf(r, frame.number) === 'a' ? frame : mirrored(frame))
  for (const {game, roster} of r.completed_games) {
    if (!game.winner) continue
    wins[game.winner]++
    const team = game.winner === 'a' ? r.match.team_a : r.match.team_b
    const final = team && r.match.finalized_at && r.match.winner_id === team && last?.game.id === game.id && r.match.result_type === 'PLAYED'
    results.set(game.id, onSides({ ...base, number: game.game_no, winner: game.winner,
      title: final && champion === team ? 'NHÀ VÔ ĐỊCH' : final ? 'CHIẾN THẮNG CHUNG CUỘC' : 'CHIẾN THẮNG',
      score: last?.game.id === game.id ? score : wins.a + wins.b === game.game_no ? wins.a + ' – ' + wins.b : undefined,
      players: lineup(roster.players, game.assignments) }))
  }
  const current = r.active_game ?? (r.match.finalized_at || (!preparing && r.phase === 'BETWEEN_GAMES') ? last : undefined)
  return { revision: r.version, results, game: current?.game.id, current: onSides({ ...base, score, wins: {...r.official_score},
    number: current?.game.game_no ?? r.completed_games.length + 1,
    players: current ? lineup(current.roster.players, current.game.assignments) : [] }) }
}

export function pairs(players: Player[]) {
  return LANES.flatMap(lane => {
    const rows = players.filter(p => p.lane === lane.key)
    return rows.length === 2 && rows[0].side !== rows[1].side && rows.every(p => p.hero)
      ? [{ lane, players: rows.sort((a,b) => a.side.localeCompare(b.side)) }] : []
  })
}

export type IntroPhase = 'ready' | 'overview' | 'pair' | 'assembly' | 'team'
export interface IntroFrame { phase: IntroPhase; pairIndex: number | null; offset: number }

// The presentation clock is independent of the timed OBS browser source.
export function intro(players: Player[], elapsed: number, mode: IntroMode = 'full'): IntroFrame {
  const count = pairs(players).length
  const full = mode === 'full'
  const laneMs = full ? 3000 : 1000
  const frame = (phase: IntroPhase, offset: number, pairIndex: number | null = null) => ({ phase, offset, pairIndex })
  if (mode === 'off') return frame('team', 0)
  if (full && elapsed < 5000) return frame('ready', elapsed)
  if (full && elapsed < 9000) return frame('overview', elapsed - 5000)
  const laneTime = elapsed - (full ? 9000 : 0)
  if (laneTime < count * laneMs) return frame('pair', laneTime % laneMs, Math.floor(laneTime / laneMs))
  const dropTime = laneTime - count * laneMs
  return full && dropTime < 3000 ? frame('assembly', dropTime) : frame('team', 0)
}

export type Scene = 1 | 'b' | 2 | 3

export type Take = { scene: 2 | 3; game: string; frame: Frame; result?: Frame }
export function capture(feed: Feed, take: Take | null, scene: 1 | 2 | 3): Take | null {
  if (scene === 1) return null
  const game = take?.game ?? feed.game
  if (!game) return take
  const result = take?.result ?? feed.results.get(game)
  if (scene === 3) return result ? { scene, game, frame: result, result } : take
  // Ván đang đấu chưa có kết quả thì lấy bản mới nhất, tránh kẹt thiếu tướng khi chốt sớm.
  const frame = take && (take.game !== feed.game || result) ? take.frame : feed.current
  return { scene, game, frame, result }
}

export interface StepMemory {
  game?: string
  hasDraft: boolean
  hasTurn: boolean
  locked: boolean
  results: ReadonlyMap<string, Frame>
}

export function initialScene(feed: Feed, draft?: DraftView | null, locked?: boolean): Scene {
  if (feed.game && feed.results.has(feed.game)) return 3
  if (locked && feed.game) return 2
  if (draft) return 'b'
  return 1
}

export function autoTransition(
  prev: StepMemory,
  feed: Feed,
  draft: DraftView | null | undefined,
  locked: boolean | undefined,
  activeGame: string | undefined,
): Scene | null {
  const hasDraft = Boolean(draft)
  const hasTurn = Boolean(draft?.turn)
  const isLocked = Boolean(locked)

  if (activeGame && feed.results.has(activeGame) && !prev.results.has(activeGame)) return 3
  if (!prev.locked && isLocked && (feed.game || activeGame)) return 2
  if (hasDraft && (!prev.hasDraft || (!prev.hasTurn && hasTurn))) return 'b'
  if (feed.game && feed.game !== prev.game && !feed.results.has(feed.game)) return 1
  return null
}
