import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Settings } from 'lucide-react'
import { COMMUNITY_LIMITS, type CommunityAction, type CommunityActor, type CommunitySettings, type CommunitySnapshot } from '../../../api/communityTypes'
import { cn } from '../../../lib/cn'
import { loginHref } from '../../layout/nav'
import { Button, ButtonLink } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Badge } from '../../ui/primitives'
import { Tabs } from '../../ui/Tabs'
import { CommunityNotice, field, JoinModeField, Monogram, panel } from './CommunityList'
import { readCommunityLock } from '../../../api/platformPublic'
import { FeedTab, ReportDialog } from './FeedTab'
import { useSendReport } from './useSendReport'
import { MembersTab, RankingTab } from './MembersTab'
import { EventCard, SessionCard } from './EventCard'
import { MatchCard } from './MatchCard'
import { comingEvents, lastSession, nightFocus } from './matchNight'
import { ScheduleTab } from './ScheduleTab'
import { useNightActions, useNow } from './useNight'
import { FORMAT_LABEL, formatWhen, isManagerRole, JOIN_MODE_LABEL, nameOf, pendingTasks, ROLE_LABEL } from './communityUi'
import { useCommunitySnapshot } from './useCommunity'

import {Teams} from '../../../competition/Teams'
import { PageHeader } from '../../layout/PageHeader'
type Tab = 'overview' | 'schedule' | 'ranking' | 'members' | 'feed' | 'teams'
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' }, { id: 'schedule', label: 'Lịch kèo' },
  { id: 'teams', label: 'Đội tuyển' }, { id: 'members', label: 'Thành viên' },
  { id: 'ranking', label: 'Xếp hạng' }, { id: 'feed', label: 'Bảng tin' },
]
type Run = (action: CommunityAction, ok?: string) => Promise<boolean>

function Crumbs({ name, sub }: { name: string; sub?: string }) {
  const { state } = useLocation()
  const search = state?.communitySearch
  return <nav aria-label="Đường dẫn" className="flex min-w-0 flex-wrap gap-1 text-sm text-fg-muted"><Link to={typeof search === "string" && search.startsWith("?") ? "/communities"+search : "/communities"} className="hover:text-fg">Cộng đồng</Link><span aria-hidden>/</span>
    {sub ? <><Link to="?" className="break-words hover:text-fg">{name}</Link><span aria-hidden>/</span><span className="text-fg">{sub}</span></> : <span className="break-words text-fg">{name}</span>}</nav>
}

