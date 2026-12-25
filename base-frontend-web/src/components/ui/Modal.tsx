import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'

const TABBABLE = 'a[href], button, input, select, textarea, summary, iframe, [tabindex]'

/** Tab đi vòng trong panel; không giành focus của hộp thoại khác đang mở chồng lên. */
function keepTabInside(e: KeyboardEvent, panel: HTMLElement) {
  const active = document.activeElement
  if (!panel.contains(active) && active?.closest('dialog, [role="dialog"]')) return
  const items = [...panel.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(':disabled') &&
      el.getClientRects().length > 0 &&
      // Nhóm radio chỉ có một điểm dừng Tab
      !(el instanceof HTMLInputElement && el.type === 'radio' && !el.checked && panel.querySelector(`input[type="radio"][name="${CSS.escape(el.name)}"]:checked`)),
  )
  const edge = e.shiftKey ? items[0] : items.at(-1)
  if (panel.contains(active) && active !== edge) return
  e.preventDefault()
  ;(e.shiftKey ? items.at(-1) : items[0])?.focus()
}

export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  placement = 'center',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Ghi đè class của panel (vd. độ rộng) */
  className?: string
  /** 'top': neo gần đầu màn hình (hộp tìm kiếm); 'sheet': trượt từ đáy trên điện thoại, giữa màn hình từ 768px */
  placement?: 'center' | 'top' | 'sheet'
}) {
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (panelRef.current?.parentElement !== Array.from(document.querySelectorAll('[data-modal-root]')).at(-1)) return
      if (e.key === 'Escape') close.current()
      else if (e.key === 'Tab' && panelRef.current) keepTabInside(e, panelRef.current)
    }
    document.addEventListener('keydown', onKey)
    const t = window.setTimeout(() => {
      // Ưu tiên [data-autofocus]; querySelector với danh sách selector trả về phần tử đầu tiên theo DOM nên phải tách
      const panel = panelRef.current
      ;(panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>('button'))?.focus()
    }, 0)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(t)
      prev?.focus?.()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div data-modal-root
      className={cn(
        'fixed inset-0 z-[90] grid justify-items-center',
        placement === 'sheet' ? 'items-end md:items-center md:p-6' : 'p-4 sm:p-6',
        placement === 'top' ? 'items-start pt-[10vh]' : placement === 'center' && 'items-center',
      )}
    >
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm [animation:fade-in_160ms_ease-out]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'relative w-full max-w-[440px] rounded-card border border-line-strong bg-surface p-6 shadow-[0_24px_64px_-12px_rgb(0_0_0/0.8)] [animation:pop-in_200ms_var(--ease-out-soft)]',
          placement === 'sheet' && 'max-h-[85dvh] overflow-y-auto max-md:max-w-none max-md:rounded-b-none max-md:border-b-0 max-md:p-4',
          className,
        )}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute top-4 right-4 grid size-8 place-items-center rounded-btn text-fg-subtle transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <X size={18} aria-hidden />
        </button>
        <h2 id={titleId} className="pr-8 text-lg font-semibold">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
