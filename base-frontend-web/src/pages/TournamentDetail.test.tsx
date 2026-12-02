import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppProviders } from '../context/AppContext'
import TournamentDetail from './TournamentDetail'
vi.mock('../api/source', () => ({ DATA_SOURCE: 'mock' }))
afterEach(() => { cleanup(); vi.restoreAllMocks() })
function mount(path: string) {
  return render(<AppProviders><MemoryRouter initialEntries={[path]}><Routes><Route path="/tournaments/:slug" element={<TournamentDetail />} /></Routes></MemoryRouter></AppProviders>)
}
it('retains public Mock tournament detail without HTTP requests', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch')
  mount('/tournaments/ngu-kiet-cup-mua-1')
  expect(await screen.findByRole('heading', { level: 1, name: /Ngũ Kiệt/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: /Danh sách đội/ }))
  expect(screen.getByRole('tabpanel')).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
})
it('supports direct bracket navigation after refresh', async () => {
  mount('/tournaments/ngu-kiet-cup-mua-1?tab=bracket')
  expect((await screen.findByRole('tab', { name: /Bảng đấu/ })).getAttribute('aria-selected')).toBe('true')
})
it('retains a proper missing-tournament heading', async () => {
  mount('/tournaments/khong-ton-tai')
  expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy giải đấu' })).toBeTruthy()
})