export function CommunityDetail({ actor, id }: { actor: CommunityActor | null; id: string }) {
  const { state } = useLocation()
  const { snap, error, reload, run: command, busy: sending } = useCommunitySnapshot(actor, id)
  const [params, setParams] = useSearchParams()
  const [leaving, setLeaving] = useState(false), [inbox, setInbox] = useState(false)
  const navigate = useNavigate()
  const lock = useCommunityLock(id, snap?.version)
  const busy = sending || !!lock || !!error
  const run: Run = (action, ok) => busy ? Promise.resolve(false) : command(action, ok)
  const failure = error && <div role="alert" className={cn(panel, 'mt-6 space-y-3')}><p>{error}</p><div className="flex gap-2"><Button variant="outline" onClick={() => void reload()}>Thử lại</Button><ButtonLink to="/communities" variant="ghost">Về danh sách</ButtonLink></div></div>
  if (!snap && failure) return failure
  if (!snap) return <p role="status" className="mt-6 text-fg-muted">Đang tải cộng đồng…</p>
  if (!snap.my_role) return <>{failure}<Visitor snap={snap} actor={actor} run={run} busy={busy} lock={lock} /></>
  const manager = isManagerRole(snap.my_role), tasks = manager ? pendingTasks(snap) : 0
  const tabParam = params.get('tab') ?? (params.has('event') ? 'schedule' : null)
  if (tabParam === 'settings' && manager && !lock) return <>
    <PageHeader variant="desk" art="community" title="Thiết lập cộng đồng" description="Cập nhật giới thiệu, nội quy và quyền tham gia." />
    <CommunityNotice actor={actor} />
    {failure}
    <SettingsPanel snap={snap} run={run} busy={busy} onDeleted={() => navigate('/communities')} />
  </>
  const tab: Tab = TABS.some(t => t.id === tabParam) ? tabParam as Tab : 'overview'
  const setTab = (t: Tab) => setParams(t === 'overview' ? {} : { tab: t }, {state})
  return <div className="min-w-0 space-y-3 md:space-y-4">
    <PageHeader variant={tabParam ? 'desk' : 'cover'} art="community" title={snap.name} leading={<Monogram name={snap.name} large />}
      description={<>{snap.member_count} thành viên{snap.events_this_month > 0 && ` · ${snap.events_this_month} kèo tháng này`}</>}
      actions={<>
        {snap.my_role && <Badge tone={snap.my_role === 'owner' ? 'gold-outline' : 'success'}>{ROLE_LABEL[snap.my_role]}</Badge>}
        {tasks > 0 && <Button size="sm" variant="gold-outline" onClick={() => setInbox(true)}>Cần xử lý ({tasks})</Button>}
        {manager && !lock && <ButtonLink size="sm" variant="outline" state={state} to="?tab=settings" leftIcon={<Settings size={16} aria-hidden />}>Thiết lập</ButtonLink>}
      </>}
    />
    <CommunityNotice actor={actor} />
    {failure}
    <LockNotice reason={lock} />
    <Crumbs name={snap.name} />
    {snap.open_room_id && tab !== 'schedule' && !(tab === 'overview' && snap.events.some(e => e.room_id === snap.open_room_id && e.status === 'scheduled')) && <Link to={`/rooms/${snap.open_room_id}`} className="flex items-center justify-between gap-2 rounded-card border border-success/40 bg-success-bg p-4 text-success">
      <span className="flex items-center gap-2"><span aria-hidden className="size-2 rounded-full bg-success" />Phòng kèo đang mở</span><span className="flex items-center gap-1 font-semibold">Vào phòng<ArrowRight size={16} aria-hidden /></span></Link>}
    {params.get('welcome') && snap.my_role === 'owner' && <Welcome onTab={setTab} onDismiss={() => setParams({}, { replace: true })} />}
    <Tabs items={TABS} value={tab} onChange={setTab} label="Mục trong cộng đồng" idPrefix="community" itemClassName="max-md:flex-1 max-md:px-1 max-md:text-xs" />
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div id="community-panel" role="tabpanel" aria-labelledby={`community-tab-${tab}`} className={cn('min-w-0', tab === 'overview' && 'contents')}>
        {tab === 'overview' && <Overview snap={snap} actor={actor} run={run} busy={busy} onTab={setTab} onEvent={id => setParams({ tab: 'schedule', event: id }, { state })} />}
        {tab === 'schedule' && <ScheduleTab key={params.get('event')} snap={snap} actor={actor} run={run} busy={busy} focusEvent={params.get('event')} />}
        {tab === 'ranking' && <RankingTab snap={snap} uid={actor?.id} />}
        {tab === 'teams' && <Teams locked={!!lock || !!error} snap={snap} key={actor?.id}/>}
        {tab === 'members' && <MembersTab snap={snap} actor={actor} run={run} busy={busy} onLeave={() => setLeaving(true)} />}
        {tab === 'feed' && <FeedTab snap={snap} actor={actor} run={run} busy={busy} />}
      </div>
      <aside aria-label="Giới thiệu và nội quy" className="min-w-0 space-y-4"><About snap={snap} /><ReportCommunity snap={snap} actor={actor} /></aside>
    </div>
    <Modal open={leaving} onClose={() => setLeaving(false)} title="Rời cộng đồng?">
      <p className="text-fg-muted">Bạn sẽ không thấy lịch kèo, bảng tin và xếp hạng của {snap.name}. Đăng ký kèo của bạn cũng bị hủy.</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setLeaving(false)}>Ở lại</Button>
        <Button variant="outline" className="text-danger" disabled={busy} onClick={async () => { if (await run({ type: 'leave' }, `Đã rời ${snap.name}.`)) navigate('/communities') }}>Rời cộng đồng</Button></div>
    </Modal>
    {inbox && manager && <Inbox snap={snap} run={run} busy={busy} onClose={() => setInbox(false)} />}
  </div>
}

