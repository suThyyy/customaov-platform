import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { platformAdmin as admin } from '../../api/platformAdmin'
import type { AnnouncementInput } from '../../api/platformPublic'
import { AppProviders, useAuth } from '../../context/AppContext'
import AcceptInvite from '../../pages/AcceptInvite'
import { DEFAULTS } from '../../platform/config'
import { refreshInbox } from '../../platform/inbox'
import { adoptConfig } from '../../platform/store'
import { FeatureGate } from '../domain/FeatureOff'
import { LoginModal } from '../LoginModal'
import { NotificationBell } from './NotificationBell'
import { SafeLink, SystemBars } from './SystemBars'

const WHY = 'Lý do kiểm thử'
const news = (change: Partial<AnnouncementInput> = {}): AnnouncementInput => ({ title: 'Tin mới', body: 'Nội dung', level: 1, display: 'bar', audience: 'all', community_id: null, starts_at: new Date(Date.now() - 1000).toISOString(), ends_at: null, link: null, dismissible: true, ...change })
const Where = () => { const { pathname, hash } = useLocation(); return <output data-testid="where">{pathname + hash}</output> }
const Role = () => <output data-testid="role">{useAuth().role}</output>
const show = () => render(<AppProviders><MemoryRouter><SystemBars /><NotificationBell className="" /></MemoryRouter></AppProviders>)
const asRole = (role: string) => sessionStorage.setItem('customaov.mockRole', role)
const asSuper = async (run: () => Promise<unknown>) => { const before = sessionStorage.getItem('customaov.mockRole') ?? 'user'; asRole('super_admin'); await run(); asRole(before) }

