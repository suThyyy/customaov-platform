import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Editor } from './Events'
import { AppProviders } from '../context/AppContext'

afterEach(cleanup)
function setup() {
  const save = vi.fn(() => new Promise<void>(() => {}))
  render(<AppProviders><Editor community="Arena" save={save}/></AppProviders>)
  const next = () => fireEvent.click(screen.getByText('Tiếp tục'))
  return { save, next, name: screen.getByLabelText('Tên giải') as HTMLInputElement }
}

it('keeps values through resize and back, renders a draft and prevents a second submit', () => {
  const { save, next, name } = setup()
  fireEvent.change(name, { target: { value: 'Mùa đông' } })
  next()
  fireEvent(window, new Event('resize'))
  fireEvent.click(screen.getByText('Quay lại'))
  expect(name.value).toBe('Mùa đông')
  next()
  fireEvent.change(screen.getByLabelText('Thể thức'), {target:{value:'DE'}})
  next()
  next()
  expect(document.querySelector('.creation-preview')?.textContent).toContain('Mùa đông')
  expect(save).not.toHaveBeenCalled()
  fireEvent.submit(name.form!)
  fireEvent.submit(name.form!)
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith(expect.objectContaining({name:'Mùa đông',format:'DE'}))
})

it('blocks empty names and inverted dates before review', () => {
  const { save, next, name } = setup()
  next()
  expect(name.closest('[hidden]')).toBeNull()
  fireEvent.change(name, {target:{value:'Mùa xuân'}})
  next()
  next()
  fireEvent.change(screen.getByLabelText('Bắt đầu'), {target:{value:'2030-02-02T18:00'}})
  fireEvent.change(screen.getByLabelText('Kết thúc'), {target:{value:'2030-02-01T18:00'}})
  next()
  expect(screen.queryByText('Tạo bản nháp')).toBeNull()
  expect(save).not.toHaveBeenCalled()
})
