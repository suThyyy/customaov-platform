import { DEFAULT_BALANCE_LEVEL, splitTeams5v5 } from '@customaov/team-core'
import { rankLabel } from '../../../features/quick-team/model'
import { rankScore, tierScore } from '../../../platform/store'
import type { RoomV2State } from '../../../api/roomModesTypes'
import type { GameAssignment, GameLane, Side } from '../../../api/supabase/series'
import type { RoomStep } from '../../../broadcast/v2/control/broadcastControlContext'
import { LANES as LANE_META } from '../../../broadcast/v2/control/lineup/lanes'

export type SplitTool = 'random' | 'tier' | 'rank'
export type Stage = 'gather' | 'split' | 'ingame' | 'result' | 'closed'
export type Format = 1 | 3 | 5 | 7 | null

export const LANES: [GameLane, string][] = LANE_META.map(lane => [lane.key, lane.short])
export const laneLabel = (lane: GameLane | null | undefined) => LANES.find(([id]) => id === lane)?.[1] ?? ''
export const SPLIT_TOOLS: { key: SplitTool; label: string; desc: string }[] = [
  { key: 'random', label: 'Ngẫu nhiên', desc: 'Chia ngẫu nhiên hai đội 5v5' },
  { key: 'tier', label: 'Theo Tier', desc: 'Cân theo Tier 1–5 do chủ phòng chọn' },
  { key: 'rank', label: 'Theo rank', desc: 'Cân theo bậc rank Liên Quân' },
]
export const FORMATS: { bo: Format; label: string; desc: string }[] = [
  { bo: null, label: 'Từng ván', desc: 'Mỗi ván tính riêng' },
  { bo: 3, label: 'BO3', desc: 'Đội thắng 2 ván trước là thắng' },
  { bo: 5, label: 'BO5', desc: 'Đội thắng 3 ván trước là thắng' },
  { bo: 7, label: 'BO7', desc: 'Đội thắng 4 ván trước là thắng' },
]
export const formatLabel = (bo: Format) => (bo === null ? 'Từng ván' : `BO${bo}`)
export const formatOf = (room: RoomV2State['room']): Format => (room.room_mode === 'NORMAL' ? null : room.best_of)
export const winTarget = (bo: number) => Math.floor(bo / 2) + 1

/** Declared weight of a tier key ("1"–"5") or rank id; null when not chosen. */
export function levelScore(mode: SplitTool, value: string | null | undefined): number | null {
  if (!value) return null
  return mode === 'tier' ? tierScore(value) : mode === 'rank' ? rankScore(value) : null
}
export const levelText = (mode: SplitTool, value: string | null | undefined) =>
  mode === 'tier' ? (levelScore(mode, value) !== null ? `Tier ${value}` : 'Chưa chọn') : rankLabel(value ?? '') || 'Chưa chọn'
export const missingLevels = (ids: string[], mode: SplitTool, levels: Record<string, string>) =>
  mode === 'random' ? [] : ids.filter(id => levelScore(mode, levels[id]) === null)

/** Splits exactly ten members with the Room's tool (Room keeps splitTeams5v5). */
export function splitRoster(ids: string[], mode: SplitTool, levels: Record<string, string>): Record<string, Side> {
  if (ids.length !== 10) throw new Error(`Thiếu ${10 - ids.length} người để đủ 5v5.`)
  const missing = missingLevels(ids, mode, levels)
  if (missing.length) throw new Error(`Còn ${missing.length} người chưa chọn ${mode === 'tier' ? 'Tier' : 'rank'}.`)
  const entries = ids.map(id => ({ id, score: levelScore(mode, levels[id]) ?? 0 }))
  const result = mode === 'random' ? splitTeams5v5(entries, { mode: 'random' })
    : splitTeams5v5(entries, { mode, balanceLevel: DEFAULT_BALANCE_LEVEL, scores: Object.fromEntries(entries.map(p => [p.id, p.score])), getScoreKey: p => p.id })
  const blue = new Set(result.teamA.map(p => p.id))
  return Object.fromEntries(ids.map(id => [id, blue.has(id) ? 'a' : 'b']))
}

/** Keeps existing teams and places players without a team on the side that has fewer than five. */
export function fillTeams(players: { member_id: string; team: Side | null }[]): { member_id: string; team: Side }[] {
  const count = { a: players.filter(p => p.team === 'a').length, b: players.filter(p => p.team === 'b').length }
  return players.map(p => {
    if (p.team) return { member_id: p.member_id, team: p.team }
    const team: Side = count.a <= count.b ? 'a' : 'b'
    count[team]++
    return { member_id: p.member_id, team }
  })
}

