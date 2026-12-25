import { createContext, useContext } from 'react'
import type { ControlState, DisplaySide, LineupSlot, SourceSide } from '../contract'
import type { ControlTarget, UseControlReturn } from '../useControl'

export type RoomStep = 'waiting' | 'playing' | 'entering-result' | 'result-saved'

export type ResultProfile = 'safe-16x9' | 'direct-16x9'

export interface BroadcastControlContextValue {
  enabled: boolean
  target: ControlTarget
  /** Phòng của trang đang mở; kênh giải dùng chung nên có thể khác trận đang soạn hoặc đang phát. */
  pageRoomId: string | null
  control: UseControlReturn
  swapSides: boolean
  setSwapSides: (next: boolean) => void
  /** Bên do phòng đấu quyết định, bảng OBS chỉ hiển thị theo. */
  swapSidesLocked: boolean
  resultProfile: ResultProfile
  setResultProfile: (next: ResultProfile) => void
  autoScene: boolean
  setAutoScene: (next: boolean) => void
  autoSceneNotice: string | null
  dismissAutoSceneNotice: () => void
  airedLineupByGame: Readonly<Record<string, string>>
  recordLineupAired: (gameRef: string, signature: string) => void
  openPanel: (options?: { tab?: 'control' | 'settings' }) => void
  registerPanelOpener: (opener: ((options?: { tab?: 'control' | 'settings' }) => void) | null) => void
}

export const BroadcastControlContext = createContext<BroadcastControlContextValue | null>(null)

export function useOptionalBroadcastControl(): BroadcastControlContextValue | null {
  return useContext(BroadcastControlContext)
}

export function useBroadcastControl(): BroadcastControlContextValue {
  const ctx = useContext(BroadcastControlContext)
  if (!ctx) {
    throw new Error('useBroadcastControl must be used inside BroadcastControlProvider')
  }
  return ctx
}

export function getAutoSceneStorageKey(target: ControlTarget): string | null {
  if (!target) return null
  return 'roomId' in target
    ? `customaov.obs-v2.auto-scene.room:${target.roomId}`
    : `customaov.obs-v2.auto-scene.tournament:${target.tournamentId}`
}

export function readAutoSceneSetting(key: string | null): boolean {
  if (!key || typeof window === 'undefined') return true
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === '0') return false
    if (raw === '1') return true
    return true
  } catch {
    return true
  }
}

export function writeAutoSceneSetting(key: string | null, enabled: boolean): void {
  if (!key || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, enabled ? '1' : '0')
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function siblingKey(target: ControlTarget, name: string): string | null {
  return getAutoSceneStorageKey(target)?.replace('.auto-scene.', `.${name}.`) ?? null
}

function readStored(key: string | null): string | null {
  if (!key || typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string | null, value: string): void {
  if (!key || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export interface SwapSidesSetting {
  swapSides: boolean
  /** Cảnh cuối cùng đã đối chiếu bên, để tải lại trang không đè lựa chọn mới hơn của chủ phòng. */
  seenPresentationId: string | null
}

export function readSwapSides(target: ControlTarget): SwapSidesSetting {
  const [swap, seen] = (readStored(siblingKey(target, 'swap-sides')) ?? '').split('|')
  return { swapSides: swap === '1', seenPresentationId: seen || null }
}

export function writeSwapSides(target: ControlTarget, setting: SwapSidesSetting): void {
  writeStored(
    siblingKey(target, 'swap-sides'),
    `${setting.swapSides ? '1' : '0'}|${setting.seenPresentationId ?? ''}`,
  )
}

export function readResultProfile(target: ControlTarget): ResultProfile {
  return readStored(siblingKey(target, 'result-profile')) === 'direct-16x9' ? 'direct-16x9' : 'safe-16x9'
}

export function writeResultProfile(target: ControlTarget, profile: ResultProfile): void {
  writeStored(siblingKey(target, 'result-profile'), profile)
}

/** Bên của cảnh đang phát, suy từ tên đội; null khi trạng thái không đủ để biết chắc. */
export function onAirSwapSides(state: ControlState): boolean | null {
  const { published, editing } = state
  if (!published?.presentation || !editing) return null
  if (published.context.roomId !== editing.context.roomId) return null
  const a = editing.teams.a.label
  const b = editing.teams.b.label
  const { blue, red } = published.presentation.payload
  if (a === b) return null
  if (blue.label === a && red.label === b) return false
  if (blue.label === b && red.label === a) return true
  return null
}

export function mapDisplaySide(side: SourceSide, swapSides: boolean): DisplaySide {
  if (!swapSides) return side === 'a' ? 'blue' : 'red'
  return side === 'a' ? 'red' : 'blue'
}

export function otherMatchReason(
  state: ControlState | null,
  pageRoomId: string | null,
  serverNowMs: number,
): string | null {
  if (!state || !pageRoomId) return null
  if (state.editing && state.editing.context.roomId !== pageRoomId) {
    return 'Bảng OBS đang chọn trận khác'
  }
  const onAir = state.published?.presentation
  if (!onAir || state.published?.context.roomId === pageRoomId) return null
  if (onAir.expiresAt && Date.parse(onAir.expiresAt) <= serverNowMs) return null
  return 'Kênh đang phát trận khác'
}

export function countMissingLineupPlayers(
  editing: NonNullable<ControlState['editing']> | null,
): number {
  if (!editing || editing.members.length === 0) return 10
  const slotMap = new Map(editing.draft.slots.map((s) => [s.memberId, s]))
  let complete = 0
  for (const m of editing.members) {
    const ds = slotMap.get(m.memberId)
    if (ds?.lane && ds.hero?.trim()) {
      complete += 1
    }
  }
  return Math.max(0, 10 - complete)
}

export function computeLineupSignature(
  editing: NonNullable<ControlState['editing']>,
  swapSides: boolean,
): string {
  const slotMap = new Map(editing.draft.slots.map((s) => [s.memberId, s]))
  const rows = editing.members.map((m) => {
    const ds = slotMap.get(m.memberId)
    return [
      mapDisplaySide(m.side, swapSides),
      m.name,
      ds?.lane ?? '',
      ds?.hero?.trim() ?? '',
    ] as const
  })
  rows.sort((a, b) => a.join('|').localeCompare(b.join('|')))
  return JSON.stringify(rows)
}

export function computeLineupSignatureFromSlots(slots: readonly LineupSlot[]): string {
  const rows = slots.map((s) => [s.side, s.name, s.lane, s.hero.trim()] as const)
  rows.sort((a, b) => a.join('|').localeCompare(b.join('|')))
  return JSON.stringify(rows)
}
