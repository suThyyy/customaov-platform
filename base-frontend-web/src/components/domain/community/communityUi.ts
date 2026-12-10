import { RANK_CATALOG } from '../../../features/quick-team/model'
import { LANES } from '../room-modes/roomFlow'
import { EVENT_ROOM_OPEN_MINUTES, type CommunityEvent, type CommunityEventFormat, type CommunityJoinMode, type CommunityRole, type CommunitySession, type CommunitySnapshot } from '../../../api/communityTypes'

export const JOIN_MODE_LABEL: Record<CommunityJoinMode, string> = { open: 'Tham gia ngay', approval: 'Cần duyệt', invite: 'Chỉ qua lời mời' }
export const JOIN_MODE_DESC: Record<CommunityJoinMode, string> = {
  open: 'Bất kỳ người chơi nào đã đăng nhập đều có thể vào cộng đồng ngay lập tức.',
  approval: 'Người mới gửi yêu cầu, chủ hoặc quản trị viên xem và duyệt vào cộng đồng.',
  invite: 'Phù hợp cho nhóm kín; chỉ người được mời mới có thể tham gia.',
}
export const ROLE_LABEL: Record<CommunityRole, string> = { owner: 'Chủ', admin: 'Quản trị', member: 'Thành viên' }
export const FORMAT_LABEL: Record<CommunityEventFormat, string> = { single: 'Từng ván', bo3: 'BO3', bo5: 'BO5', bo7: 'BO7' }
export const FORMAT_DESC: Record<CommunityEventFormat, string> = {
  single: 'Mỗi ván tính riêng', bo3: 'Đội thắng 2 ván trước là thắng', bo5: 'Đội thắng 3 ván trước là thắng', bo7: 'Đội thắng 4 ván trước là thắng',
}
export const DEFAULT_RULES = [
  '1. Tôn trọng đồng đội, giữ không khí giao lưu văn minh.',
  '2. Vào phòng trước giờ hẹn 10 phút khi đã đăng ký kèo.',
  '3. Không đăng nội dung quảng cáo hoặc đường dẫn không liên quan.',
].join('\n')

export const rankName = (id: string | null) => (id ? RANK_CATALOG.find(r => r[0] === id)?.[1] ?? '' : '')
export const laneName = (id: string | null) => (id ? LANES.find(([k]) => k === id)?.[1] ?? '' : '')
export const nameOf = (snap: CommunitySnapshot, id: string) => snap.people.find(p => p.user_id === id)?.display_name ?? 'Thành viên'

