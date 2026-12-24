import { useCallback, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { useToast } from '../../context/AppContext'
import { cn } from '../../lib/cn'
import { markAllRead, useInbox } from '../../platform/inbox'
import { useDismiss } from './hooks'
import { shortTime } from '../../platform/notices'
import { SafeLink } from './SystemBars'

export function NotificationBell({ className }: { className: string }) {
  const { inbox } = useInbox(), { notify } = useToast()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  const items = inbox ? [
    ...inbox.announcements.map(a => ({ key: `a${a.id}`, title: a.title, body: a.body, link: a.link, at: a.starts_at, read: a.read })),
    ...inbox.notifications.map(n => ({ key: `n${n.id}`, title: n.title, body: n.body, link: n.link, at: n.created_at, read: n.read })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : []
  const unread = items.filter(i => !i.read).length
  const readAll = async () => {
    setBusy(true)
    try { await markAllRead() } catch { notify('Chưa đánh dấu được', 'Kiểm tra kết nối rồi thử lại.') } finally { setBusy(false) }
  }
  return (
    <div ref={ref} className="md:relative">
      <button type="button" className={className} aria-expanded={open} aria-controls="notification-panel" onClick={() => setOpen(v => !v)}
        aria-label={unread ? `Thông báo, ${unread} tin chưa đọc` : 'Thông báo'}>
        <Bell size={21} aria-hidden strokeWidth={1.8} />
        {unread > 0 && <span aria-hidden className="absolute top-1 right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-xs font-bold text-bg">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <section id="notification-panel" aria-label="Thông báo"
          className="absolute inset-x-4 top-[calc(100%+8px)] z-[70] max-h-[70dvh] overflow-y-auto rounded-card border border-line-strong bg-surface-2 md:inset-x-auto md:right-0 md:w-96">
          <div className="sticky top-0 flex min-h-12 items-center justify-between gap-2 border-b border-line bg-surface-2 px-4">
            <h2 className="text-base font-semibold">Thông báo</h2>
            {unread > 0 && <button type="button" disabled={busy} onClick={() => void readAll()} className="min-h-11 text-sm font-semibold text-gold hover:text-gold-300 disabled:opacity-50">Đánh dấu đã đọc</button>}
          </div>
          {!inbox ? <p className="p-6 text-center text-sm text-fg-muted">Chưa tải được thông báo. Sẽ tự thử lại sau ít phút.</p>
            : !items.length ? <p className="p-6 text-center text-sm text-fg-muted">Chưa có thông báo nào.</p>
            : <ul>{items.map(i => (
              <li key={i.key} className={cn('space-y-1 border-b border-line px-4 py-3 text-sm last:border-b-0', !i.read && 'bg-gold-tint')}>
                <p className="font-semibold break-words">{!i.read && <span className="sr-only">Chưa đọc: </span>}{i.title}</p>
                {i.body && <p className="break-words text-fg-muted">{i.body}</p>}
                <p className="flex flex-wrap items-center gap-x-3 text-xs text-fg-muted"><time dateTime={i.at}>{shortTime(i.at)}</time>
                  <SafeLink to={i.link} onClick={close} className="inline-flex min-h-8 items-center text-sm font-semibold text-gold">Mở</SafeLink></p>
              </li>))}</ul>}
        </section>
      )}
    </div>
  )
}
