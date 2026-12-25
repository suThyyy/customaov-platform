import type { GameLane, Side } from '../api/supabase/series'
import { normalizeHeroKey } from '../broadcast/v2/lineup/heroSearch'
import { formatUsedGamesLabel, usedHeroesByGame, type GlobalBanResult } from '../components/domain/quick-pick/globalBan'
import { keepsOwnLanes, resolveAutoLane, sortQuickPickPlayers, type QuickPickPlayer, type QuickPickRow } from '../components/domain/quick-pick/quickPickLogic'
import type { HeroRole } from '../game-data'
import { buildTurns, rulesOf, type DraftConfig, type DraftTurn, type Tone, type TurnKind } from './order'

/** hero là null khi đội bỏ lượt cấm. playerId chỉ có ở lượt chọn. */
export interface DraftEntry {
  kind: TurnKind
  tone: Tone
  hero: string | null
  playerId?: string
}

export interface LiveDraft {
  gameId: string
  config: DraftConfig
  entries: DraftEntry[]
  /** Lúc bắt đầu lượt hiện tại, tính bằng Date.now(). */
  turnStartedAt: number
  /** Các bước trước, để hoàn tác được cả xóa và đổi tướng chứ không chỉ lượt cuối. */
  past?: DraftEntry[][]
}

const MAX_PAST = 40
const step = (draft: LiveDraft, entries: DraftEntry[], turnStartedAt: number): LiveDraft =>
  ({ ...draft, entries, turnStartedAt, past: [...(draft.past ?? []), draft.entries].slice(-MAX_PAST) })

export function createLiveDraft(gameId: string, config: DraftConfig, now: number): LiveDraft {
  return { gameId, config, entries: [], turnStartedAt: now }
}

export const toneOf = (side: Side, blueSide: Side): Tone => (side === blueSide ? 'blue' : 'red')
export const otherTone = (tone: Tone): Tone => (tone === 'blue' ? 'red' : 'blue')

/** Các lượt chưa đi. Đi tự do thì mỗi việc đã làm lấy đi lượt gần nhất cùng loại, cùng đội. */
export function remainingTurns(draft: LiveDraft): DraftTurn[] {
  const left = buildTurns(draft.config)
  for (const entry of draft.entries) {
    const at = left.findIndex(turn => turn.kind === entry.kind && turn.tone === entry.tone)
    if (at >= 0) left.splice(at, 1)
  }
  return left
}

export function currentTurn(draft: LiveDraft): DraftTurn | null {
  return remainingTurns(draft)[0] ?? null
}

/** Số ô sắp đi liền nhau của đội đang tới lượt: đội đỏ mở màn chọn thì là 2. */
export function currentGroupSize(draft: LiveDraft): number {
  const left = remainingTurns(draft)
  return left.length ? left.filter(turn => turn.group === left[0].group).length : 0
}

export const isDone = (draft: LiveDraft) => remainingTurns(draft).length === 0

export function canAct(draft: LiveDraft, kind: TurnKind, tone: Tone): boolean {
  const left = remainingTurns(draft)
  if (draft.config.freeOrder) return left.some(turn => turn.kind === kind && turn.tone === tone)
  return left[0]?.kind === kind && left[0].tone === tone
}

export interface HeroBlock {
  reason: 'banned' | 'picked' | 'used'
  tone?: Tone
  label: string
}

export function heroBlock(
  draft: LiveDraft,
  hero: string,
  action: { kind: TurnKind; tone: Tone },
  options: { labels: Record<Tone, string>; used?: GlobalBanResult | null; blueSide: Side },
): HeroBlock | null {
  const key = normalizeHeroKey(hero)
  const taken = draft.entries.find(entry => entry.hero && normalizeHeroKey(entry.hero) === key)
  if (taken) {
    return taken.kind === 'ban'
      ? { reason: 'banned', tone: taken.tone, label: 'Đã bị cấm' }
      : { reason: 'picked', tone: taken.tone, label: `${options.labels[taken.tone]} đã chọn` }
  }
  if (action.kind === 'pick' && options.used?.supported && !options.used.isGame7Normal) {
    const side: Side = action.tone === 'blue' ? options.blueSide : options.blueSide === 'a' ? 'b' : 'a'
    const used = options.used.usedBySide[side].get(key)
    if (used) return { reason: 'used', tone: action.tone, label: formatUsedGamesLabel(used.gameNos) }
  }
  return null
}

function teamOf(players: readonly QuickPickPlayer[], tone: Tone, blueSide: Side) {
  return sortQuickPickPlayers(players, blueSide).filter(p => toneOf(p.side, blueSide) === tone)
}

