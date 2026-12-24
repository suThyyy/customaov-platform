import { useCallback, useRef, useState } from 'react'
import { platformAdmin, type Target } from '../../api/platformAdmin'
import type { Announcement, AnnouncementAudience, AnnouncementDisplay, AnnouncementInput } from '../../api/platformPublic'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/primitives'
import { useToast } from '../../context/AppContext'
import { cn } from '../../lib/cn'
import { refreshInbox } from '../../platform/inbox'
import { useDebounced, useLoad, when } from './shared'
import { ActionDialog, Empty, Field, Head, input, list, Loadable, row, Switch } from './ui'

const LEVEL = { 1: 'Tin tức', 2: 'Lưu ý', 3: 'Khẩn cấp' }, STATE = { live: 'Đang hiện', scheduled: 'Đã hẹn giờ', ended: 'Đã kết thúc' }
const AUDIENCE: Record<AnnouncementAudience, string> = { all: 'Mọi người', signed_in: 'Người đã đăng nhập', admins: 'Chỉ Admin', community: 'Một cộng đồng' }
const to = (a: Pick<Announcement, 'audience' | 'community_name'>) => (a.audience === 'community' ? `Cộng đồng ${a.community_name ?? 'đã xóa'}` : AUDIENCE[a.audience])

interface Form extends Omit<AnnouncementInput, 'starts_at' | 'ends_at' | 'link'> { id: string; version: number; from: string; end: string; link: string; community_name: string | null; startsNow: boolean; keepStart: string | null }
/** datetime-local works in the browser's own time zone; the server stores an instant. */
const local = (iso: string | number) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) }
const DAY = 86_400_000
const blank = (): Form => ({ id: crypto.randomUUID(), version: 0, title: '', body: '', level: 1, display: 'bar', audience: 'all', community_id: null, community_name: null, from: local(Date.now()), end: local(Date.now() + 3 * DAY), link: '', dismissible: true, startsNow: true, keepStart: null })
const edit = (a: Announcement): Form => ({ ...a, link: a.link ?? '', from: local(a.starts_at), end: a.ends_at ? local(a.ends_at) : '', startsNow: false, keepStart: a.starts_at })

export function Announcements() {
  const all = useLoad(useCallback(() => platformAdmin.announcements(), [])), [form, setForm] = useState<Form | null>(null), [stopping, setStopping] = useState<Announcement | null>(null), { notify } = useToast()
  const settle = () => { void all.reload(); void refreshInbox() }
  if (form) return <Composer first={form} onClose={() => setForm(null)} onSettled={settle} />
  return <>
    <Head title="Thông báo" description="Gửi tin cho người chơi trên toàn web. Tin cũng được lưu trong chuông của họ."><Button size="lg" onClick={() => setForm(blank())}>Soạn thông báo</Button></Head>
    <Loadable from={all}>{items => items.length ? <ul className={list}>{items.map(a => <li key={a.id} className={row}>
      <div className="min-w-0 flex-1 basis-72 space-y-1"><p className="flex flex-wrap items-center gap-2"><Badge tone={a.state === 'live' ? 'success' : a.state === 'scheduled' ? 'waiting' : 'neutral'}>{STATE[a.state]}</Badge><span className="text-fg-muted">{LEVEL[a.level]} · {to(a)}</span></p>
        <p className="font-semibold break-words">{a.title}</p><p className="break-words text-fg-muted">{a.body}</p><p className="text-xs text-fg-muted">{when(a.starts_at)} đến {a.ends_at ? when(a.ends_at) : 'khi dừng'}</p></div>
      <div className="flex flex-wrap gap-2">{a.state === 'ended' ? <Button size="lg" variant="outline" aria-label={`Soạn lại ${a.title}`} onClick={() => { const b = blank(); setForm({ ...b, title: a.title, body: a.body, level: a.level, display: a.display, audience: a.audience, community_id: a.community_id, community_name: a.community_name, link: a.link ?? '', dismissible: a.dismissible }) }}>Soạn lại</Button>
        : <><Button size="lg" variant="outline" aria-label={`Sửa ${a.title}`} onClick={() => setForm(edit(a))}>Sửa</Button><Button size="lg" variant="outline" className="text-danger" aria-label={`${a.state === 'live' ? 'Dừng hiện' : 'Hủy hẹn giờ'} ${a.title}`} onClick={() => setStopping(a)}>{a.state === 'live' ? 'Dừng hiện' : 'Hủy hẹn giờ'}</Button></>}</div></li>)}</ul>
      : <div className={list}><Empty>Chưa có thông báo nào.</Empty></div>}</Loadable>
    <p className="text-xs text-fg-muted">Mỗi lúc chỉ hiện một thanh. Nếu trùng giờ, tin có mức cao hơn được ưu tiên.</p>
    {stopping && <ActionDialog title={stopping.state === 'live' ? 'Dừng hiện thông báo?' : 'Hủy hẹn giờ thông báo?'} confirm={stopping.state === 'live' ? 'Dừng hiện' : 'Hủy hẹn giờ'} danger onClose={() => setStopping(null)}
      onRun={async () => { try { await platformAdmin.stopAnnouncement(stopping.id); notify('Đã dừng thông báo.') } finally { settle() } }}><p className="break-words">{stopping.title}</p></ActionDialog>}
  </>
}

