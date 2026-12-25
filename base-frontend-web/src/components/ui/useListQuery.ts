import { useSearchParams } from 'react-router-dom'
import { usePage } from './usePage'

export function useListQuery() {
  const [params, set] = useSearchParams()
  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    set(next, { replace: key === 'q' })
  }
  return { params, update, query: params.get('q') ?? '' }
}

export function useListPage<T>(rows: T[], size: number, enabled = true) {
  const { params, update } = useListQuery()
  const { list, pager } = usePage<T, HTMLDivElement>(rows, size)
  const page = enabled ? Math.min(pager.totalPages, Math.max(1, Number.parseInt(params.get('page') ?? '', 10) || 1)) : 1
  const offset = (page - 1) * size
  return { list, items: rows.slice(offset, offset + size), pager: { ...pager, page, onChange(next: number) {
    update('page', next > 1 ? String(next) : '')
    list.current?.scrollIntoView?.({ block: 'start' })
  } } }
}