export function nextOpenPlayer(
  draft: LiveDraft, players: readonly QuickPickPlayer[], tone: Tone, blueSide: Side,
): string | null {
  const filled = new Set(draft.entries.map(entry => entry.playerId))
  return teamOf(players, tone, blueSide).find(p => !filled.has(p.id))?.id ?? null
}

/** Trả lại đúng bản nháp cũ khi lượt không hợp lệ, để nơi gọi so sánh bằng ===. */
export function act(
  draft: LiveDraft,
  action: { kind: TurnKind; tone: Tone; hero: string | null; playerId?: string | null },
  context: { players: readonly QuickPickPlayer[]; blueSide: Side; used?: GlobalBanResult | null; now: number },
): LiveDraft {
  const { kind, tone } = action
  const hero = action.hero?.trim() || null
  if (!canAct(draft, kind, tone) || (kind === 'pick' && !hero)) return draft
  if (hero && heroBlock(draft, hero, action, { labels: { blue: '', red: '' }, used: context.used, blueSide: context.blueSide })) return draft
  const entry: DraftEntry = { kind, tone, hero }
  if (kind === 'pick') {
    const team = teamOf(context.players, tone, context.blueSide)
    const filled = new Set(draft.entries.map(item => item.playerId))
    const wanted = action.playerId && team.some(p => p.id === action.playerId) && !filled.has(action.playerId)
      ? action.playerId : nextOpenPlayer(draft, context.players, tone, context.blueSide)
    if (!wanted) return draft
    entry.playerId = wanted
  }
  const next = step(draft, [...draft.entries, entry], context.now)
  const sameGroup = currentTurn(next)?.group === currentTurn(draft)?.group
  return sameGroup ? { ...next, turnStartedAt: draft.turnStartedAt } : next
}

/** Bỏ một lượt đã đi để làm lại. Các lượt sau giữ nguyên, lượt bị bỏ thành lượt kế tiếp. */
export function removeEntry(draft: LiveDraft, index: number, now: number): LiveDraft {
  return draft.entries[index] ? step(draft, draft.entries.filter((_, i) => i !== index), now) : draft
}

/** Đi hết lượt rồi host còn sửa ở Quick Pick; muốn mở lại lượt thì phải lấy theo bản đã sửa. */
export function withRows(draft: LiveDraft, rows: readonly QuickPickRow[]): LiveDraft {
  const heroOf = new Map(rows.map(row => [row.member_id, row.hero?.trim() || null]))
  return { ...draft, entries: draft.entries.flatMap(entry => {
    if (entry.kind === 'ban') return [entry]
    const hero = heroOf.get(entry.playerId ?? '')
    return hero ? [{ ...entry, hero }] : []
  }) }
}

export function undoLast(draft: LiveDraft, now: number): LiveDraft {
  if (draft.past?.length) return { ...draft, entries: draft.past.at(-1)!, past: draft.past.slice(0, -1), turnStartedAt: now }
  return draft.entries.length ? { ...draft, entries: draft.entries.slice(0, -1), turnStartedAt: now } : draft
}

/** Hai người cùng đội đổi tướng cho nhau; một người chưa có tướng thì tướng chuyển sang người đó. */
export function swapPlayers(
  draft: LiveDraft, first: string, second: string, players: readonly QuickPickPlayer[],
): LiveDraft {
  const sideOf = (id: string) => players.find(p => p.id === id)?.side
  if (first === second || !sideOf(first) || sideOf(first) !== sideOf(second)) return draft
  if (!draft.entries.some(entry => entry.playerId === first || entry.playerId === second)) return draft
  return step(draft, draft.entries.map(entry =>
    entry.playerId === first ? { ...entry, playerId: second }
      : entry.playerId === second ? { ...entry, playerId: first } : entry), draft.turnStartedAt)
}

