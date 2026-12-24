import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { DEFAULTS } from '../platform/config'
import { adoptConfig } from '../platform/store'
import type { RecoveryState } from '../api/adapter'
import { LoginModal, type LoginIntent } from './LoginModal'

const state = vi.hoisted(() => ({
  user: { id: 'u1', username: 'demo', displayName: 'Người chơi', uid: '100001', avatarUrl: null, level: 1, crowned: false },
  loggedIn: false,
  loading: false,
  recovery: { status: 'none', email: null } as RecoveryState,
  recoveryListeners: new Set<() => void>(),
  adapter: {
    authFlow: 'supabase' as 'sample' | 'supabase',
    emailAuth: {
      login: vi.fn(),
      signUp: vi.fn(),
      verifyOtp: vi.fn(),
      requestPasswordReset: vi.fn(),
      updatePassword: vi.fn(),
      googleEnabled: vi.fn(),
      signInWithGoogle: vi.fn(),
      recovery: {
        get: () => state.recovery,
        subscribe: (cb: () => void) => { state.recoveryListeners.add(cb); return () => { state.recoveryListeners.delete(cb) } },
        clear: vi.fn(),
      },
    },
  },
  login: vi.fn(),
  notify: vi.fn(),
}))

vi.mock('../api', () => ({ authAdapter: state.adapter, currentUser: { id: 'demo', name: 'Người chơi mẫu', avatar: '', level: 1 } }))
vi.mock('../context/AppContext', () => ({
  useAuth: () => ({ login: state.login, loggedIn: state.loggedIn, loading: state.loading }),
  useToast: () => ({ notify: state.notify }),
}))

function LocationEcho() {
  const { pathname, search } = useLocation()
  return <p data-testid="location">{pathname + search}</p>
}

function mount(intent: LoginIntent = 'login', redirectTo = '/dashboard', entry = '/', onClose = () => {}) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <LoginModal intent={intent} redirectTo={redirectTo} onClose={onClose} />
      <LocationEcho />
    </MemoryRouter>,
  )
}

function setRecovery(status: RecoveryState['status'], email: string | null = null) {
  state.recovery = { status, email }
  for (const cb of [...state.recoveryListeners]) cb()
}

function submit() { fireEvent.submit(screen.getByLabelText('Email').closest('form')!) }

beforeEach(() => {
  vi.clearAllMocks()
  state.adapter.authFlow = 'supabase'
  state.loggedIn = false
  state.loading = false
  state.recovery = { status: 'none', email: null }
  state.recoveryListeners.clear()
  adoptConfig({ settings: DEFAULTS.settings, catalog: DEFAULTS.catalog, ui: DEFAULTS.ui })
  state.adapter.emailAuth.login.mockResolvedValue({ user: state.user })
  state.adapter.emailAuth.signUp.mockResolvedValue({ needsOtp: true, user: null })
  state.adapter.emailAuth.verifyOtp.mockResolvedValue({ user: state.user })
  state.adapter.emailAuth.requestPasswordReset.mockResolvedValue(undefined)
  state.adapter.emailAuth.updatePassword.mockResolvedValue(undefined)
  state.adapter.emailAuth.googleEnabled.mockResolvedValue(false)
  state.adapter.emailAuth.signInWithGoogle.mockResolvedValue(undefined)
  state.adapter.emailAuth.recovery.clear.mockImplementation(() => setRecovery('none'))
})

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('fails closed when Supabase email authentication is unavailable', () => {
  const emailAuth = state.adapter.emailAuth
  const fetch = vi.spyOn(globalThis, 'fetch')
  Object.defineProperty(state.adapter, 'emailAuth', { configurable: true, writable: true, value: undefined })
  try {
    mount()
    expect(screen.getByRole('alert').textContent).toContain('Chưa cấu hình xác thực Supabase')
    expect(screen.queryByRole('button', { name: /tài khoản mẫu/i })).toBeNull()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(state.login).not.toHaveBeenCalled()
    expect(emailAuth.login).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.getByTestId('location').textContent).toBe('/')
  } finally {
    state.adapter.emailAuth = emailAuth
  }
})

