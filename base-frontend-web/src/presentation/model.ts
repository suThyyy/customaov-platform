import { officialScore } from '../platform/forfeit'
import type { GameAssignment, Side } from '../api/supabase/series'
import type { RoomV2State } from '../api/roomModesTypes'
import type { Room } from '../competition/types'
import { blueTeamOf, otherSide } from '../competition/sides'
import { LANES } from '../broadcast/v2/control/lineup/lanes'
import { formatLabel, formatOf, seriesGameNumber, stageOf } from '../components/domain/room-modes/roomFlow'
import type { DraftView } from '../live-draft/state'
import type { IntroMode } from './control'

export type Player = Pick<GameAssignment, 'hero' | 'lane'> & { name: string; side: Side; avatar?: string; photo?: string }
export type Team = { name: string; logo?: string }
export type Frame = {
  a: Team; b: Team; number: number; format: string; score?: string; players: Player[]
  bestOf?: number | null; wins?: Record<Side, number>
  winner?: Side; title?: string
}
// Identifiers are used only in the host window, never in the rendered view.
export type Feed = {
  revision: number; current: Frame; game?: string; results: Map<string, Frame>
  /** `game` là ván vừa xong, còn `current` đã là ván kế tiếp chưa bắt đầu. */
  upNext?: boolean
  /** Chọn cặp tranh nền: cùng seed và turn luôn ra cùng một cặp, hai turn liền nhau khác cặp. */
  artSeed: string; artTurn: number
}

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

/**
 * Số thứ tự ván trong cả phòng. `games` chỉ chứa ván của loạt mới nhất nên không đếm được,
 * vì vậy mỗi loạt chiếm sẵn số ván của BO dài nhất; `best_of` đổi được giữa chừng nên không dùng làm bước nhảy.
 * Vòng là 0 khi phòng chưa chuẩn bị ván nào.
 */
const LONGEST_SERIES = 7
function roomTurn(s: RoomV2State) {
  return (Math.max(1, s.room.current_round_no) - 1) * LONGEST_SERIES + seriesGameNumber(s)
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
    const scored = Boolean(series && series.best_of > 1 && wins.a + wins.b === g.game_no)
    const final = series?.complete && !series.aborted && !series.forfeit_loser && games.at(-1)?.id === g.id && series.best_of > 1
    results.set(g.id, { ...base, number: g.game_no, winner: g.winner,
      title: final ? 'CHIẾN THẮNG CHUNG CUỘC' : 'CHIẾN THẮNG',
      score: scored ? wins.a + ' – ' + wins.b : undefined, wins: scored ? { ...wins } : undefined,
      players: lineup(s.gamePlayers.filter(p => p.game_id === g.id), g.assignments) })
  }
  return { revision: s.version, game, results, artSeed: s.room.id, artTurn: roomTurn(s), current: { ...base, number: seriesGameNumber(s),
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
    const tally = last?.game.id === game.id ? r.official_score : wins.a + wins.b === game.game_no ? wins : undefined
    results.set(game.id, onSides({ ...base, number: game.game_no, winner: game.winner,
      title: final && champion === team ? 'NHÀ VÔ ĐỊCH' : final ? 'CHIẾN THẮNG CHUNG CUỘC' : 'CHIẾN THẮNG',
      score: tally && tally.a + ' – ' + tally.b, wins: tally && { ...tally },
      players: lineup(roster.players, game.assignments) }))
  }
  const current = r.active_game ?? (r.match.finalized_at ? last : undefined)
  const upNext = !current && !preparing && r.phase === 'BETWEEN_GAMES' && Boolean(last)
  const number = current?.game.game_no ?? r.completed_games.length + 1
  return { revision: r.version, results, upNext, game: (current ?? (upNext ? last : undefined))?.game.id, artSeed: r.room_id, artTurn: number,
    current: onSides({ ...base, score, wins: {...r.official_score}, number,
    players: current ? lineup(current.roster.players, current.game.assignments) : [] }) }
}

export function pairs(players: Player[]) {
  return LANES.flatMap(lane => {
    const rows = players.filter(p => p.lane === lane.key)
    return rows.length === 2 && rows[0].side !== rows[1].side && rows.every(p => p.hero)
      ? [{ lane, players: rows.sort((a,b) => a.side.localeCompare(b.side)) }] : []
  })
}

export type IntroPhase = 'ready' | 'pair' | 'assembly' | 'team'
/** `leaving`: hai nửa màn mở trận đang tách ra, phủ lên cảnh kế tiếp. */
export interface IntroFrame { phase: IntroPhase; pairIndex: number | null; offset: number; leaving: boolean }

const READY_MS = 5000
const LEAVE_MS = 700
const ASSEMBLY_MS = 3000
export const laneDuration = (mode: IntroMode) => mode === 'fast' ? 1000 : 3000

// The presentation clock is independent of the timed OBS browser source.
export function intro(players: Player[], elapsed: number, mode: IntroMode = 'full'): IntroFrame {
  const full = mode === 'full'
  const laneMs = laneDuration(mode)
  const laneTime = elapsed - (full ? READY_MS : 0)
  const frame = (phase: IntroPhase, offset: number, pairIndex: number | null = null) =>
    ({ phase, offset, pairIndex, leaving: full && laneTime >= 0 && laneTime < LEAVE_MS })
  if (mode === 'off') return frame('team', 0)
  if (laneTime < 0) return frame('ready', elapsed)
  const lanesMs = pairs(players).length * laneMs
  if (laneTime < lanesMs) return frame('pair', laneTime % laneMs, Math.floor(laneTime / laneMs))
  const dropTime = laneTime - lanesMs
  return full && dropTime < ASSEMBLY_MS ? frame('assembly', dropTime) : frame('team', 0)
}

export type Scene = 1 | 'b' | 2 | 3

export type Take = { scene: 2 | 3; game: string; frame: Frame; result?: Frame }
export function capture(feed: Feed, take: Take | null, scene: 1 | 2 | 3): Take | null {
  if (scene === 1) return null
  // Ván kế tiếp chưa bắt đầu thì không có đội hình nào đúng để mở.
  if (scene === 2 && !feed.game) return take
  const game = take?.game ?? feed.game
  if (!game) return take
  const result = take?.result ?? feed.results.get(game)
  if (scene === 3) return result ? { scene, game, frame: result, result } : take
  // Ván đang đấu chưa có kết quả thì lấy bản mới nhất, tránh kẹt thiếu tướng khi chốt sớm.
  const frame = take && (take.game !== feed.game || result) ? take.frame : feed.current
  return { scene, game, frame, result }
}

/** Giữa hai ván vẫn chiếu lại được kết quả ván vừa xong, kể cả sau khi về màn chờ. */
export function lastResult(feed: Feed): Take | null {
  if (feed.game) return null
  const last = [...feed.results].at(-1)
  return last ? { scene: 3, game: last[0], frame: last[1], result: last[1] } : null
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
  if (!prev.locked && isLocked && feed.game) return 2
  if (hasDraft && (!prev.hasDraft || (!prev.hasTurn && hasTurn))) return 'b'
  if (feed.game && feed.game !== prev.game && !feed.results.has(feed.game)) return 1
  return null
}
