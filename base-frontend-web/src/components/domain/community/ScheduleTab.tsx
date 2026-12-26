import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { COMMUNITY_LIMITS, type CommunityActor, type CommunityEvent, type CommunityEventFormat, type CommunityEventInput, type CommunitySnapshot } from '../../../api/communityTypes'
import { cn } from '../../../lib/cn'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { field, panel } from './CommunityList'
import { FORMAT_DESC, FORMAT_LABEL, formatWhen, fullDate, isManagerRole, nameOf, toLocalInput } from './communityUi'
import { EventCard, SessionCard } from './EventCard'
import { useNightActions, useNow, type Run } from './useNight'

export function ScheduleTab({ snap, actor, run, busy, focusEvent }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean; focusEvent: string | null }) {
  const uid = actor?.id, manager = isManagerRole(snap.my_role)
  const [view, setView] = useState<'upcoming' | 'past'>(() =>
    focusEvent && !snap.events.some(ev => ev.id === focusEvent && ev.status === 'scheduled')
      && (snap.events.some(ev => ev.id === focusEvent) || snap.sessions.some(s => s.event_id === focusEvent)) ? 'past' : 'upcoming')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(focusEvent ? [focusEvent, 's:' + focusEvent] : []))
  const [dialog, setDialog] = useState<{ event: CommunityEvent | null } | null>(null)
  const [confirmCancel, setConfirmCancel] = useState<CommunityEvent | null>(null)
  const now = useNow(view === 'upcoming'), actions = useNightActions(snap, actor, run, busy)
  const upcoming = snap.events.filter(e => e.status === 'scheduled')
    .sort((a,b) => Number(!!b.room_id) - Number(!!a.room_id) || Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const group = (ev: CommunityEvent) => ev.room_id ? 'Phòng đang mở' :
    fullDate(ev.starts_at) === fullDate(now.toISOString()) ? 'Hôm nay' : fullDate(ev.starts_at)
  const toggle = (id: string) => setExpanded(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  useEffect(() => { if (focusEvent) document.getElementById(`event-${focusEvent}`)?.scrollIntoView({ block: 'center' }) }, [focusEvent])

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
      : snap.sessions.map(s => <SessionCard key={s.event_id} snap={snap} session={s} expanded={expanded.has(`s:${s.event_id}`)} onToggle={() => toggle(`s:${s.event_id}`)} onShare={() => void actions.shareResult(s)} />)}
  </div>

  if (!upcoming.length) return <div className="space-y-4">{segment}{dialogs}
    <div className={cn(panel, 'space-y-3 text-center')}><h2 className="text-lg font-semibold">Chưa có lịch kèo nào sắp tới</h2>
      <p className="text-fg-muted">{manager ? 'Tạo kèo đầu tiên để thành viên đăng ký tham gia.' : 'Chủ hoặc quản trị viên chưa đăng lịch kèo mới. Xem mục Đã đấu hoặc Bảng tin trong lúc chờ nhé.'}</p>
      {manager && <Button leftIcon={<Plus size={16} aria-hidden />} onClick={() => setDialog({ event: null })}>Tạo kèo đầu tiên</Button>}</div></div>

  return <div className="space-y-4">{segment}{dialogs}
    {focusEvent && !upcoming.some(e => e.id === focusEvent) && <p role="status">Kèo này không còn nhận đăng ký. Xem mục Đã đấu để kiểm tra lịch sử.</p>}
    {upcoming.map((ev,i) => <div key={ev.id} className="space-y-2">
      {(!i || group(ev) !== group(upcoming[i-1])) && <h2 className="font-semibold text-gold">{group(ev)}</h2>}
      <EventCard now={now} hero={!i} snap={snap} ev={ev} uid={uid} expanded={expanded.has(ev.id)} onToggle={() => toggle(ev.id)} busy={busy || actions.opening}
        onRsvp={k => void actions.rsvp(ev, k)} onEnter={() => void actions.enter(ev)} onShare={() => void actions.share(ev)} onEdit={() => setDialog({ event: ev })} onCancel={() => setConfirmCancel(ev)} />
    </div>)}
  </div>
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
