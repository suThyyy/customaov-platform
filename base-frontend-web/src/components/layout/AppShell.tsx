import { useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from './BottomNav'
import { Container } from './Container'
import { Footer } from './Footer'
import { PageArt, PageArtHost } from './PageArt'
import { PageBoundary } from './PageBoundary'
import { TopNav } from './TopNav'
import { useRouteScroll } from './hooks'
import { ArtBackdrop } from '../domain/ArtBackdrop'

/** Sảnh và bàn điều khiển phòng dùng khung 1440px. */
const isWideRoute = (pathname: string) =>
  pathname === '/dashboard' || pathname === '/rooms' || pathname.startsWith('/wiki/tier-list') || (/^\/rooms\/[^/]+$/.test(pathname) && pathname !== '/rooms/new') ||
  /^\/tournaments\/[^/]+\/rooms\/[^/]+$/.test(pathname)

/** Trang không có ảnh riêng ở PageHeader; PageHeader bỏ qua đúng các vị trí này. */
const routeArt = (pathname: string) => pathname === '/quick-team' ? 'quick-team' as const :
  /^\/tournaments\/[^/]+\/rooms\//.test(pathname) ? 'tournament-room' as const :
  /^\/rooms\/[^/]+$/.test(pathname) && pathname !== '/rooms/new' ? 'room' as const : undefined

/** Khung cho các trang nội bộ: TopNav sticky + nội dung căn giữa + Footer (+ BottomNav trên mobile) */
export function AppShell() {
  const { pathname, search } = useLocation()
  const create = ['/rooms/new','/tournaments/new','/communities/new'].includes(pathname)
  const operational = /^\/rooms\/[^/]+$|^\/tournaments\/[^/]+\/rooms\//.test(pathname) ||
    (/^\/tournaments\/[^/]+$/.test(pathname) && new URLSearchParams(search).get('view') !== 'overview')
  const art = routeArt(pathname)
  const mainRef = useRef<HTMLElement>(null)
  useRouteScroll(mainRef)
  useLayoutEffect(() => {
    const main = mainRef.current
    if (!main || typeof ResizeObserver === 'undefined') return
    const measure = () => main.style.setProperty('--shell-top', (main.getBoundingClientRect().top + window.scrollY) + 'px')
    const observer = new ResizeObserver(measure)
    measure()
    for (const element of [main, main.previousElementSibling, ...document.querySelectorAll('#root > *')]) {
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [pathname])

  return (
    <div className={`pb-bottom-nav flex ${create || operational ? '' : 'min-h-dvh'} flex-col isolate bg-bg`} data-tq={pathname.split('/')[1]}>
      <PageArtHost>
      {art && <PageArt><ArtBackdrop placement={art} priority /></PageArt>}
      <SkipLink />
      <TopNav />
      <main id="main" ref={mainRef} tabIndex={-1} className="tq-viewport min-w-0 flex-1 outline-none">
        <Container wide={isWideRoute(pathname) || operational || pathname === '/quick-team'}>
          <PageBoundary><Outlet /></PageBoundary>
        </Container>
      </main>
      {!create && !operational && pathname !== '/quick-team' && <Footer />}
      <BottomNav />
      </PageArtHost>
    </div>
  )
}

/** Link "Bỏ qua tới nội dung chính" — hiện khi focus bằng bàn phím */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only z-[200] rounded-btn bg-gold px-3 py-2 text-gold-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      Bỏ qua tới nội dung chính
    </a>
  )
}
