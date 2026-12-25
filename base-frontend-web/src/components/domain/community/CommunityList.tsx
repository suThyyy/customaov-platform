import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Plus, Search } from 'lucide-react'
import { commandCommunity, communityErrorText, communityIsDemo, createCommunity, readCommunity, setCommunityPersona } from '../../../api/community'
import { COMMUNITY_PERSONAS } from '../../../mocks/communityFlow'
import { COMMUNITY_LIMITS, type CommunityActor, type CommunityJoinMode, type CommunitySummary } from '../../../api/communityTypes'
import { useAuth, useToast } from '../../../context/AppContext'
import { normalizeVi } from '../../../lib/text'
import { cn } from '../../../lib/cn'
import { useAppConfig } from '../../../platform/store'
import { PageHeader } from '../../layout/PageHeader'
import { loginHref } from '../../layout/nav'
import { Button, ButtonLink } from '../../ui/Button'
import { Pagination } from '../../ui/Pagination'
import { Badge } from '../../ui/primitives'
import { useListPage, useListQuery } from '../../ui/useListQuery'
import { DEFAULT_RULES, JOIN_MODE_DESC, JOIN_MODE_LABEL } from './communityUi'
import { useCommunityList } from './useCommunity'
import { ArtBackdrop, type ArtPlacement } from '../ArtBackdrop'

const communityCovers: ArtPlacement[] = ['community-card-forest', 'community-card-festival', 'community-card-celestial', 'community-card-tide']

export const field = 'w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 p-3 text-base text-fg focus-visible:outline-gold'
export const panel = 'min-w-0 rounded-card border border-line bg-surface p-4 md:p-6'

export function Monogram({ name, large }: { name: string; large?: boolean }) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '?'
  return <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-btn bg-gold-tint font-semibold text-gold', large ? 'size-16 text-lg' : 'size-12 text-base')}>{letters}</span>
}

function roleBadge(c: CommunitySummary) {
  if (c.my_role === 'owner') return <Badge tone="gold-outline">Chủ</Badge>
  if (c.my_role === 'admin') return <Badge tone="success">Quản trị</Badge>
  if (c.my_role === 'member') return <Badge>Thành viên</Badge>
  if (c.my_invite_id) return <Badge tone="gold-outline">Có lời mời</Badge>
  if (c.my_request === 'pending') return <Badge tone="waiting">Chờ duyệt</Badge>
  return null
}

