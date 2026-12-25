import { useEffect, useRef, useState } from 'react'
import type { IntroFrame } from './model'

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
  } else if (cue.startsWith('drop')) {
    sweep(1800 + Number(cue.slice(4)) * 130, 155, .34, .11, 0, 'triangle')
    sweep(150, 48, .28, .2, .24)
  } else if (cue.startsWith('beat')) {
    sweep(130, 43, .48, .25)
    sweep(95, 50, .25, .12, .13)
  } else {
    sweep(100, 740, .37, .09, 0, 'triangle')
    sweep(180, 36, .8, .28, .16)
  }
}

function soundCue({ phase, offset, pairIndex }: IntroFrame) {
  if (phase === 'ready') return 'beat' + [950, 1800, 2550, 3200, 3720, 4140, 4480, 4750].filter(t => offset >= t).length
  if (phase === 'assembly') return offset >= 2200 ? 'impact' : 'drop' + Math.min(4, Math.floor(offset / 400))
  if (phase === 'pair') return 'pair' + pairIndex
  return phase === 'overview' ? 'overview' : null
}

export function useStageSound(win: Window, timing: IntroFrame, result: boolean, paused: boolean, replay: number) {
  const [muted, setMuted] = useState(false)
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
    return () => bus.disconnect()
  }, [cue, muted, paused, replay])
  return { muted, toggleSound() {
    if (muted) void context.current?.resume().catch(() => {})
    setMuted(!muted)
  } }
}
