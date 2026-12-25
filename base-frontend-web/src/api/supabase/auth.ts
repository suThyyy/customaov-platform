import type { Me } from '@customaov/contracts'
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import type { AuthAdapter, RecoverySource, RecoveryState } from '../adapter'
import { clearDataCache } from '../hooks'
import { resolveAvatar } from '../../brand/defaults'
import { getSupabaseClient } from './client'
import { isRateLimitAuthError, mapSupabaseAuthError, throwSupabase } from './errors'
import { clearSupabaseRuntime } from './lifecycle'
import type { ProfileRow } from './types'

const capabilities = { readyImmediately: false, supportsRealtime: true, persistsWrites: true, isSampleData: false, showsSampleBadge: false } as const
const USER_NOT_FOUND_RE = /user not found|email not found|user_not_found/i
const RECOVERY_KEY = 'customaov.password-recovery.v1'
const NO_RECOVERY: RecoveryState = { status: 'none', email: null }

/** Đường dẫn nội bộ an toàn; `/` cũng về fallback vì landing đẩy người đã đăng nhập đi. */
export function safeNextPath(value: string | null | undefined, fallback = '/dashboard'): string {
  const trimmed = value?.trim() ?? ''
  if (!/^\/(?![/\\])/.test(trimmed) || /[\p{Cc}\\]/u.test(trimmed)) return fallback
  try {
    const base = 'https://app.invalid'
    const parsed = new URL(trimmed, base)
    const path = parsed.pathname + parsed.search + parsed.hash
    // `/.//host` chỉ lộ ra `//host` sau khi chuẩn hoá.
    return parsed.origin !== base || path === '/' || path.startsWith('//') ? fallback : path
  } catch {
    return fallback
  }
}

/** Supabase trả lỗi và token qua query hoặc hash của URL quay về. */
export function readAuthUrl(search: string, hash: string): { error: string; recovery: boolean } {
  const query = new URLSearchParams(search)
  const frag = new URLSearchParams(hash.replace(/^#/, ''))
  const error = ['error', 'error_code', 'error_description'].map((key) => frag.get(key) ?? query.get(key) ?? '').join(' ').trim()
  const token = frag.get('access_token') || frag.get('token_hash') || query.get('token_hash')
  const recovery = !error && Boolean(
    ((frag.get('type') ?? query.get('type')) === 'recovery' && token) || (query.get('login') === 'reset' && query.get('code')),
  )
  return { error, recovery }
}

function savedRecoveryUser(): string | null {
  try { return sessionStorage.getItem(RECOVERY_KEY) } catch { return null }
}

function saveRecoveryUser(id: string | null): void {
  try {
    if (id) sessionStorage.setItem(RECOVERY_KEY, id)
    else sessionStorage.removeItem(RECOVERY_KEY)
  } catch { /* Không lưu được thì chỉ mất khả năng khôi phục sau khi tải lại. */ }
}

let recovery = NO_RECOVERY
let recoveryUserId: string | null = null
/** Tab này mở từ link trong thư và SDK chưa kiểm xong link. */
let openedFromLink = false
const recoveryListeners = new Set<() => void>()

function setRecovery(next: RecoveryState, userId: string | null = null): void {
  recovery = next
  recoveryUserId = userId
  openedFromLink = false
  saveRecoveryUser(userId)
  for (const listener of recoveryListeners) listener()
}

/** Đọc URL trước khi Supabase client chạy và xoá hash. */
function beginRecovery(search: string, hash: string): void {
  const url = readAuthUrl(search, hash)
  openedFromLink = url.recovery
  recoveryUserId = null
  recovery = url.error && new URLSearchParams(search).get('login') === 'reset'
    ? { status: 'failed', email: null }
    : url.recovery || savedRecoveryUser() ? { status: 'checking', email: null } : NO_RECOVERY
}
if (typeof window !== 'undefined') beginRecovery(window.location.search, window.location.hash)

function handleRecoveryEvent(event: AuthChangeEvent, session: Session | null): void {
  const user = isAnonymousSupabaseUser(session?.user) ? undefined : session?.user
  if (recovery.status === 'ready' && user && user.id !== recoveryUserId) setRecovery(NO_RECOVERY)
  if (event === 'PASSWORD_RECOVERY') {
    // SDK phát sự kiện này sang mọi tab; chỉ tab mở link mới hiện form.
    if (user && openedFromLink) setRecovery({ status: 'ready', email: user.email ?? null }, user.id)
  } else if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
    if (recovery.status === 'ready') setRecovery(NO_RECOVERY)
  } else if (event === 'INITIAL_SESSION' && recovery.status === 'checking') {
    if (openedFromLink) {
      // SDK hẹn PASSWORD_RECOVERY bằng setTimeout(0) trước sự kiện này, nên hết lượt mà chưa có là link hỏng.
      setTimeout(() => { if (openedFromLink) setRecovery({ status: 'failed', email: null }) }, 0)
    } else if (user && user.id === savedRecoveryUser()) {
      setRecovery({ status: 'ready', email: user.email ?? null }, user.id)
    } else setRecovery(NO_RECOVERY)
  }
}

const recoverySource: RecoverySource = {
  get: () => recovery,
  subscribe(onChange) {
    recoveryListeners.add(onChange)
    return () => { recoveryListeners.delete(onChange) }
  },
  clear: () => setRecovery(NO_RECOVERY),
}

export const idleRecovery: RecoverySource = { get: () => NO_RECOVERY, subscribe: () => () => undefined, clear: () => undefined }

let googleAnswer: boolean | null = null

/** Mô phỏng tải lại trang tại URL cho trước; sessionStorage giữ nguyên. */
export function reloadAuthStateForTests(search = '', hash = ''): void {
  recoveryListeners.clear()
  googleAnswer = null
  beginRecovery(search, hash)
}

function safeUsername(value: string): string {
  const normalized = value.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '')
  return (normalized || 'user').slice(0, 20).padEnd(3, '0')
}