/** Đổi lượt chọn thành khai báo của Quick Pick. Giữ đường đã xếp, tự điền đường còn thiếu. */
export function rowsOfDraft(
  draft: LiveDraft,
  players: readonly QuickPickPlayer[],
  current: readonly QuickPickRow[],
  options: { previousLanes?: Readonly<Record<string, GameLane>>; roleMap?: ReadonlyMap<string, HeroRole> } = {},
): QuickPickRow[] {
  const heroOf = new Map(draft.entries.filter(entry => entry.playerId).map(entry => [entry.playerId, entry.hero]))
  const rowOf = (id: string) => current.find(row => row.member_id === id)
  // Tướng vừa chuyển từ đồng đội sang: ai đang đúng đường quen thì cả hai giữ đường, không thì đường đi theo tướng.
  const cameFrom = (p: QuickPickPlayer) => {
    const hero = heroOf.get(p.id)
    if (!hero || rowOf(p.id)?.hero === hero) return undefined
    return players.find(mate => mate.side === p.side && mate.id !== p.id && rowOf(mate.id)?.hero === hero)
  }
  const keepLanes = (p: QuickPickPlayer, from: QuickPickPlayer) =>
    keepsOwnLanes(p.id, rowOf(p.id)?.lane, from.id, rowOf(from.id)?.lane, options.previousLanes)
  const slots = players.map(p => {
    const from = cameFrom(p)
    const lane = from && !keepLanes(p, from) ? rowOf(from.id)?.lane : rowOf(p.id)?.lane
    return { memberId: p.id, hero: heroOf.get(p.id) ?? null, lane: heroOf.has(p.id) ? lane ?? null : null }
  })
  for (const slot of slots) {
    if (slot.hero && !slot.lane) slot.lane = resolveAutoLane({ memberId: slot.memberId, hero: slot.hero, slots, players, ...options })
  }
  return slots.filter(slot => slot.hero).map(slot => ({ member_id: slot.memberId, hero: slot.hero, lane: slot.lane }))
}

export interface DraftViewPlayer {
  name: string
  hero: string | null
  lane: GameLane | null
  /** Ô sắp được chọn ở lượt này. */
  active: boolean
}

/** Những gì màn trình chiếu được thấy: không có mã người chơi hay mã phòng. */
export interface DraftView {
  turn: { kind: TurnKind; tone: Tone; count: number; phase: 1 | 2 } | null
  /** Mỗi đội đủ số ô cấm: undefined là chưa tới, null là bỏ lượt. */
  bans: Record<Tone, (string | null | undefined)[]>
  players: Record<Tone, DraftViewPlayer[]>
  /** Tướng vừa cấm hoặc vừa chọn, để làm nền. */
  last: { kind: TurnKind; tone: Tone; hero: string } | null
  seconds: number
  turnStartedAt: number
  /** Tướng đã dùng ở các ván trước, chỉ có khi bật cấm chọn quốc tế. */
  used: { gameNo: number; heroes: Record<Tone, string[]> }[]
}

export function viewOfDraft(
  draft: LiveDraft,
  players: readonly QuickPickPlayer[],
  rows: readonly QuickPickRow[],
  options: { blueSide: Side; used?: GlobalBanResult | null },
): DraftView {
  const { blueSide, used } = options
  const turn = currentTurn(draft)
  const count = currentGroupSize(draft)
  const { bans } = rulesOf(draft.config)
  const heroOf = new Map(draft.entries.filter(entry => entry.playerId).map(entry => [entry.playerId, entry.hero]))
  const banned = (tone: Tone) => {
    const list = draft.entries.filter(entry => entry.kind === 'ban' && entry.tone === tone).map(entry => entry.hero)
    return Array.from({ length: bans }, (_, i) => (i < list.length ? list[i] : undefined))
  }
  const team = (tone: Tone) => {
    let open = turn?.kind === 'pick' && turn.tone === tone ? count : 0
    return teamOf(players, tone, blueSide).map(p => {
      const row = rows.find(item => item.member_id === p.id)
      // Đi hết lượt rồi thì host còn sửa ở Quick Pick, nên lấy theo khai báo.
      const hero = (turn || !rows.length ? heroOf.get(p.id) : row?.hero) ?? null
      const active = !hero && open > 0
      if (active) open--
      return { name: p.name, hero, lane: hero ? row?.lane ?? null : null, active }
    })
  }
  const last = draft.entries.at(-1)
  const redSide: Side = blueSide === 'a' ? 'b' : 'a'
  return {
    turn: turn && { kind: turn.kind, tone: turn.tone, count, phase: turn.phase },
    bans: { blue: banned('blue'), red: banned('red') },
    players: { blue: team('blue'), red: team('red') },
    last: last?.hero ? { kind: last.kind, tone: last.tone, hero: last.hero } : null,
    seconds: draft.config.seconds,
    turnStartedAt: draft.turnStartedAt,
    used: used?.supported && !used.isGame7Normal
      ? usedHeroesByGame(used).map(({ gameNo, heroes }) => ({ gameNo, heroes: {
        blue: heroes[blueSide].map(entry => entry.hero), red: heroes[redSide].map(entry => entry.hero) } }))
      : [],
  }
}

/** Câu ngắn cho lượt hiện tại, dùng chung ở bảng của host và màn trình chiếu. */
export function turnLabel(turn: DraftView['turn'], labels: Record<Tone, string>): string {
  if (!turn) return 'Đã chọn xong'
  if (turn.kind === 'ban') return `${labels[turn.tone]} cấm`
  return `${labels[turn.tone]} chọn${turn.count > 1 ? ` ${turn.count} tướng` : ''}`
}
