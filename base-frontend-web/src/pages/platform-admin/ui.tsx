import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { adminErrorText } from '../../api/platformAdmin'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { cn } from '../../lib/cn'
import type { Row } from '../../platform/describe'
import { InputError, type Loaded } from './shared'

export const input = 'min-h-11 w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 px-3 py-2 text-base text-fg placeholder:text-fg-muted aria-invalid:border-danger'
export const list = 'min-w-0 divide-y divide-line overflow-hidden rounded-card bg-surface'
export const row = 'flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-3'
export const chip = 'min-h-11 rounded-btn border border-line px-3 text-sm font-medium text-fg-muted aria-pressed:border-team-blue aria-pressed:bg-surface-2 aria-pressed:text-fg'

export function Head({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0"><h1>{title}</h1><p className="mt-1 max-w-[62ch] text-sm text-fg-muted">{description}</p></div>{children}</div>
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-2 text-sm font-medium"><span className="block">{label}</span>{children}{hint && <small className="block text-xs font-normal text-fg-muted">{hint}</small>}</label>
}
export function Switch({ label, hint, checked, onChange, compact }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void; compact?: boolean }) {
  return <label className={cn('flex min-h-11 cursor-pointer items-center gap-4 text-sm', !compact && 'justify-between')}>
    <span className={compact ? 'sr-only' : 'min-w-0'}><strong className="block font-semibold break-words">{label}</strong>{hint && <span className="block text-fg-muted">{hint}</span>}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)}
      className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full border border-line-strong bg-surface-3 transition-colors after:absolute after:top-1/2 after:left-1 after:size-4 after:-translate-y-1/2 after:rounded-full after:bg-fg-muted after:transition-transform after:content-[''] checked:border-success checked:bg-success checked:after:translate-x-5 checked:after:bg-bg" /></label>
}
export function Changes({ rows, className }: { rows: Row[]; className?: string }) {
  return <ul className={cn('space-y-2 text-sm', className)}>{rows.map(([label, from, to], i) => <li key={i} className="min-w-0 break-words">
    <span className="block text-fg-muted">{label}</span><Change from={from} to={to} /></li>)}</ul>
}
export function Change({ from, to }: { from: string; to: string }) {
  return <span className="break-words"><span className="sr-only">Từ </span><del className="text-fg-muted decoration-danger">{from}</del> <span aria-hidden>→</span><span className="sr-only"> thành </span> <ins className="font-semibold text-success no-underline">{to}</ins></span>
}
export function Note({ warn, children }: { warn?: boolean; children: ReactNode }) {
  return <div className={cn('rounded-btn p-3 text-sm break-words', warn ? 'border border-gold/40 bg-gold-tint' : 'bg-surface-2')}>{children}</div>
}
export function Empty({ children }: { children: ReactNode }) { return <p className="px-4 py-8 text-center text-sm text-fg-muted">{children}</p> }

export function Loadable<T>({ from, children }: { from: Loaded<T>; children: (data: T) => ReactNode }) {
  return <>
    {from.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
      <p>{from.data ? `Chưa tải lại được, đang hiện dữ liệu cũ. ${from.error}` : from.error}</p><Button variant="outline" onClick={() => void from.reload()}>Tải lại</Button></div>}
    {from.data ? <div aria-busy={from.loading} className="min-w-0 space-y-4">{children(from.data)}</div> : !from.error && <p role="status" className="py-8 text-center text-sm text-fg-muted">Đang tải…</p>}
  </>
}
export function More({ total, shown, loading, onMore }: { total: number; shown: number; loading: boolean; onMore: () => void }) {
  return shown < total ? <Button variant="outline" disabled={loading} onClick={onMore}>Xem thêm ({total - shown})</Button> : null
}

/* -------------------------------- Dialog ------------------------------- */

export function ActionDialog({ title, confirm, danger, reason, className, children, onRun, onClose }: {
  title: string; confirm: string; danger?: boolean
  /** Ask for a reason; a string replaces the placeholder. */
  reason?: boolean | string
  className?: string; children?: ReactNode; onRun: (reason: string) => Promise<void> | void; onClose: () => void
}) {
  const [why, setWhy] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const running = useRef(false), leave = useRef(onClose)
  useEffect(() => { leave.current = onClose })
  const close = useCallback(() => { if (!running.current) leave.current() }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (running.current) return
    if (reason && why.trim().length < 3) { setError('Nhập lý do, ít nhất 3 ký tự.'); return }
    running.current = true; setBusy(true); setError('')
    try { await onRun(why.trim()); running.current = false; leave.current() }
    catch (err) { running.current = false; setBusy(false); setError(err instanceof InputError ? err.message : adminErrorText(err)) }
  }
  return <Modal open onClose={close} title={title} placement="sheet" className={className}>
    <form className="space-y-4" onSubmit={e => void submit(e)} noValidate>
      {children}
      {reason && <Field label="Lý do"><textarea className={input} rows={3} maxLength={200} value={why} onChange={e => setWhy(e.target.value)} placeholder={reason === true ? 'Ghi ngắn gọn, sẽ lưu vào nhật ký' : reason} /></Field>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" size="lg" disabled={busy} onClick={close}>Hủy</Button>
        <Button type="submit" size="lg" variant={danger ? 'outline' : 'primary'} className={danger ? 'border-danger/60 text-danger hover:bg-danger-bg' : undefined} disabled={busy}>{busy ? 'Đang xử lý…' : confirm}</Button></div>
    </form>
  </Modal>
}
