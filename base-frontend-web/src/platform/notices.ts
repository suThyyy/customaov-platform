import type { Maintenance, Restriction } from '../api/platformPublic'

/** "21:30 05/12"; the browser's own short format joins day and month with a dash. */
export const shortTime = (iso: string) => {
  const d = new Date(iso), two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}`
}
const DURATION: Record<number, string> = { 20: '20 phút', 60: '1 giờ', 180: '3 giờ' }
export function maintenanceText(m: Maintenance, clock: number): string {
  const length = `dự kiến ${DURATION[m.minutes] ?? `${m.minutes} phút`}`, wait = Date.parse(m.starts_at) - clock
  return wait > 0 ? `Bảo trì bắt đầu sau ${Math.ceil(wait / 60_000)} phút, ${length}` : `Đang bảo trì, ${length}`
}
export const restrictionText = (r: Restriction) =>
  `${r.kind === 'mute' ? 'Bạn đang bị cấm đăng bài và bình luận' : 'Tài khoản của bạn đang bị khóa, chỉ xem được'}${r.until ? ` đến ${shortTime(r.until)}` : ''}. Lý do: ${r.reason}`
