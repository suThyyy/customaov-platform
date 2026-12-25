import type { RoomV2State } from '../api/roomModesTypes'

export function officialScore(series: RoomV2State['series']) {
  const actual = { a: series?.blue_wins ?? 0, b: series?.red_wins ?? 0 }
  return series?.forfeit_loser ? forfeitScore(series.best_of, actual, series.forfeit_loser) : actual
}

export function forfeitScore(bestOf: number, actual: { a: number; b: number }, loser: 'a' | 'b') {
  const target = Math.floor(bestOf / 2) + 1
  return { a: loser === 'a' ? actual.a : target, b: loser === 'b' ? actual.b : target }
}
