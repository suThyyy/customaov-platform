import type { Side } from '../../../api/supabase/series'
import { normalizeHeroKey } from '../../../broadcast/v2/lineup/heroSearch'
import type { QuickPickPlayer, QuickPickRow } from './quickPickLogic'

export interface GlobalBanRosterPlayer {
  member_id: string
  side: Side
}

export interface GlobalBanGameInput {
  id?: string
  seriesId?: string | null
  gameNo: number
  cancelled?: boolean
  assignments: readonly Pick<QuickPickRow, 'member_id' | 'hero'>[]
  roster: readonly GlobalBanRosterPlayer[]
}

export interface GlobalBanInput {
  bestOf: number | null | undefined
  seriesId?: string | null
  currentGameNo: number
  currentGameId?: string | null
  earlierGames: readonly GlobalBanGameInput[]
}

export interface UsedHeroEntry {
  key: string
  hero: string
  gameNos: number[]
}

export interface GlobalBanResult {
  supported: boolean
  isGame7Normal: boolean
  usedBySide: Record<Side, ReadonlyMap<string, UsedHeroEntry>>
  usedListBySide: Record<Side, UsedHeroEntry[]>
  undeclaredGameNos: number[]
}

export const GLOBAL_BAN_GAME7_LABEL = 'Ván 7: cấm chọn thường'

export function isGlobalBanBestOf(bestOf: number | null | undefined): bestOf is 3 | 5 | 7 {
  return bestOf === 3 || bestOf === 5 || bestOf === 7
}

export function computeGlobalBan(input: GlobalBanInput): GlobalBanResult {
  const empty = (supported: boolean, isGame7Normal: boolean): GlobalBanResult => ({
    supported,
    isGame7Normal,
    usedBySide: { a: new Map(), b: new Map() },
    usedListBySide: { a: [], b: [] },
    undeclaredGameNos: [],
  })

  if (!isGlobalBanBestOf(input.bestOf)) {
    return empty(false, false)
  }

  if (input.bestOf === 7 && input.currentGameNo >= 7) {
    return empty(true, true)
  }

  const relevant = input.earlierGames
    .filter(game => {
      if (game.cancelled) return false
      if (input.seriesId != null || game.seriesId != null) {
        if (game.seriesId !== input.seriesId) return false
      }
      if (input.currentGameId && game.id && game.id === input.currentGameId) return false
      return game.gameNo >= 1 && game.gameNo < input.currentGameNo
    })
    .sort((a, b) => a.gameNo - b.gameNo)

  const usedMaps: Record<Side, Map<string, UsedHeroEntry>> = {
    a: new Map(),
    b: new Map(),
  }
  const undeclaredSet = new Set<number>()

  for (const game of relevant) {
    const sideByMember = new Map<string, Side>()
    for (const player of game.roster) {
      sideByMember.set(player.member_id, player.side)
    }

    let hasHero = false
    for (const row of game.assignments) {
      const hero = row.hero?.trim()
      if (!hero) continue
      const side = sideByMember.get(row.member_id)
      if (!side) continue
      const key = normalizeHeroKey(hero)
      if (!key) continue
      hasHero = true

      const sideMap = usedMaps[side]
      const existing = sideMap.get(key)
      if (existing) {
        if (!existing.gameNos.includes(game.gameNo)) {
          existing.gameNos.push(game.gameNo)
        }
      } else {
        sideMap.set(key, { key, hero, gameNos: [game.gameNo] })
      }
    }

    if (!hasHero) {
      undeclaredSet.add(game.gameNo)
    }
  }

  for (const side of ['a', 'b'] as const) {
    for (const entry of usedMaps[side].values()) {
      entry.gameNos.sort((a, b) => a - b)
    }
  }

  return {
    supported: true,
    isGame7Normal: false,
    usedBySide: usedMaps,
    usedListBySide: {
      a: [...usedMaps.a.values()],
      b: [...usedMaps.b.values()],
    },
    undeclaredGameNos: [...undeclaredSet].sort((a, b) => a - b),
  }
}

export interface UsedHeroesOfGame {
  gameNo: number
  heroes: Record<Side, UsedHeroEntry[]>
}

export function usedHeroesByGame(globalBan: GlobalBanResult): UsedHeroesOfGame[] {
  const { a, b } = globalBan.usedListBySide
  const gameNos = [...new Set([...a, ...b].flatMap(entry => entry.gameNos))].sort((x, y) => x - y)
  const inGame = (list: readonly UsedHeroEntry[], gameNo: number) =>
    list.filter(entry => entry.gameNos.includes(gameNo))
  return gameNos.map(gameNo => ({ gameNo, heroes: { a: inGame(a, gameNo), b: inGame(b, gameNo) } }))
}

export function formatUsedGamesLabel(gameNos: readonly number[]): string {
  return `Đã dùng ván ${gameNos.join(', ')}`
}

export function formatUndeclaredGamesNotice(gameNos: readonly number[]): string | null {
  if (gameNos.length === 0) return null
  return `Ván ${gameNos.join(', ')} chưa khai tướng nên chưa tính được.`
}

export function findGlobalBanConflicts(
  players: readonly QuickPickPlayer[],
  rows: readonly Pick<QuickPickRow, 'member_id' | 'hero'>[],
  globalBan: GlobalBanResult | null | undefined,
  enabled: boolean,
): Map<string, UsedHeroEntry> {
  const conflicts = new Map<string, UsedHeroEntry>()
  if (!enabled || !globalBan || !globalBan.supported || globalBan.isGame7Normal) return conflicts

  const rowById = new Map<string, Pick<QuickPickRow, 'member_id' | 'hero'>>()
  for (const row of rows) {
    if (!rowById.has(row.member_id)) rowById.set(row.member_id, row)
  }

  for (const player of players) {
    const hero = rowById.get(player.id)?.hero?.trim()
    if (!hero) continue
    const used = globalBan.usedBySide[player.side].get(normalizeHeroKey(hero))
    if (used) conflicts.set(player.id, used)
  }

  return conflicts
}

export function availableHeroesForSide(
  heroes: readonly string[],
  side: Side,
  globalBan: GlobalBanResult | null | undefined,
  enabled: boolean,
): string[] {
  if (!enabled || !globalBan || !globalBan.supported || globalBan.isGame7Normal) {
    return [...heroes]
  }
  const used = globalBan.usedBySide[side]
  if (used.size === 0) return [...heroes]
  return heroes.filter(hero => !used.has(normalizeHeroKey(hero)))
}

export function getGlobalBanStorageKey(roomId: string | null | undefined): string | null {
  if (!roomId) return null
  return `customaov.quick-pick.global-ban.room:${roomId}`
}

export function readGlobalBanSetting(roomId: string | null | undefined): boolean {
  const key = getGlobalBanStorageKey(roomId)
  if (!key || typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeGlobalBanSetting(roomId: string | null | undefined, enabled: boolean): void {
  const key = getGlobalBanStorageKey(roomId)
  if (!key || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, enabled ? '1' : '0')
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}
