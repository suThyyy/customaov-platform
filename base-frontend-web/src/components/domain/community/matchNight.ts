import { EVENT_PLAYERS, type CommunityEvent, type CommunitySession, type CommunitySessionGame, type CommunitySnapshot } from '../../../api/communityTypes'
import { FORMAT_LABEL, formatWhen, leaderboard, sessionSummary } from './communityUi'

const HOUR = 3_600_000
/** A finished night stays on the overview this long after its start time. */
const RECAP_HOURS = 12
/** An event nobody opened stops being "next" after this. */
const MISSED_HOURS = 6

export const RESULT_NOTE = 'Kết quả do chủ phòng nhập, chưa xác minh từ game.'

/** Room order: the host first, then RSVPs. The first ten play Game 1. */
export const entrantsOf = (ev: CommunityEvent) => [ev.host_id, ...ev.going.filter(id => id !== ev.host_id)]
export const seatsLeft = (ev: CommunityEvent) => Math.max(0, EVENT_PLAYERS - entrantsOf(ev).length)

export const comingEvents = (snap: CommunitySnapshot, now = new Date()) => snap.events
  .filter(e => e.status === 'scheduled' && !e.room_id && Date.parse(e.starts_at) + MISSED_HOURS * HOUR > now.getTime())
  .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))

export type NightFocus =
  | { kind: 'open' | 'next'; event: CommunityEvent }
  | { kind: 'recap'; session: CommunitySession; next?: CommunityEvent }

/** What the overview leads with: an open room, then a night that just ended, then the next event. */
export function nightFocus(snap: CommunitySnapshot, now = new Date()): NightFocus | null {
  const open = snap.events.find(e => e.status === 'scheduled' && e.room_id)
  if (open) return { kind: 'open', event: open }
  const next = comingEvents(snap, now)[0] as CommunityEvent | undefined, last = lastSession(snap)
  const age = last ? now.getTime() - Date.parse(last.played_at) : Infinity
  const soon = next && Date.parse(next.starts_at) - now.getTime() < 3 * HOUR
  if (last && age < RECAP_HOURS * HOUR && !soon) return { kind: 'recap', session: last, next }
  return next ? { kind: 'next', event: next } : null
}
export const lastSession = (snap: CommunitySnapshot): CommunitySession | undefined => snap.sessions.find(s => s.games.length)

export interface NightResult { last: CommunitySessionGame; series: boolean; blue: number; red: number; winner: 'blue' | 'red' | null }
/** BO nights keep the same two teams, so their games add up. Single games are reshuffled, so only the last one is shown. */
export function resultOf(s: CommunitySession): NightResult | null {
  const last = s.games.at(-1)
  if (!last) return null
  const blue = s.games.filter(g => g.winner === 'blue').length, red = s.games.length - blue
  const series = s.format !== 'single'
  return { last, series, blue, red, winner: !series ? last.winner : blue === red ? null : blue > red ? 'blue' : 'red' }
}

export const TEAM_LABEL = { blue: 'Đội Xanh', red: 'Đội Đỏ' } as const
export function resultText(s: CommunitySession): string {
  const r = resultOf(s)
  if (!r) return ''
  if (!r.series) return `${s.games.length} ván đã đấu`
  return r.winner ? `${TEAM_LABEL[r.winner]} thắng ${Math.max(r.blue, r.red)}–${Math.min(r.blue, r.red)}` : `Hòa ${r.blue}–${r.red}`
}

export function playerNight(s: CommunitySession, uid: string | undefined): { games: number; wins: number } {
  let games = 0, wins = 0
  for (const g of s.games) for (const side of ['blue', 'red'] as const)
    if (uid && g[side].includes(uid)) { games++; if (g.winner === side) wins++ }
  return { games, wins }
}
export function monthOf(snap: CommunitySnapshot, uid: string | undefined, now = new Date()) {
  const { rows } = leaderboard(snap, 'month', 'wins', now), i = rows.findIndex(r => r.user_id === uid)
  return i < 0 ? null : { rank: i + 1, wins: rows[i].wins, games: rows[i].games }
}

const link = (snap: CommunitySnapshot, id: string, origin: string) => `${origin}/communities/${snap.id}?event=${id}`
export function shareEventText(snap: CommunitySnapshot, ev: CommunityEvent, origin: string, now = new Date()): string {
  const left = seatsLeft(ev), waiting = entrantsOf(ev).length - EVENT_PLAYERS
  const seats = left ? `Còn ${left} chỗ` : `Đã đủ ${EVENT_PLAYERS} người${waiting > 0 ? `, ${waiting} người chờ lượt` : ''}`
  return [`${ev.name} · ${FORMAT_LABEL[ev.format]}`, `${formatWhen(ev.starts_at, now)} · ${snap.name}`, seats, link(snap, ev.id, origin)].join('\n')
}
export function shareResultText(snap: CommunitySnapshot, s: CommunitySession, origin: string, now = new Date()): string {
  const { playerCount, top } = sessionSummary(snap, s)
  return [`${s.name} · ${formatWhen(s.played_at, now)}`, `${resultText(s)} · ${playerCount} người chơi`,
    ...(top ? [`Thắng nhiều nhất: ${top.name} (${top.wins}/${top.games} ván)`] : []), RESULT_NOTE, link(snap, s.event_id, origin)].join('\n')
}

/** Blue on the first row, red on the second. */
export const teamTiles = (g: CommunitySessionGame) =>
  (['blue', 'red'] as const).flatMap(side => Array.from({ length: EVENT_PLAYERS / 2 }, (_, i) => g[side][i] as string | undefined))
