import { useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  MAX_LINES, MAX_LINE_LENGTH, REST_MINUTES, cleanLines, readBreakLines, writeBreakLines,
  type BreakKind, type IntroMode, type StageKey, type StageRemoteProps,
} from './control'
import type { Scene } from './model'
import './stageRemote.css'

interface Choice<T> { value: T; label: string; title?: string }

const INTRO_CHOICES: readonly Choice<IntroMode>[] = [
  { value: 'full', label: 'Đầy đủ', title: 'Tối đa 23 giây' },
  { value: 'fast', label: 'Nhanh', title: 'Khoảng 5 giây' },
  { value: 'off', label: 'Tắt', title: 'Vào thẳng bảng đội hình' },
]
const KIND_CHOICES: readonly Choice<BreakKind>[] = [
  { value: 'fun', label: 'Vui nhộn' },
  { value: 'rest', label: 'Nghỉ giữa ván' },
  { value: 'issue', label: 'Sự cố' },
]
const MINUTE_CHOICES: readonly Choice<number>[] = REST_MINUTES.map(value => ({ value, label: `${value} phút` }))

const KIND_LABEL: Record<BreakKind, string> = { fun: 'Vui nhộn', rest: 'Nghỉ giữa ván', issue: 'Sự cố' }
const MINUTE = 60_000

const clock = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