function Composer({ first, onClose, onSettled }: { first: Form; onClose: () => void; onSettled: () => void }) {
  const [form, setForm] = useState(first), [error, setError] = useState(''), [ready, setReady] = useState<AnnouncementInput | null>(null), { notify } = useToast(), sent = useRef(false)
  const set = (change: Partial<Form>) => { setForm(f => ({ ...f, ...change })); setError('') }
  const starts = form.startsNow ? new Date() : form.keepStart && form.from === local(form.keepStart) ? new Date(form.keepStart) : new Date(form.from)
  const scheduled = !form.startsNow && starts.getTime() > Date.now(), action = form.version ? 'Lưu thay đổi' : scheduled ? 'Hẹn giờ đăng' : 'Đăng ngay'
  const check = () => {
    const link = form.link.trim(), end = form.end ? new Date(form.end) : null
    const problem = !form.title.trim() ? 'Nhập tiêu đề.' : !form.body.trim() ? 'Nhập nội dung.' : Number.isNaN(starts.getTime()) ? 'Chọn giờ bắt đầu.'
      : end && end.getTime() <= Math.max(starts.getTime(), Date.now()) ? 'Giờ kết thúc phải sau giờ bắt đầu và sau lúc này.' : link && !/^(\/([^/\\\s]\S*)?|https:\/\/[^\s/]+\.\S+)$/.test(link) ? 'Link phải bắt đầu bằng / hoặc https://'
      : form.audience === 'community' && !form.community_id ? 'Chọn cộng đồng nhận thông báo.' : ''
    if (problem) return setError(problem)
    setReady({ title: form.title.trim(), body: form.body.trim(), level: form.level, display: form.display, audience: form.audience, community_id: form.audience === 'community' ? form.community_id : null, starts_at: starts.toISOString(), ends_at: end?.toISOString() ?? null, link: link || null, dismissible: form.dismissible })
  }
  return <>
    <Head title={form.version ? 'Sửa thông báo' : 'Soạn thông báo'} description="Xem trước đúng như người chơi sẽ thấy." />
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form className="min-w-0 space-y-4" noValidate onSubmit={e => { e.preventDefault(); check() }}>
        <Field label="Tiêu đề"><input className={input} maxLength={80} value={form.title} onChange={e => set({ title: e.target.value })} /></Field>
        <Field label="Nội dung"><textarea className={input} rows={3} maxLength={300} value={form.body} onChange={e => set({ body: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mức"><select className={input} value={form.level} onChange={e => { const level = Number(e.target.value) as 1 | 2 | 3; set({ level, display: level !== 3 && form.display === 'modal' ? 'bar' : form.display }) }}>{([1, 2, 3] as const).map(l => <option key={l} value={l}>{LEVEL[l]}</option>)}</select></Field>
          <Field label="Người nhận"><select className={input} value={form.audience} onChange={e => set({ audience: e.target.value as AnnouncementAudience })}>{Object.entries(AUDIENCE).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field></div>
        {form.audience === 'community' && <CommunityPicker id={form.community_id} name={form.community_name} onPick={(community_id, community_name) => set({ community_id, community_name })} />}
        <Field label="Cách hiện" hint="Hộp thoại chỉ dùng được với mức Khẩn cấp."><select className={input} value={form.display} onChange={e => set({ display: e.target.value as AnnouncementDisplay })}>
          <option value="bar">Thanh trên cùng</option><option value="bell">Chỉ trong chuông</option>{form.level === 3 && <option value="modal">Hộp thoại phải bấm Đã hiểu</option>}</select></Field>
        {!form.keepStart && <Switch label="Đăng ngay" checked={form.startsNow} onChange={startsNow => set({ startsNow, from: local(Date.now() + 3_600_000) })} />}
        <div className="grid gap-3 sm:grid-cols-2">{!form.startsNow && <Field label="Bắt đầu"><input type="datetime-local" className={input} value={form.from} onChange={e => set({ from: e.target.value })} /></Field>}
          <Field label="Kết thúc" hint="Để trống thì hiện cho tới khi bạn dừng."><input type="datetime-local" className={input} value={form.end} onChange={e => set({ end: e.target.value })} /></Field></div>
        <Field label="Link (không bắt buộc)"><input className={input} maxLength={300} value={form.link} onChange={e => set({ link: e.target.value })} placeholder="/tournaments hoặc https://..." /></Field>
        {form.display === 'bar' && <Switch label="Cho người chơi tắt thông báo" checked={form.dismissible} onChange={dismissible => set({ dismissible })} />}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" size="lg">{action}</Button><Button size="lg" variant="ghost" onClick={onClose}>Bỏ bản soạn</Button></div>
      </form>
      <section aria-label="Xem trước" className="min-w-0 space-y-3 lg:sticky lg:top-4"><h2 className="text-base font-semibold">Xem trước</h2><Preview form={form} /></section>
    </div>
    {ready && <ActionDialog title={`${action}?`} confirm={action} onClose={() => { setReady(null); if (sent.current) onClose() }}
      onRun={async () => { try { await platformAdmin.saveAnnouncement(form.id, form.version, ready); sent.current = true; notify(form.version ? 'Đã lưu thông báo.' : scheduled ? 'Đã hẹn giờ đăng.' : 'Đã đăng thông báo.') } finally { onSettled() } }}>
      <p className="break-words">Gửi tới: {to(form)}. {scheduled ? `Bắt đầu hiện lúc ${when(ready.starts_at)}.` : 'Người chơi thấy trong khoảng 1 phút.'}</p></ActionDialog>}
  </>
}

function CommunityPicker({ id, name, onPick }: { id: string | null; name: string | null; onPick: (id: string, name: string) => void }) {
  const [query, setQuery] = useState(''), search = useDebounced(query.trim()), found = useLoad(useCallback(() => platformAdmin.targets('community', search, 20, 0), [search]))
  return <div className="space-y-2"><Field label="Tìm cộng đồng nhận" hint={id ? `Đang chọn: ${name ?? 'cộng đồng đã xóa'}` : 'Chọn một cộng đồng bên dưới.'}><input type="search" className={input} maxLength={80} value={query} onChange={e => setQuery(e.target.value)} autoComplete="off" /></Field>
    <Loadable from={found}>{page => <fieldset className="max-h-52 overflow-y-auto rounded-btn bg-surface-2 p-2"><legend className="sr-only">Cộng đồng</legend>{page.items.length ? page.items.map((t: Target) => <label key={t.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-btn px-2 hover:bg-surface-3"><input type="radio" name="community" checked={id === t.id} onChange={() => onPick(t.id, t.name)} /><span className="min-w-0 break-words">{t.name}</span></label>) : <Empty>Không có cộng đồng nào khớp.</Empty>}</fieldset>}</Loadable></div>
}

function Preview({ form }: { form: Form }) {
  const title = form.title.trim() || 'Tiêu đề thông báo', body = form.body.trim() || 'Nội dung thông báo', link = form.link.trim() && <u className="font-semibold">Xem thêm</u>
  return <div className="overflow-hidden rounded-card border border-line-strong bg-bg">
    {form.display === 'bar' && <p className={cn('px-4 py-3 break-words', { 1: 'bg-team-blue-bg text-fg', 2: 'bg-gold text-gold-ink', 3: 'bg-danger text-bg' }[form.level])}><strong>{title}</strong> · {body} {link}{form.dismissible && <span aria-hidden className="float-right ml-2">✕</span>}</p>}
    <p className="flex justify-between gap-2 border-b border-line bg-sidebar px-4 py-3 font-semibold"><span>CustomAOV</span><span className={form.display === 'bell' ? 'text-gold' : 'text-fg-muted'}>Chuông (1)</span></p>
    <div className="grid min-h-44 place-items-center p-4">{form.display === 'bar' ? <span className="text-fg-muted">Trang của người chơi</span>
      : <div className="max-w-full space-y-2 rounded-card border border-line-strong bg-surface p-4"><strong className="block break-words">{title}</strong><p className="break-words text-fg-muted">{body} {link}</p>{form.display === 'modal' && <span className="inline-block rounded-btn bg-gold px-3 py-2 font-semibold text-gold-ink">Đã hiểu</span>}</div>}</div></div>
}
