import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AppProviders } from '../../context/AppContext'
import { RequireAuth } from './RequireAuth'

const authOverride = vi.hoisted(() => ({ loading: null as boolean | null }))

vi.mock('../../context/AppContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../context/AppContext')>()
  return {
    ...actual,
    useAuth: () => {
      const auth = actual.useAuth()
      return authOverride.loading === null ? auth : { ...auth, loading: authOverride.loading }
    },
  }
})

const KEY = 'customaov.mockLoggedIn'

function Landing() {
  const { search } = useLocation()
  return <p>landing{search}</p>
}

function renderAt(path: string, onRoomMount?: () => void) {
  function RoomProbe() {
    onRoomMount?.()
    return <p>room-detail-secret-roster</p>
  }
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route element={<RequireAuth />}>
            <Route path="/dashboard" element={<p>dashboard</p>} />
            <Route path="/profile" element={<p>profile</p>} />
            <Route path="/rooms/new" element={<p>create-room</p>} />
            <Route path="/rooms/:roomId" element={<RoomProbe />} />
            <Route path="/rooms/:roomId/extra" element={<p>room-extra</p>} />
            <Route path="/join/:inviteCode" element={<p>join-invite-outlet</p>} />
            <Route path="/join/:inviteCode/extra" element={<p>join-extra</p>} />
            <Route path="/tournaments/:slug/rooms/:roomId" element={<p>tournament-room</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )
}

beforeEach(() => {
  localStorage.clear()
  authOverride.loading = null
})
afterEach(cleanup)

describe('RequireAuth', () => {
  it('khách vào route nội bộ → chuyển tới /?login=login&next=<route>', () => {
    renderAt('/dashboard?tab=1#rooms')
    expect(screen.getByText(`landing?login=login&next=${encodeURIComponent('/dashboard?tab=1#rooms')}`)).toBeTruthy()
  })

  it.each([
    '/profile',
    '/rooms/new',
    '/rooms/AOV-1024/extra',
    '/join/INV123/extra',
    '/tournaments/cup-1/rooms/AOV-1024',
  ])('khách vào %s vẫn chuyển tới login kèm next', (path) => {
    renderAt(path)
    expect(screen.getByText(`landing?login=login&next=${encodeURIComponent(path)}`)).toBeTruthy()
  })

  it('khách vào /join/:code được render Outlet để xem lời mời trước khi đăng nhập', () => {
    renderAt('/join/INV123?from=chat')
    expect(screen.getByText('join-invite-outlet')).toBeTruthy()
    expect(screen.queryByText(/^landing/)).toBeNull()
  })

  it('khách vào /rooms/:roomId thấy trang cổng đăng nhập tại chỗ và không mount trang phòng', () => {
    const onRoomMount = vi.fn()
    renderAt('/rooms/AOV-1024?tab=1#chat', onRoomMount)
    expect(onRoomMount).not.toHaveBeenCalled()
    expect(screen.queryByText('room-detail-secret-roster')).toBeNull()
    expect(screen.queryByText(/^landing/)).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Đăng nhập để vào phòng' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Đăng nhập để vào phòng' }).getAttribute('href')).toBe(
      `/?login=login&next=${encodeURIComponent('/rooms/AOV-1024?tab=1#chat')}`,
    )
    expect(screen.getByRole('link', { name: 'Chia đội nhanh' }).getAttribute('href')).toBe('/quick-team')
  })

  it.each(['/dashboard', '/join/INV123', '/rooms/AOV-1024'])('giữ trạng thái đang tải phiên ở %s', (path) => {
    authOverride.loading = true
    const onRoomMount = vi.fn()
    renderAt(path, onRoomMount)
    const status = screen.getByText('Đang kiểm tra phiên đăng nhập...')
    expect(status.getAttribute('role')).toBe('status')
    expect(onRoomMount).not.toHaveBeenCalled()
    expect(screen.queryByText('join-invite-outlet')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Đăng nhập để vào phòng' })).toBeNull()
  })

  it('có session trong localStorage → khôi phục và hiển thị trang', () => {
    localStorage.setItem(KEY, '1')
    renderAt('/dashboard')
    expect(screen.getByText('dashboard')).toBeTruthy()
  })

  it('có session trong localStorage → mở thẳng /rooms/:roomId', () => {
    localStorage.setItem(KEY, '1')
    const onRoomMount = vi.fn()
    renderAt('/rooms/AOV-1024', onRoomMount)
    expect(onRoomMount).toHaveBeenCalledOnce()
    expect(screen.getByText('room-detail-secret-roster')).toBeTruthy()
  })
})
