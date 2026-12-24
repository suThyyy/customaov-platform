import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import type { Announcement, Inbox } from '../../api/platformPublic'
import { useAuth } from '../../context/AppContext'
import { cn } from '../../lib/cn'
import { httpsLink } from '../../platform/config'
import { dismissAnnouncement, useInbox, useInboxPolling } from '../../platform/inbox'
import { maintenanceText, restrictionText } from '../../platform/notices'
import { useCommunityActor } from '../domain/community/useCommunity'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'


/** In-site path or https link; anything else is shown as plain text. */
export function SafeLink({ to, className, onClick, children }: { to: string | null; className?: string; onClick?: () => void; children: ReactNode }) {
  if (to && /^\/(?![/\\])/.test(to)) return <Link to={to} className={className} onClick={onClick}>{children}</Link>
  if (to && httpsLink(to)) return <a href={to} target="_blank" rel="noreferrer" className={className} onClick={onClick}>{children}</a>
  return null
}


/** Highest level first, then the newest. Closed messages do not come back. */
function pick(inbox: Inbox, dismissed: string[], clock: number, display: Announcement['display']) {
  return inbox.announcements
    .filter(a => a.display === display && (!a.ends_at || Date.parse(a.ends_at) > clock) && !(a.dismissible || display === 'modal' ? dismissed.includes(a.id) || a.read : false))
    .sort((a, b) => b.level - a.level || b.starts_at.localeCompare(a.starts_at))[0]
}

const TONE = { 1: 'bg-team-blue-bg text-fg', 2: 'bg-gold text-gold-ink', 3: 'bg-danger text-bg' }

/** Everything the platform tells this visitor. The wrapper always exists because AppShell measures it. */
export function SystemBars() {
  const actor = useCommunityActor(), { loggedIn, refreshRole } = useAuth()
  useInboxPolling(actor ? `${actor.id}:${actor.role}` : 'guest')
  const { inbox, dismissed, clock } = useInbox()

  // A granted or removed Admin role applies at once, without asking the person to reload.
  const lastRole = inbox && Math.max(0, ...inbox.notifications.filter(n => n.kind === 'role').map(n => n.id))
  const seen = useRef<{ who?: string; id: number } | null>(null)
  useEffect(() => {
    if (lastRole === null) return
    if (seen.current && seen.current.who === actor?.id && lastRole > seen.current.id) void refreshRole()
    seen.current = { who: actor?.id, id: lastRole }
  }, [lastRole, actor?.id, refreshRole])

  const bar = inbox && pick(inbox, dismissed, clock, 'bar'), modal = inbox && pick(inbox, dismissed, clock, 'modal')
  const close = (id: string) => dismissAnnouncement(id, loggedIn)
  return (
    <div className="relative z-10">
      {inbox?.restriction && <p role="status" className="bg-danger-bg px-4 py-3 text-center text-sm font-semibold break-words text-danger">{restrictionText(inbox.restriction)}</p>}
      {inbox?.maintenance
        ? <p role="status" className="bg-gold px-4 py-3 text-center text-sm font-semibold text-gold-ink">{maintenanceText(inbox.maintenance, clock)}. {Date.parse(inbox.maintenance.starts_at) > clock ? 'Hãy hoàn tất việc đang làm.'
            : actor?.role === 'super_admin' ? 'Người chơi chỉ xem được, Super Admin vẫn làm việc bình thường.' : 'Bạn vẫn xem được, nhưng chưa tạo hay sửa được.'}</p>
        : bar && (
          <div role="status" data-level={bar.level} className={cn('flex items-center gap-3 px-4 py-2 text-sm', TONE[bar.level])}>
            <p className="min-w-0 flex-1 break-words"><strong>{bar.title}</strong><span className="mx-1" aria-hidden>·</span>{bar.body}{' '}
              <SafeLink to={bar.link} className="font-semibold underline">Xem thêm</SafeLink></p>
            {bar.dismissible && <button type="button" aria-label="Tắt thông báo" onClick={() => close(bar.id)} className="grid size-11 shrink-0 place-items-center rounded-btn hover:bg-black/10"><X size={18} aria-hidden /></button>}
          </div>
        )}
      {modal && <Must key={modal.id} a={modal} onRead={() => close(modal.id)} />}
    </div>
  )
}

function Must({ a, onRead }: { a: Announcement; onRead: () => void }) {
  const read = useRef(onRead)
  useEffect(() => { read.current = onRead })
  const close = useRef(() => read.current()).current
  return (
    <Modal open onClose={close} title={a.title}>
      <p className="text-sm break-words whitespace-pre-line text-fg-muted">{a.body}</p>
      <SafeLink to={a.link} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-gold underline" onClick={close}>Xem thêm</SafeLink>
      <div className="mt-4 flex justify-end"><Button data-autofocus onClick={close}>Đã hiểu</Button></div>
    </Modal>
  )
}
