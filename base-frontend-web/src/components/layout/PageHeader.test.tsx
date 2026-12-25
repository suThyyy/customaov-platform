import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
// App tải các trang này khi mở; nạp sẵn để lần biên dịch đầu không vượt thời gian chờ của findBy.
import '../../competition/TournamentList'
import '../../pages/About'
import '../../pages/Activities'
import '../../pages/Communities'
import '../../pages/CreateRoom'
import '../../pages/HomeUser'
import '../../pages/Profile'
import '../../pages/QuickTeam'
import '../../pages/Rooms'
import { setCommunityPersona } from '../../api/community'
import art from '../../lib/thienQuangArt.json'
import { bottomNavItems, MAIN_NAV } from './nav'

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  history.replaceState(null, '', '/')
})

describe('Banner điều hướng', () => {
  it('previews a community name without creating a community', async () => {
    localStorage.setItem('customaov.mockLoggedIn', '1')
    sessionStorage.setItem('customaov.mockRole', 'admin')
    history.replaceState(null, '', '/communities/new')
    render(<App />)
    fireEvent.change(await screen.findByLabelText('Tên cộng đồng'), {target: {value:'Bình minh'}})
    expect(document.querySelector('.creation-preview strong')?.textContent).toBe('Bình minh')
    expect(location.pathname).toBe('/communities/new')
  })

  it('previews a team request and leaves approval to the host', async () => {
    localStorage.setItem('customaov.mockLoggedIn', '1')
    sessionStorage.setItem('customaov.mockRole', 'admin')
    setCommunityPersona('a-khoa')
    history.replaceState(null, '', '/communities/chill?tab=teams')
    render(<App />)
    fireEvent.click(await screen.findByText('+ Đề nghị thành lập đội'))
    fireEvent.change(screen.getByLabelText('Tên đội'), {target:{value:'Bình Minh'}})
    expect(document.querySelector('.team-poster')?.textContent).toContain('BM · Chờ chủ cộng đồng duyệt')
    expect(screen.getByText('Gửi yêu cầu')).toBeTruthy()
  })

  it.each([
    ['/', 'landing'],
    ['/dashboard', 'landing'],
    ['/rooms', 'rooms'],
    ['/rooms/new', 'room-create'],
    ['/tournaments', 'tournaments'],
    ['/communities', 'communities'],
    ['/profile', 'profile'],
    ['/activities', 'activities'],
    ['/gioi-thieu', 'about'],
    ['/wiki/heroes', 'wiki'],
    ['/wiki/tier-list', 'wiki'],
    ['/wiki/tier-list/items', 'wiki'],
  ])('%s dùng một nền toàn màn hình và tiêu đề ngay đầu trang', async (url, placement) => {
    if (url !== '/') {
      localStorage.setItem('customaov.mockLoggedIn', '1')
      sessionStorage.setItem('customaov.mockRole', 'admin')
    }
    history.replaceState(null, '', url)
    render(<App />)
    const main = screen.getByRole('main')
    await waitFor(() => expect(main.querySelectorAll('.tq-page-header')).toHaveLength(1))
    const header = main.querySelector('.tq-page-header')!
    expect(main.querySelector('h1')?.closest('header')).toBe(header)
    expect(main.querySelectorAll('h1')).toHaveLength(1)
    expect(header.querySelector('.tq-intro')?.textContent).toBeTruthy()
    expect([...document.querySelectorAll('.page-art > .tq-art')].map(node => node.getAttribute('data-art'))).toEqual([placement])
    for (let node: Element | null = header; node && node !== main; node = node.parentElement) {
      expect(node.previousElementSibling).toBeNull()
    }
  })

  it('giữ Lauriel ở trang chủ và không lặp tranh giữa các trang chính', () => {
    const main = [art.landing, art.rooms, art.tournaments, art.communities, art.profile, art['quick-team']].map(([file]) => file)
    expect(new Set(main).size).toBe(main.length)
    expect(art.landing[0]).toContain('Lauriel')
  })

  it('keeps all ten neutral preview positions and the selected rank after resize', async () => {
    history.replaceState(null, '', '/quick-team')
    render(<App />)
    const rank = await screen.findByRole('radio',{name:/Theo rank/i})
    fireEvent.click(rank)
    fireEvent(window, new Event('resize'))
    expect(rank.getAttribute('aria-checked')).toBe('true')
    expect(document.querySelector('.tq-page-header')).toBeNull()
    expect(screen.getAllByPlaceholderText('Nhập tên')).toHaveLength(10)
    expect(screen.getAllByLabelText(/Chọn rank cho người chơi/)).toHaveLength(10)
  })

  it('điều hướng Phòng tách khỏi Trang chủ trên cả hai thanh menu', () => {
    for (const menu of [MAIN_NAV, bottomNavItems(true), bottomNavItems(false)]) {
      expect(menu.find(item => item.label === 'Phòng')?.to).toBe('/rooms')
      expect(menu.filter(item => item.isActive('/rooms')).map(item => item.label)).toEqual(['Phòng'])
    }
  })

  it('khách đăng nhập từ tab Phòng quay lại đúng tab', async () => {
    history.replaceState(null, '', '/rooms')
    render(<App />)
    const header = (await screen.findByRole('heading', { level: 1 })).closest('header')
    expect(header?.querySelector('a')?.getAttribute('href')).toBe('/?login=login&next=%2Frooms')
    expect(screen.queryByRole('complementary', { name: 'Thông tin của bạn' })).toBeNull()
  })

  it('giữ liên kết cũ đến danh sách phòng', async () => {
    localStorage.setItem('customaov.mockLoggedIn', '1')
    history.replaceState(null, '', '/dashboard?tab=1#rooms')
    render(<App />)
    await waitFor(() => expect(location.pathname + location.search + location.hash).toBe('/rooms?tab=1'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tìm phòng đấu')
  })
})
