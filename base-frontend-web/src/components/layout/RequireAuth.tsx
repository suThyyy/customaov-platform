import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AppContext'
import { GuestRoomGate } from '../domain/open-room/GuestRoomGate'
import { loginHref } from './nav'

const normalizePath = (pathname: string) =>
  pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname

const isGuestJoinPath = (pathname: string) => /^\/join\/[^/]+$/.test(normalizePath(pathname))

const isGuestRoomPath = (pathname: string) => {
  const path = normalizePath(pathname)
  return /^\/rooms\/[^/]+$/.test(path) && path !== '/rooms/new'
}

/**
 * Route guard cho trang nội bộ: khách xem được lời mời `/join/:code`,
 * thấy cổng đăng nhập tại chỗ ở `/rooms/:roomId`, còn các route khác chuyển tới landing kèm hộp đăng nhập.
 */
export function RequireAuth() {
  const { loggedIn, loading } = useAuth()
  const { pathname, search, hash } = useLocation()
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg text-sm text-fg-muted" role="status" aria-live="polite">
        Đang kiểm tra phiên đăng nhập...
      </div>
    )
  }
  if (!loggedIn) {
    if (isGuestJoinPath(pathname)) return <Outlet />
    const fullPath = pathname + search + hash
    if (isGuestRoomPath(pathname)) return <GuestRoomGate loginTo={loginHref('login', fullPath)} />
    return <Navigate to={loginHref('login', fullPath)} replace />
  }
  return <Outlet />
}
