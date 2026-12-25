import { useCallback, useEffect, useRef, useState } from 'react'
import { platformAdmin, type Account, type AccountDetail, type AccountFilter, type AccountRole, type Named } from '../../api/platformAdmin'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { resolveAvatar } from '../../brand/defaults'
import { Avatar, Badge } from '../../components/ui/primitives'
import { useToast } from '../../context/AppContext'
import { useAppConfig } from '../../platform/store'
import { adminChanged, day, InputError, restrictionName, useDebounced, useLoad, usePaged, when } from './shared'
import { ActionDialog, chip, Empty, Field, Head, input, list, Loadable, More, Note, row } from './ui'

const FILTERS: [AccountFilter, string][] = [['all', 'Tất cả'], ['admin', 'Admin'], ['user', 'User'], ['super_admin', 'Super Admin'], ['restricted', 'Đang bị khóa']]
export function RoleBadge({ role }: { role: AccountRole }) {
  return role === 'super_admin' ? <Badge tone="gold-solid">Super Admin</Badge> : role === 'admin' ? <Badge tone="gold-outline">Admin</Badge> : <Badge>User</Badge>
}
const names = (items: Named[]) => items.map(i => i.name).join(', ')

export function Accounts() {
  const [query, setQuery] = useState(''), [filter, setFilter] = useState<AccountFilter>('all'), [selected, setSelected] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false), [revoking, setRevoking] = useState<{ id: string; email: string } | null>(null), { notify } = useToast()
  const search = useDebounced(query.trim())
  const accounts = usePaged<Account>(useCallback((limit, offset) => platformAdmin.accounts(search, filter, limit, offset), [search, filter]))
  const invites = useLoad(useCallback(() => platformAdmin.invites(), []))
  const back = () => { const id = selected; setSelected(null); window.setTimeout(() => document.getElementById(`account-${id}`)?.focus(), 0) }
  return <>
    <Head title="Tài khoản" description="Tìm người chơi, cấp hoặc thu quyền Admin, khóa tài khoản vi phạm."><Button size="lg" variant="outline" onClick={() => setInviting(true)}>Tạo link cấp quyền</Button></Head>
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label="Danh sách tài khoản" className={selected ? 'min-w-0 space-y-4 max-lg:hidden' : 'min-w-0 space-y-4'}>
        <Field label="Tìm theo tên hoặc tên trong game"><input type="search" className={input} value={query} maxLength={80} onChange={e => setQuery(e.target.value)} placeholder="Ví dụ: linhmid" autoComplete="off" /></Field>
        <div role="group" aria-label="Lọc tài khoản" className="flex flex-wrap gap-2">{FILTERS.map(([id, label]) => <button key={id} type="button" className={chip} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>
        <Loadable from={accounts}>{page => <>
          <p className="text-sm text-fg-muted">{page.total} tài khoản</p>
          {page.items.length ? <ul className={list}>{page.items.map(a => <li key={a.user_id}>
            <button type="button" id={`account-${a.user_id}`} aria-pressed={selected === a.user_id} onClick={() => setSelected(a.user_id)} className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 aria-pressed:bg-surface-2">
              <Avatar src={resolveAvatar(a.avatar_url)} seed={a.user_id} name={a.display_name} alt="" size={40} rounded="lg" />
              <span className="min-w-0 flex-1"><strong className="block break-words">{a.display_name}</strong><span className="block break-words text-fg-muted">{a.handle}</span></span>
              <span className="flex flex-wrap justify-end gap-1">{a.restriction && <Badge tone="danger">{restrictionName(a.restriction)}</Badge>}<RoleBadge role={a.role} /></span></button></li>)}</ul>
            : <div className={list}><Empty>Không có tài khoản nào khớp. Thử tên khác hoặc bỏ bộ lọc.</Empty></div>}
          <More total={page.total} shown={page.items.length} loading={accounts.loading} onMore={accounts.more} />
        </>}</Loadable>
        {(invites.error || Boolean(invites.data?.length)) && <section className="space-y-3"><h2 className="text-base font-semibold">Link đang chờ nhận</h2>
          <Loadable from={invites}>{items => <ul className={list}>{items.map(i => <li key={i.id} className={row}>
            <div className="min-w-0"><strong className="break-words">{i.email}</strong><p className="text-fg-muted">Hết hạn {when(i.expires_at)}. Dùng một lần.</p></div>
            <Button size="lg" variant="ghost" className="text-danger" aria-label={`Thu hồi link của ${i.email}`} onClick={() => setRevoking(i)}>Thu hồi</Button></li>)}</ul>}</Loadable></section>}
      </section>
      <aside aria-label="Chi tiết tài khoản" className="min-w-0 lg:sticky lg:top-4">
        {selected ? <Detail key={selected} id={selected} onBack={back} onChanged={accounts.reload} />
          : <div className={`${list} max-lg:hidden`}><Empty>Chọn một tài khoản để xem chi tiết và thao tác.</Empty></div>}
      </aside>
    </div>
    {inviting && <InviteDialog onClose={() => setInviting(false)} onCreated={invites.reload} />}
    {revoking && <ActionDialog title="Thu hồi link?" confirm="Thu hồi" danger onClose={() => setRevoking(null)}
      onRun={async () => { try { await platformAdmin.revokeInvite(revoking.id); notify('Đã thu hồi link.') } finally { void invites.reload() } }}><p>Link của {revoking.email} sẽ không dùng được nữa.</p></ActionDialog>}
  </>
}

type Task = 'grant' | 'take' | 'lock' | 'unlock' | 'avatar'
function Detail({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => Promise<void> }) {
  const account = useLoad(useCallback(() => platformAdmin.account(id), [id])), [task, setTask] = useState<Task | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { panel.current?.focus({ preventScroll: window.matchMedia?.('(min-width: 1024px)').matches }) }, [])
  const settle = async () => { await Promise.all([account.reload(), onChanged()]); adminChanged() }
  return <div ref={panel} tabIndex={-1} className="space-y-4 rounded-card bg-surface p-4 outline-none">
    <Button size="lg" variant="ghost" className="lg:hidden" onClick={onBack}>Quay lại danh sách</Button>
    <Loadable from={account}>{a => <>
      <div className="flex min-w-0 items-center gap-3"><Avatar src={resolveAvatar(a.avatar_url)} seed={a.user_id} name={a.display_name} alt="" size={48} rounded="lg" />
        <div className="min-w-0"><h2 className="text-lg font-semibold break-words">{a.display_name}</h2><p className="break-words text-fg-muted">{a.handle}</p></div></div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dd]:text-right [&_dd]:break-words [&_dt]:text-fg-muted">
        <dt>Vai trò</dt><dd><RoleBadge role={a.role} /></dd>
        <dt>Trạng thái</dt><dd>{a.restriction ? restrictionName(a.restriction) : 'Hoạt động'}</dd>
        {a.restriction && <><dt>Mở lại</dt><dd>{a.restriction.until ? when(a.restriction.until) : 'Khi được mở'}</dd><dt>Lý do khóa</dt><dd>{a.restriction.reason}</dd></>}
        <dt>Tham gia</dt><dd>{day(a.joined_at)}</dd><dt>Phòng đang mở</dt><dd>{names(a.open_rooms) || 'Không có'}</dd>
        {a.leads.length > 0 && <><dt>Trưởng cộng đồng</dt><dd>{names(a.leads)}</dd></>}{a.deputies.length > 0 && <><dt>Phó cộng đồng</dt><dd>{names(a.deputies)}</dd></>}
        {a.tournaments.length > 0 && <><dt>Phụ trách giải</dt><dd>{names(a.tournaments)}</dd></>}</dl>
      {a.is_me ? <Note>Bạn không tự đổi quyền của mình.</Note> : a.role === 'super_admin' ? <Note>Quyền Super Admin chỉ thay đổi được trong database.</Note>
        : <div className="flex flex-col gap-2">
          {a.role === 'user' ? <Button size="lg" disabled={Boolean(a.restriction)} onClick={() => setTask('grant')}>Cấp quyền Admin</Button> : <Button size="lg" variant="outline" className="text-danger" onClick={() => setTask('take')}>Thu quyền Admin</Button>}
          {a.avatar_url?.startsWith('upload:') && <Button size="lg" variant="outline" className="text-danger" onClick={() => setTask('avatar')}>Gỡ ảnh đại diện</Button>}
          {a.restriction ? <Button size="lg" variant="outline" onClick={() => setTask('unlock')}>Mở khóa tài khoản</Button> : <Button size="lg" variant="outline" className="text-danger" onClick={() => setTask('lock')}>Khóa tài khoản</Button>}
          {a.restriction && a.role === 'user' && <p className="text-xs text-fg-muted">Mở khóa trước khi cấp quyền Admin.</p>}</div>}
      {task && task !== 'lock' && task !== 'avatar' && <RoleDialog a={a} task={task} onClose={() => setTask(null)} onSettled={settle} />}
      {task === 'lock' && <LockDialog a={a} onClose={() => setTask(null)} onSettled={settle} />}
      {task === 'avatar' && <AvatarDialog a={a} onClose={() => setTask(null)} onSettled={settle} />}
    </>}</Loadable>
  </div>
}

