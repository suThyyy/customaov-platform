import type { Duration } from './contract'

export type LineupPhase = 'enter' | 'overview' | 'pair' | 'team' | 'done'

export interface LineupTimelineFrame {
  phase: LineupPhase
  pairIndex: number | null
  progress: number
}

function clamp01(value: number): number {
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

export function computeLineupTimeline(
  elapsedMs: number,
  durationSeconds: Duration,
  introSkipped: boolean,
): LineupTimelineFrame {
  const t = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0
  const totalMs = durationSeconds === null ? null : durationSeconds * 1000

  if (introSkipped) {
    if (totalMs !== null && t >= totalMs) {
      return { phase: 'done', pairIndex: null, progress: 1 }
    }
    return {
      phase: 'team',
      pairIndex: null,
      progress: totalMs === null ? 1 : clamp01(t / totalMs),
    }
  }

  if (totalMs !== null && t >= totalMs) {
    return { phase: 'done', pairIndex: null, progress: 1 }
  }

  if (durationSeconds === 5) {
    if (t < 300) return { phase: 'enter', pairIndex: null, progress: clamp01(t / 300) }
    if (t < 1500) return { phase: 'overview', pairIndex: null, progress: clamp01((t - 300) / 1200) }
    return { phase: 'team', pairIndex: null, progress: clamp01((t - 1500) / 3500) }
  }

  if (durationSeconds === 10 || durationSeconds === null) {
    if (t < 500) return { phase: 'enter', pairIndex: null, progress: clamp01(t / 500) }
    if (t < 5500) {
      const offset = t - 500
      const pairIndex = Math.min(4, Math.floor(offset / 1000))
      return { phase: 'pair', pairIndex, progress: clamp01((offset - pairIndex * 1000) / 1000) }
    }
    return {
      phase: 'team',
      pairIndex: null,
      progress: totalMs === null ? 1 : clamp01((t - 5500) / 4500),
    }
  }

  if (durationSeconds === 20) {
    if (t < 1000) return { phase: 'enter', pairIndex: null, progress: clamp01(t / 1000) }
    if (t < 4000) return { phase: 'overview', pairIndex: null, progress: clamp01((t - 1000) / 3000) }
    if (t < 16500) {
      const offset = t - 4000
      const pairIndex = Math.min(4, Math.floor(offset / 2500))
      return { phase: 'pair', pairIndex, progress: clamp01((offset - pairIndex * 2500) / 2500) }
    }
    return { phase: 'team', pairIndex: null, progress: clamp01((t - 16500) / 3500) }
  }

  // durationSeconds === 30
  if (t < 1000) return { phase: 'enter', pairIndex: null, progress: clamp01(t / 1000) }
  if (t < 6000) return { phase: 'overview', pairIndex: null, progress: clamp01((t - 1000) / 5000) }
  if (t < 26000) {
    const offset = t - 6000
    const pairIndex = Math.min(4, Math.floor(offset / 4000))
    return { phase: 'pair', pairIndex, progress: clamp01((offset - pairIndex * 4000) / 4000) }
  }
  return { phase: 'team', pairIndex: null, progress: clamp01((t - 26000) / 4000) }
}
