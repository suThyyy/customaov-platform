import { describe, expect, it } from 'vitest'
import { computeLineupTimeline } from './lineupTimeline'

describe('computeLineupTimeline', () => {
  it('follows 5s timing: enter 0-0.3, overview 0.3-1.5, team 1.5-5, done >= 5', () => {
    expect(computeLineupTimeline(0, 5, false)).toEqual({ phase: 'enter', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(150, 5, false)).toEqual({ phase: 'enter', pairIndex: null, progress: 0.5 })
    expect(computeLineupTimeline(300, 5, false)).toEqual({ phase: 'overview', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(900, 5, false)).toEqual({ phase: 'overview', pairIndex: null, progress: 0.5 })
    expect(computeLineupTimeline(1500, 5, false)).toEqual({ phase: 'team', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(5000, 5, false)).toEqual({ phase: 'done', pairIndex: null, progress: 1 })
  })

  it('follows 10s timing: enter 0-0.5, 5 pairs 0.5-5.5, team 5.5-10, done >= 10', () => {
    expect(computeLineupTimeline(400, 10, false).phase).toBe('enter')
    expect(computeLineupTimeline(500, 10, false)).toEqual({ phase: 'pair', pairIndex: 0, progress: 0 })
    expect(computeLineupTimeline(2000, 10, false)).toEqual({ phase: 'pair', pairIndex: 1, progress: 0.5 })
    expect(computeLineupTimeline(4500, 10, false)).toEqual({ phase: 'pair', pairIndex: 4, progress: 0 })
    expect(computeLineupTimeline(5500, 10, false)).toEqual({ phase: 'team', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(10000, 10, false)).toEqual({ phase: 'done', pairIndex: null, progress: 1 })
  })

  it('follows 20s timing: enter 0-1, overview 1-4, 5x2.5 pairs 4-16.5, team 16.5-20', () => {
    expect(computeLineupTimeline(500, 20, false)).toEqual({ phase: 'enter', pairIndex: null, progress: 0.5 })
    expect(computeLineupTimeline(1000, 20, false)).toEqual({ phase: 'overview', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(4000, 20, false)).toEqual({ phase: 'pair', pairIndex: 0, progress: 0 })
    expect(computeLineupTimeline(7750, 20, false)).toEqual({ phase: 'pair', pairIndex: 1, progress: 0.5 })
    expect(computeLineupTimeline(16499, 20, false).pairIndex).toBe(4)
    expect(computeLineupTimeline(16500, 20, false)).toEqual({ phase: 'team', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(20000, 20, false)).toEqual({ phase: 'done', pairIndex: null, progress: 1 })
  })

  it('follows 30s timing: enter 0-1, overview 1-6, 5x4 pairs 6-26, team 26-30', () => {
    expect(computeLineupTimeline(1000, 30, false)).toEqual({ phase: 'overview', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(6000, 30, false)).toEqual({ phase: 'pair', pairIndex: 0, progress: 0 })
    expect(computeLineupTimeline(14000, 30, false)).toEqual({ phase: 'pair', pairIndex: 2, progress: 0 })
    expect(computeLineupTimeline(25999, 30, false).pairIndex).toBe(4)
    expect(computeLineupTimeline(26000, 30, false)).toEqual({ phase: 'team', pairIndex: null, progress: 0 })
    expect(computeLineupTimeline(30000, 30, false)).toEqual({ phase: 'done', pairIndex: null, progress: 1 })
  })

  it('holds team indefinitely when durationSeconds is null', () => {
    expect(computeLineupTimeline(250, null, false).phase).toBe('enter')
    expect(computeLineupTimeline(1500, null, false)).toEqual({ phase: 'pair', pairIndex: 1, progress: 0 })
    expect(computeLineupTimeline(5500, null, false)).toEqual({ phase: 'team', pairIndex: null, progress: 1 })
    expect(computeLineupTimeline(999_999, null, false)).toEqual({ phase: 'team', pairIndex: null, progress: 1 })
  })

  it('jumps straight to team when introSkipped is true and still respects expiry', () => {
    expect(computeLineupTimeline(200, 10, true)).toEqual({ phase: 'team', pairIndex: null, progress: 0.02 })
    expect(computeLineupTimeline(10000, 10, true)).toEqual({ phase: 'done', pairIndex: null, progress: 1 })
    expect(computeLineupTimeline(200, null, true)).toEqual({ phase: 'team', pairIndex: null, progress: 1 })
  })
})
