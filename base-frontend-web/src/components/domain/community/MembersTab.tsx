import { useEffect, useState } from 'react'
import { communityErrorText, searchInvitable } from '../../../api/community'
import type { CommunityAction, CommunityActor, CommunityMember, CommunityPerson, CommunitySnapshot, CommunityTier } from '../../../api/communityTypes'
import { normalizeVi } from '../../../lib/text'
import { cn } from '../../../lib/cn'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Pagination } from '../../ui/Pagination'
import { Avatar, Badge } from '../../ui/primitives'
import { usePage } from '../../ui/usePage'
import { field, panel } from './CommunityList'
import { ago, isManagerRole, laneName, leaderboard, nameOf, rankName, ROLE_LABEL } from './communityUi'

type Run = (action: CommunityAction, ok?: string) => Promise<boolean>
const TIERS: CommunityTier[] = [1, 2, 3, 4, 5]
const facts = (p: CommunityPerson) => [rankName(p.rank), laneName(p.lane)].filter(Boolean).join(' · ') || 'Chưa cập nhật rank, đường'

export function MembersTab({ snap, actor, run, busy, onLeave }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean; onLeave: () => void }) {
  const manager = isManagerRole(snap.my_role), uid = actor?.id
  const [query, setQuery] = useState(''), [managing, setManaging] = useState<CommunityMember | null>(null)
  const [role, filterRole] = useState('')
  const [tier, filterTier] = useState('')
  const [profile, preview] = useState<CommunityMember>()
  const q = normalizeVi(query.trim())
  const order = { owner: 0, admin: 1, member: 2 }
  const members = snap.members.filter(m => (!role || m.role === role) && (!tier || String(m.tier) === tier)).filter(m => !q || normalizeVi(`${m.display_name} ${m.handle}`).includes(q))
    .sort((a, b) => order[a.role] - order[b.role] || (a.tier ?? 9) - (b.tier ?? 9) || a.display_name.localeCompare(b.display_name, 'vi'))
  const { items: shown, list, pager } = usePage<CommunityMember, HTMLUListElement>(members, 20, q + role + tier)
  return <div className="space-y-4">
    {manager && snap.requests.length > 0 && <section aria-label="Yêu cầu tham gia chờ duyệt" className={cn(panel, 'space-y-3')}>
      <h2 className="text-lg font-semibold">Yêu cầu chờ duyệt ({snap.requests.length})</h2>
      {snap.requests.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div className="min-w-0"><p className="font-semibold break-words">{r.display_name}</p><p className="text-sm text-fg-muted">{facts(r)} · {ago(r.created_at)}</p></div>
        <div className="flex gap-2"><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ type: 'decide_request', request_id: r.id, approve: false }, 'Đã từ chối yêu cầu.')}>Từ chối</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void run({ type: 'decide_request', request_id: r.id, approve: true }, `Đã duyệt ${r.display_name}.`)}>Duyệt</Button></div>
      </div>)}
    </section>}
    {manager && <InvitePanel snap={snap} actor={actor} run={run} busy={busy} />}
    <section className={cn(panel, 'space-y-3')}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Thành viên ({snap.members.length})</h2>
        <label className="min-w-0 md:w-64"><span className="sr-only">Tìm thành viên</span><input type="search" className={cn(field, 'h-10 py-0')} placeholder="Tìm thành viên…" value={query} onChange={e => setQuery(e.target.value)} /></label></div>
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Vai trò" className={field} value={role} onChange={e => filterRole(e.target.value)}>
          <option value="">Mọi vai trò</option>{Object.entries(ROLE_LABEL).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Tier" className={field} value={tier} onChange={e => filterTier(e.target.value)}>
          <option value="">Mọi Tier</option><option value="null">Chưa xếp Tier</option>{TIERS.map(t => <option key={t} value={t}>Tier {t}</option>)}
        </select>
      </div>
      {profile && <Modal open placement="sheet" title={profile.display_name} onClose={() => preview(undefined)}>
        <p>{ROLE_LABEL[profile.role]} · {profile.tier ? 'Tier ' + profile.tier : 'Chưa xếp Tier'}</p>
        <p>{facts(profile)}</p><p>Gia nhập {new Date(profile.joined_at).toLocaleDateString('vi-VN')}</p>
      </Modal>}
      {!members.length && <p className="text-fg-muted">Không có thành viên khớp “{query.trim()}”.</p>}
      <ul ref={list} className="scroll-mt-24 divide-y divide-line">{shown.map(m => <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <Avatar seed={m.user_id} name={m.display_name} alt="" size={40} />
        <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-2 font-semibold"><button className="break-words text-left hover:text-gold" onClick={() => preview(m)}>{m.display_name}</button>
          {m.role !== 'member' && <Badge tone={m.role === 'owner' ? 'gold-outline' : 'success'}>{ROLE_LABEL[m.role]}</Badge>}{m.user_id === uid && <Badge>Bạn</Badge>}</p>
          <p className="text-sm text-fg-muted">{m.tier ? `Tier ${m.tier} · ` : ''}{facts(m)}</p></div>
        {manager && m.user_id !== uid && m.role !== 'owner' && <Button size="sm" variant="ghost" onClick={() => setManaging(m)} aria-label={`Quản lý ${m.display_name}`}>Quản lý</Button>}
        {manager && m.user_id === uid && <Button size="sm" variant="ghost" onClick={() => setManaging(m)} aria-label="Xếp Tier cho bạn">Xếp Tier</Button>}
      </li>)}</ul>
      <Pagination label="Phân trang thành viên" {...pager} />
      {snap.my_role && snap.my_role !== 'owner' && <div className="border-t border-line pt-3"><Button size="sm" variant="ghost" className="text-danger" onClick={onLeave}>Rời cộng đồng</Button></div>}
    </section>
    {managing && <ManageMember snap={snap} member={managing} self={managing.user_id === uid} run={run} busy={busy} onClose={() => setManaging(null)} />}
  </div>
}