export function buildLineup(players: { member_id: string; team: Side }[], mode: SplitTool, levels: Record<string, string>) {
  return players.map(p => ({
    member_id: p.member_id, team: p.team, skill_mode: mode,
    skill_value: mode === 'random' ? null : levels[p.member_id] ?? null,
    skill_score: levelScore(mode, levels[p.member_id]),
  }))
}

export function stageOf(s: RoomV2State): Stage {
  if (s.room.status === 'closed') return 'closed'
  const phase = s.room.phase_v2
  if (phase === 'IN_GAME') return 'ingame'
  if (phase === 'OPEN') return 'gather'
  // Teams stay split after a swap, requeue or kick; players without a team fill the shorter side on start.
  if (phase === 'PREPARING') return s.currentPlayers.some(p => p.team) ? 'split' : 'gather'
  return 'result'
}

/** Room step for automatic OBS scenes; undefined when the room is closed, so nothing is aired. */
export function roomStepOf(s: RoomV2State, enteringResult: boolean): RoomStep | undefined {
  const stage = stageOf(s)
  if (stage === 'closed') return undefined
  if (stage === 'ingame') return enteringResult ? 'entering-result' : 'playing'
  if (stage !== 'result' || s.series?.aborted) return 'waiting'
  return s.games.some(g => g.winner && !g.cancelled_at) ? 'result-saved' : 'waiting'
}

/** Rows with neither lane nor hero are not saved. */
export const usedAssignments = (rows: readonly GameAssignment[]) => rows.filter(a => a.hero || a.lane)
/** Players still missing a lane or hero; 0 when nothing is declared, because an empty lineup is allowed. */
export function missingDeclarations(rows: readonly GameAssignment[]): number {
  const used = usedAssignments(rows)
  return used.length ? 10 - used.filter(a => a.hero && a.lane).length : 0
}

export function previousLanesOf(s: RoomV2State, gameId: string): Record<string, GameLane> {
  const at = s.games.findIndex(g => g.id === gameId), current = s.games[at]
  const previous = current && s.games.slice(0, at).reverse().find(g => g.series_id === current.series_id && g.winner && !g.cancelled_at)
  return Object.fromEntries((previous?.assignments ?? []).flatMap(a => a.lane ? [[a.member_id, a.lane]] : []))
}

/** Number of the current or last Game inside the current Series; cancelled Games do not count. */
export function seriesGameNumber(s: RoomV2State): number {
  const played = s.games.filter(g => !g.cancelled_at)
  if (s.room.phase_v2 === 'PREPARING') return s.preparation?.series_id ? played.length + 1 : 1
  return Math.max(1, played.length)
}

/** Opens Liên Quân on a phone. ngame1137 is the scheme declared by the Android app. */
export function openGameHref(ua: string): string {
  const play = encodeURIComponent('https://play.google.com/store/apps/details?id=com.garena.game.kgvn')
  if (/Android/.test(ua)) return `intent://open#Intent;scheme=ngame1137;package=com.garena.game.kgvn;S.browser_fallback_url=${play};end`
  if (/iPhone|iPad/.test(ua)) return 'https://apps.apple.com/vn/app/id1150288115'
  return ''
}

export function turnPreview(s:RoomV2State,keep:boolean){
  const active=new Set(s.members.filter(m=>m.status==='active').map(m=>m.id))
  const game=s.games.filter(g=>!g.cancelled_at).at(-1)
  const played=s.gamePlayers.filter(p=>p.game_id===game?.id&&active.has(p.member_id)).sort((a,b)=>a.slot-b.slot).map(p=>p.member_id)
  const waiting=s.queue.filter(q=>q.status==='waiting'&&active.has(q.member_id)&&!played.includes(q.member_id)).sort((a,b)=>a.queue_seq-b.queue_seq).map(q=>q.member_id)
  const order=[...waiting,...played]
  const team=keep?played:order.slice(0,10)
  const names=(ids:string[])=>ids.map(id=>s.members.find(m=>m.id===id)?.display_name).join(', ')||'Không có'
  return 'Vào sân · '+names(team.filter(id=>!played.includes(id)))+' / Ra sân · '+names(played.filter(id=>!team.includes(id)))+' / Còn chờ · '+names(keep?waiting:order.slice(10))
}
