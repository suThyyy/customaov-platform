import type { Side } from '../../../api/supabase/series'
import type { DraftSlot } from '../../../broadcast/v2/contract'
import { normalizeHeroKey } from '../../../broadcast/v2/lineup/heroSearch'
import type { QuickPickPlayer, QuickPickRow } from './quickPickLogic'

/** Chơi nghiêm túc và đấu giải: tướng đội này đã chọn thì đội kia không chọn được nữa. */
export function requiresUniqueHeroes(playStyle: string | null | undefined): boolean {
  return playStyle === 'tryhard'
}

export function opponentHeroKeys(
  slots: readonly DraftSlot[],
  players: readonly QuickPickPlayer[],
  side: Side | null | undefined,
): Set<string> {
  const keys = new Set<string>()
  if (!side) return keys
  const heroById = new Map(slots.map(slot => [slot.memberId, slot.hero]))
  for (const player of players) {
    if (player.side === side) continue
    const hero = heroById.get(player.id)?.trim()
    if (hero) keys.add(normalizeHeroKey(hero))
  }
  return keys
}

/** Người chơi đang giữ tướng mà đội kia cũng có, ví dụ dữ liệu khai trước khi có luật. */
export function findMirrorConflicts(
  players: readonly QuickPickPlayer[],
  rows: readonly Pick<QuickPickRow, 'member_id' | 'hero'>[],
): Set<string> {
  const heroById = new Map(rows.map(row => [row.member_id, row.hero]))
  const keyOf = (player: QuickPickPlayer) => {
    const hero = heroById.get(player.id)?.trim()
    return hero ? normalizeHeroKey(hero) : null
  }
  const sidesByHero = new Map<string, Set<Side>>()
  for (const player of players) {
    const key = keyOf(player)
    if (!key) continue
    const sides = sidesByHero.get(key) ?? new Set<Side>()
    sidesByHero.set(key, sides.add(player.side))
  }
  return new Set(
    players
      .filter(player => {
        const key = keyOf(player)
        return key !== null && sidesByHero.get(key)?.size === 2
      })
      .map(player => player.id),
  )
}

/** Rút tướng cho hai đội sao cho không trùng nhau; null khi kho tướng không đủ. */
export function drawUniqueHeroes(
  pools: Record<Side, readonly string[]>,
  need: Record<Side, number>,
  shuffle: <T>(items: T[]) => T[],
): Record<Side, string[]> | null {
  const inB = new Set(pools.b.map(normalizeHeroKey))
  // Đội A chỉ được lấy bớt tướng chung tới mức đội B vẫn còn đủ người chọn.
  let spareShared = inB.size - need.b
  if (spareShared < 0) return null

  const a: string[] = []
  const takenByA = new Set<string>()
  for (const hero of shuffle([...pools.a])) {
    if (a.length === need.a) break
    const key = normalizeHeroKey(hero)
    if (takenByA.has(key)) continue
    if (inB.has(key)) {
      if (spareShared === 0) continue
      spareShared -= 1
    }
    takenByA.add(key)
    a.push(hero)
  }
  if (a.length < need.a) return null
  const b = shuffle(pools.b.filter(hero => !takenByA.has(normalizeHeroKey(hero)))).slice(0, need.b)
  return { a, b }
}
