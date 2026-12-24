import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { platformAdmin as admin, PlatformError } from '../../api/platformAdmin'
import { AppProviders } from '../../context/AppContext'
import { adminDemo } from '../../mocks/platformAdmin'
import { DEFAULTS } from '../../platform/config'
import { adoptConfig, getAppConfig } from '../../platform/store'
import PlatformAdmin from './index'
import { planImport } from './shared'

const WHY = 'Lý do kiểm thử'
const open = (path = '') => render(<AppProviders><MemoryRouter initialEntries={[`/platform-admin${path}`]}><Routes><Route path="/platform-admin/*" element={<PlatformAdmin />} /></Routes></MemoryRouter></AppProviders>)
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (name: string | RegExp) => fireEvent.click(await button(name))
const type = async (label: string | RegExp, value: string) => fireEvent.change(await screen.findByLabelText(label), { target: { value } })
/** Fills the reason and presses the confirm button inside the open dialog. */
async function confirm(name: string, reason: string | null = WHY) {
  const dialog = within(await screen.findByRole('dialog'))
  if (reason !== null) fireEvent.change(dialog.getByLabelText('Lý do'), { target: { value: reason } })
  fireEvent.click(dialog.getByRole('button', { name }))
}
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  localStorage.setItem('customaov.mockLoggedIn', '1'); sessionStorage.setItem('customaov.mockRole', 'super_admin')
  adoptConfig({ settings: DEFAULTS.settings, catalog: DEFAULTS.catalog, ui: DEFAULTS.ui })
  window.scrollTo = vi.fn(); Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('navigation', () => {
  it('opens every screen with one heading', async () => {
    open()
    for (const [link, title] of [['Tài khoản', 'Tài khoản'], [/^Kiểm duyệt/, 'Kiểm duyệt'], ['Thông báo', 'Thông báo'], ['Danh mục', 'Danh mục'], ['Giao diện', 'Giao diện'], ['Cài đặt', 'Cài đặt'], ['Nhật ký', 'Nhật ký'], ['Tổng quan', 'Tổng quan']] as const) {
      fireEvent.click(within(screen.getByRole('navigation', { name: 'Mục quản trị' })).getByRole('link', { name: link }))
      expect((await screen.findAllByRole('heading', { level: 1 })).map(h => h.textContent)).toEqual([title])
    }
  })
  it('shows a retry when the server refuses, not an empty list', async () => {
    const spy = vi.spyOn(adminDemo, 'accounts').mockRejectedValue(new PlatformError('not_ready'))
    open('/tai-khoan')
    expect((await screen.findByRole('alert')).textContent).toContain('Máy chủ chưa có chức năng quản trị')
    spy.mockResolvedValue({ total: 0, items: [] })
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Tải lại' }))
    expect(await screen.findByText(/Không có tài khoản nào khớp/)).toBeTruthy()
  })
})

describe('accounts', () => {
  it('needs a reason, then grants Admin', async () => {
    open('/tai-khoan')
    await press(/Chi Trần/)
    await press('Cấp quyền Admin')
    await confirm('Cấp quyền Admin', ' a ')
    expect((await screen.findByRole('alert')).textContent).toBe('Nhập lý do, ít nhất 3 ký tự.')
    expect((await admin.account('a-chi')).role).toBe('user')
    await confirm('Cấp quyền Admin')
    await closed()
    expect(await button('Thu quyền Admin')).toBeTruthy()
    expect(await admin.account('a-chi')).toMatchObject({ role: 'admin' })
  })
  it('keeps the dialog and shows the new state when someone else was faster', async () => {
    open('/tai-khoan')
    await press(/Chi Trần/)
    await press('Cấp quyền Admin')
    await admin.setRole('a-chi', 'user', 'admin', WHY)
    await confirm('Cấp quyền Admin')
    expect((await screen.findByRole('alert')).textContent).toContain('vừa thay đổi')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy' }))
    expect(await button('Thu quyền Admin')).toBeTruthy()
  })
  it('sends one request however often the button is pressed', async () => {
    let done!: () => void
    const send = vi.spyOn(adminDemo, 'setRole').mockImplementation(() => new Promise<void>(resolve => { done = resolve }))
    open('/tai-khoan')
    await press(/Chi Trần/)
    await press('Cấp quyền Admin')
    await confirm('Cấp quyền Admin')
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeTruthy()
    await waitFor(() => expect(send).toHaveBeenCalled())
    expect(send).toHaveBeenCalledTimes(1)
    await act(async () => done())
    await closed()
  })
  it('offers nothing for me or another Super Admin', async () => {
    open('/tai-khoan')
    await press(/suthy/)
    expect(await screen.findByText('Bạn không tự đổi quyền của mình.')).toBeTruthy()
    await press(/Huy Hoàng/)
    expect(await screen.findByText('Quyền Super Admin chỉ thay đổi được trong database.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Khóa tài khoản' })).toBeNull()
  })
  it('locks with the chosen length', async () => {
    open('/tai-khoan')
    await press(/Chi Trần/)
    await press('Khóa tài khoản')
    await type('Mức khóa', '30').catch(() => type(/Mức khóa/, '30'))
    await confirm('Khóa tài khoản')
    await closed()
    expect((await admin.account('a-chi')).restriction).toMatchObject({ kind: 'lock', days: 30, reason: WHY })
  })
  it('shows the invite link once, with the token after #', async () => {
    open('/tai-khoan')
    await press('Tạo link cấp quyền')
    await type('Email người nhận', 'khong-dung')
    await confirm('Tạo link')
    expect((await screen.findByRole('alert')).textContent).toBe('Nhập đúng địa chỉ email.')
    await type('Email người nhận', 'moi@email.com')
    await confirm('Tạo link')
    expect((await screen.findByLabelText<HTMLInputElement>(/Link cấp quyền/)).value).toMatch(/\/nhan-quyen#[0-9a-f]{64}$/)
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Đóng' }).at(-1)!)
    await closed()
    expect(await screen.findByText('moi@email.com')).toBeTruthy()
  })
})