function Segmented<T extends string | number>({ label, choices, value, onChange }: {
  label: string
  choices: readonly Choice<T>[]
  value: T
  onChange: (value: T) => void
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const handleKeyDown = (index: number, event: KeyboardEvent) => {
    const last = choices.length - 1
    let next: number
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else return
    event.preventDefault()
    onChange(choices[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div className="sr-field">
      <span className="sr-label" aria-hidden="true">{label}</span>
      <div className="sr-seg" role="radiogroup" aria-label={label}>
        {choices.map((choice, index) => (
          <button
            key={choice.value}
            ref={el => { refs.current[index] = el }}
            type="button"
            role="radio"
            className="sr-seg-btn"
            title={choice.title}
            aria-checked={choice.value === value}
            tabIndex={choice.value === value ? 0 : -1}
            onClick={() => onChange(choice.value)}
            onKeyDown={event => handleKeyDown(index, event)}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function StageRemote({ status, onKey, introMode, onIntroMode, pause, onPause, muted }: StageRemoteProps) {
  const id = useId()
  const pauseRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<BreakKind>('fun')
  const [minutes, setMinutes] = useState<number>(3)
  const [text, setText] = useState(() => readBreakLines().join('\n'))

  const panelOpen = open && !pause
  const written = text.split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const tooMany = written.length > MAX_LINES
  const tooLong = written.some(line => line.length > MAX_LINE_LENGTH)

  const scenes: { key: StageKey; scene: Scene; label: string; disabled?: boolean; title?: string }[] = [
    { key: '1', scene: 1, label: 'Chờ' },
    ...(status.hasDraft ? [{ key: 'b' as const, scene: 'b' as const, label: 'Cấm chọn' }] : []),
    { key: '2', scene: 2, label: 'Mở trận', disabled: !status.canLineup, title: 'Cần bắt đầu ván trước' },
    { key: '3', scene: 3, label: 'Kết quả', disabled: !status.canResult, title: 'Cần kết quả đã xác nhận' },
  ]
  const sceneLabel = scenes.find(item => item.scene === status.scene)?.label

  const resume = () => {
    setOpen(false)
    onPause(null)
  }
  const closePanel = () => {
    setOpen(false)
    pauseRef.current?.focus()
  }
  const startBreak = () => {
    const lines = kind === 'fun' ? cleanLines(text.split('\n')) : []
    if (kind === 'fun') {
      writeBreakLines(lines)
      setText(lines.join('\n'))
    }
    onPause({ kind, endsAt: kind === 'rest' ? Date.now() + minutes * MINUTE : null, lines })
    closePanel()
  }

  return (
    <section className="sr" aria-label="Điều khiển trình chiếu" data-paused={pause !== null}>
      <div className="sr-head">
        <p className="sr-status" role="status">
          <strong>{pause ? <>Đang tạm nghỉ · <span>{KIND_LABEL[pause.kind]}</span></> : 'Trình chiếu'}</strong>
          {!pause && <span>{status.introRunning ? 'Đang mở trận' : `Đang chiếu: ${sceneLabel ?? 'Chờ'}`}</span>}
        </p>
        {status.autoCapable && (
          <button type="button" role="switch" className="sr-switch" aria-checked={status.auto} onClick={() => onKey('a')}>
            <span>Tự chuyển cảnh</span>
            <i aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="sr-row">
        <div className="sr-scenes" role="group" aria-label="Cảnh đang chiếu">
          {scenes.map(item => (
            <button
              key={item.key}
              type="button"
              className="sr-seg-btn"
              aria-pressed={!pause && status.scene === item.scene}
              disabled={item.disabled}
              title={item.disabled ? item.title : undefined}
              onClick={() => {
                if (pause) resume()
                onKey(item.key)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="sr-actions">
          <button type="button" className="sr-btn" onClick={() => onKey('m')}>{muted ? 'Bật âm' : 'Tắt âm'}</button>
          <button
            key="pause"
            ref={pauseRef}
            type="button"
            className={pause ? 'sr-btn sr-btn--main' : 'sr-btn'}
            aria-expanded={pause ? undefined : panelOpen}
            aria-controls={panelOpen ? `${id}-panel` : undefined}
            onClick={() => (pause ? resume() : setOpen(!open))}
          >
            {pause ? 'Tiếp tục' : 'Tạm nghỉ'}
          </button>
          {!pause && <button type="button" className="sr-btn" onClick={() => onKey('r')}>Phát lại</button>}
          {pause?.kind === 'rest' && (
            <button
              type="button"
              className="sr-btn"
              onClick={() => onPause({ ...pause, endsAt: Math.max(Date.now(), pause.endsAt ?? 0) + MINUTE })}
            >
              +1 phút
            </button>
          )}
          <div className="sr-slot">
            {!pause && status.introRunning && (
              <button type="button" className="sr-btn sr-btn--main" onClick={() => onKey('skip')}>Bỏ qua giới thiệu</button>
            )}
            {pause?.kind === 'rest' && pause.endsAt !== null && (
              <span className="sr-until">Hết lúc {clock(pause.endsAt)}</span>
            )}
          </div>
        </div>

        <Segmented label="Giới thiệu lane" choices={INTRO_CHOICES} value={introMode} onChange={onIntroMode} />
      </div>

      {panelOpen && (
        <div
          id={`${id}-panel`}
          className="sr-panel"
          role="group"
          aria-label="Chọn màn tạm nghỉ"
          onKeyDown={event => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            closePanel()
          }}
        >
          <Segmented label="Kiểu nghỉ" choices={KIND_CHOICES} value={kind} onChange={setKind} />
          {kind === 'rest' && (
            <Segmented label="Thời gian" choices={MINUTE_CHOICES} value={minutes} onChange={setMinutes} />
          )}
          {kind === 'issue' && <p className="sr-hint">Báo khán giả chờ xử lý sự cố, không đếm giờ.</p>}
          {kind === 'fun' && (
            <div className="sr-lines">
              <label className="sr-label" htmlFor={`${id}-lines`}>Câu của bạn, mỗi dòng một câu</label>
              <textarea
                id={`${id}-lines`}
                rows={3}
                value={text}
                aria-describedby={`${id}-hint`}
                onChange={event => setText(event.target.value)}
              />
              <p id={`${id}-hint`} className="sr-hint" data-warn={tooMany || tooLong}>
                {tooMany && `Chỉ chiếu ${MAX_LINES} câu đầu. `}
                {tooLong && `Câu dài hơn ${MAX_LINE_LENGTH} ký tự sẽ bị cắt. `}
                {!tooMany && !tooLong && `Để trống thì dùng câu có sẵn. Tối đa ${MAX_LINES} câu, mỗi câu ${MAX_LINE_LENGTH} ký tự.`}
              </p>
            </div>
          )}
          <div className="sr-panel-actions">
            <button type="button" className="sr-btn sr-btn--main" onClick={startBreak}>Chiếu màn nghỉ</button>
            <button type="button" className="sr-btn" onClick={closePanel}>Đóng</button>
          </div>
        </div>
      )}
    </section>
  )
}