const pad = (n: number) => String(n).padStart(2, '0')
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const dayDiff = (d: Date, now: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
export const timeOf = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const fullDate = (iso: string) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` }
/** "Hôm nay · 20:30", "Ngày mai · 20:30", "T6 11/12 · 20:30". */
export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso), diff = dayDiff(d, now)
  const day = diff === 0 ? 'Hôm nay' : diff === 1 ? 'Ngày mai' : diff === -1 ? 'Hôm qua' : `${WEEKDAYS[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
  return `${day} · ${timeOf(iso)}`
}
/** Relative time for posts and comments. */
export function ago(iso: string, now = new Date()): string {
  const min = Math.round((now.getTime() - Date.parse(iso)) / 60_000)
  if (min < 1) return 'Vừa xong'
  if (min < 60) return `${min} phút trước`
  const diff = dayDiff(new Date(iso), now)
  if (diff === 0) return `Hôm nay, ${timeOf(iso)}`
  if (diff === -1) return `Hôm qua, ${timeOf(iso)}`
  return `${-diff} ngày trước`
}
export function countdown(iso: string, now = new Date()): string {
  const min = Math.round((Date.parse(iso) - now.getTime()) / 60_000)
  if (min <= 0) return 'Đã đến giờ'
  if (min < 60) return `Còn ${min} phút`
  if (min < 24 * 60) return `Còn ${Math.floor(min / 60)} giờ${min % 60 ? ` ${min % 60} phút` : ''}`
  return `Còn ${Math.round(min / 1440)} ngày`
}
/** Value for <input type="datetime-local"> in local time. */
export const toLocalInput = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }

export const isManagerRole = (role: CommunityRole | null) => role === 'owner' || role === 'admin'
export function rsvpOf(ev: CommunityEvent, uid: string | undefined): { kind: 'going'; slot: number } | { kind: 'reserve' } | { kind: 'none' } {
  if (!uid) return { kind: 'none' }
  const i = ev.going.indexOf(uid)
  if (i >= 0) return { kind: 'going', slot: i + 1 }
  return ev.reserve.includes(uid) ? { kind: 'reserve' } : { kind: 'none' }
}
/** Mirrors open_event_room: host and Owner/Admin any time; RSVP'd members from 15 minutes before. */
export function canOpenRoom(snap: CommunitySnapshot, ev: CommunityEvent, uid: string | undefined, now = new Date()): 'yes' | 'later' | 'no' {
  if (!uid || !snap.my_role || ev.status !== 'scheduled') return 'no'
  if (isManagerRole(snap.my_role) || ev.host_id === uid) return 'yes'
  if (rsvpOf(ev, uid).kind === 'none') return 'no'
  return Date.parse(ev.starts_at) - now.getTime() <= EVENT_ROOM_OPEN_MINUTES * 60_000 ? 'yes' : 'later'
}
export const upcomingEvents = (snap: CommunitySnapshot) => snap.events.filter(e => e.status === 'scheduled')
export const pendingTasks = (snap: CommunitySnapshot) =>
  snap.requests.length + snap.posts.filter(p => p.status === 'pending').length + snap.posts.filter(p => p.status === 'published' && p.reports.length > 0).length

export interface LeaderRow { user_id: string; name: string; games: number; wins: number; rate: number }
export function sessionsIn(sessions: CommunitySession[], period: 'month' | 'all', now = new Date()) {
  return period === 'all' ? sessions : sessions.filter(s => { const d = new Date(s.played_at); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() })
}
/** Ranking from confirmed games: members only, sorted by wins (or games), then win rate, then name. */
export function leaderboard(snap: CommunitySnapshot, period: 'month' | 'all', sortBy: 'wins' | 'games', now = new Date()): { rows: LeaderRow[]; totalGames: number } {
  const members = new Set(snap.members.map(m => m.user_id)), stats = new Map<string, LeaderRow>()
  let totalGames = 0
  for (const s of sessionsIn(snap.sessions, period, now)) for (const g of s.games) {
    totalGames++
    const winners = new Set(g.winner === 'blue' ? g.blue : g.red)
    for (const id of [...g.blue, ...g.red]) {
      if (!members.has(id)) continue
      const row = stats.get(id) ?? { user_id: id, name: nameOf(snap, id), games: 0, wins: 0, rate: 0 }
      row.games++; if (winners.has(id)) row.wins++
      stats.set(id, row)
    }
  }
  const rows = [...stats.values()].map(r => ({ ...r, rate: Math.round((r.wins / r.games) * 100) }))
    .sort((a, b) => (sortBy === 'wins' ? b.wins - a.wins || b.rate - a.rate : b.games - a.games || b.wins - a.wins) || a.name.localeCompare(b.name, 'vi'))
  return { rows, totalGames }
}
export function sessionSummary(snap: CommunitySnapshot, s: CommunitySession) {
  const players = new Set<string>(), wins = new Map<string, number>(), games = new Map<string, number>()
  for (const g of s.games) {
    const winners = g.winner === 'blue' ? g.blue : g.red
    for (const id of [...g.blue, ...g.red]) { players.add(id); games.set(id, (games.get(id) ?? 0) + 1) }
    for (const id of winners) wins.set(id, (wins.get(id) ?? 0) + 1)
  }
  let top: { name: string; wins: number; games: number } | null = null
  for (const [id, w] of wins) if (!top || w > top.wins) top = { name: nameOf(snap, id), wins: w, games: games.get(id) ?? w }
  return { playerCount: players.size, gameCount: s.games.length, top }
}
