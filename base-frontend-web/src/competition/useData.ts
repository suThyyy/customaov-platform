import { useEffect, useRef, useState } from 'react'
import { useCommunityActor } from '../components/domain/community/useCommunity'
import { subscribeCommunity } from '../api/community'
import { subscribeRoomV2 } from '../api/roomModes'
import { useToast } from '../context/AppContext'
import { competition, message, subscribeCompetition } from './api'
import type { Action } from './types'
export type Api = ReturnType<typeof competition>
export function useData<T>(key: string, load: (api: Api) => Promise<T>, delay = 2000) {
  const actor = useCommunityActor(),
    scope = JSON.stringify([actor?.id, key])
  const [snapshot, set] = useState<{ scope: string; data?: T; error?: string }>()
  const [busy, pending] = useState(false)
  const current = useRef({ scope, load, actor })
  const refresh = useRef(() => {})
  const retry = useRef({ body: '', id: '' })
  const lock = useRef(false)
  const mounted = useRef(false)
  const { notify } = useToast()
  useEffect(() => {
    current.current = { scope, load, actor }
  })
  useEffect(() => {
    let alive = true,
      running = false,
      again = false,
      forceAgain = false
    mounted.current = true
    async function fetchData(force = false) {
      if (!alive || (document.hidden && !force)) return
      if (running) {
        again = true
        forceAgain ||= force
        return
      }
      running = true
      try {
        const value = await current.current.load(competition(current.current.actor))
        if (alive && !again) set({ scope, data: value })
      } catch (e) {
        if (alive && !again) set({ scope, error: message(e) })
      } finally {
        running = false
        if (again) {
          const forceRefresh = forceAgain
          again = false
          forceAgain = false
          void fetchData(forceRefresh)
        }
      }
    }
    refresh.current = fetchData
    void fetchData()
    const timer = window.setInterval(() => {
      if (!running) void fetchData()
    }, delay)
    const onVisibleOrOnline = () => void fetchData()
    const off = subscribeCommunity(onVisibleOrOnline)
    const offCompetition = subscribeCompetition(() => void fetchData(true))
    const unsub = key.startsWith('room:') ? subscribeRoomV2(key.slice(5), onVisibleOrOnline) : undefined
    document.addEventListener('visibilitychange', onVisibleOrOnline)
    window.addEventListener('online', onVisibleOrOnline)
    return () => {
      alive = false
      mounted.current = false
      retry.current = { body: '', id: '' }
      clearInterval(timer)
      off()
      offCompetition?.()
      unsub?.()
      document.removeEventListener('visibilitychange', onVisibleOrOnline)
      window.removeEventListener('online', onVisibleOrOnline)
    }
  }, [scope, key, delay])
  async function run<R>(payload: unknown, fn: (api: Api, id: string) => Promise<R>, onFailure?: (error: unknown) => void) {
    if (lock.current) return
    pending(true)
    lock.current = true
    const body = JSON.stringify([scope, payload])
    if (retry.current.body !== body) retry.current = { body, id: crypto.randomUUID() }
    try {
      const result = await fn(competition(actor), retry.current.id)
      retry.current.body = ''
      if (mounted.current && scope === current.current.scope) {
        refresh.current()
        return { result }
      }
    } catch (e) {
      if (!mounted.current || scope !== current.current.scope) return
      notify('Chưa thực hiện được', message(e))
      onFailure?.(e)
      refresh.current()
    } finally {
      lock.current = false
      if (mounted.current) pending(false)
    }
  }
  const command = (a: Action, onFailure?: (error: unknown) => void) => run(a, (api, id) => api.command(a, id), onFailure)
  return {
    actor,
    data: snapshot?.scope === scope ? snapshot.data : undefined,
    error: snapshot?.scope === scope ? snapshot.error : undefined,
    reload: () => refresh.current(),
    busy,
    run,
    command,
  }
}
