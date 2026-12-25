import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { setCommunityPersona } from '../api/community'
import { mock } from './mock'
import './Events'
import '../pages/Communities'

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  localStorage.setItem('customaov.mockLoggedIn','1')
  sessionStorage.setItem('customaov.mockRole','admin')
  setCommunityPersona('a-linh')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  history.replaceState(null,'','/')
})

const host = () => mock({id:'a-linh',role:'admin',name:'Linh'})
const visit = (url:string) => {
  history.replaceState(null,'',url)
  render(<App />)
}
const click = async (name:string) => fireEvent.click(await screen.findByRole('button',{name}, {timeout:4000}))

it('opens the requested community event and keeps the selected tab in the URL', async () => {
  visit('/communities/arena?event=ev-tonight')
  expect((await screen.findByRole('tab',{name:'Lịch kèo'})).getAttribute('aria-selected')).toBe('true')
  expect(document.getElementById('event-ev-tonight')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab',{name:'Tổng quan'}))
  expect(location.search).toBe('')
  expect(screen.getByText('Tìm đội')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab',{name:'Đội tuyển'}))
  expect(location.search).toBe('?tab=teams')
  expect(await screen.findByText('Đội của tôi')).toBeTruthy()
})

it('does not register on cancel and shows a single pending registration before approval', async () => {
  const api = host()
  const cup = (await api.events()).find(t=>t.name==='Cúp mở rộng')!
  visit('/tournaments/'+cup.id+'?view=teams')
  await click('Xác nhận đăng ký đội')
  fireEvent.keyDown(document,{key:'Escape'})
  expect((await api.detail(cup.id)).registrations).toHaveLength(0)
  await click('Xác nhận đăng ký đội')
  await click('Gửi đăng ký')
  await waitFor(async () => expect((await api.detail(cup.id)).registrations.map(r=>r.status)).toEqual(['pending']))
  await click('Quản lý giải')
  await click('Duyệt đăng ký')
  await waitFor(async () => expect((await api.detail(cup.id)).registrations.map(r=>r.status)).toEqual(['approved']))
  await click('Đóng đăng ký')
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button',{name:'Đóng đăng ký'}))
  expect(await screen.findByText('Mở lại đăng ký')).toBeTruthy()
},15000)

it('restores Vietnamese filters from the team journey after viewing a cup', async () => {
  visit('/communities/arena?tab=teams')
  await click('Quản lý đội')
  fireEvent.click(screen.getByRole('link',{name:/Tìm giải đang nhận đội/}))
  const input = await screen.findByRole('searchbox',{name:'Tìm giải đấu'})
  fireEvent.change(input,{target:{value:'cup mo rong'}})
  fireEvent.click(await screen.findByRole('link',{name:/Cúp mở rộng/}))
  await click('Đăng ký đội')
  fireEvent.click(screen.getByRole('link',{name:'← Giải đấu'}))
  expect((await screen.findByRole('searchbox',{name:'Tìm giải đấu'}) as HTMLInputElement).value).toBe('cup mo rong')
  expect(new URLSearchParams(location.search).get('filter')).toBe('REGISTRATION_OPEN')
},10000)

it('keeps public tournament views free of organizer actions and private rosters', async () => {
  const cup = (await host().events()).find(t=>t.name==='Đại chiến hai miền')!
  localStorage.removeItem('customaov.mockLoggedIn')
  sessionStorage.clear()
  visit('/tournaments/'+cup.id+'?view=admin')
  expect(await screen.findByRole('heading',{level:1,name:cup.name})).toBeTruthy()
  expect(screen.queryByRole('button',{name:'Quản lý giải'})).toBeNull()
  await click('Đội tham gia')
  expect(screen.queryByRole('button',{name:/Xem đội hình/})).toBeNull()
  expect(screen.queryByRole('button',{name:'Duyệt đăng ký'})).toBeNull()
},10000)

it('opens a match deep link and cancels the global lock without creating a room', async () => {
  const api = host()
  const cup = (await api.events()).find(t=>t.name==='Đại chiến hai miền')!
  const detail = await api.detail(cup.id)
  const node = detail.matches.find(m=>m.team_a && m.team_b)!
  visit('/tournaments/'+cup.id+'?view=bracket&match='+encodeURIComponent(node.node_id))
  await click('Mở phòng đấu')
  expect(await screen.findByRole('dialog',{name:'Mở phòng và khóa sơ đồ toàn giải?'})).toBeTruthy()
  fireEvent.keyDown(document,{key:'Escape'})
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect((await api.detail(cup.id)).matches.some(m=>m.room_id)).toBe(false)
  fireEvent.keyDown(document,{key:'Escape'})
  await waitFor(()=>expect(location.search).toBe('?view=bracket'))
},10000)
