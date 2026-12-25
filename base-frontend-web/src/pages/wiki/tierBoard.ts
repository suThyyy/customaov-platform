/** `heroes` holds item ids on the item board. */
export interface Tier { id: string; label: string; color: string; heroes: string[] }
export interface Board { title: string; tiers: Tier[] }
export interface Drop { tier: string | null; index: number }

export const COLORS = ['#ff7f7f', '#ffbf7f', '#ffef7f', '#8ff08f', '#7fd4ff', '#a9b8ff', '#e0a3ff', '#ffa3cf', '#d5dde8'] as const
export const MAX_TIERS = 12, MAX_TITLE = 60, MAX_LABEL = 20
const DEFAULT_TITLE = 'Tier List của tôi'

export const emptyBoard = (title = DEFAULT_TITLE): Board => ({
  title,
  tiers: ['S', 'A', 'B', 'C', 'D'].map((label, i) => ({ id: `t${i}`, label, color: COLORS[i], heroes: [] })),
})
export const placedCount = (board: Board) => board.tiers.reduce((sum, tier) => sum + tier.heroes.length, 0)

/** `tier: null` returns the heroes to the pool. `index` counts the row as shown, before the heroes leave it. */
export function moveHeroes(board: Board, ids: readonly string[], { tier: target, index }: Drop): Board {
  const moving = new Set(ids), stay = (id: string) => !moving.has(id)
  return { ...board, tiers: board.tiers.map(tier => ({
    ...tier,
    heroes: tier.id === target
      ? [...tier.heroes.slice(0, index).filter(stay), ...ids, ...tier.heroes.slice(index).filter(stay)]
      : tier.heroes.filter(stay),
  })) }
}

export function addTier(board: Board): Board {
  if (board.tiers.length >= MAX_TIERS) return board
  const id = `t${Math.max(-1, ...board.tiers.map(tier => Number(tier.id.slice(1)))) + 1}`
  return { ...board, tiers: [...board.tiers, { id, label: 'Hàng mới', color: COLORS[board.tiers.length % COLORS.length], heroes: [] }] }
}
export const editTier = (board: Board, id: string, change: Partial<Pick<Tier, 'label' | 'color'>>): Board =>
  ({ ...board, tiers: board.tiers.map(tier => tier.id === id ? { ...tier, ...change } : tier) })
export const removeTier = (board: Board, id: string): Board =>
  board.tiers.length > 1 ? { ...board, tiers: board.tiers.filter(tier => tier.id !== id) } : board
export function shiftTier(board: Board, id: string, step: -1 | 1): Board {
  const from = board.tiers.findIndex(tier => tier.id === id), to = from + step
  if (from < 0 || to < 0 || to >= board.tiers.length) return board
  const tiers = [...board.tiers]
  ;[tiers[from], tiers[to]] = [tiers[to], tiers[from]]
  return { ...board, tiers }
}

/** Links and saved copies are untrusted: unknown heroes, repeats and odd colours are dropped. */
function clean(raw: unknown, known: ReadonlySet<string>): Board | null {
  const { title, tiers } = (raw ?? {}) as { title?: unknown; tiers?: unknown }
  if (!Array.isArray(tiers) || !tiers.length) return null
  const seen = new Set<string>()
  return {
    title: typeof title === 'string' && title.trim() ? title.trim().slice(0, MAX_TITLE) : DEFAULT_TITLE,
    tiers: tiers.slice(0, MAX_TIERS).map((row, i) => {
      const { label, color, heroes } = (row ?? {}) as Record<string, unknown>
      return {
        id: `t${i}`,
        label: typeof label === 'string' ? label.slice(0, MAX_LABEL) : '',
        color: typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color) ? color : COLORS[i % COLORS.length],
        heroes: (Array.isArray(heroes) ? heroes : []).filter((id): id is string => {
          if (typeof id !== 'string' || !known.has(id) || seen.has(id)) return false
          seen.add(id)
          return true
        }),
      }
    }),
  }
}

/** Lives in the URL hash, so a shared board never reaches the server. */
export function encodeBoard(board: Board): string {
  const params = new URLSearchParams({ t: board.title })
  for (const { label, color, heroes } of board.tiers) params.append('r', `${label}~${color.slice(1)}~${heroes.join('.')}`)
  return params.toString()
}
export function decodeBoard(hash: string, known: ReadonlySet<string>): Board | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  return clean({
    title: params.get('t'),
    tiers: params.getAll('r').flatMap(row => {
      const parts = /^(.*)~([0-9a-f]{6})~([a-z0-9.-]*)$/s.exec(row)
      return parts ? [{ label: parts[1], color: `#${parts[2]}`, heroes: parts[3].split('.') }] : []
    }),
  }, known)
}

export function loadBoard(key: string, known: ReadonlySet<string>, title?: string): Board {
  try { return clean(JSON.parse(localStorage.getItem(key) ?? 'null'), known) ?? emptyBoard(title) } catch { return emptyBoard(title) }
}
export function saveBoard(key: string, board: Board): boolean {
  try { localStorage.setItem(key, JSON.stringify(board)); return true } catch { return false }
}

export interface History { past: Board[]; now: Board; next: Board[] }
export type HistoryAction = { type: 'set'; change: (board: Board) => Board } | { type: 'undo' } | { type: 'redo' }
export function historyReducer(state: History, action: HistoryAction): History {
  if (action.type === 'undo') return state.past.length ? { past: state.past.slice(0, -1), now: state.past.at(-1)!, next: [state.now, ...state.next] } : state
  if (action.type === 'redo') return state.next.length ? { past: [...state.past, state.now], now: state.next[0], next: state.next.slice(1) } : state
  const now = action.change(state.now)
  return JSON.stringify(now) === JSON.stringify(state.now) ? state : { past: [...state.past.slice(-49), state.now], now, next: [] }
}
