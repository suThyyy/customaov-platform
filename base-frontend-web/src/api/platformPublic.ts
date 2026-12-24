// What every visitor reads: published configuration, logo, and the inbox (announcements, personal notices, maintenance).
import { DATA_SOURCE } from './source'
import { getSupabaseClient } from './supabase/client'

export type RestrictionKind = 'mute' | 'lock'
export interface Restriction { kind: RestrictionKind; days: 1 | 7 | 30 | null; until: string | null; reason: string; since: string }
export type AnnouncementDisplay = 'bar' | 'bell' | 'modal'
export type AnnouncementAudience = 'all' | 'signed_in' | 'admins' | 'community'
export interface AnnouncementInput {
  title: string; body: string; level: 1 | 2 | 3; display: AnnouncementDisplay; audience: AnnouncementAudience; community_id: string | null
  starts_at: string; ends_at: string | null; link: string | null; dismissible: boolean
}
export interface Announcement extends AnnouncementInput { id: string; community_name: string | null; version: number; state: 'live' | 'scheduled' | 'ended' }
export interface Notice { id: number; kind: string; title: string; body: string; link: string | null; created_at: string; read: boolean }
export interface Maintenance { starts_at: string; minutes: number }
export interface Inbox { now: string; maintenance: Maintenance | null; restriction: Restriction | null; announcements: (Announcement & { read: boolean })[]; notifications: Notice[] }

/** Anonymous on purpose: the page needs it before the session is restored, and OBS never signs in. */
async function anonymous<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim(), key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !key) return null
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000),
    headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  })
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  return response.json() as Promise<T>
}
const mock = () => import('../mocks/platformAdmin')

export async function readPublicConfig(): Promise<Record<string, unknown> | null> {
  const raw = DATA_SOURCE === 'mock' ? (await mock()).publicConfigDemo()
    : DATA_SOURCE === 'supabase' ? await anonymous<Record<string, { value: unknown }>>('read_app_config', {}) : null
  return raw && Object.fromEntries(Object.entries(raw).map(([key, entry]) => [key, entry.value]))
}
export async function readPublicAsset(id: string): Promise<string | null> {
  if (DATA_SOURCE === 'mock') return (await mock()).assetDemo(id)
  const asset = await anonymous<{ mime: string; base64: string }>('read_app_asset', { p_id: id })
  return asset && /^image\/(png|webp)$/.test(asset.mime) && /^[A-Za-z0-9+/=]+$/.test(asset.base64) ? `data:${asset.mime};base64,${asset.base64}` : null
}
/** Null when the server does not have the platform migrations yet. */
export async function readInbox(): Promise<Inbox | null> {
  if (DATA_SOURCE === 'mock') return (await mock()).inboxDemo()
  if (DATA_SOURCE !== 'supabase') return null
  const { data, error } = await getSupabaseClient().rpc('read_app_inbox')
  if (error) { if (error.code === 'PGRST202') return null; throw new Error(error.message) }
  return data as Inbox
}
export async function markInboxRead(announcements: string[], notifications: number[]): Promise<void> {
  if (!announcements.length && !notifications.length) return
  if (DATA_SOURCE === 'mock') return (await mock()).markInboxDemo(announcements, notifications)
  const { error } = await getSupabaseClient().rpc('mark_inbox_read', { p_announcements: announcements, p_notifications: notifications })
  if (error) throw new Error(error.message)
}
export async function readCommunityLock(id: string): Promise<string | null> {
  if (DATA_SOURCE === 'mock') return (await mock()).communityLockDemo(id)
  const { data, error } = await getSupabaseClient().rpc('read_community_lock', { p_id: id })
  if (error) { if (error.code === 'PGRST202') return null; throw new Error(error.message) }
  return (data as string | null) ?? null
}
export async function reportContent(kind: 'comment' | 'community', id: string, reason: string): Promise<void> {
  if (DATA_SOURCE === 'mock') return (await mock()).reportContentDemo(kind, id, reason)
  const { error } = await getSupabaseClient().rpc('report_content', { p_kind: kind, p_id: id, p_reason: reason })
  if (error) throw new Error(error.code === 'PGRST202' ? 'not_ready' : error.message)
}
