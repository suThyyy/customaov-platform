import type { Presentation } from './contract'
import { computeLineupTimeline } from './lineupTimeline'

export interface ScenePlaceholderProps {
  presentation: Presentation
  elapsedMs: number
  remainingMs: number | null
  signalWeak?: boolean
}

function formatScore(wins: number | null, bestOf: number | null): string {
  if (bestOf === null || wins === null) return ''
  return String(wins)
}

export function ScenePlaceholder({
  presentation,
  elapsedMs,
  remainingMs,
}: ScenePlaceholderProps) {
  const { scene, payload } = presentation
  const isTransparentFrame = scene === 'DRAFT_FRAME' || scene === 'RESULT_FRAME'

  return (
    <div
      data-scene={scene}
      data-layout={isTransparentFrame ? payload.layoutProfile : 'fullscreen'}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: isTransparentFrame ? 'space-between' : 'center',
        alignItems: 'center',
        padding: '24px',
        boxSizing: 'border-box',
        background: isTransparentFrame ? 'transparent' : '#0b1524',
        color: '#f4faff',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          padding: '8px 16px',
          background: 'rgba(11, 21, 36, 0.88)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
        }}
      >
        <div>{payload.eventLabel}</div>
        <div>
          {payload.blue.label} {formatScore(payload.blue.wins, payload.bestOf)} -{' '}
          {formatScore(payload.red.wins, payload.bestOf)} {payload.red.label}
          {payload.bestOf !== null ? ` (BO${payload.bestOf})` : ''}
        </div>
      </div>

      {scene === 'WAITING' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
          <div>Phòng chờ · {payload.mode === 'neutral' ? 'Chưa chia đội' : 'Đã chia đội'}</div>
          <div>
            {payload.slots.map((s) => s.name).join(' · ') || 'Đang chờ người chơi'}
          </div>
          {payload.reserveCount > 0 && <div>Dự bị: {payload.reserveCount}</div>}
        </div>
      )}

      {scene === 'DRAFT_FRAME' && (
        <div style={{ padding: '6px 12px', background: 'rgba(11, 21, 36, 0.88)' }}>
          {payload.roundLabel ? `${payload.roundLabel} · ` : ''}
          {payload.gameNumber !== null ? `Ván ${payload.gameNumber}` : 'Cấm chọn'}
        </div>
      )}

      {scene === 'LINEUP' && (() => {
        const timeline = computeLineupTimeline(
          elapsedMs,
          payload.durationSeconds,
          payload.introSkipped,
        )
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
            <div>
              Đội hình xuất trận · {timeline.phase}
              {timeline.pairIndex !== null ? ` #${timeline.pairIndex + 1}` : ''}
              {payload.showCountdown && remainingMs !== null
                ? ` · ${Math.ceil(remainingMs / 1000)}s`
                : ''}
            </div>
            <div style={{ display: 'flex', gap: '16px' }}>
              <div>
                {payload.slots
                  .filter((s) => s.side === 'blue')
                  .map((s) => (
                    <div key={s.key}>
                      {s.name} · {s.lane} · {s.hero}
                    </div>
                  ))}
              </div>
              <div>
                {payload.slots
                  .filter((s) => s.side === 'red')
                  .map((s) => (
                    <div key={s.key}>
                      {s.name} · {s.lane} · {s.hero}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )
      })()}

      {scene === 'RESULT_FRAME' && (
        <div style={{ padding: '8px 16px', background: 'rgba(11, 21, 36, 0.88)' }}>
          {payload.result.status === 'pending'
            ? payload.gameNumber !== null
              ? `Kết quả ván ${payload.gameNumber}`
              : 'Kết quả'
            : `${payload.result.status === 'series_won' ? 'Thắng loạt' : 'Thắng ván'}: ${
                payload.result.winner === 'blue' ? payload.blue.label : payload.red.label
              }`}
        </div>
      )}
    </div>
  )
}
