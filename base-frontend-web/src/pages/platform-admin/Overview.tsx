import { useCallback } from 'react'
import { platformAdmin } from '../../api/platformAdmin'
import { maintenanceText } from '../../platform/notices'
import { ButtonLink } from '../../components/ui/Button'
import { CONFIG_NAME, FEATURES } from '../../platform/config'
import { AuditRow } from './Audit'
import { useDraft } from './useDrafts'
import { useLoad } from './shared'
import { Empty, Head, list, Loadable, row } from './ui'

const PATH = { settings: 'cai-dat', ui: 'giao-dien', catalog: 'danh-muc' } as const
export function Overview() {
  const overview = useLoad(useCallback(() => platformAdmin.overview(), [])), recent = useLoad(useCallback(() => platformAdmin.audit('', 'all', 4, 0), []))
  const settings = useDraft('settings'), ui = useDraft('ui'), catalog = useDraft('catalog')
  const drafts = [['settings', settings.changes.length], ['ui', ui.changes.length], ['catalog', catalog.changes.length]] as const
  const off = settings.published ? FEATURES.filter(([k]) => !settings.published!.value[k]).map(f => f[1]) : null
  return <>
    <Head title="Tổng quan" description="Việc đang chờ bạn và tình trạng của web lúc này." />
    <Loadable from={overview}>{o => {
      const todo = [
        ...(o.reports ? [{ key: 'reports', title: `${o.reports} báo cáo chờ xử lý`, text: 'Bài viết, bình luận và cộng đồng bị người chơi báo cáo.', to: 'kiem-duyet' }] : []),
        ...o.orphans.map(x => ({ key: x.id, title: x.kind === 'community' ? `${x.name} đang có Trưởng cộng đồng bị khóa` : `${x.name} cần người phụ trách mới`, text: x.kind === 'community' ? 'Chọn người phụ trách mới hoặc khóa cộng đồng.' : `${x.lead_name} đang bị khóa nên không điều hành được.`, to: `kiem-duyet?tab=${x.kind}` })),
        ...drafts.filter(d => d[1]).map(([key, n]) => ({ key, title: `${n} thay đổi ${CONFIG_NAME[key]} chưa áp dụng`, text: 'Người chơi vẫn đang thấy bản cũ.', to: PATH[key] })),
      ]
      return <>
        <section className="space-y-3"><h2 className="text-base font-semibold">Cần xử lý</h2><ul className={list}>{todo.length ? todo.map(t => <li key={t.key} className={row}><div className="min-w-0"><strong className="break-words">{t.title}</strong><p className="text-fg-muted">{t.text}</p></div>
          <ButtonLink size="lg" variant="outline" to={`/platform-admin/${t.to}`} aria-label={`Mở: ${t.title}`}>Mở</ButtonLink></li>) : <li><Empty>Không có việc nào đang chờ.</Empty></li>}</ul></section>
        <section className="space-y-3"><h2 className="text-base font-semibold">Đang có trên web</h2><p className="text-fg-muted">Đếm trực tiếp từ dữ liệu, không nhập tay.</p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-4 sm:grid-cols-5">{([['Tài khoản', o.counts.accounts], ['Admin', o.counts.admins], ['Cộng đồng', o.counts.communities], ['Phòng đang mở', o.counts.rooms], ['Giải đang chạy', o.counts.tournaments]] as const).map(([t, n]) => <div key={t}><dt className="text-fg-muted">{t}</dt><dd className="mt-1 text-stat">{n}</dd></div>)}</dl></section>
        <section className="space-y-3"><h2 className="text-base font-semibold">Đang áp dụng</h2><dl className="grid gap-x-8 gap-y-3 rounded-card bg-surface p-4 sm:grid-cols-[auto_minmax(0,1fr)] [&_dt]:text-fg-muted">
          <dt>Tính năng</dt><dd>{off === null ? 'Đang tải…' : off.length ? `Đang tắt: ${off.join(', ')}` : 'Bật tất cả'}</dd><dt>Thông báo</dt><dd className="break-words">{o.announcements.join(', ') || 'Không có'}</dd>
          <dt>Bảo trì</dt><dd>{o.maintenance ? maintenanceText(o.maintenance, Date.now()) : 'Không'}</dd><dt>Phiên bản</dt><dd>Cài đặt {o.versions.settings} · Danh mục {o.versions.catalog} · Giao diện {o.versions.ui}</dd></dl></section></>
    }}</Loadable>
    <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">Thao tác gần đây</h2><ButtonLink size="lg" variant="ghost" to="/platform-admin/nhat-ky">Xem nhật ký</ButtonLink></div>
      <Loadable from={recent}>{page => <ul className={list}>{page.items.length ? page.items.map(x => <AuditRow key={x.id} x={x} />) : <li><Empty>Chưa có thao tác nào.</Empty></li>}</ul>}</Loadable></section>
  </>
}
