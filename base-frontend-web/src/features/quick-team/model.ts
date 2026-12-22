import { DEFAULT_TIER_SCORES, splitOptimal5v5, type RandomSource, type TeamSplitMode } from '@customaov/team-core'

// Exact default RANK_CATALOG from the reference script.js; these are declared weights, not MMR.
export const RANK_CATALOG = [
  ['dong-iii', 'Đồng III', 1], ['dong-ii', 'Đồng II', 2], ['dong-i', 'Đồng I', 3],
  ['bac-iii', 'Bạc III', 4], ['bac-ii', 'Bạc II', 5], ['bac-i', 'Bạc I', 6],
  ['vang-iv', 'Vàng IV', 7], ['vang-iii', 'Vàng III', 8], ['vang-ii', 'Vàng II', 9], ['vang-i', 'Vàng I', 10],
  ['bach-kim-v', 'Bạch Kim V', 11], ['bach-kim-iv', 'Bạch Kim IV', 12], ['bach-kim-iii', 'Bạch Kim III', 13], ['bach-kim-ii', 'Bạch Kim II', 14], ['bach-kim-i', 'Bạch Kim I', 15],
  ['kim-cuong-v', 'Kim Cương V', 16], ['kim-cuong-iv', 'Kim Cương IV', 17], ['kim-cuong-iii', 'Kim Cương III', 18], ['kim-cuong-ii', 'Kim Cương II', 19], ['kim-cuong-i', 'Kim Cương I', 20],
  ['tinh-anh-v', 'Tinh Anh V', 21], ['tinh-anh-iv', 'Tinh Anh IV', 22], ['tinh-anh-iii', 'Tinh Anh III', 23], ['tinh-anh-ii', 'Tinh Anh II', 24], ['tinh-anh-i', 'Tinh Anh I', 25],
  ['cao-thu', 'Cao Thủ', 28], ['dai-cao-thu-iv', 'Đại Cao Thủ IV', 30], ['dai-cao-thu-iii', 'Đại Cao Thủ III', 32], ['dai-cao-thu-ii', 'Đại Cao Thủ II', 34], ['dai-cao-thu-i', 'Đại Cao Thủ I', 36], ['chien-tuong', 'Chiến Tướng', 40], ['chien-than', 'Chiến Thần', 45],
] as const

export const TIER_META = [
  { key: '1', label: 'Tier 1', desc: 'Mạnh nhất · gánh đội' },
  { key: '2', label: 'Tier 2', desc: 'Khá mạnh · ổn định' },
  { key: '3', label: 'Tier 3', desc: 'Trung bình · đều tay' },
  { key: '4', label: 'Tier 4', desc: 'Cơ bản · chơi giao lưu' },
  { key: '5', label: 'Tier 5', desc: 'Mới chơi · cần hỗ trợ' },
] as const

/** Two-step rank picker: a group, then its division. Single-step groups have `single`. */
export const RANK_GROUPS: { key: string; label: string; single?: string; items: [string, string][] }[] = [
  { key: 'dong', label: 'Đồng', items: [['dong-iii', 'III'], ['dong-ii', 'II'], ['dong-i', 'I']] },
  { key: 'bac', label: 'Bạc', items: [['bac-iii', 'III'], ['bac-ii', 'II'], ['bac-i', 'I']] },
  { key: 'vang', label: 'Vàng', items: [['vang-iv', 'IV'], ['vang-iii', 'III'], ['vang-ii', 'II'], ['vang-i', 'I']] },
  { key: 'bach-kim', label: 'Bạch Kim', items: [['bach-kim-v', 'V'], ['bach-kim-iv', 'IV'], ['bach-kim-iii', 'III'], ['bach-kim-ii', 'II'], ['bach-kim-i', 'I']] },
  { key: 'kim-cuong', label: 'Kim Cương', items: [['kim-cuong-v', 'V'], ['kim-cuong-iv', 'IV'], ['kim-cuong-iii', 'III'], ['kim-cuong-ii', 'II'], ['kim-cuong-i', 'I']] },
  { key: 'tinh-anh', label: 'Tinh Anh', items: [['tinh-anh-v', 'V'], ['tinh-anh-iv', 'IV'], ['tinh-anh-iii', 'III'], ['tinh-anh-ii', 'II'], ['tinh-anh-i', 'I']] },
  { key: 'cao-thu', label: 'Cao Thủ', single: 'cao-thu', items: [] },
  { key: 'dai-cao-thu', label: 'Đại Cao Thủ', items: [['dai-cao-thu-iv', 'IV'], ['dai-cao-thu-iii', 'III'], ['dai-cao-thu-ii', 'II'], ['dai-cao-thu-i', 'I']] },
  { key: 'chien-tuong', label: 'Chiến Tướng', single: 'chien-tuong', items: [] },
  { key: 'chien-than', label: 'Chiến Thần', single: 'chien-than', items: [] },
]

