import { createContext, useCallback, useContext, useMemo } from 'react'
import type { AdminConfig } from '../../api/platformAdmin'
import { checkConfig, diffConfig, type Change, type ConfigValues } from '../../platform/config'

export type DraftKey = 'settings' | 'catalog' | 'ui'
export const DRAFT_KEYS: DraftKey[] = ['settings', 'catalog', 'ui']
export interface Slot<K extends DraftKey> { published: AdminConfig<K> | null; draft: ConfigValues[K] | null; error: string }
export type Slots = { [K in DraftKey]: Slot<K> }
export interface Drafts {
  slots: Slots; heroes: string[] | null
  edit: <K extends DraftKey>(key: K, change: (draft: ConfigValues[K]) => ConfigValues[K]) => void
  discard: (key: DraftKey) => void
  reload: (key: DraftKey) => Promise<void>
  apply: (key: DraftKey, reason: string) => Promise<number>
  rollback: (key: DraftKey, to: number, reason: string) => Promise<number>
}
export const DraftsContext = createContext<Drafts | null>(null)
export const pendingChanges = (slot: Slots[DraftKey]): Change[] => (slot.published && slot.draft ? diffConfig(slot.published.value, slot.draft) : [])

export function useDrafts() {
  const drafts = useContext(DraftsContext)
  if (!drafts) throw new Error('useDrafts cần DraftsProvider')
  return drafts
}
export function useDraft<K extends DraftKey>(key: K) {
  const drafts = useDrafts(), slot = drafts.slots[key] as Slot<K>, { edit } = drafts
  const changes = useMemo(() => pendingChanges(slot as Slots[DraftKey]), [slot])
  const problems = useMemo(() => (slot.draft ? checkConfig(key, slot.draft, key === 'catalog' ? drafts.heroes ?? undefined : undefined) : []), [key, slot.draft, drafts.heroes])
  return { ...slot, changes, problems, edit: useCallback((change: (draft: ConfigValues[K]) => ConfigValues[K]) => edit(key, change), [edit, key]) }
}
