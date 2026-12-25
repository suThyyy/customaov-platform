import { useDecision } from '../../ui/useDecision'
import { useState } from 'react'
import { Heart, MessageSquare } from 'lucide-react'
import { COMMUNITY_LIMITS, type CommunityAction, type CommunityActor, type CommunityPost, type CommunitySnapshot } from '../../../api/communityTypes'
import { cn } from '../../../lib/cn'
import { useAppConfig } from '../../../platform/store'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Pagination } from '../../ui/Pagination'
import { Badge } from '../../ui/primitives'
import { usePage } from '../../ui/usePage'
import { field, panel } from './CommunityList'
import { useSendReport } from './useSendReport'
import { ago, isManagerRole, nameOf } from './communityUi'

type Run = (action: CommunityAction, ok?: string) => Promise<boolean>
type Op = Extract<CommunityAction, { type: 'moderate_post' }>['op']

export function FeedTab({ snap, actor, run, busy }: { snap: CommunitySnapshot; actor: CommunityActor | null; run: Run; busy: boolean }) {
  const manager = isManagerRole(snap.my_role)
  const [body, setBody] = useState(''), [announce, setAnnounce] = useState(false), [open, setOpen] = useState(false)
  const [reporting, setReporting] = useState<CommunityPost | null>(null), [comment, setComment] = useState<string | null>(null)
  const { items: shown, list, pager } = usePage<CommunityPost, HTMLDivElement>(snap.posts, 10)
  const postLimit = useAppConfig().settings.post, sendReport = useSendReport()
  const post = async () => {
    if (!body.trim()) return
    const pending = snap.moderated && !manager
    if (await run({ type: 'create_post', body: body.trim(), announcement: manager && announce }, pending ? 'Đã gửi bài, đang chờ duyệt.' : 'Đã đăng bài.')) { setBody(''); setAnnounce(false); setOpen(false) }
  }
  return <div className="space-y-4">
    {snap.my_role && <section className={cn(panel, 'space-y-3')} aria-label="Đăng bài">
      {!open ? <button type="button" onClick={() => setOpen(true)} className={cn(field, 'text-left text-fg-muted')}>Chia sẻ điều gì đó với cộng đồng…</button> : <>
        <label className="block"><span className="sr-only">Nội dung bài viết</span>
          <textarea autoFocus className={field} rows={4} maxLength={postLimit} value={body} onChange={e => setBody(e.target.value)} placeholder="Chia sẻ điều gì đó với cộng đồng…" /></label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-fg-muted">{body.length}/{postLimit}{snap.moderated && !manager ? ' · Bài sẽ hiện sau khi được duyệt' : ''}</span>
          {manager && <label className="flex gap-2 text-sm"><input type="checkbox" checked={announce} onChange={e => setAnnounce(e.target.checked)} />Đăng là thông báo (tự ghim)</label>}
        </div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => { setOpen(false); setBody('') }}>Hủy</Button><Button variant="outline" disabled={busy || !body.trim() || body.trim().length > postLimit} onClick={() => void post()}>Đăng bài</Button></div>
      </>}
    </section>}
    {!snap.posts.length ? <div className={cn(panel, 'space-y-2 text-center')}><h2 className="text-lg font-semibold">Chưa có bài viết nào</h2><p className="text-fg-muted">Hãy là người đầu tiên chia sẻ với cộng đồng.</p></div>
      : <div ref={list} className="scroll-mt-24 space-y-4">{shown.map(p => <PostCard key={p.id} snap={snap} post={p} uid={actor?.id} manager={manager} run={run} busy={busy} onReport={() => setReporting(p)} onReportComment={setComment} />)}</div>}
    <Pagination label="Phân trang bài viết" {...pager} />
    {comment && <ReportDialog title="Báo cáo bình luận" hint="Super Admin của CustomAOV sẽ xem báo cáo của bạn." busy={sendReport.busy} onClose={() => setComment(null)}
      onSend={async reason => { if (await sendReport.send('comment', comment, reason)) setComment(null) }} />}
    {reporting && <ReportDialog title="Báo cáo bài viết" hint="Chủ và quản trị viên cộng đồng sẽ xem báo cáo của bạn." busy={busy} onClose={() => setReporting(null)} onSend={async reason => { if (await run({ type: 'report_post', post_id: reporting.id, reason }, 'Đã gửi báo cáo cho quản trị viên.')) setReporting(null) }} />}
  </div>
}

