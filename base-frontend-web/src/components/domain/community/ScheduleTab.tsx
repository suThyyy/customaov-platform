import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, Plus } from 'lucide-react'
import { communityErrorText, openEventRoom } from '../../../api/community'
import { COMMUNITY_LIMITS, EVENT_PLAYERS, type CommunityAction, type CommunityActor, type CommunityEvent, type CommunityEventFormat, type CommunityEventInput, type CommunitySnapshot } from '../../../api/communityTypes'
import { useToast } from '../../../context/AppContext'
import { cn } from '../../../lib/cn'
import { limitOf } from '../../../platform/store'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Badge } from '../../ui/primitives'
import { field, panel } from './CommunityList'
import { canOpenRoom, countdown, FORMAT_DESC, FORMAT_LABEL, formatWhen, fullDate, isManagerRole, nameOf, rsvpOf, sessionSummary, toLocalInput } from './communityUi'

type Run = (action: CommunityAction, ok?: string) => Promise<boolean>

export function ScheduleTab({ snap, actor, run, busy, focusEvent }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean; focusEvent: string | null }) {
  const uid = actor?.id, manager = isManagerRole(snap.my_role)
  const [view, setView] = useState<'upcoming' | 'past'>(() =>
    focusEvent && snap.events.some(ev=>ev.id === focusEvent && ev.status !== 'scheduled') ? 'past' : 'upcoming')
  const [opening, setOpening] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(focusEvent ? [focusEvent, 's:' + focusEvent] : []))
  const [dialog, setDialog] = useState<{ event: CommunityEvent | null } | null>(null)
  const [confirmCancel, setConfirmCancel] = useState<CommunityEvent | null>(null)
  const { notify } = useToast(), navigate = useNavigate()
  const [now, tick] = useState(() => new Date())
  useEffect(() => {
    if (view !== 'upcoming') return
    const timer = window.setInterval(() => tick(new Date()), 15000)
    return () => window.clearInterval(timer)
  }, [view])
  const upcoming = snap.events.filter(e => e.status === 'scheduled')
    .sort((a,b) => Number(!!b.room_id) - Number(!!a.room_id) || Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const group = (ev: CommunityEvent) => ev.room_id ? 'Phòng đang mở' :
    fullDate(ev.starts_at) === fullDate(now.toISOString()) ? 'Hôm nay' : fullDate(ev.starts_at)
  const toggle = (id: string) => setExpanded(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  useEffect(() => { if (focusEvent) document.getElementById(`event-${focusEvent}`)?.scrollIntoView({ block: 'center' }) }, [focusEvent])

  const enter = async (ev: CommunityEvent) => {
    if (ev.room_id) { navigate(`/rooms/${ev.room_id}`); return }
    if (busy || opening) return
    setOpening(true)
    try { const id = await openEventRoom(actor, ev.id); navigate(`/rooms/${id}`) } catch (e) { notify('Chưa mở được phòng', communityErrorText(e)) }
    finally { setOpening(false) }
  }
  const share = async (ev: CommunityEvent) => {
    const url = `${window.location.origin}/communities/${snap.id}?event=${ev.id}`
    const text = `${ev.name} · ${formatWhen(ev.starts_at)} · ${snap.name}\n${url}`
    try { await navigator.clipboard.writeText(text); notify('Đã sao chép lời mời vào kèo.') } catch { notify('Không sao chép được', url) }
  }
  const rsvp = (ev: CommunityEvent, kind: 'going' | 'reserve' | 'none') =>
    run({ type: 'rsvp', event_id: ev.id, kind }, kind === 'going' ? 'Đã đăng ký kèo.' : kind === 'reserve' ? 'Đã đăng ký dự bị.' : 'Đã hủy đăng ký.')

  const segment = <div className="flex flex-wrap items-center justify-between gap-3">
    <div role="group" aria-label="Chế độ xem lịch kèo" className="inline-flex rounded-btn border border-line p-1">
      {(['upcoming', 'past'] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
        className={cn('h-8 rounded-btn px-3 text-sm font-semibold', view === v ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg')}>
        {v === 'upcoming' ? `Sắp tới (${upcoming.length})` : `Đã đấu (${snap.sessions.length})`}</button>)}
    </div>
    {manager && <Button size="sm" variant="outline" leftIcon={<Plus size={16} aria-hidden />} onClick={() => setDialog({ event: null })}>Tạo kèo</Button>}
  </div>

  const dialogs = <>
    {dialog && <EventDialog snap={snap} event={dialog.event} busy={busy} onClose={() => setDialog(null)}
      onSave={async input => { if (await run(dialog.event ? { type: 'update_event', event_id: dialog.event.id, event: input } : { type: 'create_event', event: input }, dialog.event ? 'Đã lưu kèo.' : 'Đã tạo kèo.')) setDialog(null) }} />}
    <Modal open={Boolean(confirmCancel)} onClose={() => setConfirmCancel(null)} title={'Hủy kèo ' + confirmCancel?.name + '?'}>
      <p className="text-fg-muted">Người đã đăng ký sẽ thấy kèo bị hủy. Không hoàn tác được.</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirmCancel(null)}>Giữ kèo</Button>
        <Button variant="outline" className="border-danger text-danger" disabled={busy} onClick={async () => { if (confirmCancel && await run({ type: 'cancel_event', event_id: confirmCancel.id }, 'Đã hủy kèo.')) setConfirmCancel(null) }}>Hủy kèo</Button></div>
    </Modal>
  </>

  if (view === 'past') return <div className="space-y-4">{segment}{dialogs}
    {snap.events.filter(e => e.status === 'cancelled').map(ev => <p key={ev.id} id={`event-${ev.id}`} className={panel}>Đã hủy · {ev.name} · {formatWhen(ev.starts_at)}</p>)}
    {!snap.sessions.length ? <div className={cn(panel, 'space-y-2 text-center')}><h2 className="text-lg font-semibold">Chưa có kèo đã đấu</h2><p className="text-fg-muted">Sau mỗi lần mở phòng và ghi nhận kết quả, lịch sử từng ván sẽ lưu tại đây.</p></div>
      : snap.sessions.map(s => {
        const sum = sessionSummary(snap, s), open = expanded.has(`s:${s.event_id}`)
        return <article key={s.event_id} id={`event-${s.event_id}`} className={panel}>
          <button type="button" aria-expanded={open} onClick={() => toggle(`s:${s.event_id}`)} className="flex w-full min-w-0 items-start justify-between gap-3 text-left">
            <span className="min-w-0 space-y-1"><span className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">{fullDate(s.played_at)}<Badge tone={s.format === 'single' ? 'neutral' : 'gold-outline'}>{FORMAT_LABEL[s.format]}</Badge></span>
              <span className="block font-semibold break-words">{s.name}</span>
              <span className="block text-sm text-fg-muted">{sum.playerCount} người · {sum.gameCount} ván{sum.top ? ` · Thắng nhiều nhất: ${sum.top.name} (${sum.top.wins}/${sum.top.games} ván)` : ''}</span></span>
            <span className="flex shrink-0 items-center gap-1 text-sm text-fg-muted">{open ? 'Thu gọn' : 'Xem các ván'}<ChevronDown size={16} aria-hidden className={cn(open && 'rotate-180')} /></span>
          </button>
          {open && <div className="mt-4 space-y-3">{s.games.map(g => <div key={g.game_no} className="space-y-2 rounded-btn border border-line p-3">
            <div className="flex items-center justify-between gap-2"><strong>Ván {g.game_no}</strong><Badge tone={g.winner === 'blue' ? 'neutral' : 'danger'} className={g.winner === 'blue' ? 'bg-team-blue-bg text-team-blue-fg' : undefined}>{g.winner === 'blue' ? 'Đội Xanh thắng' : 'Đội Đỏ thắng'}</Badge></div>
            <div className="grid gap-2 md:grid-cols-2">{(['blue', 'red'] as const).map(side => <div key={side} className={cn('min-w-0 rounded-btn p-3', side === 'blue' ? 'bg-team-blue-bg' : 'bg-team-red-bg')}>
              <p className={cn('text-sm font-semibold', side === 'blue' ? 'text-team-blue-fg' : 'text-team-red-fg')}>{side === 'blue' ? 'Đội Xanh' : 'Đội Đỏ'} · {g.winner === side ? 'Thắng' : 'Thua'}</p>
              <p className="text-sm break-words">{g[side].map(id => nameOf(snap, id)).join(' · ') || 'Khách'}</p></div>)}</div>
          </div>)}</div>}
        </article>
      })}
  </div>

  if (!upcoming.length) return <div className="space-y-4">{segment}{dialogs}
    <div className={cn(panel, 'space-y-3 text-center')}><h2 className="text-lg font-semibold">Chưa có lịch kèo nào sắp tới</h2>
      <p className="text-fg-muted">{manager ? 'Tạo kèo đầu tiên để thành viên đăng ký tham gia.' : 'Chủ hoặc quản trị viên chưa đăng lịch kèo mới. Xem mục Đã đấu hoặc Bảng tin trong lúc chờ nhé.'}</p>
      {manager && <Button leftIcon={<Plus size={16} aria-hidden />} onClick={() => setDialog({ event: null })}>Tạo kèo đầu tiên</Button>}</div></div>

  return <div className="space-y-4">{segment}{dialogs}
    {focusEvent && !upcoming.some(e => e.id === focusEvent) && <p role="status">Kèo này không còn nhận đăng ký. Xem mục Đã đấu để kiểm tra lịch sử.</p>}
    {upcoming.map((ev,i) => <div key={ev.id} className="space-y-2">
      {(!i || group(ev) !== group(upcoming[i-1])) && <h3 className="font-semibold text-gold">{group(ev)}</h3>}
      <EventCard now={now} hero={!i} snap={snap} ev={ev} uid={uid} expanded={expanded.has(ev.id)} onToggle={() => toggle(ev.id)} busy={busy||opening}
        onRsvp={k => void rsvp(ev, k)} onEnter={() => void enter(ev)} onShare={() => void share(ev)} onEdit={() => setDialog({ event: ev })} onCancel={() => setConfirmCancel(ev)} />
    </div>)}
  </div>
}

function EventCard({ now, snap, ev, uid, hero, expanded, onToggle, busy, onRsvp, onEnter, onShare, onEdit, onCancel }: {
  now: Date; snap: CommunitySnapshot; ev: CommunityEvent; uid?: string; hero?: boolean; expanded: boolean; onToggle: () => void; busy: boolean
  onRsvp: (k: 'going' | 'reserve' | 'none') => void; onEnter: () => void; onShare: () => void; onEdit: () => void; onCancel: () => void
}) {
  const st = rsvpOf(ev, uid), open = canOpenRoom(snap, ev, uid, now), live = Boolean(ev.room_id)
  const manage = isManagerRole(snap.my_role) || ev.host_id === uid
  const entrants = [ev.host_id, ...ev.going.filter(id => id !== ev.host_id)]
  const shortfall = Math.max(0, EVENT_PLAYERS - entrants.length)
  const [changing, setChanging] = useState(false)
  // At most one solid gold button: only the first card gets a primary action.
  const primary = hero ? 'primary' : 'outline'
  const rsvpControls = st.kind === 'going'
    ? <><Badge tone="success">Đã đăng ký · số {st.slot}</Badge><Button size="sm" variant="ghost" onClick={() => setChanging(v => !v)} aria-expanded={changing}>Thay đổi</Button></>
    : st.kind === 'reserve'
      ? <><Badge tone="waiting">Đang dự bị</Badge><Button size="sm" variant="outline" disabled={busy} onClick={() => onRsvp('going')}>Đăng ký chính thức</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => onRsvp('none')}>Hủy dự bị</Button></>
      : <><Button size="sm" variant={live || open === 'yes' ? 'outline' : primary} disabled={busy} onClick={() => onRsvp('going')}>Đăng ký</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => onRsvp('reserve')}>Dự bị</Button></>
  return <article id={`event-${ev.id}`} tabIndex={-1} className={cn(panel, 'space-y-3', hero && live && 'border-success/50', hero && !live && 'border-gold/40')}>
    <div className="flex flex-wrap items-center gap-2">
      {live ? <Badge tone="live" icon={<span aria-hidden className="size-2 rounded-full bg-success" />}>Phòng đã mở</Badge> : hero ? <Badge tone="gold-outline">{countdown(ev.starts_at)}</Badge> : <span className="text-sm text-fg-muted">{formatWhen(ev.starts_at)}</span>}
      <Badge>{FORMAT_LABEL[ev.format]}</Badge>{ev.recurring && <Badge>Lặp hằng tuần</Badge>}
      {!live && shortfall > 0 && <Badge tone="waiting">Cần thêm {shortfall} người</Badge>}
    </div>
    <div className="min-w-0"><h2 className={cn('font-semibold break-words', hero ? 'text-lg' : 'text-base')}>{ev.name}</h2>
      <p className="text-sm text-fg-muted">{formatWhen(ev.starts_at)} · Chủ phòng: {nameOf(snap, ev.host_id)}</p></div>
    {(hero || expanded) && ev.note && <p className="text-sm whitespace-pre-line text-fg-muted">{ev.note}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      <span className="text-sm font-semibold">{ev.going.length} người đăng ký{ev.reserve.length ? ` · ${ev.reserve.length} dự bị` : ''}</span>
      <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={onToggle} rightIcon={<ChevronDown size={16} aria-hidden className={cn(expanded && 'rotate-180')} />}>{expanded ? 'Ẩn danh sách' : 'Xem danh sách'}</Button>
    </div>
    {hero && !live && <div className="event-order">
      <strong>Thứ tự vào phòng</strong>
      <span>Chủ phòng vào trước, tiếp theo là người đăng ký chính rồi đến dự bị. Tối đa 50 người.</span>
      <ol>{entrants.slice(0, EVENT_PLAYERS).map((id,i) =>
        <li key={id}><b>{String(i+1).padStart(2,'0')}</b>{nameOf(snap,id)}{id===uid && <small>Bạn</small>}</li>)}</ol>
    </div>}
    {snap.my_role && <div className="flex flex-wrap items-center gap-2">
      {live ? <Button variant={primary} onClick={onEnter}>{open === 'yes' || st.kind !== 'none' ? 'Vào phòng' : 'Xem phòng'}</Button>
        : open === 'yes' && <Button variant={primary} disabled={busy} onClick={onEnter}>{manage ? 'Mở phòng' : 'Vào phòng'}</Button>}
      {!live && rsvpControls}
      <Button size="sm" variant="outline" onClick={onShare}>Chia sẻ kèo</Button>
      {open === 'later' && <span className="text-sm text-fg-muted">Phòng mở từ {limitOf('early')} phút trước giờ hẹn.</span>}
    </div>}
    {changing && !live && st.kind === 'going' && <div className="flex flex-wrap gap-2 rounded-btn bg-surface-2 p-3">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setChanging(false); onRsvp('reserve') }}>Chuyển sang dự bị</Button>
      <Button size="sm" variant="outline" className="text-danger" disabled={busy} onClick={() => { setChanging(false); onRsvp('none') }}>Hủy đăng ký</Button></div>}
    {expanded && <div className="grid gap-3 md:grid-cols-2">
      <div className="min-w-0"><p className="mb-2 text-sm font-semibold">Đăng ký ({ev.going.length})</p>{ev.going.length ? <ol className="space-y-1 text-sm">{ev.going.map((id, i) => <li key={id} className={cn('flex gap-2', id === uid && 'text-gold')}>
        <span className="w-6 shrink-0 text-fg-subtle">{i + 1}.</span><span className="min-w-0 break-words">{nameOf(snap, id)}{entrants.indexOf(id) >= EVENT_PLAYERS ? ' · chờ lượt' : ''}</span></li>)}</ol> : <p className="text-sm text-fg-muted">Chưa có ai đăng ký.</p>}</div>
      <div className="min-w-0"><p className="mb-2 text-sm font-semibold">Dự bị ({ev.reserve.length})</p>{ev.reserve.length ? <ul className="space-y-1 text-sm">{ev.reserve.map(id => <li key={id} className={cn('break-words', id === uid && 'text-gold')}>{nameOf(snap, id)}</li>)}</ul> : <p className="text-sm text-fg-muted">Chưa có dự bị.</p>}</div>
    </div>}
    {manage && !live && isManagerRole(snap.my_role) && <div className="flex gap-2 border-t border-line pt-3"><Button size="sm" variant="ghost" onClick={onEdit}>Sửa kèo</Button><Button size="sm" variant="ghost" className="text-danger" onClick={onCancel}>Hủy kèo</Button></div>}
  </article>
}

