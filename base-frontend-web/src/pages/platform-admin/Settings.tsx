import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { platformAdmin } from '../../api/platformAdmin'
import { maintenanceText } from '../../platform/notices'
import { Button } from '../../components/ui/Button'
import { Tabs } from '../../components/ui/Tabs'
import { useToast } from '../../context/AppContext'
import { FEATURES, LIMITS } from '../../platform/config'
import { refreshInbox } from '../../platform/inbox'
import { ConfigReady, DraftBar, DraftVersions } from './config'
import { useDraft } from './useDrafts'
import { typed, useLoad } from './shared'
import { ActionDialog, Field, Head, input, list, Loadable, Switch } from './ui'

type Tab = 'features' | 'limits' | 'maintenance'

export function SettingsScreen() {
  const [params, setParams] = useSearchParams(), asked = params.get('tab'), tab: Tab = asked === 'limits' || asked === 'maintenance' ? asked : 'features'
  const { draft, edit } = useDraft('settings')
  return <>
    <Head title="Cài đặt" description="Bật tắt tính năng, chỉnh giới hạn và bảo trì." />
    <DraftBar k="settings" />
    <Tabs<Tab> label="Mục cài đặt" idPrefix="settings" value={tab} onChange={t => setParams(t === 'features' ? {} : { tab: t }, { replace: true })} items={[{ id: 'features', label: 'Tính năng' }, { id: 'limits', label: 'Giới hạn' }, { id: 'maintenance', label: 'Bảo trì' }]} />
    <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`} className="min-w-0 space-y-6">
      {tab === 'maintenance' ? <MaintenancePanel /> : <ConfigReady k="settings">{draft && <>
        {tab === 'features' ? <ul className={list}>{FEATURES.map(([k, name, hint]) => <li key={k} className="px-4 py-3"><Switch label={name} hint={hint} checked={draft[k]} onChange={on => edit(d => ({ ...d, [k]: on }))} /></li>)}</ul>
          : <ul className={list}>{LIMITS.map(([k, name, unit, min, max]) => { const v = draft[k], bad = !Number.isInteger(v) || v < min || v > max; return <li key={k} className="px-4 py-3"><label className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0"><strong className="block">{name}</strong><span className={bad ? 'text-danger' : 'text-fg-muted'}>Từ {min} đến {max} {unit}</span></span>
            <span className="flex items-center gap-2"><span className="w-24"><input type="number" inputMode="numeric" min={min} max={max} step={1} className={`${input} text-right`} aria-invalid={bad} value={v} onChange={e => edit(d => ({ ...d, [k]: typed(e.target.value) }))} /></span><span className="w-12 text-fg-muted">{unit}</span></span></label></li> })}</ul>}
        <DraftVersions k="settings" /></>}</ConfigReady>}
    </div>
  </>
}

function MaintenancePanel() {
  const state = useLoad(useCallback(async () => ({ maintenance: (await platformAdmin.overview()).maintenance }), [])), [open, setOpen] = useState<'start' | 'stop' | null>(null)
  const [delay, setDelay] = useState('15'), [minutes, setMinutes] = useState('20'), { notify } = useToast()
  const run = (action: () => Promise<void>, done: string) => async () => { try { await action(); notify(done) } finally { void state.reload(); void refreshInbox() } }
  return <Loadable from={state}>{({ maintenance }) => <>
    <section className="space-y-3 rounded-card bg-surface p-4"><h2 className="text-lg font-semibold">{maintenance ? maintenanceText(maintenance, Date.now()) : 'Web đang hoạt động bình thường'}</h2>
      <p className="max-w-[62ch] text-fg-muted">Khi bảo trì, người chơi xem được nhưng không tạo hay sửa được gì. Trận đang đấu vẫn nhập được kết quả. Super Admin vẫn làm việc bình thường. Bảo trì không tự tắt, bạn phải bấm tắt.</p>
      {maintenance ? <Button size="lg" onClick={() => setOpen('stop')}>Tắt bảo trì</Button> : <Button size="lg" variant="outline" className="text-danger" onClick={() => setOpen('start')}>Bật bảo trì</Button>}</section>
    {open === 'start' && <ActionDialog title="Bật bảo trì" confirm="Bật bảo trì" danger reason onClose={() => setOpen(null)}
      onRun={why => run(() => platformAdmin.startMaintenance(Number(delay) as 0 | 15 | 30, Number(minutes) as 20 | 60 | 180, why), 'Đã bật bảo trì.')()}>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Bắt đầu"><select className={input} value={delay} onChange={e => setDelay(e.target.value)}><option value="15">Sau 15 phút</option><option value="30">Sau 30 phút</option><option value="0">Ngay bây giờ</option></select></Field>
        <Field label="Dự kiến kéo dài"><select className={input} value={minutes} onChange={e => setMinutes(e.target.value)}><option value="20">20 phút</option><option value="60">1 giờ</option><option value="180">3 giờ</option></select></Field></div></ActionDialog>}
    {open === 'stop' && <ActionDialog title="Tắt bảo trì?" confirm="Tắt bảo trì" onClose={() => setOpen(null)} onRun={run(() => platformAdmin.stopMaintenance(), 'Đã tắt bảo trì.')}><p>Người chơi tạo và sửa được trở lại ngay.</p></ActionDialog>}
  </>}</Loadable>
}