describe('drafts', () => {
  const settingsVersion = async () => (await admin.config('settings')).version
  it('changes nothing until applied, then reaches the running page', async () => {
    open('/cai-dat')
    fireEvent.click(await screen.findByRole('switch', { name: /^Tạo phòng/ }))
    expect(await screen.findByText('1 thay đổi chưa áp dụng')).toBeTruthy()
    expect(getAppConfig().settings.room).toBe(true)
    await press('Xem và áp dụng')
    await confirm('Áp dụng')
    await closed()
    await waitFor(() => expect(getAppConfig().settings.room).toBe(false))
    expect(await settingsVersion()).toBe(2)
    expect(screen.queryByText(/chưa áp dụng$/)).toBeNull()
  })
  it('survives a reload and moving between screens, and can be dropped', async () => {
    const first = open('/cai-dat')
    fireEvent.click(await screen.findByRole('switch', { name: /^Tạo phòng/ }))
    first.unmount()
    open()
    expect(await screen.findByText('1 thay đổi cài đặt chưa áp dụng')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Cài đặt' }))
    await press('Bỏ thay đổi')
    await confirm('Bỏ thay đổi', null)
    await waitFor(() => expect(screen.queryByText(/chưa áp dụng/)).toBeNull())
    expect(await settingsVersion()).toBe(1)
  })
  it('refuses to apply a wrong number and names it', async () => {
    open('/cai-dat?tab=limits')
    await type(/Phòng mở cùng lúc/, '')
    await press('Xem và áp dụng')
    const dialog = within(await screen.findByRole('dialog', { name: 'Chưa áp dụng được' }))
    expect(dialog.getByText('Phòng mở cùng lúc của mỗi Admin: nhập số nguyên từ 1 đến 20 phòng.')).toBeTruthy()
    expect(dialog.queryByRole('button', { name: 'Áp dụng' })).toBeNull()
  })
  it('puts my edit on top when someone else published first', async () => {
    open('/cai-dat?tab=limits')
    await type(/Phòng mở cùng lúc/, '8')
    await admin.applyConfig('settings', 1, { ...DEFAULTS.settings, post: 1000 }, WHY)
    await press('Xem và áp dụng')
    await confirm('Áp dụng')
    expect((await screen.findByRole('alert')).textContent).toContain('Có người vừa áp dụng bản khác')
    expect((await admin.config('settings')).value).toMatchObject({ open: 5, post: 1000 })
    await confirm('Áp dụng')
    await closed()
    expect(await admin.config('settings')).toMatchObject({ version: 3, value: { open: 8, post: 1000 } })
  })
  it('recognises its own version when only the answer was lost', async () => {
    const real = adminDemo.applyConfig.bind(adminDemo)
    open('/cai-dat?tab=limits')
    await type(/Phòng mở cùng lúc/, '8')
    vi.spyOn(adminDemo, 'applyConfig').mockImplementationOnce(async (...args) => { await real(...args); throw new PlatformError('network') })
    await press('Xem và áp dụng')
    await confirm('Áp dụng')
    await closed()
    expect(await settingsVersion()).toBe(2)
    expect(screen.queryByText(/chưa áp dụng$/)).toBeNull()
  })
  it('keeps the edit when the connection failed before anything was saved', async () => {
    open('/cai-dat?tab=limits')
    await type(/Phòng mở cùng lúc/, '8')
    vi.spyOn(adminDemo, 'applyConfig').mockRejectedValueOnce(new PlatformError('network'))
    await press('Xem và áp dụng')
    await confirm('Áp dụng')
    expect((await screen.findByRole('alert')).textContent).toContain('Mất kết nối')
    expect(screen.getByText('1 thay đổi chưa áp dụng')).toBeTruthy()
    expect(await settingsVersion()).toBe(1)
  })
  it('rolls back to an older version', async () => {
    await admin.applyConfig('settings', 1, { ...DEFAULTS.settings, open: 9 }, WHY)
    open('/cai-dat')
    await press('Quay lại phiên bản 1')
    await confirm('Quay lại bản này')
    await closed()
    expect(await admin.config('settings')).toMatchObject({ version: 3, value: DEFAULTS.settings })
  })
})

describe('catalogue and look', () => {
  it('hides a hero and refuses a duplicate one', async () => {
    open('/danh-muc')
    await type('Tìm tướng', 'violet')
    await press('Tạm ẩn Violet')
    await press('Thêm tướng')
    await type(/Tên tướng/, 'víolet')
    await confirm('Thêm vào bản nháp', null)
    expect((await screen.findByRole('alert')).textContent).toBe('Tướng này đã có trong danh mục.')
    await type(/Tên tướng/, 'Tướng Mới')
    await confirm('Thêm vào bản nháp', null)
    await press('Xem và áp dụng')
    await confirm('Áp dụng')
    await closed()
    expect((await admin.config('catalog')).value).toMatchObject({ off: ['Violet'], add: [{ name: 'Tướng Mới' }] })
  })
  it('imports a file without removing entries, and refuses a broken one', async () => {
    const file = (text: string) => { const f = new File([text], 'a.json', { type: 'application/json' }); f.text = async () => text; return f }
    open('/danh-muc?tab=files')
    const pick = async (text: string) => fireEvent.change(await screen.findByLabelText(/Nhập file Trang bị/), { target: { files: [file(text)] } })
    await pick('{')
    expect(await screen.findByText('File không phải JSON hợp lệ.')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Đóng' }).at(-1)!)
    await pick('[{"id":"kiem","name":"Kiếm"}]')
    await confirm('Áp dụng')
    await closed()
    expect((await admin.config('gamedata')).value.items).toEqual([{ id: 'kiem', name: 'Kiếm' }])
  })
  it('plans an import by id', () => {
    const now = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
    expect(planImport('items', now, [{ id: 'b', name: 'B2' }, { id: 'a', name: 'A' }, { id: 'c', name: 'C' }])).toEqual({ kind: 'items', added: 1, changed: 1, kept: 1, merged: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B2' }, { id: 'c', name: 'C' }] })
  })
  it('warns about an unreadable accent before applying', async () => {
    open('/giao-dien')
    await type(/Màu nhấn/, '#223344')
    expect((await screen.findAllByText(/Khó đọc/)).length).toBeGreaterThan(0)
    expect(screen.getByText(/chỗ cần sửa/)).toBeTruthy()
    await press('Tết')
    expect(screen.queryByText(/chỗ cần sửa/)).toBeNull()
  })
})

describe('moderation and announcements', () => {
  it('hides a reported post and lowers the count', async () => {
    open('/kiem-duyet')
    const before = (await admin.reports()).length
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ẩn nội dung' }))[0])
    await confirm('Ẩn nội dung')
    await closed()
    await waitFor(async () => expect((await admin.reports()).length).toBe(before - 1))
  })
  it('cancels a tournament only after its name is typed', async () => {
    const cup = (await admin.targets('tournament', '', 1, 0)).items[0]
    open('/kiem-duyet?tab=tournament')
    await press(`Hủy giải ${cup.name}`)
    await confirm('Hủy giải')
    expect((await screen.findByRole('alert')).textContent).toBe('Tên giải chưa khớp.')
    await type(/Gõ tên giải/, cup.name)
    await confirm('Hủy giải')
    await closed()
    expect((await admin.targets('tournament', cup.name, 1, 0)).items[0].state).toBe('CANCELLED')
  })
  it('hands a community over after choosing a person', async () => {
    open('/kiem-duyet?tab=community')
    await press('Đổi người phụ trách Arena After Hours')
    await confirm('Đổi người phụ trách')
    expect((await screen.findByRole('alert')).textContent).toBe('Chọn người mới.')
    fireEvent.click(await screen.findByRole('radio', { name: /Huy Hoàng/ }))
    await confirm('Đổi người phụ trách')
    await closed()
    expect((await admin.targets('community', 'arena after', 1, 0)).items[0].lead_id).toBe('a-huyhoang')
  })
  it('checks and publishes an announcement', async () => {
    open('/thong-bao')
    await press('Soạn thông báo')
    await press('Đăng ngay')
    expect((await screen.findByRole('alert')).textContent).toBe('Nhập tiêu đề.')
    await type('Tiêu đề', 'Giải mới')
    await type('Nội dung', 'Mở đăng ký')
    await type(/Link/, 'javascript:alert(1)')
    await press('Đăng ngay')
    expect((await screen.findByRole('alert')).textContent).toContain('Link phải bắt đầu bằng')
    await type(/Link/, '/tournaments')
    await press('Đăng ngay')
    await confirm('Đăng ngay', null)
    await closed()
    expect((await admin.announcements()).find(a => a.title === 'Giải mới')).toMatchObject({ state: 'live', link: '/tournaments', version: 1 })
  })
  it('starts and stops maintenance', async () => {
    open('/cai-dat?tab=maintenance')
    await press('Bật bảo trì')
    await type('Bắt đầu', '0')
    await confirm('Bật bảo trì')
    await closed()
    expect(await screen.findByText('Đang bảo trì, dự kiến 20 phút')).toBeTruthy()
    await press('Tắt bảo trì')
    await confirm('Tắt bảo trì', null)
    expect(await screen.findByText('Web đang hoạt động bình thường')).toBeTruthy()
  })
})
