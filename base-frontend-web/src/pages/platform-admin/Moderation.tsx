import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { platformAdmin, type Account, type Report, type Target, type TargetKind } from '../../api/platformAdmin'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/primitives'
import { Tabs } from '../../components/ui/Tabs'
import { states } from '../../competition/types'
import { useToast } from '../../context/AppContext'
import { LockDialog } from './Accounts'
import { adminChanged, InputError, useDebounced, useLoad, usePaged, when } from './shared'
import { ActionDialog, Empty, Field, Head, input, list, Loadable, More, Note, row } from './ui'

const KIND = { post: 'Bài viết', comment: 'Bình luận', community: 'Cộng đồng' }
const PHASE: Record<string, string> = { OPEN: 'Đang mở', PREPARING: 'Đang lập đội', IN_GAME: 'Đang đấu', BETWEEN_GAMES: 'Giữa hai ván', MATCH_COMPLETE: 'Đã xong trận', SERIES_COMPLETE: 'Đã xong trận', LOCKED: 'Đã khóa' }
const stateName = (t: Target) => (states as Record<string, string>)[t.state] ?? PHASE[t.state] ?? 'Đang mở'
type Tab = 'reports' | TargetKind

export function Moderation() {
  const [params, setParams] = useSearchParams(), asked = params.get('tab')
  const tab: Tab = asked === 'community' || asked === 'room' || asked === 'tournament' ? asked : 'reports'
  const reports = useLoad(useCallback(() => platformAdmin.reports(), []))
  return <>
    <Head title="Kiểm duyệt" description="Xử lý vi phạm trên toàn web. Mọi thao tác đều cần lý do và được ghi vào nhật ký." />
    <Tabs<Tab> label="Mục kiểm duyệt" idPrefix="moderation" value={tab} onChange={t => setParams(t === 'reports' ? {} : { tab: t }, { replace: true })}
      items={[{ id: 'reports', label: `Báo cáo${reports.data?.length ? ` (${reports.data.length})` : ''}` }, { id: 'community', label: 'Cộng đồng' }, { id: 'room', label: 'Phòng' }, { id: 'tournament', label: 'Giải đấu' }]} />
    <div id="moderation-panel" role="tabpanel" aria-labelledby={`moderation-tab-${tab}`} className="min-w-0 space-y-4">
      {tab === 'reports' ? <Loadable from={reports}>{items => items.length ? <ul className={list}>{items.map(r => <ReportRow key={`${r.kind}:${r.id}`} r={r} onSettled={async () => { await reports.reload(); adminChanged() }} />)}</ul> : <div className={list}><Empty>Đã xử lý hết báo cáo.</Empty></div>}</Loadable>
        : <Targets key={tab} kind={tab} onChanged={reports.reload} />}
    </div>
    <p className="text-xs text-fg-muted">Kết quả ván không sửa ở đây. Việc đó vẫn theo quy trình sửa kết quả riêng.</p>
  </>
}

function ReportRow({ r, onSettled }: { r: Report; onSettled: () => Promise<void> }) {
  const [task, setTask] = useState<'hide' | 'dismiss' | 'lock' | 'community' | null>(null), { notify } = useToast()
  const close = () => setTask(null), kind = KIND[r.kind].toLowerCase()
  const act = (op: 'hide' | 'dismiss', done: string) => async (why: string) => { try { await platformAdmin.moderate(r.kind, r.id, op, why); notify(done) } finally { void onSettled() } }
  return <li className="space-y-2 px-4 py-3">
    <div className="flex flex-wrap items-center gap-2"><Badge>{KIND[r.kind]}</Badge><strong className="break-words">{r.author_name}</strong>
      <span className="text-fg-muted"><Link className="underline hover:text-fg" to={`/communities/${r.community_id}`}>{r.community_name}</Link> · {when(r.last_at)}</span></div>
    <p className="text-base break-words whitespace-pre-line">{r.text || 'Chưa có giới thiệu.'}</p>
    <p className="break-words text-fg-muted">{r.count} người báo cáo: {r.reasons.join('; ')}</p>
    <div className="flex flex-wrap gap-2">
      {r.kind === 'community' ? <Button size="lg" variant="outline" className="text-danger" onClick={() => setTask('community')}>Khóa cộng đồng</Button> : <Button size="lg" variant="outline" className="text-danger" onClick={() => setTask('hide')}>Ẩn nội dung</Button>}
      {r.author_role === 'super_admin' ? null : r.author_restricted ? <Badge tone="danger" className="self-center">Người này đang bị khóa</Badge> : <Button size="lg" variant="outline" onClick={() => setTask('lock')}>Khóa tài khoản {r.author_name}</Button>}
      <Button size="lg" variant="ghost" onClick={() => setTask('dismiss')}>Bỏ qua báo cáo</Button></div>
    {task === 'hide' && <ActionDialog title={`Ẩn ${kind} này?`} confirm="Ẩn nội dung" danger reason onClose={close} onRun={act('hide', 'Đã ẩn nội dung.')}><Note>{r.text}</Note><p className="text-fg-muted">Tác giả và Trưởng cộng đồng {r.community_name} được báo.{r.kind === 'comment' && ' Bình luận bị ẩn sẽ không hiện lại được.'}</p></ActionDialog>}
    {task === 'dismiss' && <ActionDialog title="Bỏ qua báo cáo?" confirm="Bỏ qua báo cáo" reason onClose={close} onRun={act('dismiss', 'Đã bỏ qua báo cáo.')}><p>Nội dung vẫn hiện bình thường.</p></ActionDialog>}
    {task === 'lock' && <LockDialog a={{ user_id: r.author_id, display_name: r.author_name }} onClose={close} onSettled={onSettled} />}
    {task === 'community' && <CommunityLock id={r.community_id} name={r.community_name} locked onClose={close} onSettled={onSettled} />}
  </li>
}

