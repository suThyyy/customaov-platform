import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { EVENT_PLAYERS, type CommunityEvent, type CommunitySession, type CommunitySnapshot } from '../../../api/communityTypes'
import { cn } from '../../../lib/cn'
import { limitOf } from '../../../platform/store'
import { Button } from '../../ui/Button'
import { Badge } from '../../ui/primitives'
import { canOpenRoom, countdown, FORMAT_LABEL, fullDate, isManagerRole, nameOf, rsvpOf, sessionSummary, timeOf } from './communityUi'
import { LineupTiles } from './Lineup'
import { entrantsOf, resultOf, resultText, RESULT_NOTE, seatsLeft, TEAM_LABEL, teamTiles } from './matchNight'
import { RsvpControls } from './RsvpControls'
import type { RsvpKind } from './useNight'

const DAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

function NightCard({ id, iso, tone, tiles, children }: { id: string; iso: string; tone?: string; tiles?: ReactNode; children: ReactNode }) {
  const d = new Date(iso)
  return <article id={`event-${id}`} tabIndex={-1} className={cn('mn-card rounded-card border border-line bg-surface', !tiles && 'mn-plain', tone)}>
    <div className="mn-body">
      <time dateTime={iso} className="text-xs text-fg-muted"><b>{d.getDate()}</b><span className="sr-only">/{d.getMonth() + 1}, </span>{DAYS[d.getDay()]}<br />{timeOf(iso)}</time>
      <div className="min-w-0 space-y-3">{children}</div>
    </div>
    {tiles}
  </article>
}

export function EventCard({ now, snap, ev, uid, hero, expanded, onToggle, busy, onRsvp, onEnter, onShare, onEdit, onCancel }: {
  now: Date; snap: CommunitySnapshot; ev: CommunityEvent; uid?: string; hero?: boolean; expanded: boolean; onToggle: () => void; busy: boolean
  onRsvp: (k: RsvpKind) => void; onEnter: () => void; onShare: () => void; onEdit?: () => void; onCancel?: () => void
}) {
  const st = rsvpOf(ev, uid), open = canOpenRoom(snap, ev, uid, now), live = Boolean(ev.room_id)
  const manager = isManagerRole(snap.my_role), host = ev.host_id === uid, entrants = entrantsOf(ev), left = seatsLeft(ev)
  // At most one solid gold button: only the first card gets a primary action.
  const primary = hero ? 'primary' : 'outline'
  return <NightCard id={ev.id} iso={ev.starts_at} tone={hero ? live ? 'border-success/50' : 'border-gold/40' : undefined}
    tiles={ev.going.length ? <LineupTiles snap={snap} ids={entrants} /> : undefined}>
    <div className="min-w-0"><h3 className="font-semibold break-words">{ev.name}</h3>
      <p className="text-sm break-words text-fg-muted">Chủ phòng {nameOf(snap, ev.host_id)} · {ev.going.length} người đăng ký{ev.reserve.length ? ` · ${ev.reserve.length} dự bị` : ''}</p></div>
    <div className="flex flex-wrap items-center gap-2">
      {live ? <Badge tone="live" icon={<span aria-hidden className="size-2 rounded-full bg-success" />}>Phòng đã mở</Badge> : hero && <Badge tone="gold-outline">{countdown(ev.starts_at, now)}</Badge>}
      <Badge>{FORMAT_LABEL[ev.format]}</Badge>{ev.recurring && <Badge>Lặp hằng tuần</Badge>}
      {!live && left > 0 && <Badge tone="waiting">Cần thêm {left} người</Badge>}
    </div>
    {snap.my_role && <><div className="flex flex-wrap items-center gap-2 empty:hidden">
      {live ? <Button size="sm" variant={primary} onClick={onEnter}>{open === 'yes' || st.kind !== 'none' ? 'Vào phòng' : 'Xem phòng'}</Button>
        : open === 'yes' && <Button size="sm" variant={primary} disabled={busy} onClick={onEnter}>{manager || host ? 'Mở phòng' : 'Vào phòng'}</Button>}
      {!live && host && <Badge tone="success">Bạn là chủ phòng · số 1</Badge>}
      {!live && !host && <RsvpControls ev={ev} uid={uid} size="sm" variant={open === 'yes' ? 'outline' : primary} busy={busy} onRsvp={onRsvp} />}
    </div>
    <div className="-ml-3 flex flex-wrap items-center">
      <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={onToggle} rightIcon={<ChevronDown size={16} aria-hidden className={cn(expanded && 'rotate-180')} />}>{expanded ? 'Ẩn danh sách' : 'Xem danh sách'}</Button>
      <Button size="sm" variant="ghost" aria-label="Chia sẻ kèo" onClick={onShare}>Chia sẻ</Button>
    </div></>}
    {open === 'later' && <p className="text-sm text-fg-muted">Phòng mở từ {limitOf('early')} phút trước giờ hẹn.</p>}
    {(hero || expanded) && ev.note && <p className="text-sm break-words whitespace-pre-line text-fg-muted">{ev.note}</p>}
    {expanded && <div className="space-y-3 border-t border-line pt-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0"><p className="mb-2 text-sm font-semibold">Thứ tự vào phòng ({entrants.length})</p><ol className="space-y-1 text-sm">{entrants.map((id, i) => <li key={id} className={cn('flex gap-2', id === uid && 'text-gold')}>
          <span className="w-6 shrink-0 text-fg-subtle">{i + 1}.</span><span className="min-w-0 break-words">{nameOf(snap, id)}{i === 0 ? ' · chủ phòng' : i >= EVENT_PLAYERS ? ' · chờ lượt' : ''}</span></li>)}</ol></div>
        <div className="min-w-0"><p className="mb-2 text-sm font-semibold">Dự bị ({ev.reserve.length})</p>{ev.reserve.length ? <ul className="space-y-1 text-sm">{ev.reserve.map(id => <li key={id} className={cn('break-words', id === uid && 'text-gold')}>{nameOf(snap, id)}</li>)}</ul> : <p className="text-sm text-fg-muted">Chưa có dự bị.</p>}</div>
      </div>
      <p className="text-sm text-fg-muted">Chủ phòng vào trước, tiếp theo là người đăng ký rồi đến dự bị. Tối đa 50 người.</p>
    </div>}
    {!live && manager && onEdit && onCancel && <div className="flex gap-2 border-t border-line pt-3"><Button size="sm" variant="ghost" onClick={onEdit}>Sửa kèo</Button><Button size="sm" variant="ghost" className="text-danger" onClick={onCancel}>Hủy kèo</Button></div>}
  </NightCard>
}

