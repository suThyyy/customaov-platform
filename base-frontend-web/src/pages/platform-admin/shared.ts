import { useCallback, useEffect, useRef, useState } from 'react'
import { adminErrorText, type Page } from '../../api/platformAdmin'
import type { Restriction } from '../../api/platformPublic'
import { same, type GameDataKind, type GameEntry } from '../../platform/config'

export const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const restrictionName = (r: Pick<Restriction, 'kind' | 'days'>) => (r.kind === 'mute' ? 'Cấm đăng' : r.days ? `Khóa ${r.days} ngày` : 'Khóa vĩnh viễn')
/** An emptied box stays empty on screen; the check reports it instead of turning it into 0. */
export const typed = (v: string) => (v.trim() === '' ? '' : Number(v)) as number
/** Tells the shell to count open reports again. */
export const adminChanged = () => window.dispatchEvent(new Event('customaov:admin-changed'))
/** A message about what was typed, shown as is. */
export class InputError extends Error {}

export interface Loaded<T> { data: T | null; error: string; loading: boolean; reload: () => Promise<void> }
/** Only the newest request may write its result, so a slow answer never replaces a newer one. */
export function useLoad<T>(load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({ data: null, error: '', loading: true })
  const turn = useRef({ value: 0 }).current
  const reload = useCallback(async () => {
    const mine = ++turn.value
    setState(s => ({ ...s, loading: true }))
    try { const data = await load(); if (mine === turn.value) setState({ data, error: '', loading: false }) }
    catch (e) { if (mine === turn.value) setState(s => ({ ...s, error: adminErrorText(e), loading: false })) }
  }, [load, turn])
  useEffect(() => { void reload(); return () => { turn.value++ } }, [reload, turn])
  return { ...state, reload }
}
const STEP = 50
/** Loads pages of 50 and keeps every loaded row; `reload` reads the same range again. */
export function usePaged<T>(load: (limit: number, offset: number) => Promise<Page<T>>) {
  const [count, setCount] = useState(STEP), [key, setKey] = useState(() => load)
  if (key !== load) { setKey(() => load); setCount(STEP) }
  const read = useCallback(async (): Promise<Page<T>> => {
    const pages = await Promise.all(Array.from({ length: count / STEP }, (_, i) => load(STEP, i * STEP)))
    return { total: pages[0].total, items: pages.flatMap(p => p.items) }
  }, [load, count])
  return { ...useLoad(read), more: () => setCount(c => c + STEP) }
}
export function useDebounced<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => { const t = window.setTimeout(() => setSettled(value), delay); return () => window.clearTimeout(t) }, [value, delay])
  return settled
}

export interface ImportPlan { kind: GameDataKind; merged: GameEntry[]; added: number; changed: number; kept: number }
/** Adds new ids and replaces matching ones; an import never removes an entry. */
export function planImport(kind: GameDataKind, current: GameEntry[], incoming: GameEntry[]): ImportPlan {
  const next = new Map(current.map(e => [e.id, e]))
  let added = 0, changed = 0
  for (const e of incoming) { const old = next.get(e.id); if (!old) added++; else if (!same(old, e)) changed++; next.set(e.id, e) }
  return { kind, merged: [...next.values()], added, changed, kept: current.length - changed }
}