function CommunityLock({ id, name, locked, members, onClose, onSettled }: { id: string; name: string; locked: boolean; members?: number; onClose: () => void; onSettled: () => Promise<void> }) {
  const { notify } = useToast()
  return <ActionDialog title={locked ? `Khóa cộng đồng ${name}?` : `Mở lại ${name}?`} confirm={locked ? 'Khóa cộng đồng' : 'Mở lại'} danger={locked} reason onClose={onClose}
    onRun={async why => { try { await platformAdmin.lockCommunity(id, locked, why); notify(locked ? `Đã khóa ${name}.` : `Đã mở lại ${name}.`) } finally { void onSettled() } }}>
    <p>{locked ? `${members === undefined ? 'Thành viên' : `${members} thành viên`} vẫn xem được, nhưng không đăng bài, tạo kèo hay nhận người mới. Giải đã tạo vẫn thi đấu tiếp.` : 'Thành viên lại đăng bài và tạo kèo được như trước.'}</p></ActionDialog>
}

type Task = 'lock' | 'unlock' | 'close' | 'cancel' | 'assign'
function Targets({ kind, onChanged }: { kind: TargetKind; onChanged: () => Promise<void> }) {
  const [query, setQuery] = useState(''), search = useDebounced(query.trim()), [open, setOpen] = useState<{ task: Task; t: Target } | null>(null)
  const targets = usePaged<Target>(useCallback((limit, offset) => platformAdmin.targets(kind, search, limit, offset), [kind, search]))
  const settle = async () => { await Promise.all([targets.reload(), onChanged()]); adminChanged() }, close = () => setOpen(null), start = (task: Task, t: Target) => () => setOpen({ task, t })
  const label = { community: 'Tìm cộng đồng', room: 'Tìm phòng', tournament: 'Tìm giải đấu' }[kind]
  return <>
    <Field label={label}><input type="search" className={input} maxLength={80} value={query} onChange={e => setQuery(e.target.value)} placeholder="Gõ tên" autoComplete="off" /></Field>
    <Loadable from={targets}>{page => <>
      {page.items.length ? <ul className={list}>{page.items.map(t => { const off = t.state === 'LOCKED' || t.state === 'CANCELLED'; return <li key={t.id} className={row}>
        <div className="min-w-0"><p className="flex flex-wrap items-center gap-2"><strong className="break-words">{t.name}</strong>{off && <Badge tone="danger">{stateName(t)}</Badge>}</p>
          <p className="break-words text-fg-muted">{kind === 'community' ? `${t.count} thành viên · Trưởng cộng đồng: ${t.lead_name}` : kind === 'room' ? `${stateName(t)} · ${t.count} người trong hàng chờ · ${t.context ? `${t.context} · ` : ''}Chủ phòng: ${t.lead_name}` : `${off ? '' : `${stateName(t)} · `}${t.count} đội · ${t.context ? `${t.context} · ` : ''}Phụ trách: ${t.lead_name}`}</p>
          {t.lead_locked && !off && <p className="text-danger">Người phụ trách đang bị khóa nên không điều hành được.</p>}</div>
        <div className="flex flex-wrap gap-2">
          {kind !== 'room' && !off && <Button size="lg" variant="outline" aria-label={`Đổi người phụ trách ${t.name}`} onClick={start('assign', t)}>Đổi người phụ trách</Button>}
          {kind === 'community' && (off ? <Button size="lg" variant="outline" aria-label={`Mở lại ${t.name}`} onClick={start('unlock', t)}>Mở lại</Button> : <Button size="lg" variant="outline" className="text-danger" aria-label={`Khóa cộng đồng ${t.name}`} onClick={start('lock', t)}>Khóa cộng đồng</Button>)}
          {kind === 'room' && <Button size="lg" variant="outline" className="text-danger" aria-label={`Đóng phòng ${t.name}`} onClick={start('close', t)}>Đóng phòng</Button>}
          {kind === 'tournament' && !off && <Button size="lg" variant="outline" className="text-danger" aria-label={`Hủy giải ${t.name}`} onClick={start('cancel', t)}>Hủy giải</Button>}</div></li> })}</ul>
        : <div className={list}><Empty>{search ? 'Không có mục nào khớp. Thử tên khác.' : { community: 'Chưa có cộng đồng nào.', room: 'Không có phòng nào đang mở.', tournament: 'Không có giải nào chưa xong.' }[kind]}</Empty></div>}
      <More total={page.total} shown={page.items.length} loading={targets.loading} onMore={targets.more} /></>}</Loadable>
    {(open?.task === 'lock' || open?.task === 'unlock') && <CommunityLock id={open.t.id} name={open.t.name} members={open.t.count} locked={open.task === 'lock'} onClose={close} onSettled={settle} />}
    {open?.task === 'close' && <CloseRoom t={open.t} onClose={close} onSettled={settle} />}
    {open?.task === 'cancel' && <CancelTournament t={open.t} onClose={close} onSettled={settle} />}
    {open?.task === 'assign' && kind !== 'room' && <Assign kind={kind} t={open.t} onClose={close} onSettled={settle} />}
  </>
}
type DialogProps = { t: Target; onClose: () => void; onSettled: () => Promise<void> }
function CloseRoom({ t, onClose, onSettled }: DialogProps) {
  const { notify } = useToast()
  return <ActionDialog title={`Đóng phòng ${t.name}?`} confirm="Đóng phòng" danger reason onClose={onClose} onRun={async why => { try { await platformAdmin.closeRoom(t.id, why); notify(`Đã đóng ${t.name}.`) } finally { void onSettled() } }}>
    <p>{t.state === 'IN_GAME' && 'Ván đang đấu bị hủy và không tính kết quả. '}Mọi người trong phòng được báo. Phòng đã đóng không mở lại được.</p></ActionDialog>
}
function CancelTournament({ t, onClose, onSettled }: DialogProps) {
  const [name, setName] = useState(''), { notify } = useToast()
  return <ActionDialog title={`Hủy giải ${t.name}?`} confirm="Hủy giải" danger reason onClose={onClose} onRun={async why => {
    if (name.trim() !== t.name.trim()) throw new InputError('Tên giải chưa khớp.')
    try { await platformAdmin.cancelTournament(t.id, name.trim(), why); notify(`Đã hủy ${t.name}.`) } finally { void onSettled() }
  }}><Note warn>{t.count} đội sẽ không thi đấu tiếp. Không khôi phục được giải đã hủy.</Note>
    <Field label="Gõ tên giải để xác nhận" hint={`Tên giải: ${t.name}`}><input className={input} autoComplete="off" value={name} onChange={e => setName(e.target.value)} /></Field></ActionDialog>
}
function Assign({ kind, t, onClose, onSettled }: DialogProps & { kind: 'community' | 'tournament' }) {
  const [query, setQuery] = useState(''), search = useDebounced(query.trim()), [picked, setPicked] = useState<Account | null>(null), { notify } = useToast()
  const people = useLoad(useCallback(async () => {
    const pages = await Promise.all([platformAdmin.accounts(search, 'admin', 20, 0), platformAdmin.accounts(search, 'super_admin', 20, 0)])
    return { items: pages.flatMap(p => p.items).filter(a => a.user_id !== t.lead_id && !a.restriction), partial: pages.some(p => p.total > p.items.length) }
  }, [search, t.lead_id]))
  return <ActionDialog title={`Đổi người phụ trách ${t.name}`} confirm="Đổi người phụ trách" reason onClose={onClose} onRun={async why => {
    if (!picked) throw new InputError('Chọn người mới.')
    try { await platformAdmin.reassign(kind, t.id, t.lead_id, picked.user_id, why); notify(`${picked.display_name} đã phụ trách ${t.name}.`) } finally { void onSettled() }
  }}>
    <p>Hiện tại: {t.lead_name}{kind === 'community' && '. Người này sẽ thành thành viên thường.'}</p>
    <Field label="Tìm người mới" hint="Chỉ chọn được người có quyền Admin và không bị khóa."><input type="search" className={input} maxLength={80} autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} /></Field>
    <Loadable from={people}>{({ items, partial }) => <fieldset className="max-h-52 space-y-1 overflow-y-auto rounded-btn bg-surface-2 p-2"><legend className="sr-only">Người mới</legend>
      {items.length ? items.map(a => <label key={a.user_id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-btn px-2 hover:bg-surface-3"><input type="radio" name="lead" checked={picked?.user_id === a.user_id} onChange={() => setPicked(a)} /><span className="min-w-0 break-words">{a.display_name} <span className="text-fg-muted">({a.handle})</span></span></label>) : <Empty>Không có ai phù hợp.</Empty>}
      {partial && <p className="px-2 text-xs text-fg-muted">Còn nhiều người khác. Gõ tên để tìm.</p>}</fieldset>}</Loadable>
    {picked && <p>Người mới: <strong>{picked.display_name}</strong></p>}
  </ActionDialog>
}
