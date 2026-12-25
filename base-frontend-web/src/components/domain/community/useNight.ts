import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { communityErrorText, openEventRoom } from '../../../api/community'
import type { CommunityAction, CommunityActor, CommunityEvent, CommunitySession, CommunitySnapshot } from '../../../api/communityTypes'
import { useToast } from '../../../context/AppContext'
import { shareEventText, shareResultText } from './matchNight'

export type Run = (action: CommunityAction, ok?: string) => Promise<boolean>
export type RsvpKind = 'going' | 'reserve' | 'none'

export function useNow(active = true): Date {
  const [now, tick] = useState(() => new Date())
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => tick(new Date()), 15000)
    return () => window.clearInterval(timer)
  }, [active])
  return now
}

/** What a player can do with an event, shared by the overview card and the schedule. */
export function useNightActions(snap: CommunitySnapshot, actor: CommunityActor | null, run: Run, busy: boolean) {
  const [opening, setOpening] = useState(false)
  const { notify } = useToast(), navigate = useNavigate()
  const copy = async (text: string, ok: string) => {
    try { await navigator.clipboard.writeText(text); notify(ok) } catch { notify('Không sao chép được', text) }
  }
  return {
    opening,
    enter: async (ev: CommunityEvent) => {
      if (ev.room_id) { navigate(`/rooms/${ev.room_id}`); return }
      if (busy || opening) return
      setOpening(true)
      try { const id = await openEventRoom(actor, ev.id); navigate(`/rooms/${id}`) } catch (e) { notify('Chưa mở được phòng', communityErrorText(e)) }
      finally { setOpening(false) }
    },
    share: (ev: CommunityEvent) => copy(shareEventText(snap, ev, window.location.origin), 'Đã sao chép lời mời vào kèo.'),
    shareResult: (s: CommunitySession) => copy(shareResultText(snap, s, window.location.origin), 'Đã sao chép kết quả.'),
    rsvp: (ev: CommunityEvent, kind: RsvpKind) =>
      run({ type: 'rsvp', event_id: ev.id, kind }, kind === 'going' ? 'Đã đăng ký kèo.' : kind === 'reserve' ? 'Đã đăng ký dự bị.' : 'Đã hủy đăng ký.'),
  }
}
