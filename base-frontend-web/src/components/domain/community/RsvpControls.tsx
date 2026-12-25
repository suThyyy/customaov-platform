import { useEffect, useRef, useState } from 'react'
import type { CommunityEvent } from '../../../api/communityTypes'
import { Button, type ButtonVariant } from '../../ui/Button'
import { Badge } from '../../ui/primitives'
import { rsvpOf } from './communityUi'
import { entrantsOf } from './matchNight'
import type { RsvpKind } from './useNight'

/** Sign up, move to reserve or cancel. Leaving takes two presses because the seat number is lost. */
export function RsvpControls({ ev, uid, variant, size, busy, badge = true, onRsvp }: {
  ev: CommunityEvent; uid?: string; variant: ButtonVariant; size?: 'sm' | 'md'; busy: boolean; badge?: boolean; onRsvp: (kind: RsvpKind) => void
}) {
  const kind = rsvpOf(ev, uid).kind, group = useRef<HTMLSpanElement>(null), pressed = useRef(false)
  const [changing, setChanging] = useState(false)
  useEffect(() => {
    setChanging(false)
    // The pressed button is gone once the answer changes; keep the keyboard on this card.
    if (pressed.current && (document.activeElement === document.body || !document.activeElement)) group.current?.focus()
    pressed.current = false
  }, [kind])
  const send = (next: RsvpKind) => { pressed.current = true; onRsvp(next) }
  return <span ref={group} tabIndex={-1} className="flex min-w-0 flex-wrap items-center gap-2 outline-none">
    {kind === 'going' ? <>
      {badge && <Badge tone="success">Đã đăng ký · số {entrantsOf(ev).indexOf(uid!) + 1}</Badge>}
      <Button size={size} variant="ghost" aria-expanded={changing} onClick={() => setChanging(v => !v)}>{changing ? 'Giữ chỗ' : 'Thay đổi'}</Button>
      {changing && <><Button size={size} variant="outline" disabled={busy} onClick={() => send('reserve')}>Chuyển sang dự bị</Button>
        <Button size={size} variant="outline" className="text-danger" disabled={busy} onClick={() => send('none')}>Hủy đăng ký</Button></>}
    </> : kind === 'reserve' ? <>
      {badge && <Badge tone="waiting">Đang dự bị</Badge>}
      <Button size={size} variant={variant} disabled={busy} onClick={() => send('going')}>Đăng ký chính thức</Button>
      <Button size={size} variant="ghost" disabled={busy} onClick={() => send('none')}>Hủy dự bị</Button>
    </> : <>
      <Button size={size} variant={variant} disabled={busy} onClick={() => send('going')}>Đăng ký</Button>
      <Button size={size} variant={variant === 'primary' ? 'outline' : 'ghost'} disabled={busy} onClick={() => send('reserve')}>Dự bị</Button>
    </>}
  </span>
}