export const MODE_LABEL: Record<TeamSplitMode, string> = { random: 'Ngẫu nhiên', tier: 'Theo Tier', rank: 'Theo rank' }

export interface QuickPlayer { id: string; name: string; tier: string; rank: string }
export const emptyPlayers = (): QuickPlayer[] => Array.from({ length: 10 }, (_, i) => ({ id: `quick-${i + 1}`, name: '', tier: '', rank: '' }))
export const cleanName = (name: string) => name.normalize('NFC').trim().replace(/\s+/gu, ' ')
export const rankLabel = (id: string) => RANK_CATALOG.find(r => r[0] === id)?.[1] ?? ''

/** Profiles can contain a catalog ID or the display label saved by an older client. */
export function rankDisplayLabel(value: string | number | null | undefined): string {
  if (value == null) return ''
  const original = String(value).trim()
  const lower = original.normalize('NFC').toLocaleLowerCase('vi')
  return RANK_CATALOG.find(([id, label]) => id === lower || label.toLocaleLowerCase('vi') === lower)?.[1] ?? original
}
export const rankGroupOf = (id: string) => RANK_GROUPS.find(g => !g.single && g.items.some(([rank]) => rank === id))?.key ?? ''

export function hasLevel(player: QuickPlayer, mode: TeamSplitMode): boolean {
  if (mode === 'tier') return Object.prototype.hasOwnProperty.call(DEFAULT_TIER_SCORES, player.tier) && ['1', '2', '3', '4', '5'].includes(player.tier)
  if (mode === 'rank') return RANK_CATALOG.some(r => r[0] === player.rank)
  return true
}

export interface RosterInfo {
  names: string[]
  duplicate: boolean[]
  duplicates: number
  filled: number
  firstEmpty: number
  /** Named players without a tier/rank in the current mode. */
  missingLevel: boolean[]
  missingLevelNamed: number
  missingLevelAll: number
  valid: boolean
}

export function analyze(players: QuickPlayer[], mode: TeamSplitMode): RosterInfo {
  const names = players.map(p => cleanName(p.name))
  const keys = names.map(n => n.toLocaleLowerCase('vi'))
  const duplicate = keys.map(k => Boolean(k) && keys.filter(x => x === k).length > 1)
  const missingLevel = players.map((p, i) => Boolean(names[i]) && !hasLevel(p, mode))
  const filled = names.filter(Boolean).length
  const duplicates = duplicate.filter(Boolean).length
  const missingLevelAll = players.filter(p => !hasLevel(p, mode)).length
  return {
    names, duplicate, duplicates, filled, firstEmpty: names.findIndex(n => !n), missingLevel,
    missingLevelNamed: missingLevel.filter(Boolean).length, missingLevelAll,
    valid: players.length === 10 && filled === 10 && duplicates === 0 && missingLevelAll === 0,
  }
}

