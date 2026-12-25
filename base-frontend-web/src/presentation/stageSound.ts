import { useEffect, useRef, useState } from 'react'
import { readMuted, writeMuted } from './control'
import type { IntroFrame } from './model'

const CUT_SECONDS = .02

// Short synthesized cues. A single gain node cuts all tails on pause, skip or replay.
function playCue(bus: GainNode, cue: string) {
  const ctx = bus.context
  function sweep(from: number, to: number, seconds: number, level: number, delay = 0, type: OscillatorType = 'sine') {
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, start + seconds)
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(level, start + .012)
    env.gain.exponentialRampToValueAtTime(.0001, start + seconds)
    osc.connect(env).connect(bus)
    osc.start(start)
    osc.stop(start + seconds)
  }
  if (cue === 'victory') {
    const notes = [392, 494, 587, 784]
    notes.forEach((note, i) => sweep(note, note, 1.6, .12, .82 + i * .13, 'triangle'))
  } else if (cue === 'drops') {
    // Khớp nhịp thả của bảng đội hình: mỗi cặp dải cách nhau .17s, tiêu đề vào ở 1.3s.
    for (let i = 0; i < 5; i++) {
      sweep(1800 + i * 130, 155, .3, .09, i * .17, 'triangle')
      sweep(150, 48, .24, .16, i * .17 + .16)
    }
    sweep(180, 36, .8, .28, 1.3)
  } else if (cue.startsWith('beat')) {
    sweep(130, 43, .48, .25)
    sweep(95, 50, .25, .12, .13)
  } else {
    sweep(100, 740, .37, .09, 0, 'triangle')
    sweep(180, 36, .8, .28, .16)
  }
}

/** Hạ âm lượng về 0 rồi mới ngắt; ngắt thẳng giữa sóng sẽ nghe tiếng lách tách. */
function cut(bus: GainNode) {
  const now = bus.context.currentTime
  bus.gain.cancelScheduledValues(now)
  bus.gain.setValueAtTime(bus.gain.value, now)
  bus.gain.linearRampToValueAtTime(0, now + CUT_SECONDS)
  setTimeout(() => bus.disconnect(), CUT_SECONDS * 1000 + 20)
}

function soundCue({ phase, offset, pairIndex }: IntroFrame) {
  if (phase === 'ready') return 'beat' + [950, 1800, 2550, 3200, 3720, 4140, 4480, 4750].filter(t => offset >= t).length
  if (phase === 'assembly') return 'drops'
  if (phase === 'pair') return 'pair' + pairIndex
  return null
}

export function useStageSound(win: Window, timing: IntroFrame, result: boolean, paused: boolean, replay: number) {
  const [muted, setMuted] = useState(readMuted)
  const context = useRef<AudioContext | null>(null)
  const consumed = useRef('')
  const cue = result ? 'victory' : soundCue(timing)
  useEffect(() => {
    const Audio = (win as Window & typeof globalThis).AudioContext
    if (!Audio) return
    let ctx: AudioContext
    try { ctx = new Audio() } catch { return }
    context.current = ctx
    const unlock = () => { if (ctx.state === 'suspended') void ctx.resume().catch(() => {}) }
    win.addEventListener('pointerdown', unlock)
    win.addEventListener('keydown', unlock)
    return () => {
      win.removeEventListener('pointerdown', unlock)
      win.removeEventListener('keydown', unlock)
      context.current = null
      consumed.current = ''
      void ctx.close().catch(() => {})
    }
  }, [win])
  useEffect(() => {
    const ctx = context.current
    if (!ctx || !cue || paused) return
    const id = `${replay}/${cue}`
    if (consumed.current === id) return
    consumed.current = id
    if (muted) return
    const bus = ctx.createGain()
    bus.connect(ctx.destination)
    playCue(bus, cue)
    return () => cut(bus)
  }, [cue, muted, paused, replay])
  return { muted, toggleSound() {
    if (muted) void context.current?.resume().catch(() => {})
    writeMuted(!muted)
    setMuted(!muted)
  } }
}