function uidFromId(id: string): string {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return String(hash % 1_000_000).padStart(6, '0')
}

export function isAnonymousSupabaseUser(user: User | null | undefined): boolean {
  return Boolean(user?.is_anonymous || user?.app_metadata?.is_anonymous === true)
}

export async function mapSupabaseUser(user: User): Promise<Me> {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from('profiles')
    .select('id, role, display_name, avatar_url, bio, created_at')
    .eq('id', user.id)
    .maybeSingle<ProfileRow>()
  if (error) throwSupabase(error)
  const emailPrefix = user.email?.split('@')[0] || 'user'
  const displayName = data?.display_name?.trim() || emailPrefix
  return {
    id: user.id,
    username: safeUsername(data?.display_name || emailPrefix),
    displayName: displayName.slice(0, 24),
    avatarUrl: resolveAvatar(data?.avatar_url) ?? null,
    level: 1,
    crowned: data?.role === 'admin' || data?.role === 'organizer',
    uid: uidFromId(user.id),
  }
}

async function meFromUser(user: User | null | undefined): Promise<Me | null> {
  return !user || isAnonymousSupabaseUser(user) ? null : mapSupabaseUser(user)
}

export const supabaseAuthAdapter: AuthAdapter = {
  ...capabilities,
  authFlow: 'supabase',
  initial: () => ({ loggedIn: false, user: null }),
  async restore() {
    const { data, error } = await getSupabaseClient().auth.getSession()
    if (error) throw mapSupabaseAuthError(error)
    return meFromUser(data.session?.user)
  },
  subscribe(onChange) {
    let currentUserId: string | null = null
    let generation = 0
    let active = true
    const client = getSupabaseClient()
    const { data } = client.auth.onAuthStateChange((event, session) => {
      handleRecoveryEvent(event, session)
      const token = ++generation
      const nextUserId = isAnonymousSupabaseUser(session?.user) ? null : session?.user?.id ?? null
      const changed = currentUserId !== nextUserId
      currentUserId = nextUserId
      if (!nextUserId) onChange(false, null)
      // Leave the Auth callback before awaiting SDK requests (Auth holds a lock).
      void Promise.resolve().then(async () => {
        if (changed || !nextUserId) {
          await clearSupabaseRuntime()
          clearDataCache()
        }
        return meFromUser(session?.user)
      }).then((user) => { if (active && token === generation) onChange(Boolean(user), user) }, () => { if (active && token === generation) onChange(false, null) })
    })
    return () => {
      active = false
      generation += 1
      data.subscription.unsubscribe()
    }
  },
  remember: () => undefined,
  async login(body) {
    return this.emailAuth!.login(body.username, body.password)
  },
  async register(body) {
    const result = await this.emailAuth!.signUp(body.username, body.password, body.displayName)
    if (!result.user) throw new Error('OTP verification required')
    return { user: result.user }
  },
  async logout() {
    setRecovery(NO_RECOVERY)
    await clearSupabaseRuntime()
    clearDataCache()
    const { error } = await getSupabaseClient().auth.signOut()
    if (error) throw mapSupabaseAuthError(error)
  },
  emailAuth: {
    async login(email, password) {
      const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw mapSupabaseAuthError(error)
      const user = await meFromUser(data.user)
      if (!user) throw new Error('Phiên anonymous không phải tài khoản đăng nhập.')
      return { user }
    },
    async signUp(email, password, displayName) {
      const { data, error } = await getSupabaseClient().auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim(), ingame_name: displayName.trim() } },
      })
      if (error) throw mapSupabaseAuthError(error)
      const user = data.session ? await meFromUser(data.user) : null
      return { needsOtp: !data.session, user }
    },
    async verifyOtp(email, token) {
      const { data, error } = await getSupabaseClient().auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'email' })
      if (error) throw mapSupabaseAuthError(error)
      const user = await meFromUser(data.user)
      if (!user) throw new Error('Không thể khôi phục tài khoản sau khi xác minh.')
      return { user }
    },
    async requestPasswordReset(email, next) {
      const redirectTo = `${window.location.origin}/?login=reset&next=${encodeURIComponent(safeNextPath(next))}`
      const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), { redirectTo })
      if (!error) return
      if (isRateLimitAuthError(error)) throw mapSupabaseAuthError(error)
      const candidate = error as { message?: string; code?: string }
      if (USER_NOT_FOUND_RE.test(`${candidate?.message ?? ''} ${candidate?.code ?? ''}`)) return
      throw mapSupabaseAuthError(error)
    },
    async updatePassword(password, code) {
      const { auth } = getSupabaseClient()
      const level = await auth.mfa.getAuthenticatorAssuranceLevel()
      if (level.error) throw mapSupabaseAuthError(level.error)
      if (level.data.currentLevel !== 'aal2' && (code || level.data.nextLevel === 'aal2')) {
        if (!code) throw mapSupabaseAuthError({ code: 'insufficient_aal' })
        const factors = await auth.mfa.listFactors()
        if (factors.error) throw mapSupabaseAuthError(factors.error)
        const factor = factors.data.totp[0]
        if (!factor) throw new Error('Tài khoản chưa có ứng dụng xác thực dùng được ở đây.')
        const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code })
        if (error) throw mapSupabaseAuthError(error)
      }
      const { error } = await auth.updateUser({ password })
      if (error) throw mapSupabaseAuthError(error)
      setRecovery(NO_RECOVERY)
    },
    async googleEnabled() {
      if (googleAnswer !== null) return googleAnswer
      const url = import.meta.env.VITE_SUPABASE_URL?.trim()
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
      if (!url || !anonKey) return false
      try {
        const response = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/settings`, {
          method: 'GET',
          headers: { apikey: anonKey },
          signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) return false
        const data = await response.json() as { external?: { google?: unknown } }
        googleAnswer = data?.external?.google === true
        return googleAnswer
      } catch {
        return false
      }
    },
    async signInWithGoogle(next) {
      const redirectTo = `${window.location.origin}/?login=login&next=${encodeURIComponent(safeNextPath(next))}`
      const { error } = await getSupabaseClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      })
      if (error) throw mapSupabaseAuthError(error)
    },
    recovery: recoverySource,
  },
}