function EventDialog({ snap, event, busy, onClose, onSave }: { snap: CommunitySnapshot; event: CommunityEvent | null; busy: boolean; onClose: () => void; onSave: (e: CommunityEventInput) => void }) {
  const defaultStart = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(20, 30, 0, 0); return d.toISOString() }
  const [form, setForm] = useState(() => ({ name: event?.name ?? '', when: toLocalInput(event?.starts_at ?? defaultStart()), format: event?.format ?? 'single' as CommunityEventFormat,
    host_id: event?.host_id ?? snap.members.find(m => m.role === 'owner')?.user_id ?? '', note: event?.note ?? '', recurring: event?.recurring ?? false }))
  const [error, setError] = useState('')
  const [version, review] = useState(snap.version)
  const stale = !!event && snap.version !== version
  const current = snap.events.find(e=>e.id === event?.id)
  const save = () => {
    if (stale) return
    const t = Date.parse(form.when)
    if (form.name.trim().length < 3) return setError('Tên kèo cần từ 3 đến 80 ký tự.')
    if (Number.isNaN(t) || t < Date.now()) return setError('Chọn thời gian trong tương lai.')
    setError(''); onSave({ name: form.name.trim(), starts_at: new Date(t).toISOString(), format: form.format, host_id: form.host_id, note: form.note.trim(), recurring: form.recurring })
  }
  return <Modal open onClose={onClose} title={event ? 'Sửa kèo' : 'Tạo kèo'} placement="sheet">
    <form className="space-y-4" noValidate onSubmit={e => { e.preventDefault(); save() }}>
      {error && <p role="alert" className="rounded-btn bg-danger-bg p-3 text-sm text-danger">{error}</p>}
      <label className="block space-y-2"><span className="font-semibold">Tên kèo</span><input className={field} maxLength={COMMUNITY_LIMITS.eventName} placeholder="Ví dụ: Kèo custom tối thứ Sáu" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block space-y-2"><span className="font-semibold">Thời gian</span><input type="datetime-local" className={field} value={form.when} onChange={e => setForm({ ...form, when: e.target.value })} /></label>
      <fieldset><legend className="mb-2 font-semibold">Thể thức</legend><div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {(Object.keys(FORMAT_LABEL) as CommunityEventFormat[]).map(f => <label key={f} className={cn('cursor-pointer rounded-btn border p-3', form.format === f ? 'border-gold/70 bg-gold-tint' : 'border-line')}>
          <input type="radio" name="format" className="sr-only" checked={form.format === f} onChange={() => setForm({ ...form, format: f })} />
          <span className="block font-semibold">{FORMAT_LABEL[f]}</span><span className="block text-xs text-fg-muted">{FORMAT_DESC[f]}</span></label>)}</div></fieldset>
      <label className="block space-y-2"><span className="font-semibold">Chủ phòng</span>
        <select className={field} value={form.host_id} onChange={e => setForm({ ...form, host_id: e.target.value })}>{snap.members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select>
        <span className="block text-sm text-fg-muted">Thành viên bất kỳ; người này điều hành phòng của kèo.</span></label>
      <label className="block space-y-2"><span className="font-semibold">Ghi chú</span><textarea className={field} rows={2} maxLength={COMMUNITY_LIMITS.eventNote} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
      <label className="flex gap-2"><input type="checkbox" checked={form.recurring} onChange={e => setForm({ ...form, recurring: e.target.checked })} /><span>Lặp lại mỗi tuần</span></label>
      {stale && <section role="alert">Lịch vừa thay đổi.
        {current?.status === 'scheduled' && !current.room_id ? <>
          <p>{current.name} · {formatWhen(current.starts_at)} · {FORMAT_LABEL[current.format]} · {nameOf(snap,current.host_id)} · {current.note}</p>
          <Button type="button" variant="outline" onClick={()=>review(snap.version)}>Đã kiểm tra, giữ bản sửa</Button>
        </> : ' Kèo đã đóng hoặc đã mở phòng.'}
      </section>}
      {form.recurring && <p className="text-sm text-fg-muted">Khi mở phòng, hệ thống tạo kèo tuần sau, không sao chép danh sách đăng ký. Sửa hoặc hủy chỉ áp dụng cho kèo này.</p>}
      <div className="sticky bottom-0 flex justify-end gap-2 bg-surface py-2"><Button variant="ghost" onClick={onClose}>Hủy</Button><Button type="submit" disabled={busy || stale}>{event ? 'Lưu kèo' : 'Tạo kèo'}</Button></div>
    </form>
  </Modal>
}
