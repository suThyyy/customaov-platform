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
  const [snapshot, setSnapshot] = useState<{ load: typeof load; value: T }>()
  const data = snapshot?.load === load ? snapshot.value : null
  const [error, setError] = useState('')
  const request = useRef({ version: 0 }).current
  const reload = useCallback(async () => {
    const current = ++request.version
    try {
      const next = await load()
      if (current !== request.version) return false
      setSnapshot({load, value: next})
      setError('')
      return true
    } catch (e) {
      if (current === request.version) {
        const offline = e instanceof Error && /Failed to fetch|NetworkError|Load failed/i.test(e.message)
        if (!offline) setSnapshot(undefined)
        setError(offline ? 'Mất kết nối. Hãy kiểm tra mạng và thử lại.' : communityErrorText(e))
      }
      return false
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
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  /** Sends one command; toasts only after the authoritative snapshot reloads. */
  const run = useCallback(async (action: CommunityAction, ok?: string): Promise<boolean> => {
    if (!data || sending.current) return false
    sending.current = true
    setBusy(true)
    try {
      await commandCommunity(actor, id, data.version, action)
      if (action.type === 'delete_community' || await reload()) {
        if (ok) notify(ok)
      } else notify('Đã gửi thay đổi. Chưa thể cập nhật dữ liệu, vui lòng tải lại.')
      return true
    } catch (e) {
      if (isStale(e)) await reload()
      notify('Chưa thực hiện được', communityErrorText(e))
      return false
    } finally { sending.current = false; setBusy(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, key, id, reload, notify])
  return { snap: data, error, reload, run, busy }
}