it('logs in through Supabase and preserves the requested redirect', async () => {
  mount()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'local-test-password' } })
  submit()
  await waitFor(() => expect(state.login).toHaveBeenCalledWith(state.user))
  expect(state.adapter.emailAuth.login).toHaveBeenCalledWith('player@example.invalid', 'local-test-password')
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/dashboard'))
})

it('rejects unsafe redirectTo values and falls back to /dashboard', async () => {
  mount('login', '//evil.example/steal')
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'local-test-password' } })
  submit()
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/dashboard'))
})

it('keeps signup pending until OTP confirmation succeeds', async () => {
  mount('register')
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  fireEvent.change(screen.getByLabelText('Tên hiển thị'), { target: { value: 'Người chơi' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'local-test-password' } })
  submit()
  await screen.findByRole('heading', { name: 'Xác minh email' })
  expect(state.login).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Mã OTP'), { target: { value: '123456' } })
  submit()
  await waitFor(() => expect(state.adapter.emailAuth.verifyOtp).toHaveBeenCalledWith('player@example.invalid', '123456'))
  await waitFor(() => expect(state.login).toHaveBeenCalledWith(state.user))
})

it('shows Supabase errors without offering a Mock session', async () => {
  state.adapter.emailAuth.login.mockRejectedValueOnce(new Error('Không thể kết nối Supabase'))
  mount()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'local-test-password' } })
  submit()
  expect((await screen.findByRole('alert')).textContent).toContain('Không thể kết nối Supabase')
  expect(screen.queryByRole('button', { name: /tài khoản mẫu/i })).toBeNull()
  expect(state.login).not.toHaveBeenCalled()
})

it('retains explicit Mock login without HTTP requests', () => {
  state.adapter.authFlow = 'sample'
  const fetch = vi.spyOn(globalThis, 'fetch')
  mount()
  fireEvent.click(screen.getByRole('button', { name: /tài khoản mẫu/i }))
  expect(state.login).toHaveBeenCalled()
  expect(state.adapter.emailAuth.login).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

it('shows the same reset-request message for known and unknown emails and lets users return to login', async () => {
  mount('login')
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  expect(screen.getByRole('heading', { name: 'Quên mật khẩu' })).toBeTruthy()

  // Known email
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'known@example.invalid' } })
  submit()
  expect((await screen.findByRole('status')).textContent).toBe(
    'Nếu email này có tài khoản, bạn sẽ nhận được thư đặt lại mật khẩu.',
  )
  expect(state.adapter.emailAuth.requestPasswordReset).toHaveBeenCalledWith('known@example.invalid', '/dashboard')

  // Return to login, then retry with unknown email rejecting as user not found
  fireEvent.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }))
  expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  state.adapter.emailAuth.requestPasswordReset.mockRejectedValueOnce(new Error('User not found'))
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'unknown@example.invalid' } })
  submit()
  expect((await screen.findByRole('status')).textContent).toBe(
    'Nếu email này có tài khoản, bạn sẽ nhận được thư đặt lại mật khẩu.',
  )
})

it('surfaces rate limit errors during password reset request', async () => {
  state.adapter.emailAuth.requestPasswordReset.mockRejectedValueOnce(
    Object.assign(new Error('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.'), { status: 429 }),
  )
  mount('login')
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  submit()
  expect((await screen.findByRole('alert')).textContent).toContain('quá nhiều lần')
})

it('updates password on valid recovery session and redirects to /dashboard', async () => {
  state.loggedIn = true
  setRecovery('ready')
  mount('reset', '/dashboard', '/?login=reset')

  const pw = screen.getByLabelText('Mật khẩu mới')
  const confirm = screen.getByLabelText('Nhập lại mật khẩu mới')

  fireEvent.change(pw, { target: { value: '12345' } })
  fireEvent.change(confirm, { target: { value: '12345' } })
  fireEvent.submit(pw.closest('form')!)
  expect(screen.getByRole('alert').textContent).toContain('ít nhất 6 ký tự')

  fireEvent.change(pw, { target: { value: 'secret123' } })
  fireEvent.change(confirm, { target: { value: 'different123' } })
  fireEvent.submit(pw.closest('form')!)
  expect(screen.getByRole('alert').textContent).toContain('không khớp')

  fireEvent.change(confirm, { target: { value: 'secret123' } })
  fireEvent.submit(pw.closest('form')!)
  await waitFor(() => expect(state.adapter.emailAuth.updatePassword).toHaveBeenCalledWith('secret123', undefined))
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/dashboard'))
})

