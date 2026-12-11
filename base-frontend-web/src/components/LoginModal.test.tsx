import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { LoginModal } from './LoginModal'

const state = vi.hoisted(() => ({
  user: { id: 'u1', username: 'demo', displayName: 'Người chơi', uid: '100001', avatarUrl: null, level: 1, crowned: false },
  adapter: { authFlow: 'supabase' as 'sample' | 'supabase', emailAuth: { login: vi.fn(), signUp: vi.fn(), verifyOtp: vi.fn() } },
  login: vi.fn(), notify: vi.fn(),
}))
vi.mock('../api', () => ({ authAdapter: state.adapter, currentUser: { id: 'demo', name: 'Người chơi mẫu', avatar: '', level: 1 } }))
vi.mock('../context/AppContext', () => ({ useAuth: () => ({ login: state.login }), useToast: () => ({ notify: state.notify }) }))
function LocationEcho() { return <p data-testid="location">{useLocation().pathname}</p> }
function mount(intent: 'login' | 'register' = 'login') {
  return render(<MemoryRouter><LoginModal intent={intent} redirectTo="/dashboard" onClose={() => {}} /><LocationEcho /></MemoryRouter>)
}
function submit() { fireEvent.submit(screen.getByLabelText('Email').closest('form')!) }
beforeEach(() => {
  vi.clearAllMocks()
  state.adapter.authFlow = 'supabase'
  state.adapter.emailAuth.login.mockResolvedValue({ user: state.user })
  state.adapter.emailAuth.signUp.mockResolvedValue({ needsOtp: true, user: null })
  state.adapter.emailAuth.verifyOtp.mockResolvedValue({ user: state.user })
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
  // navigate() chạy trong startTransition nên vị trí đổi sau khi login đã được gọi.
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
