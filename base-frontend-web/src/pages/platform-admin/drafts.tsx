// Unpublished edits of the three editable configurations. They live above the screens, so moving between
// screens keeps them, and in sessionStorage, so a reload does too.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { adminErrorText, errorCode, platformAdmin, type AdminConfig } from '../../api/platformAdmin'
import { DATA_SOURCE } from '../../api'
import { useAuth } from '../../context/AppContext'
import { rebaseConfig, same, type ConfigValues } from '../../platform/config'
import { refreshAppConfig } from '../../platform/store'
import { DRAFT_KEYS, DraftsContext, pendingChanges, type DraftKey, type Drafts, type Slot, type Slots } from './useDrafts'

const empty = { published: null, draft: null, error: '' }

const storageKey = (user: string, key: DraftKey) => `customaov.platform-draft.${user}.${key}`
function readSaved<K extends DraftKey>(user: string, key: K): { base: ConfigValues[K]; draft: ConfigValues[K] } | null {
  try { const v = JSON.parse(sessionStorage.getItem(storageKey(user, key)) ?? 'null'); return v?.base && v?.draft ? v : null } catch { return null }
}
function writeSaved<K extends DraftKey>(user: string, key: K, base: ConfigValues[K], draft: ConfigValues[K]) {
  try {
    if (same(base, draft)) sessionStorage.removeItem(storageKey(user, key))
    else sessionStorage.setItem(storageKey(user, key), JSON.stringify({ base, draft }))
  } catch { /* The draft still lives in this page. */ }
}

export function DraftsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth(), who = user?.id ?? DATA_SOURCE
  const [slots, setSlots] = useState<Slots>({ settings: empty, catalog: empty, ui: empty }), [heroes, setHeroes] = useState<string[] | null>(null)
  const now = useRef(slots), turn = useRef<Record<DraftKey, number>>({ settings: 0, catalog: 0, ui: 0 })
  const put = useCallback(<K extends DraftKey>(key: K, slot: Slot<K>) => {
    now.current = { ...now.current, [key]: slot }
    if (slot.published && slot.draft) writeSaved(who, key, slot.published.value, slot.draft)
    setSlots(now.current)
  }, [who])

  const reload = useCallback(async <K extends DraftKey>(key: K) => {
    const mine = ++turn.current[key]
    try {
      const [latest] = await Promise.all([platformAdmin.config(key), key === 'catalog' ? platformAdmin.baseHeroes().then(setHeroes) : null])
      if (mine !== turn.current[key]) return
      const old = now.current[key] as Slot<K>, saved = old.published && old.draft ? { base: old.published.value, draft: old.draft } : readSaved(who, key)
      put(key, { published: latest, draft: saved ? rebaseConfig(saved.base, saved.draft, latest.value) : latest.value, error: '' })
    } catch (e) { if (mine === turn.current[key]) put(key, { ...(now.current[key] as Slot<K>), error: adminErrorText(e) }) }
  }, [who, put])
  useEffect(() => { DRAFT_KEYS.forEach(key => void reload(key)) }, [reload])

  const value = useMemo<Drafts>(() => {
    async function publish<K extends DraftKey>(key: K, send: (slot: { published: AdminConfig<K>; draft: ConfigValues[K] }) => Promise<number>, next: (slot: { published: AdminConfig<K>; draft: ConfigValues[K] }) => ConfigValues[K]) {
      const slot = now.current[key] as Slot<K>
      if (!slot.published || !slot.draft) throw new Error('not_loaded')
      const ready = { published: slot.published, draft: slot.draft }, content = next(ready)
      try {
        const version = await send(ready)
        turn.current[key]++
        put(key, { published: { ...ready.published, value: content, version }, draft: content, error: '' })
        void reload(key)
        void refreshAppConfig()
        return version
      } catch (e) {
        // Someone else published first, or the answer was lost: read the truth again and keep my edits on top.
        if (!['config_changed', 'network'].includes(errorCode(e))) throw e
        await reload(key)
        const latest = now.current[key] as Slot<K>
        if (!latest.published || latest.published.version === ready.published.version || !same(latest.published.value, content)) throw e
        put(key, { ...latest, draft: content })
        void refreshAppConfig()
        return latest.published.version
      }
    }
    return {
      slots, heroes, reload,
      edit: (key, change) => { const slot = now.current[key]; if (slot.draft) put(key, { ...slot, draft: change(slot.draft as never) } as never) },
      discard: key => { const slot = now.current[key]; if (slot.published) put(key, { ...slot, draft: slot.published.value } as never) },
      apply: (key, reason) => publish(key, s => platformAdmin.applyConfig(key, s.published.version, s.draft, reason), s => s.draft),
      rollback: (key, to, reason) => publish(key, s => platformAdmin.rollbackConfig(key, s.published.version, to, reason), s => s.published.revisions.find(r => r.version === to)?.value ?? s.published.value),
    }
  }, [slots, heroes, reload, put])

  const dirty = DRAFT_KEYS.some(key => pendingChanges(slots[key]).length > 0)
  useEffect(() => {
    if (!dirty) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', stop)
    return () => window.removeEventListener('beforeunload', stop)
  }, [dirty])
  return <DraftsContext.Provider value={value}>{children}</DraftsContext.Provider>
}

