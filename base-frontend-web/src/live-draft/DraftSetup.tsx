import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { MAX_BANS, SECONDS_CHOICES, type DraftMode, type Tone } from './order'
import type { LiveDraftSession } from './useLiveDraft'
import './liveDraft.css'

/** Đang cấm chọn thì phần tùy chọn thu gọn, nhường chỗ cho bảng. */
function Options({ folded, summary, children }: { folded: boolean; summary: string; children: ReactNode }) {
  if (!folded) return <div className="ld-setup-opts">{children}</div>
  return <details className="ld-setup-more">
    <summary>{summary}</summary>
    <div className="ld-setup-opts">{children}</div>
  </details>
}

export interface DraftSetupProps {
  session: LiveDraftSession
  hasHeroes: boolean
  /** Tên hai đội để chọn đội đi trước. Không truyền khi phòng đã có nút Đổi bên. */
  firstLabels?: Record<Tone, string>
}

const MODE_OPTIONS: readonly { value: DraftMode; label: string; desc: string }[] = [
  { value: 'quick', label: 'Nhanh', desc: 'Khai đội hình, không theo lượt.' },
  { value: 'turns', label: 'Lần lượt', desc: 'Hai đội chọn 1-2-2-2-2-1, không cấm.' },
  { value: 'standard', label: 'Chuẩn giải', desc: 'Mỗi đội cấm 4 tướng, chia hai giai đoạn.' },
  { value: 'custom', label: 'Tùy chỉnh', desc: 'Tự đặt số lượt cấm và giai đoạn.' },
]

const BAN_COUNTS = Array.from({ length: MAX_BANS + 1 }, (_, i) => i)

export function DraftSetup({ session, hasHeroes, firstLabels }: DraftSetupProps) {
  const freeOrderId = useId()
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [confirmingStart, setConfirmingStart] = useState(false)

  const locked = session.running
  const activeConfig = locked && session.draft ? session.draft.config : session.config
  const currentMode = MODE_OPTIONS.find(opt => opt.value === activeConfig.mode) ?? MODE_OPTIONS[0]
  const showConfirm = confirmingStart && hasHeroes && !locked && activeConfig.mode !== 'quick'

  const selectMode = (mode: DraftMode) => {
    setConfirmingStart(false)
    session.setConfig(prev => ({ ...prev, mode }))
  }

  const handleModeKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    let nextIndex = -1
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % MODE_OPTIONS.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + MODE_OPTIONS.length) % MODE_OPTIONS.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = MODE_OPTIONS.length - 1
    }
    if (nextIndex < 0) return
    event.preventDefault()
    selectMode(MODE_OPTIONS[nextIndex].value)
    radioRefs.current[nextIndex]?.focus()
  }

  const handleStartClick = () => {
    if (hasHeroes) {
      setConfirmingStart(true)
      return
    }
    session.start()
  }

  // Cấm chọn đã bắt đầu mà chưa đi lượt nào thì vẫn đổi được, khỏi phải làm lại.
  const untouched = locked && !session.draft?.entries.length
  const firstChoice = firstLabels && activeConfig.mode !== 'quick' && (!locked || untouched) && (
    <div className="ld-opt-group" role="group" aria-label="Đội đi trước">
      <span className="ld-opt-label">Đi trước</span>
      <div className="ld-seg">
        {(['blue', 'red'] as const).map(tone => (
          <button
            key={tone}
            type="button"
            className="ld-seg-btn"
            aria-pressed={activeConfig.first === tone}
            onClick={() => session.setConfig(prev => ({ ...prev, first: tone }))}
          >
            {firstLabels[tone]}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <section className="ld ld-setup" aria-label="Cài đặt cấm chọn" data-mode={activeConfig.mode} data-running={locked}>
      {!locked && <>
      <div className="ld-setup-top">
        <div className="ld-modes" role="radiogroup" aria-label="Chế độ cấm chọn">
          {MODE_OPTIONS.map((option, index) => {
            const selected = activeConfig.mode === option.value
            return (
              <button
                key={option.value}
                ref={el => {
                  radioRefs.current[index] = el
                }}
                type="button"
                role="radio"
                className="ld-mode-btn"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectMode(option.value)}
                onKeyDown={event => handleModeKeyDown(index, event)}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        {activeConfig.mode !== 'quick' && !showConfirm && (
          <button type="button" className="ld-start-btn" onClick={handleStartClick}>
            Bắt đầu cấm chọn
          </button>
        )}
      </div>

      <p className="ld-mode-desc">{currentMode.desc}</p>
      </>}

      {locked && firstChoice}
      {activeConfig.mode !== 'quick' && (
        <Options folded={locked} summary={`${currentMode.label} · ${activeConfig.seconds ? `${activeConfig.seconds} giây mỗi lượt` : 'Không đồng hồ'}${activeConfig.freeOrder ? ' · Đi tự do' : ''}${firstLabels ? ` · ${firstLabels[activeConfig.first]} đi trước` : ''}`}>
          {!locked && firstChoice}
          {activeConfig.mode === 'custom' && !locked && (
            <>
              <div className="ld-opt-group" role="group" aria-label="Số lượt cấm mỗi đội">
                <span className="ld-opt-label">Số lượt cấm mỗi đội</span>
                <div className="ld-seg">
                  {BAN_COUNTS.map(count => (
                    <button
                      key={count}
                      type="button"
                      className="ld-seg-btn"
                      aria-pressed={activeConfig.bans === count}
                      onClick={() => session.setConfig(prev => ({ ...prev, bans: count }))}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ld-opt-group" role="group" aria-label="Giai đoạn cấm">
                <span className="ld-opt-label">Giai đoạn</span>
                <div className="ld-seg">
                  {([1, 2] as const).map(phases => (
                    <button
                      key={phases}
                      type="button"
                      className="ld-seg-btn"
                      aria-pressed={activeConfig.phases === phases}
                      onClick={() => session.setConfig(prev => ({ ...prev, phases }))}
                    >
                      {phases === 1 ? '1 giai đoạn' : '2 giai đoạn'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="ld-opt-group" role="group" aria-label="Đồng hồ mỗi lượt">
            <span className="ld-opt-label">Đồng hồ</span>
            <div className="ld-seg">
              {SECONDS_CHOICES.map(sec => (
                <button
                  key={sec}
                  type="button"
                  className="ld-seg-btn"
                  aria-pressed={activeConfig.seconds === sec}
                  onClick={() => session.setConfig(prev => ({ ...prev, seconds: sec }))}
                >
                  {sec === 0 ? 'Tắt' : `${sec} giây`}
                </button>
              ))}
            </div>
          </div>

          <label className="ld-switch" htmlFor={freeOrderId}>
            <span>Đi lượt tự do</span>
            <input
              id={freeOrderId}
              type="checkbox"
              role="switch"
              checked={activeConfig.freeOrder}
              onChange={event =>
                session.setConfig(prev => ({ ...prev, freeOrder: event.target.checked }))
              }
            />
          </label>
        </Options>
      )}

      {showConfirm && (
        <div className="ld-confirm" role="alert">
          <p className="ld-confirm-text">
            Đội hình đang có tướng. Bắt đầu sẽ xóa các tướng này.
          </p>
          <div className="ld-confirm-actions">
            <button
              type="button"
              className="ld-start-btn"
              onClick={() => {
                setConfirmingStart(false)
                session.start()
              }}
            >
              Xóa và bắt đầu
            </button>
            <button
              type="button"
              className="ld-btn"
              onClick={() => setConfirmingStart(false)}
            >
              Hủy
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