beforeEach(async () => {
  localStorage.clear(); sessionStorage.clear()
  localStorage.setItem('customaov.mockLoggedIn', '1')
  adoptConfig({ settings: DEFAULTS.settings, catalog: DEFAULTS.catalog, ui: DEFAULTS.ui })
  await asSuper(() => admin.stopAnnouncement('an-1'))
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('system bars', () => {
  it('shows only the most urgent bar and forgets a closed one', async () => {
    await asSuper(async () => { await admin.saveAnnouncement('n1', 0, news({ title: 'Tin thường' })); await admin.saveAnnouncement('n2', 0, news({ title: 'Tin gấp', level: 3 })) })
    const first = show()
    expect(await screen.findByText('Tin gấp')).toBeTruthy()
    expect(screen.queryByText('Tin thường')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tắt thông báo' }))
    expect(await screen.findByText('Tin thường')).toBeTruthy()
    first.unmount()
    show()
    expect(await screen.findByText('Tin thường')).toBeTruthy()
    expect(screen.queryByText('Tin gấp')).toBeNull()
  })
  it('keeps a bar that cannot be closed', async () => {
    await asSuper(() => admin.saveAnnouncement('n1', 0, news({ dismissible: false })))
    show()
    expect(await screen.findByText('Tin mới')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Tắt thông báo' })).toBeNull()
  })
  it('asks to confirm an urgent dialog once', async () => {
    await asSuper(() => admin.saveAnnouncement('n1', 0, news({ level: 3, display: 'modal' })))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Đã hiểu' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await act(refreshInbox)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('puts maintenance and my own restriction above announcements', async () => {
    await asSuper(async () => { await admin.saveAnnouncement('n1', 0, news()); await admin.startMaintenance(0, 60, WHY) })
    const demo = JSON.parse(localStorage.getItem('customaov.platform-admin.v1')!)
    demo.restrictions.push({ user_id: 'suthy', kind: 'lock', days: null, until: null, reason: 'Spam', since: new Date().toISOString(), lifted_at: null })
    localStorage.setItem('customaov.platform-admin.v1', JSON.stringify(demo))
    show()
    expect(await screen.findByText(/Đang bảo trì, dự kiến 1 giờ/)).toBeTruthy()
    expect(screen.getByText(/đang bị khóa, chỉ xem được. Lý do: Spam/)).toBeTruthy()
    expect(screen.queryByText('Tin mới')).toBeNull()
  })
  it('never makes a link out of an unsafe address', () => {
    render(<MemoryRouter>{['javascript:alert(1)', '//evil.vn', '/\\evil.vn', 'http://a.vn', null].map(to => <SafeLink key={String(to)} to={to}>x</SafeLink>)}<SafeLink to="/rooms">ok</SafeLink></MemoryRouter>)
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})

describe('bell', () => {
  it('counts unread messages and marks them read', async () => {
    await asSuper(() => admin.saveAnnouncement('n1', 0, news({ display: 'bell' })))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Thông báo, 2 tin chưa đọc' }))
    expect(screen.getByText('Bạn đã được nhận vào Arena After Hours')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc' }))
    expect(await screen.findByRole('button', { name: 'Thông báo' })).toBeTruthy()
  })
})

describe('switches on the pages people use', () => {
  it('replaces a page while its switch is off', () => {
    const page = <MemoryRouter><FeatureGate feature="room" title="Tạo phòng" art="room-create" back={['/rooms', 'Xem phòng']}><p>Biểu mẫu</p></FeatureGate></MemoryRouter>
    const view = render(page)
    expect(screen.getByText('Biểu mẫu')).toBeTruthy()
    act(() => adoptConfig({ settings: { ...DEFAULTS.settings, room: false } }))
    view.rerender(page)
    expect(screen.queryByText('Biểu mẫu')).toBeNull()
    expect(screen.getByText(/đang tạm tắt/)).toBeTruthy()
  })
  it('offers sign-in only while registration is off', () => {
    adoptConfig({ settings: { ...DEFAULTS.settings, reg: false } })
    render(<AppProviders><MemoryRouter><LoginModal intent="register" redirectTo="/dashboard" onClose={() => {}} /></MemoryRouter></AppProviders>)
    expect(screen.getByText(/Đang tạm dừng nhận tài khoản mới/)).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Đăng ký tài khoản' })).toBeNull()
  })
  it('keeps the last good configuration when a part is broken', async () => {
    const { getAppConfig } = await import('../../platform/store')
    adoptConfig({ settings: { ...DEFAULTS.settings, open: 9 }, ui: { nonsense: true }, catalog: null })
    expect(getAppConfig()).toMatchObject({ settings: { open: 9 }, ui: DEFAULTS.ui, catalog: DEFAULTS.catalog })
  })
})

describe('role link', () => {
  const visit = (hash: string) => render(<AppProviders><MemoryRouter initialEntries={[`/nhan-quyen${hash}`]}><Where /><Role /><Routes><Route path="/nhan-quyen" element={<AcceptInvite />} /><Route path="*" element={null} /></Routes></MemoryRouter></AppProviders>)
  let token = ''
  beforeEach(() => asSuper(async () => { token = (await admin.createInvite('a@b.vn', WHY)).token }))
  it('hides the token from the address bar and gives the role', async () => {
    visit(`#${token}`)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/nhan-quyen'))
    fireEvent.click(await screen.findByRole('button', { name: 'Nhận quyền Admin' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/dashboard'))
    expect(screen.getByTestId('role').textContent).toBe('admin')
    expect(sessionStorage.getItem('customaov.role-invite')).toBeNull()
  })
  it('sends a guest to sign in and back, keeping the token in this tab', async () => {
    localStorage.removeItem('customaov.mockLoggedIn')
    visit(`#${token}`)
    expect((await screen.findByRole('link', { name: 'Đăng nhập' })).getAttribute('href')).toContain(encodeURIComponent('/nhan-quyen'))
    expect(sessionStorage.getItem('customaov.role-invite')).toBe(token)
  })
  it('explains a revoked link and ignores a malformed one', async () => {
    visit('#' + 'a'.repeat(64))
    fireEvent.click(await screen.findByRole('button', { name: 'Nhận quyền Admin' }))
    expect((await screen.findByRole('alert')).textContent).toContain('đã bị thu hồi')
    cleanup(); sessionStorage.clear()
    visit('#<script>')
    expect(screen.getByText(/Mở lại đúng link/)).toBeTruthy()
  })
})