it('handles PASSWORD_RECOVERY arriving asynchronously after mount while recovery URL is settling', async () => {
  state.loggedIn = true
  setRecovery('checking')
  mount('reset', '/dashboard', '/?login=reset#access_token=tok&type=recovery')

  expect(screen.getByRole('status').textContent).toContain('Đang kiểm tra liên kết')
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()

  act(() => setRecovery('ready'))

  expect(await screen.findByLabelText('Mật khẩu mới')).toBeTruthy()
})

it('shows expired link message and request-new-mail button when recovery link has error or no session', () => {
  setRecovery('failed')
  mount('reset', '/dashboard', '/?login=reset#error=access_denied&error_code=otp_expired')
  expect(screen.getByRole('alert').textContent).toContain('không hợp lệ hoặc đã hết hạn')
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại thư đặt lại mật khẩu' }))
  expect(screen.getByRole('heading', { name: 'Quên mật khẩu' })).toBeTruthy()
})

it('refuses to offer password change on a normal session without PASSWORD_RECOVERY proof', () => {
  state.loggedIn = true
  mount('reset', '/dashboard', '/?login=reset')
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
  expect(screen.getByRole('alert')).toBeTruthy()
})

it('hides Google button when disabled and shows it when enabled while preserving /join/CODE', async () => {
  state.adapter.emailAuth.googleEnabled.mockResolvedValueOnce(false)
  const first = mount('login', '/join/INVITE1')
  await waitFor(() => expect(state.adapter.emailAuth.googleEnabled).toHaveBeenCalledOnce())
  expect(screen.queryByRole('button', { name: 'Tiếp tục với Google' })).toBeNull()
  first.unmount()

  state.adapter.emailAuth.googleEnabled.mockResolvedValueOnce(true)
  mount('login', '/join/INVITE1')
  const googleBtn = await screen.findByRole('button', { name: 'Tiếp tục với Google' })
  fireEvent.click(googleBtn)
  await waitFor(() => expect(state.adapter.emailAuth.signInWithGoogle).toHaveBeenCalledWith('/join/INVITE1'))
})

it('hides Google on register intent when settings.reg is off and keeps the registration notice', async () => {
  adoptConfig({ settings: { ...DEFAULTS.settings, reg: false } })
  state.adapter.emailAuth.googleEnabled.mockResolvedValue(true)
  mount('register', '/dashboard')
  await waitFor(() => expect(state.adapter.emailAuth.googleEnabled).toHaveBeenCalled())
  expect(screen.getByText(/Đang tạm dừng nhận tài khoản mới/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Tiếp tục với Google' })).toBeNull()
})

function savePassword(value = 'secret123') {
  const pw = screen.getByLabelText('Mật khẩu mới')
  fireEvent.change(pw, { target: { value } })
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), { target: { value } })
  fireEvent.submit(pw.closest('form')!)
}

it('keeps next through the reset mail and uses it after saving', async () => {
  const first = mount('login', '/join/ROOM77')
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  submit()
  await waitFor(() => expect(state.adapter.emailAuth.requestPasswordReset).toHaveBeenCalledWith('player@example.invalid', '/join/ROOM77'))
  first.unmount()

  state.loggedIn = true
  setRecovery('ready', 'player@example.invalid')
  mount('reset', '/join/ROOM77', '/?login=reset')
  expect(screen.getByText('player@example.invalid')).toBeTruthy()
  savePassword()
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/join/ROOM77'))
})

it('keeps the recovery form on a backdrop click, and says the password is unchanged on a deliberate close', () => {
  state.loggedIn = true
  setRecovery('ready')
  const onClose = vi.fn()
  mount('reset', '/dashboard', '/?login=reset', onClose)
  fireEvent.click(screen.getByRole('dialog').previousElementSibling!)
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Mật khẩu mới')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
  expect(onClose).toHaveBeenCalledOnce()
  expect(state.adapter.emailAuth.recovery.clear).toHaveBeenCalled()
  expect(state.notify).toHaveBeenCalledWith('Chưa đổi mật khẩu', expect.stringContaining('đăng xuất rồi chọn "Quên mật khẩu"'))
})

