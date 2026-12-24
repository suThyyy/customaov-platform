import { useEffect, useRef, useState } from 'react'
import type { Presentation } from '../contract'
import { getSceneView } from '../sceneRegistry'
import { registerScenes } from '../scenes/registerScenes'

registerScenes()

export interface SceneFrameProps {
  presentation: Presentation | null
  emptyLabel?: string
  className?: string
  live?: boolean
  /** Tăng lên để chạy đoạn mở của cảnh Trong trận từ đầu. */
  introSeq?: number
}

function computeTiming(presentation: Presentation, nowMs: number): {
  elapsedMs: number
  remainingMs: number | null
} {
  const startsAt = Date.parse(presentation.startsAt)
  const elapsedMs = Number.isFinite(startsAt) ? Math.max(0, nowMs - startsAt) : 0
  if (presentation.expiresAt === null) {
    return { elapsedMs, remainingMs: null }
  }
  const expiresAt = Date.parse(presentation.expiresAt)
  const remainingMs = Number.isFinite(expiresAt) ? Math.max(0, expiresAt - nowMs) : null
  return { elapsedMs, remainingMs }
}

// Khung tĩnh lấy đoạn cuối của Đội hình (đủ hai đội), các cảnh khác bỏ qua hoạt cảnh vào.
function computeStillTiming(presentation: Presentation): {
  elapsedMs: number
  remainingMs: number | null
} {
  const seconds = presentation.scene === 'LINEUP' ? presentation.payload.durationSeconds : null
  if (seconds === null) return { elapsedMs: 10_000, remainingMs: null }
  return { elapsedMs: seconds * 1000 - 1, remainingMs: seconds * 1000 }
}

export function SceneFrame({
  presentation,
  emptyLabel = 'Đang hiện game',
  className = '',
  live = false,
  introSeq = 0,
}: SceneFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.2)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const updateScale = (width: number) => {
      if (width > 0) setScale(width / 1920)
    }
    updateScale(el.clientWidth)

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateScale(entry.contentRect.width)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const isLiveLineup = live && presentation?.scene === 'LINEUP'
  const presentationId = presentation?.presentationId ?? null

  useEffect(() => {
    if (!isLiveLineup) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 200)
    return () => window.clearInterval(timer)
  }, [isLiveLineup, presentationId])

  const View = getSceneView()
  const playsIntro = introSeq > 0 && presentation?.scene === 'IN_GAME'
  const timing = presentation && !playsIntro
    ? isLiveLineup
      ? computeTiming(presentation, nowMs)
      : computeStillTiming(presentation)
    : { elapsedMs: 0, remainingMs: null }

  return (
    <div
      ref={containerRef}
      className={className ? `obs-mini ${className}` : 'obs-mini'}
      aria-hidden="true"
    >
      {presentation ? (
        <div
          className="obs-mini-in"
          style={{ transform: `scale(${scale})` }}
        >
          <View
            key={playsIntro ? introSeq : 'still'}
            presentation={presentation}
            elapsedMs={timing.elapsedMs}
            remainingMs={timing.remainingMs}
          />
        </div>
      ) : (
        <div className="obs-mini-empty">{emptyLabel}</div>
      )}
    </div>
  )
}