function Overview({ snap, actor, run, busy, onTab, onEvent }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean; onTab: (t: Tab) => void; onEvent: (id: string) => void }) {
  const now = useNow(), actions = useNightActions(snap, actor, run, busy), [open, setOpen] = useState('')
  const focus = nightFocus(snap, now), last = lastSession(snap), manager = isManagerRole(snap.my_role)
  const lead = focus && focus.kind !== 'recap' ? focus.event.id : null
  const coming = comingEvents(snap, now).filter(e => e.id !== lead).slice(0, 2)
  const recent = focus?.kind === 'recap' ? undefined : last
  const toggle = (id: string) => setOpen(v => v === id ? '' : id)
  return <>
    <div className="min-w-0 lg:col-span-2">
      {focus ? <MatchCard key={focus.kind === 'recap' ? focus.session.event_id : focus.event.id} focus={focus} snap={snap} actor={actor} busy={busy} now={now} actions={actions} onSession={onEvent} />
        : <div className={cn(panel, 'space-y-3')}><h2 className="text-lg font-semibold">Chưa có kèo sắp tới</h2><p className="text-fg-muted">{manager ? 'Lên lịch kèo để thành viên đăng ký.' : 'Chủ hoặc quản trị viên chưa đăng lịch kèo mới.'}</p>
          <Button variant={manager ? 'primary' : 'outline'} onClick={() => onTab('schedule')}>{manager ? 'Lên lịch kèo' : 'Xem lịch kèo'}</Button></div>}
    </div>
    <div className="min-w-0 space-y-4">
      {manager && <section className={cn(panel, 'flex flex-wrap items-center gap-3')}>
        <strong>Quản lý cộng đồng</strong>
        <Button variant="outline" onClick={() => onTab('members')}>Mời thành viên</Button>
        {focus && <Button variant="outline" onClick={() => onTab('schedule')}>Lên lịch kèo</Button>}
        <ButtonLink variant="ghost" to={'/tournaments?community=' + snap.id}>Giải của cộng đồng</ButtonLink>
      </section>}
      {coming.length > 0 && <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Kèo sắp tới</h2><Button size="sm" variant="ghost" onClick={() => onTab('schedule')}>Xem lịch kèo</Button></div>
        {coming.map(ev => <EventCard key={ev.id} now={now} snap={snap} ev={ev} uid={actor?.id} expanded={open === ev.id} onToggle={() => toggle(ev.id)} busy={busy || actions.opening}
          onRsvp={k => void actions.rsvp(ev, k)} onEnter={() => void actions.enter(ev)} onShare={() => void actions.share(ev)} />)}
      </section>}
      {recent && <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Kèo gần nhất</h2><Button size="sm" variant="ghost" onClick={() => onTab('ranking')}>Xem xếp hạng</Button></div>
        <SessionCard snap={snap} session={recent} expanded={open === recent.event_id} onToggle={() => toggle(recent.event_id)} onShare={() => void actions.shareResult(recent)} />
      </section>}
      <section className={cn(panel, 'flex flex-wrap items-center justify-between gap-3')}>
        <div className="min-w-0"><h2 className="font-semibold">Đội tuyển</h2><p className="text-sm text-fg-muted">Xem đội của bạn hoặc đề nghị thành lập đội để dự giải.</p></div>
        <Button variant="outline" onClick={() => onTab('teams')}>Tìm đội</Button>
      </section>
    </div>
  </>
}

/** Reason shown to everyone while Super Admin keeps the community locked. A failed read shows nothing; the server still refuses. */
function useCommunityLock(id: string, version?: number): string | null {
  const [lock, setLock] = useState<{ id: string; reason: string | null }>({ id, reason: null })
  useEffect(() => {
    if (version === undefined) return
    let active = true
    readCommunityLock(id).then(reason => { if (active) setLock({ id, reason }) }, () => undefined)
    return () => { active = false }
  }, [id, version])
  return lock.id === id ? lock.reason : null
}
function LockNotice({ reason }: { reason: string | null }) {
  if (!reason) return null
  return <p role="status" className="rounded-card border border-danger/40 bg-danger-bg p-4 text-sm break-words text-danger"><strong>Cộng đồng này đang bị khóa.</strong> Thành viên chỉ xem được. Lý do: {reason}</p>
}
function ReportCommunity({ snap, actor }: { snap: CommunitySnapshot; actor: CommunityActor | null }) {
  const [open, setOpen] = useState(false), report = useSendReport()
  if (!actor || snap.owner_id === actor.id) return null
  return <><Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Báo cáo cộng đồng</Button>
    {open && <ReportDialog title="Báo cáo cộng đồng" hint="Super Admin của CustomAOV sẽ xem báo cáo của bạn." busy={report.busy} onClose={() => setOpen(false)}
      onSend={async reason => { if (await report.send('community', snap.id, reason)) setOpen(false) }} />}</>
}

