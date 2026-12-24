import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** undefined: no shell around; null: the shell is mounting. */
const Slot = createContext<HTMLElement | null | undefined>(undefined)

/** Fixed full-screen layer behind a page. The parent element must be `isolate`. */
export function PageArtHost({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return <Slot value={slot}>
    <div ref={setSlot} className="page-art" aria-hidden="true" />
    {children}
  </Slot>
}

/** Sends a page's artwork to the full-screen layer. */
export function PageArt({ children }: { children: ReactNode }) {
  const slot = useContext(Slot)
  return slot === undefined ? children : slot && createPortal(children, slot)
}
