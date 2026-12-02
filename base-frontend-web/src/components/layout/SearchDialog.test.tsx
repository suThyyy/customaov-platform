import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { SearchDialog } from './SearchDialog'
vi.mock('../../api/source', () => ({ DATA_SOURCE: 'mock' }))
afterEach(() => { cleanup(); vi.restoreAllMocks() })
function LocationEcho() { return <p data-testid="location">{useLocation().pathname}</p> }
it('keeps local search, keyboard dismissal and result navigation without HTTP', () => {
  const fetch = vi.spyOn(globalThis, 'fetch')
  const close = vi.fn()
  render(<MemoryRouter><SearchDialog open onClose={close} /><LocationEcho /></MemoryRouter>)
  const input = screen.getByRole('combobox')
  fireEvent.change(input, { target: { value: 'ngu kiet' } })
  fireEvent.click(screen.getByRole('option', { name: /Ngũ Kiệt Cup/ }))
  expect(screen.getByTestId('location').textContent).toContain('/tournaments/')
  expect(close).toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})
it('preserves keyboard Escape to close the dialog', () => {
  const close = vi.fn()
  render(<MemoryRouter><SearchDialog open onClose={close} /></MemoryRouter>)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(close).toHaveBeenCalled()
})