function About({ snap, meta = true }: { snap: CommunitySnapshot; meta?: boolean }) {
  return <section className={cn(panel, 'space-y-4')}>
    <div className="space-y-2"><h2 className="text-lg font-semibold">Giới thiệu</h2><p className="text-sm break-words text-fg-muted">{snap.description || 'Chưa có giới thiệu.'}</p>
      {meta && <p className="text-sm text-fg-muted">Chủ cộng đồng: {snap.owner_name} · {JOIN_MODE_LABEL[snap.join_mode]}</p>}</div>
    <div className="space-y-2 border-t border-line pt-4"><h2 className="text-lg font-semibold">Nội quy</h2><p className="text-sm break-words whitespace-pre-line text-fg-muted">{snap.rules || 'Chưa có nội quy.'}</p></div>
  </section>
}

function Welcome({ onTab, onDismiss }: { onTab: (t: Tab) => void; onDismiss: () => void }) {
  const steps: [string, string, Tab][] = [['1. Mời thành viên', 'Tìm đồng đội theo tên và gửi lời mời vào cộng đồng.', 'members'], ['2. Tạo kèo đầu tiên', 'Hẹn giờ, chọn thể thức và chủ phòng cho buổi chơi.', 'schedule'], ['3. Đăng thông báo', 'Giới thiệu lịch chơi và nội quy cho thành viên mới.', 'feed']]
  return <section aria-label="3 việc đầu tiên" className={cn(panel, 'space-y-3 border-gold/40')}>
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">Bắt đầu với cộng đồng mới</h2><p className="text-sm text-fg-muted">Thực hiện 3 bước sau để sẵn sàng mở kèo đầu tiên.</p></div><Button size="sm" variant="ghost" onClick={onDismiss}>Đóng gợi ý</Button></div>
    <div className="grid gap-3 md:grid-cols-3">{steps.map(([title, desc, tab]) => <div key={title} className="flex flex-col gap-2 rounded-btn border border-line p-3"><strong>{title}</strong><p className="text-sm text-fg-muted">{desc}</p>
      <Button size="sm" variant="outline" className="mt-auto" onClick={() => onTab(tab)}>Đi tới</Button></div>)}</div>
  </section>
}

