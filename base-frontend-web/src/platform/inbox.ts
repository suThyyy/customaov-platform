import { useEffect, useSyncExternalStore } from 'react'
import { markInboxRead, readInbox, type Inbox } from '../api/platformPublic'

const DISMISSED = 'customaov.dismissed-announcements'
const EVERY = 60_000
interface State { inbox: Inbox | null; dismissed: string[]; clock: number }
const readDismissed = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(DISMISSED) ?? '[]') as unknown; return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [] } catch { return [] }
}
let state: State = { inbox: null, dismissed: readDismissed(), clock: Date.now() }
let generation = 0
const listeners = new Set<() => void>()
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach(l => l()) }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export const useInbox = () => useSyncExternalStore(subscribe, () => state, () => state)
/** `clock` follows the server, so a wrong device time cannot hide or show a message early. */
export async function refreshInbox(): Promise<void> {
  const mine = ++generation
  try {
    const inbox = await readInbox()
    if (mine === generation) set({ inbox, clock: inbox ? Date.parse(inbox.now) : Date.now() })
  } catch { /* Keep what is on screen; the next round tries again. */ }
}
/** Polls while the tab is visible. A new identity drops the previous account's messages first. */
export function useInboxPolling(identity: string) {
  useEffect(() => {
    generation++
    set({ inbox: null })
    void refreshInbox()
    const round = () => { if (document.visibilityState === 'visible') void refreshInbox() }
    const timer = window.setInterval(round, EVERY)
    document.addEventListener('visibilitychange', round)
    window.addEventListener('customaov:platform', round)
    return () => { generation++; window.clearInterval(timer); document.removeEventListener('visibilitychange', round); window.removeEventListener('customaov:platform', round) }
  }, [identity])
}
export function dismissAnnouncement(id: string, signedIn: boolean) {
  const dismissed = [...state.dismissed.filter(x => x !== id), id].slice(-100)
  try { localStorage.setItem(DISMISSED, JSON.stringify(dismissed)) } catch { /* This page only. */ }
  set({ dismissed })
  if (signedIn) void markInboxRead([id], []).then(refreshInbox, () => undefined)
}
export async function markAllRead(): Promise<void> {
  const { inbox } = state
  if (!inbox) return
  const a = inbox.announcements.filter(x => !x.read).map(x => x.id), n = inbox.notifications.filter(x => !x.read).map(x => x.id)
  if (!a.length && !n.length) return
  await markInboxRead(a, n)
  await refreshInbox()
}