function PostCard({ snap, post: p, uid, manager, run, busy, onReport, onReportComment }: {
  snap: CommunitySnapshot; post: CommunityPost; uid?: string; manager: boolean; run: Run; busy: boolean; onReport: () => void; onReportComment: (id: string) => void
}) {
  const [showComments, setShowComments] = useState(false), [comment, setComment] = useState('')
  const decision = useDecision(p.id + ':' + snap.version)
  const mod = async (op: Op, ok: string) => {
    if (op === 'delete' && await decision.ask({title: p.status === 'pending' ? 'Rút bài đang chờ?' : 'Xóa bài viết?', body: p.body, action: p.status === 'pending' ? 'Rút bài' : 'Xóa bài', danger:true}) === null) return
    await run({ type: 'moderate_post', post_id: p.id, op }, ok)
  }
  const mine = p.author_id === uid, published = p.status === 'published'
  return <article className={cn(panel, 'space-y-3', p.pinned && 'border-gold/40', p.status !== 'published' && 'border-dashed')}>
    {decision.panel}
    <div className="flex flex-wrap items-center gap-2">
      <strong className="break-words">{nameOf(snap, p.author_id)}</strong><span className="text-sm text-fg-muted">{ago(p.created_at)}</span>
      {p.announcement && <Badge tone="gold-outline">Thông báo</Badge>}{p.pinned && !p.announcement && <Badge tone="gold-outline">Đã ghim</Badge>}
      {p.status === 'pending' && <Badge tone="waiting">Chờ duyệt</Badge>}{p.status === 'hidden' && <Badge>Đã ẩn</Badge>}
      {manager && p.reports.length > 0 && <Badge tone="danger">{p.reports.length} báo cáo</Badge>}
    </div>
    <p className="whitespace-pre-line break-words">{p.body}</p>
    {manager && p.reports.length > 0 && <ul className="space-y-1 rounded-btn bg-danger-bg p-3 text-sm">{p.reports.map(r => <li key={r.user_id}><strong>{nameOf(snap, r.user_id)}:</strong> {r.reason}</li>)}</ul>}
    {published && <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
      <Button size="sm" variant="ghost" aria-pressed={p.liked_by_me} disabled={busy || !snap.my_role} className={cn(p.liked_by_me && 'text-danger')}
        leftIcon={<Heart size={16} aria-hidden fill={p.liked_by_me ? 'currentColor' : 'none'} />} onClick={() => void run({ type: 'like_post', post_id: p.id, like: !p.liked_by_me })}>
        {p.like_count} <span className="sr-only">lượt thích</span></Button>
      <Button size="sm" variant="ghost" aria-expanded={showComments} leftIcon={<MessageSquare size={16} aria-hidden />} onClick={() => setShowComments(v => !v)}>{p.comments.length} bình luận</Button>
      {!mine && snap.my_role && (p.reports.some(r => r.user_id === uid) ? <span className="text-sm text-fg-muted">Đã báo cáo</span> : <Button size="sm" variant="ghost" onClick={onReport}>Báo cáo</Button>)}
    </div>}
    {(manager || mine) && <div className="flex flex-wrap gap-2">
      {manager && p.status === 'pending' && <><Button size="sm" variant="outline" disabled={busy} onClick={() => mod('approve', 'Đã duyệt bài.')}>Duyệt</Button><Button size="sm" variant="ghost" className="text-danger" disabled={busy} onClick={() => mod('reject', 'Đã từ chối bài.')}>Từ chối</Button></>}
      {manager && published && <Button size="sm" variant="ghost" disabled={busy} onClick={() => mod(p.pinned ? 'unpin' : 'pin', p.pinned ? 'Đã bỏ ghim.' : 'Đã ghim bài.')}>{p.pinned ? 'Bỏ ghim' : 'Ghim'}</Button>}
      {manager && published && p.reports.length > 0 && <Button size="sm" variant="ghost" disabled={busy} onClick={() => mod('dismiss_reports', 'Đã bỏ qua báo cáo.')}>Bỏ qua báo cáo</Button>}
      {manager && published && <Button size="sm" variant="ghost" disabled={busy} onClick={() => mod('hide', 'Đã ẩn bài.')}>Ẩn</Button>}
      {manager && p.status === 'hidden' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => mod('unhide', 'Đã hiện lại bài.')}>Hiện lại</Button>}
      {(mine || manager) && p.status !== 'pending' && <Button size="sm" variant="ghost" className="text-danger" disabled={busy} onClick={() => mod('delete', 'Đã xóa bài.')}>Xóa</Button>}
      {mine && !manager && p.status === 'pending' && <Button size="sm" variant="ghost" className="text-danger" disabled={busy} onClick={() => mod('delete', 'Đã rút bài.')}>Rút bài</Button>}
    </div>}
    {showComments && published && <div className="space-y-3 border-t border-line pt-3">
      {p.comments.map(c => <div key={c.id} className="flex min-w-0 items-start justify-between gap-2 rounded-btn bg-surface-2 p-3">
        <p className="min-w-0 text-sm break-words"><strong>{nameOf(snap, c.author_id)}</strong> <span className="text-fg-muted">· {ago(c.created_at)}</span><br />{c.body}</p>
        <span className="flex shrink-0">
          {snap.my_role && c.author_id !== uid && <Button size="sm" variant="ghost" aria-label={`Báo cáo bình luận của ${nameOf(snap, c.author_id)}`} onClick={() => onReportComment(c.id)}>Báo cáo</Button>}
          {(c.author_id === uid || manager) && <Button size="sm" variant="ghost" className="text-danger" aria-label={`Xóa bình luận của ${nameOf(snap, c.author_id)}`} disabled={busy}
            onClick={async () => { if (await decision.ask({title:'Xóa bình luận?',body:c.body,action:'Xóa bình luận',danger:true}) !== null) await run({ type: 'delete_comment', post_id: p.id, comment_id: c.id }, 'Đã xóa bình luận.') }}>Xóa</Button>}
        </span>
      </div>)}
      {snap.my_role && <form className="flex gap-2" onSubmit={async e => { e.preventDefault(); if (comment.trim() && await run({ type: 'comment', post_id: p.id, body: comment.trim() })) setComment('') }}>
        <label className="min-w-0 flex-1"><span className="sr-only">Viết bình luận</span><input className={cn(field, 'h-10 py-0')} maxLength={COMMUNITY_LIMITS.comment} placeholder="Viết bình luận…" value={comment} onChange={e => setComment(e.target.value)} /></label>
        <Button type="submit" variant="outline" disabled={busy || !comment.trim()}>Gửi</Button></form>}
    </div>}
  </article>
}


export function ReportDialog({ title, hint, busy, onClose, onSend }: { title: string; hint: string; busy: boolean; onClose: () => void; onSend: (reason: string) => void }) {
  const reasons = ['Quảng cáo hoặc lừa đảo', 'Ngôn từ xúc phạm', 'Không liên quan đến cộng đồng']
  const [reason, setReason] = useState(reasons[0]), [other, setOther] = useState('')
  const text = reason === 'other' ? other.trim() : reason
  return <Modal open onClose={onClose} title={title}>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (text) onSend(text) }}>
      <p className="text-sm text-fg-muted">{hint}</p>
      {[...reasons, 'other'].map(r => <label key={r} className="flex gap-2"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />{r === 'other' ? 'Lý do khác' : r}</label>)}
      {reason === 'other' && <label className="block"><span className="sr-only">Lý do</span><input className={field} maxLength={COMMUNITY_LIMITS.report} value={other} onChange={e => setOther(e.target.value)} placeholder="Nhập lý do" /></label>}
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Hủy</Button><Button type="submit" variant="outline" disabled={busy || !text}>Gửi báo cáo</Button></div>
    </form>
  </Modal>
}
