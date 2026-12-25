import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Pagination } from './Pagination'
import { usePage } from './usePage'

afterEach(cleanup)
const shown = () => [...document.querySelectorAll('li')].slice(1, -1).map((li) => li.textContent).join(' ')

it.each([
  [1, 7, '1 2 3 4 5 6 7'],
  [1, 30, '1 2 … 30'],
  [3, 30, '1 2 3 4 … 30'],
  [4, 30, '1 2 3 4 5 … 30'],
  [15, 30, '1 … 14 15 16 … 30'],
  [30, 30, '1 … 29 30'],
])('trang %i trên %i hiện %s', (page, total, expected) => {
  render(<Pagination page={page} totalPages={total} onChange={() => undefined} />)
  expect(shown()).toBe(expected)
  expect(screen.getByRole('button', { name: `Trang ${page}` }).getAttribute('aria-current')).toBe('page')
})

function List({ all, reset }: { all: number[]; reset?: string }) {
  const { items, from, list, pager } = usePage<number, HTMLDivElement>(all, 10, reset)
  return <div ref={list}><p data-testid="items">{from}:{items.join(',')}</p><Pagination {...pager} /></div>
}
const items = () => screen.getByTestId('items').textContent
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

it('chia trang, về trang 1 khi đổi bộ lọc và lùi lại khi danh sách ngắn đi', () => {
  const view = render(<List all={range(25)} />)
  fireEvent.click(screen.getByRole('button', { name: 'Trang 3' }))
  expect(items()).toBe('20:21,22,23,24,25')
  view.rerender(<List all={range(15)} />)
  expect(items()).toBe('10:11,12,13,14,15')
  view.rerender(<List all={range(25)} reset="lọc" />)
  expect(items()).toBe('0:1,2,3,4,5,6,7,8,9,10')
  view.rerender(<List all={range(4)} reset="lọc" />)
  expect(screen.queryByRole('navigation')).toBeNull()
})