/** Index of the next named player (after `after`, wrapping) still missing a tier/rank, or -1. */
export function nextMissing(players: QuickPlayer[], after: number, mode: 'tier' | 'rank'): number {
  for (let step = 1; step <= players.length; step++) {
    const i = (after + step) % players.length
    if (cleanName(players[i].name) && !hasLevel(players[i], mode)) return i
  }
  return -1
}

export function score(p: QuickPlayer, mode: TeamSplitMode): number {
  return mode === 'tier' ? Number(DEFAULT_TIER_SCORES[p.tier]) : mode === 'rank' ? RANK_CATALOG.find(r => r[0] === p.rank)?.[2] ?? 0 : 0
}

/** Splits 5v5 with the smallest possible score gap; avoids repeating `previousTeamA` when possible. */
export function generate(players: QuickPlayer[], mode: TeamSplitMode, previousTeamA?: readonly string[], random?: RandomSource) {
  if (!analyze(players, mode).valid) throw new Error('Cần đủ 10 người chơi hợp lệ.')
  const entries = players.map(p => ({ ...p, name: cleanName(p.name) }))
  return splitOptimal5v5(entries, {
    mode,
    score: p => score(p, mode),
    ...(previousTeamA ? { avoidTeamA: previousTeamA } : {}),
    ...(random ? { random } : {}),
  })
}
export type QuickResult = ReturnType<typeof generate>

/** Swaps two players on opposite teams, in either order. */
export function swap(result: QuickResult, aId: string, bId: string): QuickResult {
  const all = [...result.teamA, ...result.teamB]
  const a = all.find(p => p.id === aId), b = all.find(p => p.id === bId)
  const aInA = result.teamA.some(p => p.id === aId), bInA = result.teamA.some(p => p.id === bId)
  if (!a || !b || aInA === bInA) throw new Error('Chọn một người ở mỗi đội.')
  const map = (p: QuickPlayer & { name: string }) => (p.id === aId ? b : p.id === bId ? a : p)
  return { ...result, teamA: result.teamA.map(map), teamB: result.teamB.map(map) }
}

export const teamScore = (team: QuickPlayer[], mode: TeamSplitMode) => team.reduce((sum, p) => sum + score(p, mode), 0)
export function fmtNum(n: number): string {
  const r = Math.round(n * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}
/** Rounded absolute score gap between the two teams. */
export const scoreGap = (result: QuickResult) => Math.round(Math.abs(teamScore(result.teamA, result.mode) - teamScore(result.teamB, result.mode)) * 10) / 10

/** One name per line; strips list numbers and bullets, collapses spaces, caps at 60 characters. */
export function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(line => line.replace(/^\s*(?:\d+\s*[.)\-:]|[-–—•*+])\s*/u, '').trim().replace(/\s+/gu, ' '))
    .filter(Boolean)
    .map(name => name.slice(0, 60))
}

/** Where pasted names start: row 1 for a full list or a full roster, otherwise the first empty row. */
export function pasteStart(players: QuickPlayer[], count: number): number {
  const firstEmpty = players.findIndex(p => !cleanName(p.name))
  return count >= players.length || firstEmpty < 0 ? 0 : firstEmpty
}

export function fillNames(players: QuickPlayer[], names: string[], start: number) {
  const room = Math.max(0, players.length - start)
  const placed = names.slice(0, room)
  return {
    players: players.map((p, i) => (i >= start && i < start + placed.length ? { ...p, name: placed[i - start] } : p)),
    placed: placed.length,
    overflow: names.slice(room),
  }
}

export function shareText(result: QuickResult, manual: boolean, gameRoomCode = ''): string {
  const code = gameRoomCode.trim()
  return [
    `Chia đội nhanh · ${MODE_LABEL[result.mode]}${manual ? ' · Chỉnh tay' : ''}`,
    ...(code ? [`ID phòng trong game:${code}`] : []),
    '',
    'Đội Xanh:',
    ...result.teamA.map((p, i) => `${i + 1}. ${p.name}`),
    '',
    'Đội Đỏ:',
    ...result.teamB.map((p, i) => `${i + 1}. ${p.name}`),
  ].join('\n')
}
