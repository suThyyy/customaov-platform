import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'

type Decision = { title: string; body: ReactNode; action: string; reason?: boolean; danger?: boolean }

export function useDecision(scope: string) {
  const [dialog, show] = useState<Decision>()
  const pending = useRef<((answer: string | null) => void) | null>(null)
  const finish = useCallback((answer: string | null) => {
    const resolve = pending.current
    pending.current = null
    show(undefined)
    resolve?.(answer)
  }, [])
  const cancel = useCallback(() => finish(null), [finish])
  useEffect(() => cancel, [cancel, scope])
  const ask = (options: Decision) => new Promise<string | null>(resolve => {
    if (pending.current) return resolve(null)
    pending.current = resolve
    show(options)
  })
  const panel = dialog && <Modal placement="sheet" title={dialog.title} open onClose={cancel}>
    <form className="space-y-4 break-words" onSubmit={event => {
      event.preventDefault()
      event.stopPropagation()
      finish(String(new FormData(event.currentTarget).get('reason') ?? '').trim())
    }}>
      <div className="text-sm text-fg-muted">{dialog.body}</div>
      {dialog.reason && <label className="block">Lý do từ chối (nếu có)
        <textarea name="reason" data-autofocus rows={3} className="mt-2 w-full rounded-btn border border-line bg-surface-2 p-3"/>
      </label>}
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 bg-surface py-2">
        <Button type="button" variant="ghost" onClick={cancel}>Quay lại</Button>
        <Button type="submit" variant={dialog.danger ? 'outline' : 'primary'} className={dialog.danger ? 'border-danger text-danger' : ''}>{dialog.action}</Button>
      </div>
    </form>
  </Modal>
  return { ask, panel }
}
