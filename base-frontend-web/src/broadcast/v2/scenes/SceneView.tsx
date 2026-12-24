import { useEffect, useState, type CSSProperties } from 'react'
import type { SceneViewProps } from '../sceneRegistry'
import { DraftFrameScene } from './DraftFrameScene'
import { IN_GAME_INTRO_MS, InGameScene } from './InGameScene'
import { LineupScene } from './LineupScene'
import { ResultFrameScene } from './ResultFrameScene'
import { WaitingScene } from './WaitingScene'
import './scenes.css'

const SETTLED_THRESHOLD_MS = 2000

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(readReducedMotion)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    return undefined
  }, [])

  return reduced
}

function SceneStage({
  presentation,
  elapsedMs,
  remainingMs,
  reducedMotion,
}: SceneViewProps & { reducedMotion: boolean }) {
  // Gắn độ lệch hoạt cảnh theo elapsedMs lúc mount để OBS tải lại giữa chừng không chạy lại từ đầu.
  const [mountElapsedMs] = useState(() =>
    Number.isFinite(elapsedMs) ? Math.max(0, Math.round(elapsedMs)) : 0,
  )
  const settledAfterMs = presentation.scene === 'IN_GAME' ? IN_GAME_INTRO_MS : SETTLED_THRESHOLD_MS
  const settled = reducedMotion || mountElapsedMs >= settledAfterMs
  const stageStyle = { '--obss-elapsed': `${mountElapsedMs}ms` } as CSSProperties

  return (
    <div
      className={settled ? 'obss-stage obss-is-settled' : 'obss-stage'}
      data-scene={presentation.scene}
      style={stageStyle}
    >
      {presentation.scene === 'WAITING' && <WaitingScene payload={presentation.payload} />}
      {presentation.scene === 'DRAFT_FRAME' && <DraftFrameScene payload={presentation.payload} />}
      {presentation.scene === 'LINEUP' && (
        <LineupScene
          payload={presentation.payload}
          elapsedMs={elapsedMs}
          remainingMs={remainingMs}
          reducedMotion={reducedMotion}
        />
      )}
      {presentation.scene === 'IN_GAME' && <InGameScene payload={presentation.payload} />}
      {presentation.scene === 'RESULT_FRAME' && (
        <ResultFrameScene payload={presentation.payload} />
      )}
    </div>
  )
}

export function SceneView(props: SceneViewProps) {
  const reducedMotion = usePrefersReducedMotion()
  return <SceneStage key={props.presentation.presentationId} {...props} reducedMotion={reducedMotion} />
}
