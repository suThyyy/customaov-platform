import { emptyPlayers, MODE_LABEL, type QuickPlayer, type QuickResult } from './model'

export const SESSION_KEY = 'quick.session'

export interface Lineup { result: QuickResult; manual: boolean; stale: boolean }
export interface QuickSession {
  players: QuickPlayer[]
  mode: QuickResult['mode']
  view: 'list' | 'result'
  lineup: Lineup | null
  previous: Lineup | null
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isMode = (value: unknown): value is QuickResult['mode'] => Object.keys(MODE_LABEL).some(mode => mode === value)
const isPlayer = (value: unknown): value is QuickPlayer =>
  isObject(value) && [value.id, value.name, value.tier, value.rank].every(field => typeof field === 'string')

function isLineup(value: unknown): value is Lineup {
  if (!isObject(value) || typeof value.manual !== 'boolean' || typeof value.stale !== 'boolean' || !isObject(value.result)) return false
  const { mode, teamA, teamB } = value.result
  return isMode(mode) && [teamA, teamB].every(team => Array.isArray(team) && team.length === 5 && team.every(isPlayer))
}

/** Chỉ sống trong tab đang mở; dữ liệu hỏng hoặc của bản cũ thì bỏ qua. */
export function loadSession(): QuickSession | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null')
    if (!isObject(saved) || !isMode(saved.mode) || !Array.isArray(saved.players)) return null
    const ids = emptyPlayers().map(p => p.id)
    if (saved.players.length !== ids.length || !saved.players.every((p, i) => isPlayer(p) && p.id === ids[i])) return null
    const lineup = isLineup(saved.lineup) ? saved.lineup : null
    return {
      players: saved.players,
      mode: saved.mode,
      view: lineup && saved.view === 'result' ? 'result' : 'list',
      lineup,
      previous: lineup && isLineup(saved.previous) ? saved.previous : null,
    }
  } catch {
    return null
  }
}

export function saveSession(session: QuickSession): void {
  try {
    const empty = !session.lineup && session.players.every(p => !p.name && !p.tier && !p.rank)
    if (empty) sessionStorage.removeItem(SESSION_KEY)
    else sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch { /* private browsing */ }
}
