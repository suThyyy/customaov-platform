import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useAuth } from '../../context/AppContext'
import { useAppConfig } from '../../platform/store'
import { NotificationBell } from './NotificationBell'
import { ButtonLink } from '../ui/Button'
import { Brand } from './Brand'
import { Container } from './Container'
import { loginHref, MAIN_NAV, WIKI_NAV, type NavItem } from './nav'
import { UserMenu } from './UserMenu'

const iconBtn =
  'relative grid size-11 shrink-0 place-items-center rounded-full text-fg transition-colors hover:bg-white/5'

function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const read = () => setScrolled(window.scrollY > 8)
    read()
    window.addEventListener('scroll', read, { passive: true })
    return () => window.removeEventListener('scroll', read)
  }, [])
  return scrolled
}

/**
 * Thanh điều hướng chính, sticky, cao 56px (mobile) / 64px (từ 768px).
 * Trong suốt trên nền video ở đầu trang, nền đặc khi cuộn (`.top-nav` trong thienQuang.css).
 * Dưới 768px menu nằm ở BottomNav; dưới 1024px nút Tạo phòng chỉ còn icon.
 */
export function TopNav() {
  const { loggedIn, canOrganize } = useAuth()
  const { settings } = useAppConfig()
  const { pathname } = useLocation()
  const scrolled = useScrolled()

  return (
    <header data-scrolled={scrolled || undefined} className="top-nav sticky top-0 z-[60] h-[var(--header-h)]">
      <Container wide className="flex h-full items-center gap-2 lg:gap-6">
        <Brand to={loggedIn ? '/dashboard' : '/'} variant="compact" />

        <nav aria-label="Điều hướng chính" className="hidden h-full md:block">
          <ul className="flex h-full items-center">
            {MAIN_NAV.map((item) => (
              <li key={item.label} className="h-full">
                <TopNavLink item={item} active={item.isActive(pathname)} />
              </li>
            ))}
            <li className="hidden h-full lg:block"><TopNavLink item={WIKI_NAV} active={WIKI_NAV.isActive(pathname)} /></li>
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1 md:gap-2">
          {loggedIn ? (
            <>
              <NotificationBell className={iconBtn} />
              {/* Bọc wrapper để ẩn ở mobile (tránh xung đột `hidden` với `inline-flex`/`grid` của nút) */}
              <div className="hidden items-center gap-2 md:flex">
                {/* Viền vàng (không đặc) để mỗi màn chỉ còn 1 nút vàng chính nằm trong nội dung trang */}
                {canOrganize && settings.room && <ButtonLink
                  to="/rooms/new"
                  variant="gold-outline"
                  aria-label="Tạo phòng"
                  className="h-10 w-11 px-0 lg:w-auto lg:px-4"
                  leftIcon={<Plus size={20} aria-hidden />}
                >
                  <span className="hidden lg:inline">Tạo phòng</span>
                </ButtonLink>}
              </div>
              <UserMenu />
            </>
          ) : (
            <>
              <ButtonLink to={loginHref('login', pathname === '/' ? undefined : pathname)} variant="ghost" className="h-10">
                Đăng nhập
              </ButtonLink>
              {settings.reg && <div className="hidden sm:block">
                <ButtonLink to={loginHref('register', pathname === '/' ? undefined : pathname)} variant="gold-outline" className="h-10">
                  Đăng ký
                </ButtonLink>
              </div>}
            </>
          )}
        </div>
      </Container>
    </header>
  )
}

function TopNavLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex h-full items-center px-3 text-base whitespace-nowrap transition-colors lg:px-4',
        active ? 'font-semibold text-gold' : 'text-fg/85 hover:text-fg',
      )}
    >
      {item.label}
      <span
        aria-hidden
        className={cn(
          'absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-gold-gradient transition-opacity lg:inset-x-4',
          active ? 'opacity-100' : 'opacity-0',
        )}
      />
    </Link>
  )
}