it('still closes the ordinary login form on a backdrop click', () => {
  const onClose = vi.fn()
  mount('login', '/dashboard', '/?login=login', onClose)
  fireEvent.click(screen.getByRole('dialog').previousElementSibling!)
  expect(onClose).toHaveBeenCalledOnce()
  expect(state.notify).not.toHaveBeenCalled()
})

it('explains a failed Google return until the user acts', async () => {
  mount('login', '/join/ROOM77', '/?login=login&next=%2Fjoin%2FROOM77#error=access_denied&error_description=User+cancelled')
  expect(screen.getByRole('alert').textContent).toBe('Chưa đăng nhập được bằng Google. Hãy thử lại.')
  fireEvent.click(screen.getByRole('tab', { name: 'Đăng ký' }))
  expect(screen.queryByRole('alert')).toBeNull()
})

it('shows the registration notice when the database refuses a new Google account', () => {
  adoptConfig({ settings: { ...DEFAULTS.settings, reg: false } })
  mount('login', '/dashboard', '/?login=login#error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user')
  expect(screen.getByRole('alert').textContent).toContain('Đang tạm dừng nhận tài khoản mới')
  expect(screen.getAllByText(/Đang tạm dừng nhận tài khoản mới/)).toHaveLength(1)
})

it('asks for the authenticator code in the recovery form when the account needs it', async () => {
  state.loggedIn = true
  setRecovery('ready')
  state.adapter.emailAuth.updatePassword.mockRejectedValueOnce(Object.assign(new Error('Nhập mã 6 số'), { code: 'insufficient_aal' }))
  mount('reset', '/dashboard', '/?login=reset')
  expect(screen.queryByLabelText('Mã xác thực 6 số')).toBeNull()
  savePassword()
  const code = await screen.findByLabelText('Mã xác thực 6 số')
  await waitFor(() => expect(document.activeElement).toBe(code))
  // Mã đúng nhưng mật khẩu bị từ chối: phiên đã qua hai lớp, không hỏi mã lần nữa.
  state.adapter.emailAuth.updatePassword.mockRejectedValueOnce(Object.assign(new Error('Mật khẩu mới phải khác'), { code: 'same_password' }))
  fireEvent.change(code, { target: { value: '123456' } })
  fireEvent.submit(code.closest('form')!)
  await waitFor(() => expect(state.adapter.emailAuth.updatePassword).toHaveBeenLastCalledWith('secret123', '123456'))
  await waitFor(() => expect(screen.queryByLabelText('Mã xác thực 6 số')).toBeNull())
})

it('moves focus into each new view of the dialog', async () => {
  mount('login')
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Email')))
  const forgot = screen.getByRole('button', { name: 'Quên mật khẩu?' })
  forgot.focus()
  fireEvent.click(forgot)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Email')))
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player@example.invalid' } })
  submit()
  const sent = await screen.findByRole('status')
  await waitFor(() => expect(document.activeElement).toBe(sent))
})

it('moves focus to the new password once the link has been checked, however long that takes', async () => {
  state.loggedIn = true
  setRecovery('checking')
  mount('reset', '/dashboard', '/?login=reset')
  await act(() => new Promise((done) => setTimeout(done, 250)))
  expect(screen.queryByRole('alert')).toBeNull()
  act(() => setRecovery('ready'))
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Mật khẩu mới')))
})

it('offers Google after returning to login from an expired link', async () => {
  state.adapter.emailAuth.googleEnabled.mockResolvedValue(true)
  setRecovery('failed')
  mount('reset', '/join/ROOM77', '/?login=reset#error=access_denied&error_code=otp_expired')
  fireEvent.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }))
  expect(await screen.findByRole('button', { name: 'Tiếp tục với Google' })).toBeTruthy()
  expect(screen.getByTestId('location').textContent).toBe('/?login=login&next=%2Fjoin%2FROOM77')
})
