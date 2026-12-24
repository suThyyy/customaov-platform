import { useCallback, useState, type ReactNode } from 'react'
import type { AdminConfig } from '../../api/platformAdmin'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/primitives'
import { useToast } from '../../context/AppContext'
import { CONFIG_NAME, diffConfig, type ConfigKey } from '../../platform/config'
import { describeChanges } from '../../platform/describe'
import { when } from './shared'
import { useDraft, useDrafts, type DraftKey } from './useDrafts'
import { ActionDialog, Changes, list, Note, row } from './ui'

/** Waits for the published copy; every editing screen starts from it. */
export function ConfigReady({ k, children }: { k: DraftKey; children: ReactNode }) {
  const { published, error } = useDraft(k), { reload } = useDrafts()
  return <>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-danger/40 bg-danger-bg p-4 text-sm text-danger"><p>{error}</p><Button variant="outline" onClick={() => void reload(k)}>Tải lại</Button></div>}
    {published ? children : !error && <p role="status" className="py-8 text-center text-sm text-fg-muted">Đang tải…</p>}
  </>
}

export function DraftBar({ k }: { k: DraftKey }) {
  const { changes, problems } = useDraft(k), { apply, discard } = useDrafts(), { notify } = useToast()
  const [open, setOpen] = useState<'review' | 'discard' | null>(null)
  const close = useCallback(() => setOpen(null), [])
  if (!changes.length) return null
  return <>
    <div role="status" className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-card bg-gold px-4 py-2 text-sm font-semibold text-gold-ink">
      <span>{changes.length} thay đổi chưa áp dụng{problems.length > 0 && ` · ${problems.length} chỗ cần sửa`}</span>
      <span className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-btn border border-gold-ink/40 px-4" onClick={() => setOpen('discard')}>Bỏ thay đổi</button>
        <button type="button" className="min-h-11 rounded-btn bg-bg px-4 text-fg" onClick={() => setOpen('review')}>Xem và áp dụng</button></span>
    </div>
    {open === 'discard' && <ActionDialog title="Bỏ thay đổi?" confirm="Bỏ thay đổi" danger onClose={close} onRun={() => { discard(k); notify('Đã bỏ thay đổi.') }}>
      <p className="text-sm">{changes.length} thay đổi {CONFIG_NAME[k]} chưa áp dụng sẽ mất.</p></ActionDialog>}
    {open === 'review' && (problems.length
      ? <Modal open onClose={close} title="Chưa áp dụng được" placement="sheet"><p className="text-sm">Sửa các chỗ sau rồi thử lại:</p>
        <ul className="my-4 space-y-2 rounded-btn border border-gold/40 bg-gold-tint p-3 text-sm">{problems.slice(0, 8).map(p => <li key={p}>{p}</li>)}{problems.length > 8 && <li>Và {problems.length - 8} chỗ khác.</li>}</ul>
        <div className="flex justify-end"><Button size="lg" variant="outline" onClick={close}>Đóng</Button></div></Modal>
      : <ActionDialog title={`Áp dụng ${changes.length} thay đổi ${CONFIG_NAME[k]}?`} confirm="Áp dụng" reason onClose={close}
        onRun={async why => { const version = await apply(k, why); notify('Đã áp dụng.', `Phiên bản ${version}.`) }}>
        <Changes rows={describeChanges(changes)} className="max-h-72 overflow-y-auto rounded-btn bg-surface-2 p-3" />
        <p className="text-sm text-fg-muted">Người chơi thấy ở lần tải trang kế tiếp, web đang mở thì sau khoảng 5 phút. Có thể quay lại phiên bản cũ bất kỳ lúc nào.</p></ActionDialog>)}
  </>
}

export function Versions<K extends ConfigKey>({ config, dirty, describe, onRollback }: {
  config: AdminConfig<K>; dirty?: boolean; describe?: (from: AdminConfig<K>['value'], to: AdminConfig<K>['value']) => ReactNode; onRollback: (to: number, reason: string) => Promise<number>
}) {
  const [target, setTarget] = useState<number | null>(null), { notify } = useToast()
  const close = useCallback(() => setTarget(null), [])
  const chosen = config.revisions.find(r => r.version === target), changes = chosen ? diffConfig(config.value, chosen.value) : []
  return <section className="space-y-3"><h2 className="text-base font-semibold">Phiên bản</h2>
    <ul className={list}>{config.revisions.map(r => <li key={r.version} className={row}>
      <div className="min-w-0 text-sm"><p className="flex flex-wrap items-center gap-2 font-semibold">Phiên bản {r.version}{r.version === config.version && <Badge tone="success">Đang dùng</Badge>}</p>
        <p className="break-words text-fg-muted">{when(r.created_at)} · {r.actor_name} · {r.note}</p></div>
      {r.version !== config.version && <Button variant="outline" size="lg" aria-label={`Quay lại phiên bản ${r.version}`} onClick={() => setTarget(r.version)}>Quay lại bản này</Button>}</li>)}</ul>
    {chosen && (changes.length
      ? <ActionDialog title={`Quay lại phiên bản ${chosen.version}?`} confirm="Quay lại bản này" reason onClose={close}
        onRun={async why => { const version = await onRollback(chosen.version, why); notify(`Đã quay lại nội dung phiên bản ${chosen.version}.`, `Phiên bản ${version}.`) }}>
        {describe ? describe(config.value, chosen.value) : <Changes rows={describeChanges(changes)} className="max-h-72 overflow-y-auto rounded-btn bg-surface-2 p-3" />}
        {dirty && <Note warn>Các thay đổi chưa áp dụng sẽ bị bỏ.</Note>}
        <p className="text-sm text-fg-muted">Tạo thành một phiên bản mới, lịch sử vẫn giữ đủ.</p></ActionDialog>
      : <Modal open onClose={close} title={`Phiên bản ${chosen.version}`} placement="sheet"><p className="text-sm">Phiên bản này giống bản đang dùng.</p>
        <div className="mt-4 flex justify-end"><Button size="lg" variant="outline" onClick={close}>Đóng</Button></div></Modal>)}
  </section>
}
export function DraftVersions({ k }: { k: DraftKey }) {
  const { published, changes } = useDraft(k), { rollback } = useDrafts()
  return published && <Versions config={published} dirty={changes.length > 0} onRollback={(to, why) => rollback(k, to, why)} />
}
