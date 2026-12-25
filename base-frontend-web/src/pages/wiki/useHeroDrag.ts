import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Drop } from './tierBoard'

const HOLD_MS = 220, MOUSE_SLOP = 5, TOUCH_SLOP = 10, EDGE = 90

/** Reads the drop position from the DOM: `[data-drop]` rows holding `[data-hero]` tiles. An empty value is the pool. */
function dropAt(x: number, y: number): Drop | null {
  const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]')
  if (!row) return null
  const tier = row.dataset.drop || null
  if (!tier) return { tier, index: 0 }
  const tiles = [...row.querySelectorAll('[data-hero]')]
  const index = tiles.findIndex(tile => {
    const box = tile.getBoundingClientRect()
    return y <= box.bottom && x < box.left + box.width / 2
  })
  return { tier, index: index < 0 ? tiles.length : index }
}

/**
 * Mouse drags after a small move. Touch drags after a short hold, so swiping still scrolls the page.
 * `idsFor` says which heroes travel with the one under the pointer.
 */
export function useHeroDrag({ idsFor, onDrop }: { idsFor: (id: string) => string[]; onDrop: (ids: string[], drop: Drop) => void }) {
  const [drag, setDrag] = useState<{ ids: string[]; over: Drop | null } | null>(null)
  const root = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null)
  const active = useRef(false), dropped = useRef(false), stop = useRef<() => void>(undefined)
  const point = useRef({ x: 0, y: 0 })
  const latest = useRef({ idsFor, onDrop })
  useEffect(() => { latest.current = { idsFor, onDrop } })

  const place = useCallback((node: HTMLDivElement | null) => {
    ghost.current = node
    if (node) node.style.transform = `translate(${point.current.x}px, ${point.current.y}px)`
  }, [])

  useEffect(() => {
    const node = root.current
    // Must exist before the touch starts: browsers ignore preventDefault from listeners added later.
    const hold = (e: TouchEvent) => { if (active.current && e.cancelable) e.preventDefault() }
    node?.addEventListener('touchmove', hold, { passive: false })
    return () => { node?.removeEventListener('touchmove', hold); stop.current?.() }
  }, [])

  function onPointerDown(e: ReactPointerEvent) {
    const tile = (e.target as Element).closest<HTMLElement>('[data-hero]')
    if (!tile || e.button !== 0 || !e.isPrimary) return
    stop.current?.()
    dropped.current = false
    const touch = e.pointerType !== 'mouse', from = { x: e.clientX, y: e.clientY }, pointer = e.pointerId
    let ids: string[] = [], over: Drop | null = null, frame = 0
    point.current = from

    const track = () => {
      const next = dropAt(point.current.x, point.current.y)
      if (next?.tier === over?.tier && next?.index === over?.index && !next === !over) return
      over = next
      setDrag({ ids, over })
    }
    const scroll = () => {
      const { y } = point.current, low = window.innerHeight - EDGE
      // A hero picked up near an edge must not scroll the page until it moves toward that edge.
      const speed = y < EDGE && y < from.y ? y - EDGE : y > low && y > from.y ? y - low : 0
      if (speed) { window.scrollBy({ top: speed / 5, behavior: 'instant' }); track() }
      frame = requestAnimationFrame(scroll)
    }
    const begin = () => {
      active.current = true
      ids = latest.current.idsFor(tile.dataset.hero!)
      over = dropAt(point.current.x, point.current.y)
      setDrag({ ids, over })
      frame = requestAnimationFrame(scroll)
    }
    const timer = touch ? window.setTimeout(begin, HOLD_MS) : 0
    const end = () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      if (active.current) {
        // The browser may still send a click to the tile that was dragged.
        dropped.current = true
        window.setTimeout(() => { dropped.current = false }, 50)
        setDrag(null)
      }
      active.current = false
      stop.current = undefined
    }
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      point.current = { x: event.clientX, y: event.clientY }
      if (!active.current) {
        const far = Math.hypot(event.clientX - from.x, event.clientY - from.y)
        if (touch) { if (far > TOUCH_SLOP) end(); return }
        if (far < MOUSE_SLOP) return
        begin()
      }
      if (ghost.current) ghost.current.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`
      track()
    }
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      const target = active.current ? dropAt(event.clientX, event.clientY) : null
      end()
      if (target) latest.current.onDrop(ids, target)
    }
    const cancel = (event: PointerEvent) => { if (event.pointerId === pointer) end() }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') end() }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    stop.current = end
  }

  return { drag, root, ghost: place, onPointerDown, justDropped: () => dropped.current }
}
