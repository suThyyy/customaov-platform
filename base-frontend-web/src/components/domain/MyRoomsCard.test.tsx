import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import type { Room } from '../../api'
import { MyRoomsCard } from './MyRoomsCard'

afterEach(cleanup)
const room = (id: string, title: string, status: Room['status'], host = 'other'): Room => ({ id, title, status, thumbnail: '', host: { id: host, name: '', avatar: '' } as Room['host'],
  modeLabel: 'Fun', formatLabel: 'BO3', visibility: 'private', playerCount: 0, capacity: 50, teams: { blue: [], red: [] } })
const show = (rooms: Room[]) => render(<MemoryRouter><MyRoomsCard rooms={rooms} userId="me" status="ready" onRetry={() => undefined} canOrganize={false} /></MemoryRouter>)

it('lists open rooms only, live first, without room ids', () => {
  show([room('5eed0000-0000-4000-8003-000000000001', 'Đã xong', 'finished'), room('r2', 'Đang gom', 'waiting', 'me'), room('r3', 'Đang đấu', 'live')])
  const links = screen.getAllByRole('link')
  expect(links.map(l => l.getAttribute('href'))).toEqual(['/rooms/r3', '/rooms/r2'])
  expect(links[1].textContent).toContain('Chủ phòng · BO3')
  expect(document.body.textContent).not.toMatch(/5eed0000|#/)
})

it('shows four rooms until expanded, and an empty state when every room is finished', () => {
  show(Array.from({ length: 6 }, (_, i) => room(`r${i}`, `Phòng ${i}`, 'waiting')))
  expect(screen.getAllByRole('link')).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: 'Xem thêm 2 phòng' }))
  expect(screen.getAllByRole('link')).toHaveLength(6)
  cleanup()
  show([room('r1', 'Đã xong', 'finished')])
  expect(screen.getByText('Bạn chưa ở trong phòng nào.')).toBeTruthy()
})
