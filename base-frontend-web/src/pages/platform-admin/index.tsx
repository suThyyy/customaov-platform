import { useCallback, useEffect, useRef, type ComponentType } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { BookOpen, Flag, History, LayoutDashboard, Megaphone, Palette, Settings, UsersRound, type LucideIcon } from 'lucide-react'
import { platformAdmin } from '../../api/platformAdmin'
import { currentUser, DATA_SOURCE } from '../../api'
import { Brand } from '../../components/layout/Brand'
import { useAuth } from '../../context/AppContext'
import { cn } from '../../lib/cn'
import { Accounts } from './Accounts'
import { Announcements } from './Announcements'
import { Audit } from './Audit'
import { Catalog } from './Catalog'
import { DraftsProvider } from './drafts'
import { Look } from './Look'
import { MfaGate } from './MfaGate'
import { Moderation } from './Moderation'
import { Overview } from './Overview'
import { SettingsScreen } from './Settings'
import { useLoad } from './shared'

const SCREENS: [path: string, label: string, Icon: LucideIcon, Screen: ComponentType][] = [
  ['', 'Tổng quan', LayoutDashboard, Overview], ['tai-khoan', 'Tài khoản', UsersRound, Accounts], ['kiem-duyet', 'Kiểm duyệt', Flag, Moderation],
  ['thong-bao', 'Thông báo', Megaphone, Announcements], ['danh-muc', 'Danh mục', BookOpen, Catalog], ['giao-dien', 'Giao diện', Palette, Look],
  ['cai-dat', 'Cài đặt', Settings, SettingsScreen], ['nhat-ky', 'Nhật ký', History, Audit],
]

export default function PlatformAdmin() {
  return <div data-tq="platform-admin" className="min-h-dvh bg-bg text-sm text-fg">
    <a href="#main" className="sr-only z-[200] rounded-btn bg-gold px-3 py-2 text-gold-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Bỏ qua tới nội dung chính</a>
    <MfaGate><DraftsProvider><Shell /></DraftsProvider></MfaGate>
  </div>
}

function Shell() {
  const { user } = useAuth(), { pathname } = useLocation(), main = useRef<HTMLElement>(null), rail = useRef<HTMLElement>(null), first = useRef(true)
  const countReports = useCallback(async () => (await platformAdmin.overview()).reports, [])
  const { data: reports, reload } = useLoad(countReports)
  useEffect(() => {
    rail.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
    if (first.current) { first.current = false; return }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
    void reload()
  }, [pathname, reload])
  useEffect(() => {
    const refresh = () => void reload()
    window.addEventListener('customaov:admin-changed', refresh)
    return () => window.removeEventListener('customaov:admin-changed', refresh)
  }, [reload])
  return <>
    <header className="flex min-h-16 items-center gap-4 border-b border-line bg-sidebar px-4 lg:px-6">
      <Brand to="/dashboard" variant="compact" />
      <Link to="/dashboard" className="inline-flex min-h-11 items-center rounded-btn px-3 font-semibold text-fg-muted hover:bg-surface-2 hover:text-fg">Về trang chính</Link>
      <p className="ml-auto min-w-0 text-right max-sm:hidden"><strong className="block break-words">{user?.displayName ?? currentUser.name}</strong>
        <span className="block text-xs text-success">{DATA_SOURCE === 'mock' ? 'Dữ liệu mẫu, không cần mã' : 'Đã xác thực hai lớp'}</span></p>
    </header>
    <div className="grid min-w-0 lg:grid-cols-[232px_minmax(0,1fr)]">
      <nav ref={rail} aria-label="Mục quản trị" className="relative border-line bg-sidebar max-lg:overflow-x-auto max-lg:border-b lg:min-h-[calc(100dvh-4rem)] lg:border-r lg:p-2 lg:pt-4">
        <ul className="flex gap-1 max-lg:w-max max-lg:px-3 lg:sticky lg:top-4 lg:flex-col">{SCREENS.map(([path, label, Icon]) => <li key={path}>
          <NavLink end={!path} to={`/platform-admin/${path}`.replace(/\/$/, '')} className={({ isActive }) => cn('flex min-h-11 items-center gap-3 rounded-btn px-3 font-medium whitespace-nowrap',
            isActive ? 'bg-surface-2 text-fg ring-1 ring-gold/60 ring-inset' : 'text-fg-muted hover:bg-surface hover:text-fg')}>
            <Icon size={18} aria-hidden /><span>{label}</span>
            {path === 'kiem-duyet' && Boolean(reports) && <span className="ml-auto rounded-full bg-danger-bg px-2 py-0.5 text-xs font-bold text-danger">{reports}<span className="sr-only"> báo cáo chờ xử lý</span></span>}</NavLink></li>)}</ul>
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="mx-auto w-full max-w-page min-w-0 space-y-6 p-4 pb-12 outline-none lg:p-6">
        <Routes>
          {SCREENS.map(([path, , , Screen]) => path ? <Route key={path} path={path} element={<Screen />} /> : <Route key="home" index element={<Screen />} />)}
          <Route path="*" element={<Navigate replace to="/platform-admin" />} />
        </Routes>
      </main>
    </div>
  </>
}