function AvatarDialog({ a, onClose, onSettled }: { a: AccountDetail; onClose: () => void; onSettled: () => Promise<void> }) {
  // The picture the person saw when opening the dialog, even if the account reloads underneath.
  const [code] = useState(a.avatar_url ?? ''), { notify } = useToast()
  return <ActionDialog title={`Gỡ ảnh đại diện của ${a.display_name}?`} confirm="Gỡ ảnh" danger reason="Người bị gỡ ảnh sẽ thấy lý do này" onClose={onClose} onRun={async why => {
    try { await platformAdmin.removeAvatar(a.user_id, code, why); notify(`Đã gỡ ảnh đại diện của ${a.display_name}.`) } finally { void onSettled() }
  }}>
    <div className="flex min-w-0 items-center gap-4"><Avatar src={resolveAvatar(code)} seed={a.user_id} name={a.display_name} alt="Ảnh sẽ bị gỡ" size={96} rounded="lg" />
      <p className="min-w-0">Ảnh bị xóa hẳn và tài khoản trở về ảnh mặc định. Họ vẫn tải được ảnh khác; muốn chặn thì khóa tài khoản.</p></div>
  </ActionDialog>
}

function RoleDialog({ a, task, onClose, onSettled }: { a: AccountDetail; task: 'grant' | 'take' | 'unlock'; onClose: () => void; onSettled: () => Promise<void> }) {
  const { notify } = useToast(), name = a.display_name
  const text = { grant: [`Cấp quyền Admin cho ${name}?`, 'Cấp quyền Admin', `Đã cấp quyền Admin cho ${name}.`], take: [`Thu quyền Admin của ${name}?`, 'Thu quyền Admin', `Đã thu quyền Admin của ${name}.`], unlock: [`Mở khóa ${name}?`, 'Mở khóa', `Đã mở khóa ${name}.`] }[task]
  return <ActionDialog title={text[0]} confirm={text[1]} danger={task === 'take'} reason onClose={onClose} onRun={async why => {
    try {
      if (task === 'unlock') await platformAdmin.lift(a.user_id, why)
      else await platformAdmin.setRole(a.user_id, task === 'grant' ? 'user' : 'admin', task === 'grant' ? 'admin' : 'user', why)
      notify(text[2])
    } finally { void onSettled() }
  }}>
    {task === 'grant' && <p>{name} sẽ tạo được phòng, cộng đồng và giải đấu.</p>}
    {task === 'unlock' && <p className="break-words">Đang khóa vì: {a.restriction?.reason}</p>}
    {task === 'take' && <><p>{name} không tạo mới được phòng, cộng đồng và giải đấu nữa.</p><Impact a={a} rooms="không còn người điều hành" lead="vẫn hoạt động, người này vẫn là Trưởng" cup="vẫn do người này phụ trách. Muốn đổi thì vào Kiểm duyệt" /></>}
  </ActionDialog>
}
function Impact({ a, rooms, lead, cup }: { a: AccountDetail; rooms: string; lead: string; cup: string }) {
  const lines = [a.open_rooms.length && `${a.open_rooms.length} phòng đang mở ${rooms}.`, a.leads.length && `${names(a.leads)} ${lead}.`, a.tournaments.length && `Giải ${names(a.tournaments)} ${cup}.`].filter(Boolean)
  return lines.length ? <Note warn><ul className="space-y-1">{lines.map(l => <li key={String(l)}>{l}</li>)}</ul></Note> : null
}