export function CommunityNotice({ actor }: { actor: CommunityActor | null }) {
  if (!communityIsDemo) return null
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-gold/30 bg-gold-tint p-4 text-sm">
    <p>Dữ liệu cộng đồng mẫu · Lưu trên trình duyệt này, chưa kết nối máy chủ.</p>
    {actor && <label className="flex min-w-0 items-center gap-2">Xem với tư cách
      <select className={cn(field, 'h-10 w-auto py-0 text-sm')} value={actor.id} onChange={e => setCommunityPersona(e.target.value)}>
        {COMMUNITY_PERSONAS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>}
  </div>
}

export function CommunityList({ actor }: { actor: CommunityActor | null }) {
  const { list, error, reload } = useCommunityList(actor)
  const { notify } = useToast(), navigate = useNavigate(), { canOrganize } = useAuth(), { settings } = useAppConfig()
  const mine = useMemo(() => (list ?? []).filter(c => c.my_role), [list])
  const covers = useMemo(() => new Map((list ?? []).map(c => [c.id, communityCovers[Array.from(c.id).reduce((n,ch)=>n+ch.charCodeAt(0),0) % communityCovers.length]])), [list])
  const { params, update, query } = useListQuery()
  const tab = params.get('filter')
  const join = params.get('join') ?? ''
  const setTab = (value: string) => update('filter', value)
  const active = tab === 'mine' || tab === 'discover' ? tab : (actor && mine.length ? 'mine' : 'discover')
  const invites = (list ?? []).filter(c => c.my_invite_id && !c.my_role)
  const owned = actor ? (list ?? []).find(c => c.owner_id === actor.id) : undefined
  const q = normalizeVi(query.trim())
  const matches = (active === 'mine' ? mine : list ?? []).filter(c => !join || c.join_mode === join).filter(c => !q || normalizeVi(`${c.name} ${c.description}`).includes(q))

  const { items, list: top, pager } = useListPage(matches, 12)
  const live = !q && !join && !invites.length && mine.find(c => c.open_room_id)
  const [responding, pending] = useState(false)

  const respond = async (c: CommunitySummary, accept: boolean) => {
    try {
      // Invites are answered against the community's current version.
      if (responding) return
      pending(true)
      const snap = await readCommunity(actor, c.id)
      await commandCommunity(actor, c.id, snap.version, { type: 'respond_invite', invite_id: c.my_invite_id!, accept })
      if (!await reload()) notify('Đã gửi phản hồi. Vui lòng tải lại danh sách.')
      else notify(accept ? `Đã tham gia ${c.name}.` : 'Đã từ chối lời mời.')
      if (accept) navigate(`/communities/${c.id}`)
    } catch (e) { notify('Chưa thực hiện được', communityErrorText(e)) } finally { pending(false) }
  }

  return <div className="min-w-0 space-y-6">
    <PageHeader art="communities" title="Cộng đồng" description="Tìm đồng đội, hẹn kèo 5v5 và theo dõi bảng xếp hạng."
      actions={canOrganize && settings.comm && !owned &&<ButtonLink to="/communities/new" variant={mine.length ? 'outline' : 'primary'} leftIcon={<Plus size={16} aria-hidden />}>Tạo cộng đồng</ButtonLink>} />
    <CommunityNotice actor={actor} />

    {live && <section className="journey-focus">
      <div><small>PHÒNG GIAO LƯU ĐANG MỞ</small><h2>{live.name}</h2><p>Đồng đội đang chờ bạn vào phòng.</p></div>
      <ButtonLink variant="gold-outline" to={'/rooms/' + live.open_room_id}>Vào phòng</ButtonLink>
    </section>}
    {invites.length > 0 && <section aria-label="Lời mời tham gia cộng đồng" className={cn(panel, 'space-y-3 border-gold/40')}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Lời mời đang chờ ({invites.length})</h2><Badge tone="gold-outline">Dành cho bạn</Badge></div>
      {invites.map(c => <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex min-w-0 items-center gap-3"><Monogram name={c.name} /><div className="min-w-0"><Link state={{communitySearch:window.location.search}} to={`/communities/${c.id}`} className="font-semibold hover:text-gold">{c.name}</Link>
          <p className="text-sm text-fg-muted">{c.member_count} thành viên{c.events_this_month ? ` · ${c.events_this_month} kèo tháng này` : ''}</p></div></div>
        <div className="flex gap-2"><Button size="sm" variant="ghost" disabled={responding} onClick={() => void respond(c, false)}>Từ chối</Button><Button size="sm" variant="gold-outline" disabled={responding} onClick={() => void respond(c, true)}>Chấp nhận</Button></div>
      </div>)}
    </section>}

    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div role="tablist" aria-label="Phân loại cộng đồng" className="flex gap-2">
        {(['mine', 'discover'] as const).map(t => <button key={t} type="button" role="tab" aria-selected={active === t} onClick={() => setTab(t)}
          className={cn('h-10 rounded-full px-4 text-sm font-semibold', active === t ? 'bg-gold-tint text-gold ring-1 ring-gold/60' : 'text-fg-muted hover:bg-surface-3')}>
          {t === 'mine' ? `Của tôi (${mine.length})` : `Khám phá (${list?.length ?? 0})`}</button>)}
      </div>
      <select aria-label="Cách gia nhập" className={cn(field, 'md:w-auto')} value={join} onChange={e => update('join', e.target.value)}>
        <option value="">Mọi cách gia nhập</option>
        {Object.entries(JOIN_MODE_LABEL).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <label className="relative block min-w-0 md:w-80"><span className="sr-only">Tìm cộng đồng</span>
        <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle" />
        <input type="search" className={cn(field, 'h-11 py-0 pl-8')} placeholder="Tìm tên cộng đồng..." value={query} onChange={e => update('q', e.target.value)} /></label>
    </div>

    {error ? <div role="alert" className={cn(panel, 'space-y-3')}><p>{error}</p><Button variant="outline" onClick={() => void reload()}>Thử lại</Button></div>
      : !list ? <p role="status" className="text-fg-muted">Đang tải cộng đồng…</p>
      : !items.length && join ? <Button variant="outline" onClick={() => update('join','')}>Không có kết quả · Bỏ lọc cách gia nhập</Button>
      : !items.length ? <Empty kind={q ? 'search' : active === 'mine' ? (actor ? 'mine' : 'guest') : 'none'} query={query.trim()} onClear={() => update('q', '')} onDiscover={() => setTab('discover')} />
      : <div ref={top} className="community-results scroll-mt-24 grid min-w-0 gap-4 md:grid-cols-2 lg:grid-cols-3">{items.map(c => <article key={c.id} className={cn(panel, 'flex flex-col gap-3 overflow-hidden p-4 md:p-4')}>
          <div className="tq-card-cover tq-community-card-cover tq-art-panel flex min-w-0 items-end gap-3">
            <ArtBackdrop placement={covers.get(c.id) ?? communityCovers[0]} sizes="(max-width: 768px) 100vw, 50vw" />
            <Monogram name={c.name} />
            <div className="min-w-0 space-y-1"><Link state={{communitySearch:window.location.search}} to={`/communities/${c.id}`} className="block font-semibold break-words hover:text-gold">{c.name}</Link>{roleBadge(c)}</div></div>
          {c.description && <p className="line-clamp-2 text-sm text-fg-muted" title={c.description}>{c.description}</p>}
          <Link className="community-open" to={`/communities/${c.id}`}>{c.my_role ? 'Mở cộng đồng' : 'Xem cộng đồng'} <ArrowRight size={16}/></Link>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-sm text-fg-muted">
            <span>{c.member_count} thành viên · {c.events_this_month ? `${c.events_this_month} kèo tháng này` : 'Chưa có kèo tháng này'}</span><span>{c.join_mode==='open' && c.my_role ? 'Gia nhập tự do' : JOIN_MODE_LABEL[c.join_mode]}</span></div>
          {c !== live && c.my_role && c.open_room_id && <Link to={`/rooms/${c.open_room_id}`} className="flex items-center justify-between gap-2 rounded-btn border border-success/40 bg-success-bg px-3 py-2 text-sm text-success">
            <span className="flex items-center gap-2"><span aria-hidden className="size-2 rounded-full bg-success" />Phòng kèo đang mở</span><span className="flex items-center gap-1 font-semibold">Vào phòng<ArrowRight size={16} aria-hidden /></span></Link>}
        </article>)}</div>}
    {list && !error && <Pagination label="Phân trang cộng đồng" {...pager} />}
  </div>
}

function Empty({ kind, query, onClear, onDiscover }: { kind: 'search' | 'mine' | 'guest' | 'none'; query: string; onClear: () => void; onDiscover: () => void }) {
  const text = {
    search: ['Không tìm thấy cộng đồng phù hợp', `Không có cộng đồng nào khớp với “${query}”. Hãy thử từ khóa ngắn hơn hoặc xóa tìm kiếm.`],
    mine: ['Bạn chưa tham gia cộng đồng nào', 'Tìm cộng đồng phù hợp ở mục Khám phá.'],
    guest: ['Đăng nhập để xem cộng đồng của bạn', 'Đăng nhập để theo dõi lịch kèo, bảng xếp hạng và hội chơi bạn đã tham gia.'],
    none: ['Chưa có cộng đồng nào', 'Cộng đồng mới sẽ xuất hiện ở đây.'],
  }[kind]
  return <div className={cn(panel, 'space-y-3 text-center')}><h2 className="text-lg font-semibold">{text[0]}</h2><p className="text-fg-muted">{text[1]}</p>
    {kind === 'search' && <Button variant="outline" onClick={onClear}>Xóa tìm kiếm</Button>}
    {(kind === 'mine' || kind === 'guest') && <Button variant="outline" onClick={onDiscover}>Khám phá cộng đồng</Button>}</div>
}

export function JoinModeField({ value, onChange }: { value: CommunityJoinMode; onChange: (v: CommunityJoinMode) => void }) {
  return <fieldset className="space-y-2"><legend className="mb-2 font-semibold">Cách tham gia</legend>
    {(Object.keys(JOIN_MODE_LABEL) as CommunityJoinMode[]).map(m => <label key={m} className={cn('flex cursor-pointer gap-3 rounded-btn border p-3', value === m ? 'border-gold/70 bg-gold-tint' : 'border-line')}>
      <input type="radio" name="join_mode" className="mt-1" checked={value === m} onChange={() => onChange(m)} />
      <span><span className="block font-semibold">{JOIN_MODE_LABEL[m]}</span><span className="block text-sm text-fg-muted">{JOIN_MODE_DESC[m]}</span></span></label>)}
  </fieldset>
}

export function CreateCommunity({ actor }: { actor: CommunityActor | null }) {
  const { list } = useCommunityList(actor), navigate = useNavigate(), { notify } = useToast()
  const [form, setForm] = useState({ name: '', description: '', rules: DEFAULT_RULES, join_mode: 'approval' as CommunityJoinMode, moderated: true })
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const owned = actor ? list?.find(c => c.owner_id === actor.id) : undefined
  const crumbs = <nav aria-label="Đường dẫn" className="pt-6 text-sm text-fg-muted"><Link to="/communities" className="hover:text-fg">Cộng đồng</Link> / <span className="text-fg">Tạo cộng đồng</span></nav>
  if (!actor) return <div className="mx-auto max-w-2xl space-y-4">{crumbs}<section className={cn(panel, 'space-y-3')}>
    <p className="text-fg-muted">Đăng nhập để tạo cộng đồng, hẹn kèo và mời thành viên.</p><ButtonLink to={loginHref('login', '/communities/new')}>Đăng nhập để tiếp tục</ButtonLink></section></div>
  if (owned) return <div className="mx-auto max-w-2xl space-y-4">{crumbs}<section className={cn(panel, 'space-y-3')}><Badge tone="waiting">Đã đạt giới hạn chủ cộng đồng</Badge>
    <h2 className="text-2xl font-bold break-words">Bạn đang là chủ của {owned.name}</h2>
    <p className="text-fg-muted">Mỗi tài khoản chỉ làm chủ một cộng đồng. Bạn có thể tiếp tục quản lý cộng đồng hiện tại.</p>
    <div className="flex flex-wrap gap-2"><ButtonLink to={`/communities/${owned.id}`}>Vào {owned.name}</ButtonLink><ButtonLink to="/communities" variant="outline">Về danh sách</ButtonLink></div></section></div>
  const submit = async () => {
    if (form.name.trim().length < 3) { setError('Tên cộng đồng cần từ 3 đến 80 ký tự.'); return }
    setBusy(true); setError('')
    try { const id = await createCommunity(actor, form); notify('Đã tạo cộng đồng.'); navigate(`/communities/${id}?welcome=1`) }
    catch (e) { setError(communityErrorText(e)) } finally { setBusy(false) }
  }
  return <div className="creation-fields space-y-4">
    <div className="creation-preview tq-art-panel">
      <ArtBackdrop placement="community-create"/>
      <Monogram name={form.name.trim() || 'Cộng đồng'} large/>
      <strong>{form.name.trim() || 'Tên cộng đồng'}</strong>
      <span>{JOIN_MODE_LABEL[form.join_mode]}</span>
    </div>
    <p className="text-fg-muted">Mỗi tài khoản làm chủ tối đa một cộng đồng.</p>
    <form className={cn(panel, 'space-y-4')} noValidate onSubmit={e => { e.preventDefault(); void submit() }}>
      {error && <p role="alert" className="rounded-btn bg-danger-bg p-3 text-sm text-danger">{error}</p>}
      <label className="block space-y-2"><span className="font-semibold">Tên cộng đồng</span><input className={field} required maxLength={COMMUNITY_LIMITS.name} placeholder="Ví dụ: Hội Custom Tối Thứ Sáu" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block space-y-2"><span className="font-semibold">Mô tả ngắn</span><textarea className={field} rows={2} maxLength={COMMUNITY_LIMITS.description} placeholder="Giới thiệu ngắn về lịch chơi và tinh thần của cộng đồng..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      <label className="block space-y-2"><span className="font-semibold">Nội quy cộng đồng</span><textarea className={field} rows={4} maxLength={COMMUNITY_LIMITS.rules} value={form.rules} onChange={e => setForm({ ...form, rules: e.target.value })} />
        <span className="block text-sm text-fg-muted">Đã điền sẵn mẫu, có thể chỉnh sửa lại.</span></label>
      <JoinModeField value={form.join_mode} onChange={join_mode => setForm({ ...form, join_mode })} />
      <label className="flex gap-2"><input type="checkbox" checked={form.moderated} onChange={e => setForm({ ...form, moderated: e.target.checked })} /><span>Duyệt bài viết của thành viên trước khi hiện lên bảng tin</span></label>
      <div className="flex justify-end gap-2 border-t border-line pt-4"><ButtonLink to="/communities" variant="ghost">Hủy</ButtonLink><Button type="submit" disabled={busy}>Tạo cộng đồng</Button></div>
    </form>
  </div>
}
