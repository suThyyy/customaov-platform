import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session, SupabaseClient, User } from '@supabase/supabase-js'
import { reloadAuthStateForTests, safeNextPath, supabaseAuthAdapter } from './auth'
import { setSupabaseClientForUnitTests } from './client'
import { mapSupabaseAuthError } from './errors'
import { registerSupabaseCleanup } from './lifecycle'

const user = { id: 'user-1', email: 'tester@example.test', app_metadata: {} } as User
const profile = { id: user.id, role: 'player', display_name: 'Tester', avatar_url: null, bio: null, created_at: '2026-01-01' }

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void

function fakeClient(overrides: Record<string, unknown> = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: profile, error: null })
  const query = { select: vi.fn(() => query), eq: vi.fn(() => query), maybeSingle }
  const listeners = new Set<AuthListener>()
  const auth = {
    signInWithPassword: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session: { user } }, error: null }),
    signUp: vi.fn().mockResolvedValue({ data: { user, session: null }, error: null }),
    verifyOtp: vi.fn().mockResolvedValue({ data: { user, session: { user } }, error: null }),
    resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: null }),
    updateUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    signInWithOAuth: vi.fn().mockResolvedValue({ data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/auth' }, error: null }),
    onAuthStateChange: vi.fn((cb: AuthListener) => {
      listeners.add(cb)
      return { data: { subscription: { unsubscribe: vi.fn(() => { listeners.delete(cb) }) } } }
    }),
    mfa: {
      getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }),
      listFactors: vi.fn().mockResolvedValue({ data: { totp: [{ id: 'factor-1' }] }, error: null }),
      challengeAndVerify: vi.fn().mockResolvedValue({ data: {}, error: null }),
    },
    ...(overrides.auth as object),
  }
  const emit = (event: AuthChangeEvent, session: Session | null) => {
    for (const listener of [...listeners]) listener(event, session)
  }
  const client = { auth, from: vi.fn(() => query), ...overrides } as unknown as SupabaseClient
  return { client, emit }
}