export function SessionCard({ snap, session: s, expanded, onToggle, onShare }: { snap: CommunitySnapshot; session: CommunitySession; expanded: boolean; onToggle: () => void; onShare: () => void }) {
  const sum = sessionSummary(snap, s), result = resultOf(s)
  return <NightCard id={s.event_id} iso={s.played_at} tiles={result ? <LineupTiles snap={snap} ids={teamTiles(result.last)} teams /> : undefined}>
    <div className="min-w-0"><h3 className="font-semibold break-words">{s.name}</h3>
      <p className="text-sm break-words text-fg-muted">{fullDate(s.played_at)} · {sum.playerCount} người · {sum.gameCount} ván{sum.top ? ` · Thắng nhiều nhất: ${sum.top.name} (${sum.top.wins}/${sum.top.games} ván)` : ''}</p></div>
    <div className="flex flex-wrap items-center gap-2"><Badge>{FORMAT_LABEL[s.format]}</Badge>
      {result?.series && <Badge className={result.winner === 'blue' ? 'bg-team-blue-bg text-team-blue-fg' : result.winner ? 'bg-team-red-bg text-team-red-fg' : undefined}>{resultText(s)}</Badge>}</div>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" aria-expanded={expanded} onClick={onToggle} rightIcon={<ChevronDown size={16} aria-hidden className={cn(expanded && 'rotate-180')} />}>{expanded ? 'Thu gọn' : 'Xem các ván'}</Button>
      <Button size="sm" variant="ghost" aria-label="Chia sẻ kết quả" onClick={onShare}>Chia sẻ</Button></div>
    {expanded && <div className="space-y-3 border-t border-line pt-3">
      {s.games.map(g => <div key={g.game_no} className="space-y-1">
        <p className="text-sm"><strong>Ván {g.game_no}</strong> · <span className={g.winner === 'blue' ? 'text-team-blue-fg' : 'text-team-red-fg'}>{TEAM_LABEL[g.winner]} thắng</span></p>
        {(['blue', 'red'] as const).map(side => <p key={side} className="text-sm break-words text-fg-muted"><span className={side === 'blue' ? 'text-team-blue-fg' : 'text-team-red-fg'}>{TEAM_LABEL[side]}:</span> {g[side].map(id => nameOf(snap, id)).join(' · ') || 'Khách'}</p>)}
      </div>)}
      <p className="text-sm text-fg-muted">{RESULT_NOTE}</p>
    </div>}
  </NightCard>
}
