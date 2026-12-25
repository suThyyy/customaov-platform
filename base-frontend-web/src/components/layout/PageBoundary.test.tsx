import { cleanup, render, screen } from '@testing-library/react'
import { lazy } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PageBoundary } from './PageBoundary'

const reload = vi.fn()
beforeEach(() => {
  sessionStorage.clear()
  reload.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.stubGlobal('location', { ...window.location, reload })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const failing = (message: string) => lazy(() => Promise.reject(new TypeError(message)))
const MISSING = 'Failed to fetch dynamically imported module: https://web/assets/Rooms-old.js'

it('shows a status while the page file loads', () => {
  const Page = lazy(() => new Promise<never>(() => undefined))
  render(<PageBoundary><Page /></PageBoundary>)
  expect(screen.getByRole('status').textContent).toBe('Đang tải trang…')
})

it('reloads once when the page file is gone after a deploy, then leaves it to the user', async () => {
  const First = failing(MISSING), Second = failing(MISSING)
  render(<PageBoundary><First /></PageBoundary>)
  expect((await screen.findByRole('alert')).textContent).toContain('Chưa tải được trang này')
  expect(reload).toHaveBeenCalledTimes(1)
  cleanup()
  render(<PageBoundary><Second /></PageBoundary>)
  const alert = await screen.findByRole('alert')
  expect(reload).toHaveBeenCalledTimes(1)
  alert.querySelector('button')!.click()
  expect(reload).toHaveBeenCalledTimes(2)
})

it('does not reload by itself while offline', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  const Page = failing(MISSING)
  render(<PageBoundary><Page /></PageBoundary>)
  await screen.findByRole('alert')
  expect(reload).not.toHaveBeenCalled()
})

it('does not hide other errors', async () => {
  const Page = () => { throw new Error('bug') }
  expect(() => render(<PageBoundary><Page /></PageBoundary>)).toThrow('bug')
  expect(reload).not.toHaveBeenCalled()
})
