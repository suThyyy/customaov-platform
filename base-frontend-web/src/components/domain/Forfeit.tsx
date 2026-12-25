import { useCallback, useState } from 'react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { forfeitScore } from '../../platform/forfeit'

interface Props {
  names: [string, string]
  score: { a: number; b: number }
  bestOf: number
  live?: boolean
  disabled?: boolean
  onConfirm: (loser: 'a' | 'b', reason: string) => void
}

export function Forfeit({ names, score, bestOf, live, disabled, onConfirm }: Props) {
  const [open, show] = useState(false)
  const [loser, set] = useState<'' | 'a' | 'b'>('')
  const [reason, explain] = useState('')
  const close = useCallback(() => { show(false); set(''); explain('') }, [])
  const official = loser && forfeitScore(bestOf, score, loser)
  const field = 'w-full rounded-btn border border-line-strong bg-surface-2 p-3 text-fg'
  return <>
    <Button variant="ghost" className="justify-self-end text-danger" disabled={disabled} onClick={() => show(true)}>Xử thua</Button>
    <Modal open={open} title="Xác nhận xử thua" onClose={close}>
      <div className="grid gap-4">
        <label className="grid gap-2">Đội bị xử thua
          <select className={field} value={loser} onChange={e => set(e.target.value as typeof loser)}>
            <option value="">Chọn đội</option>
            <option value="a">{names[0]}</option>
            <option value="b">{names[1]}</option>
          </select>
        </label>
        <label className="grid gap-2">Lý do
          <textarea required className={field} value={reason} onChange={e => explain(e.target.value)} />
        </label>
        <div aria-live="polite">
          <p>Tỉ số thực tế · {score.a} – {score.b}</p>
          {official && <p className="font-semibold">Tỉ số chính thức · {official.a} – {official.b}</p>}
          <p>Trận sẽ kết thúc ngay.{live && ' Ván đang chơi sẽ bị hủy.'}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={close}>Hủy</Button>
          <Button variant="outline" className="text-danger" disabled={disabled || !loser || !reason.trim()}
            onClick={() => loser && onConfirm(loser, reason.trim())}>Xác nhận xử thua</Button>
        </div>
      </div>
    </Modal>
  </>
}
