import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppProviders } from '../context/AppContext'
import Profile from './Profile'
vi.mock('../api/source', () => ({ DATA_SOURCE: 'mock' }))
afterEach(() => { cleanup(); vi.restoreAllMocks() })
function mount(path: string) {
  return render(<AppProviders><MemoryRouter initialEntries={[path]}><Routes><Route path="/profile" element={<Profile />} /><Route path="/profile/:userId" element={<Profile />} /></Routes></MemoryRouter></AppProviders>)
}
it('keeps the Mock profile and its game-data boundary without HTTP requests', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch')
  mount('/profile')
  expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
})
it('retains a proper empty state for another unavailable profile', async () => {
  mount('/profile/khong_co')
  expect(await screen.findByRole('heading', { level: 1, name: /Không tìm thấy người chơi/ })).toBeTruthy()
})
