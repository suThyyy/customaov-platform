import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { RecoveryState } from '../api/adapter'
import HomeGuest from './HomeGuest'

const state = vi.hoisted(() => ({
  loggedIn: false,
  loading: false,
  recovery: { status: 'none', email: null } as RecoveryState,
  recoveryListeners: new Set<() => void>(),
  authAdapter: {
    authFlow: 'sample' as 'sample' | 'supabase',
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
}))

vi.mock('../context/AppContext', () => ({
  useAuth: () => ({ loggedIn: state.loggedIn, loading: state.loading, login: vi.fn(), logout: vi.fn(), user: null, role: null, roleLoading: false, roleError: null, canOrganize: false, refreshRole: vi.fn(), setMockRole: vi.fn() }),
  useToast: () => ({ notify: vi.fn(), comingSoon: vi.fn() }),
}))

vi.mock('../api', () => ({
  DATA_SOURCE: 'mock',
  authAdapter: state.authAdapter,
  currentUser: { id: 'demo', name: 'Người chơi mẫu', avatar: '', level: 1 },
  roomsAdapter: { isSampleData: false, showsSampleBadge: false },
  tournamentsAdapter: { showsSampleBadge: false },
  useRooms: () => ({ data: [], loading: false, error: null, reload: vi.fn() }),
}))

vi.mock('../components/layout/TopNav', () => ({ TopNav: () => <header>TopNav</header> }))
vi.mock('../components/layout/BottomNav', () => ({ BottomNav: () => <nav>BottomNav</nav> }))
vi.mock('../components/layout/Footer', () => ({ Footer: () => <footer>Footer</footer> }))
vi.mock('../components/layout/PageArt', () => ({
  PageArtHost: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PageArt: () => null,
}))
vi.mock('../competition/TournamentList',() => ({ Tournaments: () => <div data-testid="featured-tournament">Giải đấu nổi bật</div> }))

function setRecovery(status: RecoveryState['status'], email: string | null = null) {
  state.recovery = { status, email }
  for (const cb of [...state.recoveryListeners]) cb()
}

function Echo({ label }: { label: string }) {
  const { pathname, search, hash } = useLocation()
  return <p data-testid="dest">{label}:{pathname + search + hash}</p>
}

function renderHome(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/" element={<HomeGuest />} />
        <Route path="/dashboard" element={<Echo label="dashboard" />} />
        <Route path="/join/:code" element={<Echo label="join" />} />
        <Route path="*" element={<Echo label="other" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn()
  state.loggedIn = false
  state.loading = false
  state.recovery = { status: 'none', email: null }
  state.recoveryListeners.clear()
  state.authAdapter.authFlow = 'sample'
  state.authAdapter.emailAuth.googleEnabled.mockResolvedValue(false)
  state.authAdapter.emailAuth.recovery.clear.mockImplementation(() => setRecovery('none'))
})

afterEach(() => { cleanup() })

describe('HomeGuest', () => {
  it('renders CommunitySection without invented stat numbers', () => {
    renderHome('/')
    const section = document.getElementById('community')
    expect(section).toBeTruthy()
    const text = section?.textContent ?? ''
    expect(text).not.toContain('12.400+')
    expect(text).not.toContain('3.800+')
    expect(text).not.toMatch(/\b45\b/)
    expect(screen.getByRole('link', { name: 'Khám phá cộng đồng' }).getAttribute('href')).toBe('/communities')
    expect(screen.getByRole('link', { name: 'Xem các giải đấu' }).getAttribute('href')).toBe('/tournaments')
    expect(screen.getByTestId('featured-tournament')).toBeTruthy()
  })

  it('stays on /?login=reset and shows new password form when PASSWORD_RECOVERY is active', () => {
    state.authAdapter.authFlow = 'supabase'
    state.loggedIn = true
    setRecovery('ready')
    renderHome('/?login=reset')
    expect(screen.queryByTestId('dest')).toBeNull()
    expect(screen.getByLabelText('Mật khẩu mới')).toBeTruthy()
    expect(screen.getByLabelText('Nhập lại mật khẩu mới')).toBeTruthy()
  })

  it('stays on /?login=reset during implicit-hash race and shows form once PASSWORD_RECOVERY fires', async () => {
    state.authAdapter.authFlow = 'supabase'
    state.loggedIn = true
    setRecovery('checking')
    renderHome('/?login=reset#access_token=tok&type=recovery')
    expect(screen.queryByTestId('dest')).toBeNull()
    expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()

    act(() => setRecovery('ready'))

    expect(await screen.findByLabelText('Mật khẩu mới')).toBeTruthy()
  })

  it('redirects a normally logged-in user away from /?login=reset without offering password change', async () => {
    state.authAdapter.authFlow = 'supabase'
    state.loggedIn = true
    renderHome('/?login=reset')
    await waitFor(() => expect(screen.getByTestId('dest').textContent).toBe('dashboard:/dashboard'))
    expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
  })

  it('shows expired link message on /?login=reset with error params or no session after load', () => {
    state.authAdapter.authFlow = 'supabase'
    setRecovery('failed')
    const withError = renderHome('/?login=reset#error=access_denied&error_code=otp_expired')
    expect(screen.getByRole('alert').textContent).toContain('không hợp lệ hoặc đã hết hạn')
    expect(screen.getByRole('button', { name: 'Gửi lại thư đặt lại mật khẩu' })).toBeTruthy()
    withError.unmount()

    setRecovery('none')
    state.loggedIn = false
    state.loading = false
    renderHome('/?login=reset')
    expect(screen.getByRole('alert').textContent).toContain('không hợp lệ hoặc đã hết hạn')
    expect(screen.getByRole('button', { name: 'Gửi lại thư đặt lại mật khẩu' })).toBeTruthy()
  })

  it('preserves safe /join/CODE next redirect and rejects unsafe external next values', async () => {
    state.loggedIn = true
    const first = renderHome('/?next=%2Fjoin%2FROOM77')
    await waitFor(() => expect(screen.getByTestId('dest').textContent).toBe('join:/join/ROOM77'))
    first.unmount()

    for (const unsafe of ['//evil.example', 'https://evil.example/x', '/\\evil.example', 'javascript:alert(1)']) {
      const view = renderHome(`/?next=${encodeURIComponent(unsafe)}`)
      await waitFor(() => expect(screen.getByTestId('dest').textContent).toBe('dashboard:/dashboard'))
      view.unmount()
    }
  })

  it('shows the recovery form when the login parameter is missing', () => {
    state.authAdapter.authFlow = 'supabase'
    state.loggedIn = true
    setRecovery('checking')
    renderHome('/')
    expect(screen.getByRole('status').textContent).toContain('Đang kiểm tra liên kết')
    act(() => setRecovery('ready'))
    expect(screen.getByLabelText('Mật khẩu mới')).toBeTruthy()
  })

  it('leaves for next when a signed-in user closes the recovery form', async () => {
    state.authAdapter.authFlow = 'supabase'
    state.loggedIn = true
    setRecovery('ready')
    renderHome('/?login=reset&next=%2Fjoin%2FROOM77')
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }))
    await waitFor(() => expect(screen.getByTestId('dest').textContent).toBe('join:/join/ROOM77'))
    expect(state.authAdapter.emailAuth.recovery.clear).toHaveBeenCalled()
  })

  it('goes to next after a successful Google return and cleans a failed one on close', async () => {
    state.authAdapter.authFlow = 'supabase'
    state.loggedIn = true
    const ok = renderHome('/?login=login&next=%2Fjoin%2FROOM77')
    await waitFor(() => expect(screen.getByTestId('dest').textContent).toBe('join:/join/ROOM77'))
    ok.unmount()

    state.loggedIn = false
    render(
      <MemoryRouter initialEntries={['/?login=login&next=%2Fjoin%2FROOM77#error=access_denied']}>
        <HomeGuest /><Echo label="url" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('alert').textContent).toContain('Chưa đăng nhập được bằng Google')
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }))
    await waitFor(() => expect(screen.getByTestId('dest').textContent).toBe('url:/'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