afterEach(() => {
  setSupabaseClientForUnitTests(null)
  sessionStorage.clear()
  reloadAuthStateForTests()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('Supabase auth adapter (unit)', () => {
  it('đăng nhập bằng email và map hồ sơ', async () => {
    const { client } = fakeClient()
    setSupabaseClientForUnitTests(client)
    const result = await supabaseAuthAdapter.emailAuth!.login(' tester@example.test ', 'password')
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'tester@example.test', password: 'password' })
    expect(result.user.displayName).toBe('Tester')
  })

  it('map lỗi sai mật khẩu sang tiếng Việt', async () => {
    const { client } = fakeClient({ auth: { signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: new Error('Invalid login credentials') }) } })
    setSupabaseClientForUnitTests(client)
    await expect(supabaseAuthAdapter.emailAuth!.login('x@example.test', 'bad')).rejects.toThrow('Email hoặc mật khẩu không đúng')
  })

  it('khôi phục phiên thường nhưng coi anonymous là khách', async () => {
    setSupabaseClientForUnitTests(fakeClient().client)
    await expect(supabaseAuthAdapter.restore()).resolves.toMatchObject({ displayName: 'Tester' })
    setSupabaseClientForUnitTests(fakeClient({ auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { ...user, is_anonymous: true } } }, error: null }) } }).client)
    await expect(supabaseAuthAdapter.restore()).resolves.toBeNull()
  })

  it('đăng ký chuyển sang OTP rồi xác minh', async () => {
    const { client } = fakeClient()
    setSupabaseClientForUnitTests(client)
    await expect(supabaseAuthAdapter.emailAuth!.signUp('new@example.test', 'password', 'New User')).resolves.toEqual({ needsOtp: true, user: null })
    await expect(supabaseAuthAdapter.emailAuth!.verifyOtp('new@example.test', '123456')).resolves.toMatchObject({ user: { displayName: 'Tester' } })
    expect(client.auth.verifyOtp).toHaveBeenCalledWith({ email: 'new@example.test', token: '123456', type: 'email' })
  })

  it('đăng xuất dọn subscription runtime trước khi signOut', async () => {
    const cleanup = vi.fn()
    registerSupabaseCleanup(cleanup)
    const { client } = fakeClient()
    setSupabaseClientForUnitTests(client)
    await supabaseAuthAdapter.logout()
    expect(cleanup).toHaveBeenCalledOnce()
    expect(client.auth.signOut).toHaveBeenCalledOnce()
  })

  it('gửi thư đặt lại mật khẩu tới /?login=reset, ẩn lỗi email không tồn tại và giữ lỗi giới hạn tần suất', async () => {
    const { client } = fakeClient()
    setSupabaseClientForUnitTests(client)
    await expect(supabaseAuthAdapter.emailAuth!.requestPasswordReset(' player@example.test ', '/join/CODE42')).resolves.toBeUndefined()
    expect(client.auth.resetPasswordForEmail).toHaveBeenCalledWith('player@example.test', {
      redirectTo: `${window.location.origin}/?login=reset&next=%2Fjoin%2FCODE42`,
    })

    const unknown = fakeClient({
      auth: { resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: { message: 'User not found', code: 'user_not_found' } }) },
    })
    setSupabaseClientForUnitTests(unknown.client)
    await expect(supabaseAuthAdapter.emailAuth!.requestPasswordReset('missing@example.test')).resolves.toBeUndefined()

    const rateLimited = fakeClient({
      auth: { resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: { message: 'Email rate limit exceeded', status: 429, code: 'over_email_send_rate_limit' } }) },
    })
    setSupabaseClientForUnitTests(rateLimited.client)
    await expect(supabaseAuthAdapter.emailAuth!.requestPasswordReset('player@example.test')).rejects.toThrow('quá nhiều lần')
  })

  const LINK = ['?login=reset', '#access_token=abc&refresh_token=def&type=recovery'] as const
  const session = { user } as Session
  const other = { user: { ...user, id: 'user-2' } } as Session
  const status = () => supabaseAuthAdapter.emailAuth!.recovery!.get().status
  /** Mở (hoặc tải lại) trang rồi để adapter nghe sự kiện Auth. */
  function openPage(url: readonly [string, string] = ['', ''], overrides = {}) {
    reloadAuthStateForTests(...url)
    const fake = fakeClient(overrides)
    setSupabaseClientForUnitTests(fake.client)
    supabaseAuthAdapter.subscribe(vi.fn())
    return fake
  }
  const settle = () => new Promise((done) => setTimeout(done, 5))

  it('hiện form từ link trong thư, giữ lại sau khi tải lại trang và xóa khi đổi mật khẩu xong', async () => {
    const page = openPage(LINK)
    expect(status()).toBe('checking')
    page.emit('INITIAL_SESSION', session)
    expect(status()).toBe('checking')
    page.emit('PASSWORD_RECOVERY', session)
    expect(supabaseAuthAdapter.emailAuth!.recovery!.get()).toEqual({ status: 'ready', email: user.email })
    await settle()
    expect(status()).toBe('ready')

    const reloaded = openPage(['?login=reset', ''])
    expect(status()).toBe('checking')
    reloaded.emit('INITIAL_SESSION', session)
    expect(status()).toBe('ready')

    await supabaseAuthAdapter.emailAuth!.updatePassword('new-secret-123')
    expect(reloaded.client.auth.updateUser).toHaveBeenCalledWith({ password: 'new-secret-123' })
    expect(status()).toBe('none')
    openPage(['?login=reset', ''])
    expect(status()).toBe('none')
  })

  it.each([
    ['người dùng khác', 'INITIAL_SESSION', other],
    ['không có phiên', 'INITIAL_SESSION', null],
  ] as const)('không khôi phục form sau khi tải lại nếu %s', (_name, event, next) => {
    openPage(LINK).emit('PASSWORD_RECOVERY', session)
    openPage().emit(event, next)
    expect(status()).toBe('none')
    expect(sessionStorage).toHaveLength(0)
  })

  it.each([
    ['đăng xuất', 'SIGNED_OUT', null],
    ['đổi người dùng', 'SIGNED_IN', other],
    ['đổi mật khẩu ở tab khác', 'USER_UPDATED', session],
  ] as const)('xóa trạng thái khôi phục khi %s', (_name, event, next) => {
    const page = openPage(LINK)
    page.emit('PASSWORD_RECOVERY', session)
    expect(status()).toBe('ready')
    page.emit(event, next)
    expect(status()).toBe('none')
    expect(sessionStorage).toHaveLength(0)
  })

  it('bỏ qua PASSWORD_RECOVERY do tab khác phát sang', () => {
    openPage().emit('PASSWORD_RECOVERY', session)
    expect(status()).toBe('none')
  })

  it('báo link hỏng khi SDK kiểm xong mà không xác nhận, hoặc URL mang lỗi', async () => {
    openPage(LINK).emit('INITIAL_SESSION', null)
    expect(status()).toBe('checking')
    await settle()
    expect(status()).toBe('failed')
    openPage(['?login=reset', '#error=access_denied&error_code=otp_expired'])
    expect(status()).toBe('failed')
  })

  it('vẫn dùng được form khi trình duyệt chặn sessionStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    openPage(LINK).emit('PASSWORD_RECOVERY', session)
    expect(status()).toBe('ready')
  })

  it('đòi mã xác thực hai lớp trước khi đổi mật khẩu của tài khoản cần aal2', async () => {
    const { client } = openPage()
    const { mfa } = client.auth
    vi.mocked(mfa.getAuthenticatorAssuranceLevel).mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2', currentAuthenticationMethods: [] }, error: null })
    const { updatePassword } = supabaseAuthAdapter.emailAuth!
    await expect(updatePassword('new-secret-123')).rejects.toMatchObject({ code: 'insufficient_aal', message: expect.stringContaining('xác thực hai lớp') })
    expect(client.auth.updateUser).not.toHaveBeenCalled()

    vi.mocked(mfa.challengeAndVerify).mockResolvedValueOnce({ data: null, error: { message: 'Invalid TOTP code entered', code: 'mfa_verification_failed' } } as never)
    await expect(updatePassword('new-secret-123', '000000')).rejects.toThrow('Mã chưa đúng')
    expect(client.auth.updateUser).not.toHaveBeenCalled()

    await updatePassword('new-secret-123', '123456')
    expect(mfa.challengeAndVerify).toHaveBeenLastCalledWith({ factorId: 'factor-1', code: '123456' })
    expect(client.auth.updateUser).toHaveBeenCalledOnce()
  })

  it.each([
    ['Password should be at least 10 characters.', 'ít nhất 10 ký tự'],
    ['Password is known to be weak and easy to guess, please choose a different one.', 'quá dễ đoán'],
    ['Password should contain at least one character of each: abc, 123.', 'chưa đủ mạnh'],
  ])('giải thích đúng lý do mật khẩu yếu: %s', (message, expected) => {
    expect(mapSupabaseAuthError({ message, code: 'weak_password' }).message).toContain(expected)
  })

  it('googleEnabled chỉ trả true khi /auth/v1/settings có external.google === true và trả false khi lỗi', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co/')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-anon-key')
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ external: { google: true } }), { status: 200 }))
    await expect(supabaseAuthAdapter.emailAuth!.googleEnabled()).resolves.toBe(true)
    expect(fetchSpy).toHaveBeenCalledWith('https://demo.supabase.co/auth/v1/settings', {
      method: 'GET',
      headers: { apikey: 'public-anon-key' },
      signal: expect.any(AbortSignal),
    })
    await supabaseAuthAdapter.emailAuth!.googleEnabled()
    expect(fetchSpy).toHaveBeenCalledOnce()
    reloadAuthStateForTests()

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ external: { google: false } }), { status: 200 }))
    await expect(supabaseAuthAdapter.emailAuth!.googleEnabled()).resolves.toBe(false)
    reloadAuthStateForTests()

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ external: { google: 'true' } }), { status: 200 }))
    await expect(supabaseAuthAdapter.emailAuth!.googleEnabled()).resolves.toBe(false)
    reloadAuthStateForTests()

    fetchSpy.mockResolvedValueOnce(new Response('fail', { status: 500 }))
    await expect(supabaseAuthAdapter.emailAuth!.googleEnabled()).resolves.toBe(false)

    fetchSpy.mockRejectedValueOnce(new Error('network'))
    await expect(supabaseAuthAdapter.emailAuth!.googleEnabled()).resolves.toBe(false)
  })

  it('signInWithGoogle giữ link mời /join/CODE và từ chối đường dẫn next không an toàn', async () => {
    const { client } = fakeClient()
    setSupabaseClientForUnitTests(client)

    await supabaseAuthAdapter.emailAuth!.signInWithGoogle('/join/CODE42')
    expect(client.auth.signInWithOAuth).toHaveBeenLastCalledWith({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/?login=login&next=%2Fjoin%2FCODE42` },
    })

    for (const unsafe of ['https://evil.example/phish', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/.//evil.example', '/a/..//evil.example', '/', '']) {
      expect(safeNextPath(unsafe)).toBe('/dashboard')
      await supabaseAuthAdapter.emailAuth!.signInWithGoogle(unsafe)
      expect(client.auth.signInWithOAuth).toHaveBeenLastCalledWith({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/?login=login&next=%2Fdashboard` },
      })
    }
  })
})
