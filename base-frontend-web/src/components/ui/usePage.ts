import { useRef, useState } from 'react'

/** Chia trang một danh sách đã có đủ dữ liệu. Đổi `reset` (từ khóa, bộ lọc) thì về trang 1. */
export function usePage<T, E extends HTMLElement = HTMLElement>(all: readonly T[], size: number, reset = '') {
  const [at, setAt] = useState({ reset, page: 1 })
  const list = useRef<E>(null)
  const totalPages = Math.max(1, Math.ceil(all.length / size))
  const page = at.reset === reset ? Math.min(at.page, totalPages) : 1
  const from = (page - 1) * size
  return {
    /** Gắn vào phần tử bọc danh sách để đổi trang thì kéo lên đầu danh sách. */
    list,
    items: all.slice(from, from + size),
    from,
    pager: {
      page,
      totalPages,
      onChange: (next: number) => {
        setAt({ reset, page: next })
        if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView?.({ block: 'start' })
      },
    },
  }
}
