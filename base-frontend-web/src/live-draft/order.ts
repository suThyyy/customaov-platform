export type Tone = 'blue' | 'red'
export type TurnKind = 'ban' | 'pick'
export type DraftMode = 'quick' | 'turns' | 'standard' | 'custom'

export interface DraftConfig {
  mode: DraftMode
  /** Số lượt cấm của mỗi đội, 0 đến 5. */
  bans: number
  phases: 1 | 2
  /** Giây cho mỗi lượt, 0 là tắt đồng hồ. Hết giờ chỉ báo, không chọn thay host. */
  seconds: number
  /** Host được bấm cho đội nào trước cũng được. */
  freeOrder: boolean
  /** Đội đi lượt đầu. Đội đỏ đi trước thì cả thứ tự lượt đảo theo. */
  first: Tone
}

export interface DraftTurn {
  kind: TurnKind
  tone: Tone
  phase: 1 | 2
  /** Các lượt liền nhau của cùng một đội có chung số này. */
  group: number
}

export const MAX_BANS = 5
export const SECONDS_CHOICES = [0, 30, 45, 60] as const
export const DEFAULT_CONFIG: DraftConfig = { mode: 'quick', bans: 4, phases: 2, seconds: 0, freeOrder: false, first: 'blue' }

const FIRST_PICKS: readonly Tone[] = ['blue', 'red', 'red', 'blue', 'blue', 'red']
const LAST_PICKS: readonly Tone[] = ['red', 'blue', 'blue', 'red']

export function rulesOf(config: DraftConfig): { bans: number; phases: 1 | 2 } {
  if (config.mode === 'standard') return { bans: 4, phases: 2 }
  if (config.mode === 'custom') {
    return { bans: Math.min(MAX_BANS, Math.max(0, Math.trunc(config.bans) || 0)), phases: config.phases }
  }
  return { bans: 0, phases: 1 }
}

export function buildTurns(config: DraftConfig): DraftTurn[] {
  const { bans, phases } = rulesOf(config)
  const early = phases === 2 ? Math.ceil(bans / 2) : bans
  const turns: Omit<DraftTurn, 'group'>[] = []
  const ban = (count: number, order: readonly Tone[], phase: 1 | 2) => {
    for (let i = 0; i < count; i++) for (const tone of order) turns.push({ kind: 'ban', tone, phase })
  }
  const pick = (order: readonly Tone[], phase: 1 | 2) => {
    for (const tone of order) turns.push({ kind: 'pick', tone, phase })
  }
  ban(early, ['blue', 'red'], 1)
  pick(FIRST_PICKS, 1)
  // Đội chọn sau được mở đầu giai đoạn hai.
  ban(bans - early, ['red', 'blue'], 2)
  pick(LAST_PICKS, phases)
  let group = -1
  const ordered = config.first === 'red'
    ? turns.map(turn => ({ ...turn, tone: turn.tone === 'blue' ? 'red' as const : 'blue' as const })) : turns
  return ordered.map((turn, i) => {
    const before = ordered[i - 1]
    if (!before || before.kind !== turn.kind || before.tone !== turn.tone || before.phase !== turn.phase) group++
    return { ...turn, group }
  })
}
