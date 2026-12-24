import { useCallback, useState } from 'react'
import { platformAdmin, type AuditArea, type AuditEntry } from '../../api/platformAdmin'
import { describeChanges } from '../../platform/describe'
import { useDebounced, usePaged, when } from './shared'
import { Change, Changes, Empty, Field, Head, input, list, Loadable, More } from './ui'

const AREAS: ['all' | AuditArea, string][] = [['all', 'Tất cả'], ['acc', 'Tài khoản'], ['mod', 'Kiểm duyệt'], ['ann', 'Thông báo'], ['cat', 'Danh mục'], ['ui', 'Giao diện'], ['set', 'Cài đặt']]
export function AuditRow({ x }: { x: AuditEntry }) {
  return <li className="grid min-w-0 gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[132px_minmax(0,1fr)]">
    <div className="text-fg-muted"><time dateTime={x.at}>{when(x.at)}</time><span className="block break-words">{x.actor_name}</span></div>
    <div className="min-w-0 space-y-1"><strong className="block break-words">{x.summary}</strong>
      {(x.before || x.after) && <Change from={x.before ?? 'Trống'} to={x.after ?? 'Trống'} />}
      {x.changes.length > 0 && <Changes rows={describeChanges(x.changes)} />}
      {x.reason && <p className="break-words text-fg-muted">Lý do: {x.reason}</p>}</div></li>
}
export function Audit() {
  const [query, setQuery] = useState(''), [area, setArea] = useState<'all' | AuditArea>('all'), search = useDebounced(query.trim())
  const log = usePaged<AuditEntry>(useCallback((limit, offset) => platformAdmin.audit(search, area, limit, offset), [search, area]))
  return <>
    <Head title="Nhật ký" description="Mọi thao tác quản trị, mới nhất trước. Không ai sửa hay xóa được." />
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Tìm trong nhật ký"><input type="search" className={input} maxLength={80} value={query} onChange={e => setQuery(e.target.value)} placeholder="Tên người, lý do..." autoComplete="off" /></Field>
      <Field label="Loại thao tác"><select className={input} value={area} onChange={e => setArea(e.target.value as typeof area)}>{AREAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field></div>
    <Loadable from={log}>{page => <>{page.items.length ? <ul className={list}>{page.items.map(x => <AuditRow key={x.id} x={x} />)}</ul> : <div className={list}><Empty>Chưa có thao tác nào khớp.</Empty></div>}
      <More total={page.total} shown={page.items.length} loading={log.loading} onMore={log.more} /></>}</Loadable>
  </>
}