const LEVELS = [['mute', 'Cấm đăng: vẫn chơi, không đăng bài và bình luận'], ['1', 'Khóa 1 ngày'], ['7', 'Khóa 7 ngày'], ['30', 'Khóa 30 ngày'], ['forever', 'Khóa vĩnh viễn']] as const
export function LockDialog({ a, onClose, onSettled }: { a: Pick<AccountDetail, 'user_id' | 'display_name'> & Partial<AccountDetail>; onClose: () => void; onSettled: () => Promise<void> }) {
  const [level, setLevel] = useState<string>('7'), { notify } = useToast()
  return <ActionDialog title={`Khóa tài khoản ${a.display_name}`} confirm="Khóa tài khoản" danger reason="Người bị khóa sẽ thấy lý do này" onClose={onClose} onRun={async why => {
    const days = level === '1' ? 1 : level === '7' ? 7 : level === '30' ? 30 : null
    try { await platformAdmin.restrict(a.user_id, level === 'mute' ? 'mute' : 'lock', days, why); notify(`Đã khóa tài khoản ${a.display_name}.`) } finally { void onSettled() }
  }}>
    <Field label="Mức khóa" hint="Khóa thì chỉ xem được, kể cả khi họ đang mở sẵn web."><select className={input} value={level} onChange={e => setLevel(e.target.value)}>{LEVELS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field>
    {level !== 'mute' && a.open_rooms && <Impact a={a as AccountDetail} rooms="không còn người điều hành" lead="không còn Trưởng cộng đồng hoạt động" cup="cần người phụ trách mới" />}
  </ActionDialog>
}

function InviteDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> }) {
  const [email, setEmail] = useState(''), [link, setLink] = useState<{ url: string; expires: string } | null>(null), [copied, setCopied] = useState('')
  const { reg } = useAppConfig().settings, leave = useRef(onClose), close = useCallback(() => leave.current(), []), made = useRef(false)
  useEffect(() => { leave.current = onClose })
  if (link) return <Modal open onClose={close} title="Link đã sẵn sàng" placement="sheet"><div className="space-y-4">
    <p className="break-words">Gửi link này cho {email.trim()} qua Zalo hoặc Messenger. Link dùng một lần, hết hạn {when(link.expires)}.</p>
    <Field label="Link cấp quyền" hint="Link chỉ hiện một lần. Đóng hộp này là không xem lại được."><input readOnly className={input} value={link.url} onFocus={e => e.target.select()} /></Field>
    <p role="status" className="text-sm text-fg-muted">{copied}</p>
    <div className="flex justify-end gap-2"><Button size="lg" variant="ghost" onClick={close}>Đóng</Button><Button size="lg" data-autofocus onClick={() => navigator.clipboard.writeText(link.url).then(() => setCopied('Đã sao chép.'), () => setCopied('Trình duyệt không cho sao chép. Hãy chọn link rồi sao chép tay.'))}>Sao chép link</Button></div>
  </div></Modal>
  return <ActionDialog title="Tạo link cấp quyền Admin" confirm="Tạo link" reason onClose={() => { if (!made.current) onClose() }} onRun={async why => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new InputError('Nhập đúng địa chỉ email.')
    const created = await platformAdmin.createInvite(email.trim(), why)
    made.current = true
    setLink({ url: `${location.origin}/nhan-quyen#${created.token}`, expires: created.expires_at })
    void onCreated()
  }}>
    <p className="text-fg-muted">Dùng cho người chưa có tài khoản. Họ phải đăng ký và xác minh đúng email này.</p>
    {!reg && <Note warn>Web đang tắt đăng ký, nên người chưa có tài khoản chưa dùng được link.</Note>}
    <Field label="Email người nhận"><input className={input} type="email" inputMode="email" maxLength={254} autoComplete="off" value={email} onChange={e => setEmail(e.target.value)} placeholder="ten@email.com" /></Field>
  </ActionDialog>
}
