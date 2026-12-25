import type { RoomV2Detail, RoomV2Game, RoomV2History, RoomV2State } from '../../../api/roomModesTypes'
import { winTarget } from './roomFlow'

const HISTORY_LIMIT = 50

/** Dựng lại trạng thái phòng ngay sau một ván cũ; null khi chưa đủ dữ liệu để ghi đúng tỉ số. */
export function stateAfterGame(
  state: RoomV2State,
  detail: RoomV2Detail,
  history: readonly RoomV2History[],
): RoomV2State | null {
  const { game, series, roster } = detail
  if (!game.winner || !game.ended_at) return null

  const earlier = history
    .filter(row => row.series_id === game.series_id && row.winner && row.game_no < game.game_no)
    .sort((a, b) => a.game_no - b.game_no)
  // Danh sách chỉ trả về 50 ván mới nhất nên các ván đầu loạt có thể đã bị cắt.
  const firstNo = earlier[0]?.game_no ?? game.game_no
  if (history.length >= HISTORY_LIMIT && firstNo > 1) return null

  const games: RoomV2Game[] = [...earlier, game]
  const wins = (side: 'a' | 'b') => games.filter(row => row.winner === side).length
  const blue = wins('a')
  const red = wins('b')
  return {
    ...state,
    series: {
      ...series,
      id: game.series_id,
      blue_wins: blue,
      red_wins: red,
      complete: Math.max(blue, red) >= winTarget(series.best_of),
      aborted: false,
    },
    games,
    gamePlayers: roster.players.map(player => ({ ...player, game_id: game.id })),
  }
}
