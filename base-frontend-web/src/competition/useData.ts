import { useEffect, useRef, useState } from 'react'
import { useCommunityActor } from '../components/domain/community/useCommunity'
import { subscribeCommunity } from '../api/community'
import { subscribeRoomV2 } from '../api/roomModes'
import { useToast } from '../context/AppContext'
import { competition, message, subscribeCompetition } from './api'
import type { Action } from './types'
export type Api = ReturnType<typeof competition>
/** Nhịp hỏi lại khi tab đã nhận được tin realtime; lúc này polling chỉ còn để dự phòng. */
export const LIVE_DELAY = 20_000
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/**
 * `live` trả về phần dữ liệu mà realtime có báo khi đổi. Người không phải thành viên phòng vẫn kết nối được
 * nhưng không nhận tin nào (RLS của `rooms`), nên chỉ giãn nhịp sau khi đã nhận tin, và quay lại `delay` khi tin bị sót.
 */
export function useData<T>(key: string, load: (api: Api) => Promise<T>, delay: number | ((data: T) => number) = 10_000, live?: (data: T) => unknown) {
  const actor = useCommunityActor(),
    scope = JSON.stringify([actor?.id, actor?.role, key])
  const [snapshot, set] = useState<{ scope: string; data?: T; error?: string }>()
  const [busy, pending] = useState(false)
  const current = useRef({ scope, load, actor, live })
  const refresh = useRef(() => {})
  const retry = useRef({ body: '', id: '' })
  const lock = useRef(false)
  const mounted = useRef(false)
  const { notify } = useToast()
  useEffect(() => {
    current.current = { scope, load, actor, live }
  })
  useEffect(() => {
    let alive = true,
      running = false,
      again = false,
      forceAgain = false,
      connected = false,
      hearing = false,
      heard = false,
      seen: unknown,
      timer = 0
    mounted.current = true
    async function fetchData(force = false, polled = false) {
      if (!alive || (document.hidden && !force)) return
      if (running) {
        again = true
        forceAgain ||= force
        return
      }
      running = true
      try {
        const value = await current.current.load(competition(current.current.actor))
        if (alive && !again) {
          const version = current.current.live?.(value)
          if (polled && hearing && !heard && version !== seen) {
            hearing = false
            schedule()
          }
          if (typeof delay === 'function') schedule(delay(value))
          seen = version
          heard = false
          set((old) =>
            old?.scope === scope && !old.error && old.data !== undefined && same(old.data, value) ? old : { scope, data: value })
        }
      } catch (e) {
        if (alive && !again) {
          const transient = key.startsWith('event:') && (e instanceof TypeError || !navigator.onLine || (e instanceof Error && /Failed to fetch|NetworkError|Load failed/i.test(e.message)))
          set(old => ({scope, error: message(e), data: transient && old?.scope === scope ? old.data : undefined}))
        }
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
    let interval = typeof delay === 'number' ? delay : 10_000
    const schedule = (next = interval) => {
      clearTimeout(timer)
      interval = next
      if (!interval) return
      timer = window.setTimeout(() => {
        if (!running) void fetchData(false, true)
        schedule()
      }, connected && hearing ? LIVE_DELAY : interval)
    }
    schedule()
    const onVisibleOrOnline = () => void fetchData()
    const off = subscribeCommunity(onVisibleOrOnline)
    const offCompetition = subscribeCompetition(() => void fetchData(true))
    const unsub = key.startsWith('room:') ? subscribeRoomV2(key.slice(5), (changed) => {
      if (changed) {
        heard = true
        if (!hearing) {
          hearing = true
          schedule()
        }
      }
      void fetchData()
    }, (status) => {
      if (connected === (status === 'connected')) return
      connected = !connected
      schedule()
    }) : undefined
    document.addEventListener('visibilitychange', onVisibleOrOnline)
    window.addEventListener('online', onVisibleOrOnline)
    return () => {
      alive = false
      mounted.current = false
      retry.current = { body: '', id: '' }
      clearTimeout(timer)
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
