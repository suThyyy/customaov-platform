import type { Side } from '../api/supabase/series'
import type { Room } from './types'

export const otherSide = (side: Side): Side => (side === 'a' ? 'b' : 'a')

/** Ván đang đấu, ván cuối khi trận đã xong, còn lại là ván kế tiếp. */
export function gameNoInView(r: Room): number {
  if (r.active_game) return r.active_game.game.game_no
  const last = r.completed_games.at(-1)?.game.game_no ?? 0
  return r.match.finalized_at ? Math.max(1, last) : last + 1
}

/** Đội ở bên xanh (chọn tướng trước). Ván chưa chọn bên thì giữ bên của ván trước, mặc định đội a. */
export function blueTeamOf(r: Room, gameNo: number): Side {
  const chosen = (r.game_sides ?? [])
    .filter((row) => row.game_no <= gameNo)
    .sort((x, y) => y.game_no - x.game_no)[0]
  return chosen?.blue_side ?? 'a'
}