function Visitor({ snap, actor, run, busy, lock }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean; lock: string | null }) {
  const next = snap.events[0]
  const action = !actor ? <><ButtonLink to={loginHref('login', `/communities/${snap.id}${window.location.search}`)}>Đăng nhập để tham gia</ButtonLink><span className="text-sm text-fg-muted">Đăng nhập để gửi yêu cầu hoặc tham gia cộng đồng này.</span></>
    : snap.my_invite_id ? <><Button disabled={busy} onClick={() => void run({ type: 'respond_invite', invite_id: snap.my_invite_id!, accept: true }, `Đã tham gia ${snap.name}.`)}>Chấp nhận lời mời</Button>
      <Button variant="outline" disabled={busy} onClick={() => void run({ type: 'respond_invite', invite_id: snap.my_invite_id!, accept: false }, 'Đã từ chối lời mời.')}>Từ chối</Button><span className="text-sm text-fg-muted">Bạn đang có lời mời tham gia cộng đồng này.</span></>
    : snap.my_request === 'pending' ? <><Button variant="secondary" disabled>Đang chờ duyệt</Button><Button variant="outline" disabled={busy} onClick={() => void run({ type: 'cancel_request' }, 'Đã hủy yêu cầu.')}>Hủy yêu cầu</Button></>
    : snap.join_mode === 'open' ? <Button disabled={busy} onClick={() => void run({ type: 'join' }, `Đã tham gia ${snap.name}.`)}>Tham gia</Button>
    : snap.join_mode === 'approval' ? <><Button disabled={busy} onClick={() => void run({ type: 'request' }, 'Đã gửi yêu cầu tham gia.')}>Gửi yêu cầu</Button>{snap.my_request === 'rejected' && <span className="text-sm text-fg-muted">Yêu cầu trước đây chưa được duyệt. Bạn có thể gửi lại.</span>}</>
    : <><Button variant="secondary" disabled>Cần lời mời</Button><span className="text-sm text-fg-muted">Cộng đồng này chỉ tham gia qua lời mời.</span></>
  return <div className="min-w-0 space-y-4">
    <PageHeader art="community" title={snap.name} leading={<Monogram name={snap.name} large />}
      description={`Chủ cộng đồng: ${snap.owner_name} · ${snap.member_count} thành viên`}
      meta={<div><Badge>{JOIN_MODE_LABEL[snap.join_mode]}</Badge></div>} />
    <CommunityNotice actor={actor} />
    <LockNotice reason={lock} />
    <Crumbs name={snap.name} />
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className={cn(panel, 'space-y-4')}>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-btn bg-surface-2 p-3"><p className="text-sm text-fg-muted">Hoạt động</p><p className="font-semibold">{snap.events_this_month ? `${snap.events_this_month} kèo tháng này` : 'Mới thành lập'}</p></div>
          <div className="rounded-btn bg-surface-2 p-3"><p className="text-sm text-fg-muted">Kèo gần nhất</p><p className="font-semibold break-words">{next ? `${formatWhen(next.starts_at)} · ${FORMAT_LABEL[next.format]} · Chủ phòng: ${nameOf(snap, next.host_id)}` : 'Chưa có lịch hẹn mới'}</p></div>
        </div>
        {!lock && <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">{action}</div>}
      </section>
      <aside className="min-w-0 space-y-3"><About snap={snap} meta={false} /><ReportCommunity snap={snap} actor={actor} /><p className="text-sm text-fg-muted">Danh sách thành viên, bảng xếp hạng và bài viết chỉ hiển thị sau khi bạn tham gia.</p></aside>
    </div>
  </div>
}

function Inbox({ snap, run, busy, onClose }: { snap: CommunitySnapshot; run: Run; busy: boolean; onClose: () => void }) {
  const pending = snap.posts.filter(p => p.status === 'pending'), reported = snap.posts.filter(p => p.status === 'published' && p.reports.length)
  const count = pendingTasks(snap)
  const row = 'flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3'
  const excerpt = (s: string) => (s.length > 90 ? `${s.slice(0, 90)}…` : s)
  return <Modal open onClose={onClose} title={count ? `Cần xử lý (${count})` : 'Cần xử lý'} placement="sheet">
    <div className="space-y-4">
      {!count && <p className="text-fg-muted">Đã xử lý hết. Không còn việc nào chờ.</p>}
      {snap.requests.length > 0 && <section className="space-y-2"><h3 className="font-semibold">Yêu cầu tham gia ({snap.requests.length})</h3>{snap.requests.map(r => <div key={r.id} className={row}><span className="min-w-0 break-words">{r.display_name}</span>
        <span className="flex gap-2"><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ type: 'decide_request', request_id: r.id, approve: false }, 'Đã từ chối yêu cầu.')}>Từ chối</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void run({ type: 'decide_request', request_id: r.id, approve: true }, `Đã duyệt ${r.display_name}.`)}>Duyệt</Button></span></div>)}</section>}
      {pending.length > 0 && <section className="space-y-2"><h3 className="font-semibold">Bài chờ duyệt ({pending.length})</h3>{pending.map(p => <div key={p.id} className={row}><p className="min-w-0 text-sm break-words"><strong>{nameOf(snap, p.author_id)}:</strong> <span title={p.body}>{excerpt(p.body)}</span></p>
        <span className="flex gap-2"><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ type: 'moderate_post', post_id: p.id, op: 'reject' }, 'Đã từ chối bài.')}>Từ chối</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void run({ type: 'moderate_post', post_id: p.id, op: 'approve' }, 'Đã duyệt bài.')}>Duyệt</Button></span></div>)}</section>}
      {reported.length > 0 && <section className="space-y-2"><h3 className="font-semibold">Bài bị báo cáo ({reported.length})</h3>{reported.map(p => <div key={p.id} className={row}><p className="min-w-0 text-sm break-words"><strong>{nameOf(snap, p.author_id)}:</strong> <span title={p.body}>{excerpt(p.body)}</span><br /><span className="text-fg-muted">Lý do: {p.reports.map(r => r.reason).join('; ')}</span></p>
        <span className="flex gap-2"><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ type: 'moderate_post', post_id: p.id, op: 'dismiss_reports' }, 'Đã bỏ qua báo cáo.')}>Bỏ qua</Button><Button size="sm" variant="outline" className="text-danger" disabled={busy} onClick={() => void run({ type: 'moderate_post', post_id: p.id, op: 'hide' }, 'Đã ẩn bài.')}>Ẩn bài</Button></span></div>)}</section>}
    </div>
  </Modal>
}

