import { useCallback, useEffect, useRef, useState } from 'react'
import { DATA_SOURCE } from '../../../api'
import { commandCommunity, communityErrorText, communityPersona, isStale, listCommunities, readCommunity, subscribeCommunity } from '../../../api/community'
import type { CommunityAction, CommunityActor, CommunitySnapshot, CommunitySummary } from '../../../api/communityTypes'
import { useAuth, useToast } from '../../../context/AppContext'

/** Who acts on Community: the Supabase user, or in Mock the "Xem với tư cách" persona. Null for guests. */
export function useCommunityActor(): CommunityActor | null {
  const { loggedIn, user, role } = useAuth()
  const [persona, setPersona] = useState(communityPersona)
  useEffect(() => subscribeCommunity(() => setPersona(communityPersona())), [])
  if (!loggedIn) return null
  const actorRole = (role ?? 'user') as CommunityActor['role']
  if (DATA_SOURCE === 'mock') return { id: persona, name: persona, role: actorRole }
  return user ? { id: user.id, name: user.displayName, role: actorRole } : null
}

function useLoader<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState('')
  const request = useRef({ version: 0 }).current
  const reload = useCallback(async () => {
    const current = ++request.version
    try {
      const next = await load()
      if (current === request.version) { setData(next); setError('') }
    } catch (e) {
      if (current === request.version) setError(communityErrorText(e))
    }
  }, [load, request])
  useEffect(() => {
    void reload()
    const off = subscribeCommunity(reload)
    window.addEventListener('online', reload)
    return () => { request.version++; off(); window.removeEventListener('online', reload) }
  }, [reload, request])
  return { data, error, reload }
}

export function useCommunityList(actor: CommunityActor | null) {
  const key = actor ? `${actor.id}:${actor.role}` : 'guest'
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => listCommunities(actor), [key])
  const { data, error, reload } = useLoader<CommunitySummary[]>(load)
  return { list: data, error, reload }
}

export function useCommunitySnapshot(actor: CommunityActor | null, id: string) {
  const key = actor ? `${actor.id}:${actor.role}` : 'guest'
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => readCommunity(actor, id), [key, id])
  const { data, error, reload } = useLoader<CommunitySnapshot>(load)
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  /** Sends one command; toasts only after the authoritative snapshot reloads. */
  const run = useCallback(async (action: CommunityAction, ok?: string): Promise<boolean> => {
    if (!data) return false
    setBusy(true)
    try {
      await commandCommunity(actor, id, data.version, action)
      await reload()
      if (ok) notify(ok)
      return true
    } catch (e) {
      if (isStale(e)) await reload()
      notify('Chưa thực hiện được', communityErrorText(e))
      return false
    } finally { setBusy(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, key, id, reload, notify])
  return { snap: data, error, reload, run, busy }
}
