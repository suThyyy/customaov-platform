import { normalizeHeroKey } from '../../../broadcast/v2/lineup/heroSearch'
import type { QuickPickPlayer, QuickPickRow } from './quickPickLogic'

export type LineupPlayer = Pick<QuickPickPlayer, 'id' | 'side'>

export const lineupKey = (rows: readonly QuickPickRow[]) =>
  rows
    .filter(row => row.hero || row.lane)
    .map(row => `${row.member_id}|${row.hero ?? ''}|${row.lane ?? ''}`)
    .sort()
    .join('\n')

/** Đặt các ô mình đổi (mine so với base) lên bản mới của máy chủ; ô nào trùng với đồng đội thì nhường bản máy chủ. */
export function mergeLineup(
  base: readonly QuickPickRow[],
  mine: readonly QuickPickRow[],
  theirs: readonly QuickPickRow[],
  players: readonly LineupPlayer[],
): QuickPickRow[] {
  const find = (rows: readonly QuickPickRow[], id: string) => rows.find(row => row.member_id === id)
  const merged = players.map(({ id, side }) => {
    const before = find(base, id), local = find(mine, id), server = find(theirs, id)
    const ownHero = (local?.hero ?? null) !== (before?.hero ?? null)
    const ownLane = (local?.lane ?? null) !== (before?.lane ?? null)
    return {
      side, ownHero, ownLane,
      row: {
        member_id: id,
        hero: (ownHero ? local?.hero : server?.hero) ?? null,
        lane: (ownLane ? local?.lane : server?.lane) ?? null,
      },
    }
  })
  const taken = new Set<string>()
  const claim = (key: string) => !taken.has(key) && Boolean(taken.add(key))
  for (const own of [false, true]) {
    for (const item of merged) {
      const { row, side } = item
      if (row.hero && item.ownHero === own && !claim(`${side}:hero:${normalizeHeroKey(row.hero)}`)) row.hero = null
      if (row.lane && item.ownLane === own && !claim(`${side}:lane:${row.lane}`)) row.lane = null
    }
  }
  return merged.map(item => item.row).filter(row => row.hero || row.lane)
}