function InvitePanel({ snap, actor, run, busy }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean }) {
  const [query, setQuery] = useState(''), [results, setResults] = useState<CommunityPerson[]>([]), [error, setError] = useState('')
  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    let active = true
    const t = window.setTimeout(() => searchInvitable(actor, snap.id, query).then(r => { if (active) { setResults(r); setError('') } }, e => active && setError(communityErrorText(e))), 200)
    return () => { active = false; window.clearTimeout(t) }
  }, [query, actor, snap.id, snap.version])
  return <section className={cn(panel, 'space-y-3')} aria-label="Mời thành viên">
    <h2 className="text-lg font-semibold">Mời thành viên</h2>
    <label className="block"><span className="sr-only">Tìm người chơi để mời</span><input type="search" className={field} placeholder="Tìm theo tên hoặc tên tài khoản…" value={query} onChange={e => setQuery(e.target.value)} /></label>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {query.trim() && !results.length && !error && <p className="text-sm text-fg-muted">Không tìm thấy người chơi phù hợp.</p>}
    {results.map(p => <div key={p.user_id} className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="font-semibold break-words">{p.display_name}</p><p className="text-sm text-fg-muted">@{p.handle} · {facts(p)}</p></div>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void run({ type: 'invite', user_id: p.user_id }, `Đã mời ${p.display_name}.`)}>Mời</Button></div>)}
    {snap.invites.length > 0 && <div className="space-y-2 border-t border-line pt-3"><p className="text-sm font-semibold">Lời mời đang chờ ({snap.invites.length})</p>
      {snap.invites.map(i => <div key={i.id} className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 text-sm break-words">{i.display_name} <span className="text-fg-muted">· {nameOf(snap, i.invited_by)} mời · {ago(i.created_at)}</span></p>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ type: 'revoke_invite', invite_id: i.id }, 'Đã thu hồi lời mời.')}>Thu hồi</Button></div>)}</div>}
  </section>
}

function ManageMember({ snap, member: m, self, run, busy, onClose }: { snap: CommunitySnapshot; member: CommunityMember; self: boolean; run: Run; busy: boolean; onClose: () => void }) {
  const owner = snap.my_role === 'owner'
  const [confirmKick, setConfirmKick] = useState(false)
  const act = async (action: CommunityAction, ok: string) => { if (await run(action, ok)) onClose() }
  return <Modal open onClose={onClose} title={m.display_name} placement="sheet">
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">{ROLE_LABEL[m.role]} · {facts(m)}</p>
      <fieldset><legend className="mb-2 font-semibold">Tier trong cộng đồng</legend><div className="flex flex-wrap gap-2">
        {TIERS.map(t => <Button key={t} size="sm" variant={m.tier === t ? 'gold-outline' : 'outline'} aria-pressed={m.tier === t} disabled={busy} onClick={() => void act({ type: 'set_tier', user_id: m.user_id, tier: t }, `Đã xếp ${m.display_name} vào Tier ${t}.`)}>Tier {t}</Button>)}
        {m.tier !== null && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act({ type: 'set_tier', user_id: m.user_id, tier: null }, 'Đã bỏ xếp Tier.')}>Bỏ Tier</Button>}</div>
        <p className="mt-2 text-sm text-fg-muted">Tier 1 mạnh nhất, Tier 5 mới chơi. Dùng khi chia đội theo Tier trong phòng kèo.</p></fieldset>
      {!self && <div className="space-y-2 border-t border-line pt-4">
        {owner && <Button variant="outline" className="w-full" disabled={busy} onClick={() => void act({ type: 'set_role', user_id: m.user_id, role: m.role === 'admin' ? 'member' : 'admin' }, m.role === 'admin' ? 'Đã gỡ quyền quản trị.' : 'Đã đặt làm quản trị viên.')}>{m.role === 'admin' ? 'Gỡ quyền quản trị' : 'Đặt làm quản trị viên'}</Button>}
        {(owner || m.role === 'member') && <Button variant="outline" className="w-full text-danger" onClick={() => setConfirmKick(true)}>Mời ra khỏi cộng đồng</Button>}
      </div>}
      {confirmKick && <div role="alertdialog" aria-label="Xác nhận" className="space-y-3 rounded-btn border border-danger/50 p-3">
        <p>Mời {m.display_name} ra khỏi cộng đồng? Đăng ký kèo của họ cũng bị hủy.</p>
        <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setConfirmKick(false)}>Thôi</Button>
          <Button size="sm" variant="outline" className="text-danger" disabled={busy} onClick={() => void act({ type: 'kick', user_id: m.user_id }, `Đã mời ${m.display_name} ra khỏi cộng đồng.`)}>Mời ra</Button></div>
      </div>}
    </div>
  </Modal>
}

