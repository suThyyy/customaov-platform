import { DEFAULT_CONFIG, MAX_BANS, SECONDS_CHOICES, type DraftConfig, type DraftMode } from './order'
import type { DraftEntry, LiveDraft } from './state'

const MODES: readonly DraftMode[] = ['quick', 'turns', 'standard', 'custom']
const configKey = (roomId: string) => `customaov.live-draft.config.room:${roomId}`
const draftKey = (roomId: string) => `customaov.live-draft.state.room:${roomId}`

function read(key: string): unknown {
  try { return JSON.parse(window.localStorage.getItem(key) ?? 'null') } catch { return null }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch { /* bộ nhớ bị chặn thì chỉ mất phần ghi nhớ */ }
}

function cleanConfig(value: unknown): DraftConfig {
  const raw = (value ?? {}) as Partial<DraftConfig>
  return {
    mode: MODES.includes(raw.mode as DraftMode) ? raw.mode as DraftMode : DEFAULT_CONFIG.mode,
    bans: Number.isInteger(raw.bans) && raw.bans! >= 0 && raw.bans! <= MAX_BANS ? raw.bans! : DEFAULT_CONFIG.bans,
    phases: raw.phases === 1 ? 1 : 2,
    seconds: (SECONDS_CHOICES as readonly number[]).includes(raw.seconds as number) ? raw.seconds! : 0,
    freeOrder: raw.freeOrder === true,
    first: raw.first === 'red' ? 'red' : 'blue',
  }
}

export const readDraftConfig = (roomId: string): DraftConfig => cleanConfig(read(configKey(roomId)))
export const writeDraftConfig = (roomId: string, config: DraftConfig) => write(configKey(roomId), config)

function isEntry(value: unknown): value is DraftEntry {
  const entry = value as DraftEntry | null
  return !!entry && (entry.kind === 'ban' || entry.kind === 'pick') && (entry.tone === 'blue' || entry.tone === 'red')
    && (entry.hero === null ? entry.kind === 'ban' : typeof entry.hero === 'string')
    && (entry.kind === 'ban' || typeof entry.playerId === 'string')
}

/** Mỗi phòng chỉ giữ ván đang cấm chọn, nên ván khác thì coi như chưa có. */
export function readLiveDraft(roomId: string, gameId: string): LiveDraft | null {
  const raw = read(draftKey(roomId)) as Partial<LiveDraft> | null
  if (raw?.gameId !== gameId || !Array.isArray(raw.entries) || !raw.entries.every(isEntry)) return null
  return { gameId, config: cleanConfig(raw.config), entries: raw.entries,
    turnStartedAt: typeof raw.turnStartedAt === 'number' ? raw.turnStartedAt : Date.now(),
    past: Array.isArray(raw.past) && raw.past.every(step => Array.isArray(step) && step.every(isEntry)) ? raw.past : [] }
}
export const writeLiveDraft = (roomId: string, draft: LiveDraft | null) => write(draftKey(roomId), draft)
