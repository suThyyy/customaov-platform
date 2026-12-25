import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { resolveAvatar } from '../brand/defaults'
import { DATA_SOURCE } from './source'
import { getSupabaseClient } from './supabase/client'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MAX_AGE_MS = 60_000
const BATCH = 200

const known = new Map<string, { url?: string; at: number }>()
const waiting = new Set<string>()
const listeners = new Set<() => void>()
let version = 0
let timer: ReturnType<typeof setTimeout> | undefined

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const changed = () => {
  version++
  listeners.forEach((listener) => listener())
}

async function flush() {
  timer = undefined
  const ids = [...waiting]
  waiting.clear()
  for (let start = 0; start < ids.length; start += BATCH) {
    const batch = ids.slice(start, start + BATCH)
    try {
      const { data, error } = await getSupabaseClient().rpc('read_avatars', { p_users: batch })
      if (error) continue // Giữ ảnh đang có; ảnh mặc định vẫn hiện, lần mở sau sẽ hỏi lại.
      for (const id of batch) known.set(id, { url: resolveAvatar((data as Record<string, string>)[id]), at: Date.now() })
    } catch { /* mất mạng: như trên */ }
  }
  changed()
}

function request(ids: string[]) {
  if (DATA_SOURCE !== 'supabase') return
  for (const id of ids) {
    const row = known.get(id)
    if (!UUID.test(id) || waiting.has(id) || (row && Date.now() - row.at < MAX_AGE_MS)) continue
    known.set(id, { url: row?.url, at: Date.now() })
    waiting.add(id)
  }
  if (waiting.size) timer ??= setTimeout(() => void flush(), 20)
}

/** Avatar mà các tài khoản đã chọn. Gộp mọi lượt hỏi trên trang thành một lần gọi. */
export function useAccountAvatars(ids: readonly (string | null | undefined)[]) {
  const current = useSyncExternalStore(subscribe, () => version, () => version)
  const key = [...new Set(ids.filter(Boolean))].sort().join(' ')
  useEffect(() => { if (key) request(key.split(' ')) }, [key])
  // Hàm mới chỉ khi dữ liệu đổi, để dùng được trong useMemo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((id?: string | null) => (id ? known.get(id)?.url : undefined), [current])
}

/** Sau khi tự đổi ảnh thì mọi nơi trên trang đổi theo ngay. */
export function setAccountAvatar(id: string, url?: string) {
  known.set(id, { url, at: Date.now() })
  changed()
}