function SettingsPanel({ snap, run, busy, onDeleted }: { snap: CommunitySnapshot; run: Run; busy: boolean; onDeleted: () => void }) {
  const [form, setForm] = useState<CommunitySettings>({ name: snap.name, description: snap.description, rules: snap.rules, join_mode: snap.join_mode, moderated: snap.moderated })
  const [error, setError] = useState(''), [confirmName, setConfirmName] = useState('')
  const [baseline, review] = useState(snap.version)
  const stale = baseline !== snap.version
  const save = async () => {
    if (stale) return
    if (form.name.trim().length < 3) { setError('Tên cộng đồng cần từ 3 đến 80 ký tự.'); return }
    setError('')
    if (await run({ type: 'update_settings', settings: form }, 'Đã lưu thiết lập.')) review(snap.version + 1)
  }
  return <div className="mx-auto min-w-0 max-w-2xl space-y-4">
    <Crumbs name={snap.name} sub="Thiết lập" />
    {stale && <section role="alert" className={panel}>
      <strong>Thiết lập vừa thay đổi. Hãy kiểm tra dữ liệu mới trước khi lưu.</strong>
      <p className="whitespace-pre-wrap break-words">{[snap.name,snap.description,snap.rules,JOIN_MODE_LABEL[snap.join_mode],snap.moderated ? 'Duyệt bài' : 'Đăng ngay'].join('\n')}</p>
      <Button variant="outline" onClick={() => review(snap.version)}>Giữ bản sửa của tôi</Button>
    </section>}
    <form className={cn(panel, 'space-y-4')} noValidate onSubmit={e => { e.preventDefault(); void save() }}>
      {error && <p role="alert" className="rounded-btn bg-danger-bg p-3 text-sm text-danger">{error}</p>}
      <label className="block space-y-2"><span className="font-semibold">Tên cộng đồng</span><input className={field} maxLength={COMMUNITY_LIMITS.name} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block space-y-2"><span className="font-semibold">Mô tả ngắn</span><textarea className={field} rows={2} maxLength={COMMUNITY_LIMITS.description} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      <label className="block space-y-2"><span className="font-semibold">Nội quy cộng đồng</span><textarea className={field} rows={4} maxLength={COMMUNITY_LIMITS.rules} value={form.rules} onChange={e => setForm({ ...form, rules: e.target.value })} /></label>
      <JoinModeField value={form.join_mode} onChange={join_mode => setForm({ ...form, join_mode })} />
      <label className="flex gap-2"><input type="checkbox" checked={form.moderated} onChange={e => setForm({ ...form, moderated: e.target.checked })} /><span>Duyệt bài viết của thành viên trước khi hiện lên bảng tin</span></label>
      <div className="flex justify-end gap-2 border-t border-line pt-4"><ButtonLink to="?" variant="ghost">Quay lại</ButtonLink><Button type="submit" disabled={busy || stale}>Lưu thiết lập</Button></div>
    </form>
    {snap.my_role === 'owner' && <section className={cn(panel, 'space-y-3 border-danger/50')}>
      <h2 className="text-lg font-semibold text-danger">Xóa cộng đồng</h2>
      <p className="text-sm text-fg-muted">{snap.member_count} thành viên sẽ mất quyền truy cập. Các đội sẽ giải thể, đơn lập đội đang chờ sẽ bị từ chối. Lịch kèo, bảng tin và xếp hạng sẽ bị xóa cùng cộng đồng. Không hoàn tác được.</p>
      <label className="block space-y-2"><span className="text-sm">Gõ <strong>{snap.name}</strong> để xác nhận</span><input className={field} value={confirmName} onChange={e => setConfirmName(e.target.value)} /></label>
      <Button variant="outline" className="text-danger" disabled={busy || confirmName.trim() !== snap.name}
        onClick={async () => { if (await run({ type: 'delete_community', confirm_name: confirmName.trim() }, 'Đã xóa cộng đồng.')) onDeleted() }}>Xóa cộng đồng</Button>
    </section>}
  </div>
}