export function RankingTab({ snap, uid }: { snap: CommunitySnapshot; uid?: string }) {
  const [period, setPeriod] = useState<'month' | 'all'>('month'), [sortBy, setSortBy] = useState<'wins' | 'games'>('wins')
  const now = new Date(), { rows, totalGames } = leaderboard(snap, period, sortBy, now)
  const myIndex = rows.findIndex(r => r.user_id === uid)
  const { items: shown, from, list, pager } = usePage<(typeof rows)[number], HTMLDivElement>(rows, 20, period + sortBy)
  const chip = (on: boolean) => cn('h-8 rounded-btn px-3 text-sm font-semibold', on ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg')
  if (!snap.sessions.length) return <div className={cn(panel, 'space-y-2 text-center')}><h2 className="text-lg font-semibold">Chưa có bảng xếp hạng</h2><p className="text-fg-muted">Bảng xếp hạng sẽ tự tính từ kết quả các kèo của cộng đồng.</p></div>
  return <section className={cn(panel, 'space-y-3')}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{period === 'month' ? `Tháng ${now.getMonth() + 1}/${now.getFullYear()}` : 'Toàn thời gian'}</h2>
      <div className="flex flex-wrap gap-2">
        <div role="group" aria-label="Khoảng thời gian" className="inline-flex rounded-btn border border-line p-1">{(['month', 'all'] as const).map(p => <button key={p} type="button" aria-pressed={period === p} className={chip(period === p)} onClick={() => setPeriod(p)}>{p === 'month' ? 'Tháng này' : 'Toàn thời gian'}</button>)}</div>
        <div role="group" aria-label="Sắp xếp" className="inline-flex rounded-btn border border-line p-1">{(['wins', 'games'] as const).map(s => <button key={s} type="button" aria-pressed={sortBy === s} className={chip(sortBy === s)} onClick={() => setSortBy(s)}>{s === 'wins' ? 'Số trận thắng' : 'Số trận đấu'}</button>)}</div>
      </div>
    </div>
    <p className="text-sm text-fg-muted">{totalGames} ván đã xác nhận. Kết quả do chủ phòng nhập, chưa xác minh từ game.</p>
    {!!rows.length && <ol className="grid gap-2 sm:grid-cols-3">{rows.slice(0,3).map((r,i) =>
      <li key={r.user_id} className="min-w-0 rounded-card border border-line bg-surface-2 p-3">
        <strong className="text-gold">#{i+1}</strong> <b className="break-words">{r.name}</b>
        <p className="text-sm">{r.wins} thắng · {r.games} trận · {r.rate}%</p>
      </li>)}</ol>}
    {!rows.length ? <p className="text-fg-muted">Tháng này chưa có kèo nào.</p> : <div ref={list} className="relative scroll-mt-24 overflow-x-auto">
      <table className="w-full min-w-0 text-sm"><thead><tr className="text-left text-fg-muted"><th className="py-2 pr-3 font-medium">#</th><th className="py-2 pr-3 font-medium">Thành viên</th><th className="py-2 pr-3 text-right font-medium">Thắng</th><th className="py-2 pr-3 text-right font-medium">Trận</th><th className="py-2 text-right font-medium">Tỷ lệ</th></tr></thead>
        <tbody>{shown.map((r, i) => <tr key={r.user_id} className={cn('border-t border-line', r.user_id === uid && 'bg-gold-tint')}>
          <td className="py-2 pr-3">{from + i + 1}</td><td className="py-2 pr-3 break-words">{r.name}{r.user_id === uid ? ' (Bạn)' : ''}</td><td className="py-2 pr-3 text-right">{r.wins}</td><td className="py-2 pr-3 text-right">{r.games}</td><td className="py-2 text-right">{r.rate}%</td></tr>)}</tbody></table>
    </div>}
    <Pagination label="Phân trang bảng xếp hạng" {...pager} />
    {myIndex >= 0 && <p className="sticky bottom-0 rounded-btn border border-gold/40 bg-surface-2 p-3 text-sm" aria-live="polite">Bạn đứng thứ {myIndex + 1} · {rows[myIndex].wins} thắng / {rows[myIndex].games} trận</p>}
  </section>
}
