import type { Lane, TeamView } from '../contract'

export interface PayloadHeaderFields {
  eventLabel: string
  roundLabel: string | null
  gameNumber: number | null
  bestOf: number | null
  blue: TeamView
  red: TeamView
}

export interface LaneMeta {
  readonly key: Lane
  readonly order: number
  readonly short: string
  readonly long: string
  readonly path: string
}

export const LANE_META: Record<Lane, LaneMeta> = {
  top: {
    key: 'top',
    order: 0,
    short: 'Caesar',
    long: 'Đường Caesar',
    path: 'M3 18V5L5 3H18L15 6H6V15ZM8 10L11 7 17 13 13 17 7 11ZM19 8L21 6V21H6L8 19H19Z',
  },
  jungle: {
    key: 'jungle',
    order: 1,
    short: 'Rừng',
    long: 'Đi rừng',
    path: 'M12 2L15 10 12 19 9 10ZM2 6L8 11 11 22 5 17ZM22 6L16 11 13 22 19 17Z',
  },
  mid: {
    key: 'mid',
    order: 2,
    short: 'Giữa',
    long: 'Đường giữa',
    path: 'M2 6L6 2H16L13 5H6L5 6V13L2 16ZM22 18L18 22H8L11 19H18L19 18V11L22 8ZM3 18L18 3 21 6 6 21Z',
  },
  adc: {
    key: 'adc',
    order: 3,
    short: 'Rồng',
    long: 'Đường Rồng',
    path: 'M21 6V19L19 21H6L9 18H18V9ZM16 14L13 17 7 11 11 7 17 13ZM5 16L3 18V3H18L16 5H5Z',
  },
  support: {
    key: 'support',
    order: 4,
    short: 'Trợ thủ',
    long: 'Trợ thủ',
    path: 'M1 4L9 8 12 15 15 8 23 4 20 11 16 12 20 13 12 21 4 13 8 12 4 11ZM12 2L15 5 12 10 9 5Z',
  },
}

export function fitClass(text: string | null | undefined, steps: readonly number[]): string {
  const n = (text ?? '').length
  for (let i = 0; i < steps.length; i++) {
    if (n <= steps[i]) return `obss-fit-${i + 1}`
  }
  return `obss-fit-${steps.length + 1}`
}

export function hasScore(p: Pick<PayloadHeaderFields, 'bestOf' | 'blue' | 'red'>): boolean {
  return p.bestOf !== null && p.blue.wins !== null && p.red.wins !== null
}

export function formatGameTag(p: Pick<PayloadHeaderFields, 'gameNumber' | 'bestOf'>): string {
  const parts: string[] = []
  if (p.gameNumber !== null) parts.push(`VÁN ${p.gameNumber}`)
  if (p.bestOf !== null) parts.push(`BO${p.bestOf}`)
  return parts.join(' / ')
}

export function getMetaRightParts(p: Pick<PayloadHeaderFields, 'roundLabel' | 'bestOf'>): string[] {
  const parts: string[] = []
  if (p.roundLabel) parts.push(p.roundLabel)
  if (p.bestOf !== null) parts.push(`BO${p.bestOf}`)
  return parts
}

export function seriesWinTarget(bestOf: number | null): number | null {
  if (bestOf === null || bestOf <= 1) return null
  return Math.floor(bestOf / 2) + 1
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase()
}
