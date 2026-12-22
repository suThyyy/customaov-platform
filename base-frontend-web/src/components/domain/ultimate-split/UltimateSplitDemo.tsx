import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { cn } from '../../../lib/cn'
import { Button } from '../../ui/Button'
import {
  createUltimatePlan,
  createUltimateTeams,
  ultimateTeamScore,
  type UltimatePlanEntry,
  type UltimatePreset,
} from './ultimatePlan'

type PlaybackState = 'idle' | 'playing' | 'done'
type UltimateStyle = CSSProperties & Record<`--ult-${string}`, string | number>

const PRESETS: Array<{ id: UltimatePreset; label: string; hero: string; note: string }> = [
  { id: 'ilumia', label: 'Thần trận', hero: 'Ilumia', note: 'Pháp trận giáng xuống cả 10 vị trí' },
  { id: 'evita', label: 'Triệu hồi hắc ám', hero: 'Evita', note: 'Ma vật lần lượt tìm từng mục tiêu' },
]

function initialPreset(): UltimatePreset {
  if (typeof window === 'undefined') return 'ilumia'
  return new URLSearchParams(window.location.search).get('ultimate') === 'evita' ? 'evita' : 'ilumia'
}

function queryAutoplay(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autoplay') === '1'
}

function motionReduced(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? true
    : window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function PlayerSlot({ entry, state }: { entry: UltimatePlanEntry; state: PlaybackState }) {
  const style: UltimateStyle = { '--ult-i': entry.order }
  return (
    <li className="ult-slot relative min-w-0 overflow-hidden rounded-btn border border-line bg-surface px-2 py-2 sm:px-3" style={style}>
      <span className="ult-rune" aria-hidden />
      <span className="ult-projectile" aria-hidden />
      <span className="ult-slot-content relative flex min-w-0 items-center gap-2">
        <span className="ult-slot-number grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold tabular">{entry.slot}</span>
        <span className="min-w-0 flex-1">
          <span className="ult-player-name block break-words text-sm font-semibold sm:text-base">
            {state === 'idle' ? 'Chưa lộ diện' : entry.name}
          </span>
          <span className="block text-xs text-fg-muted">Tier {entry.tier}</span>
        </span>
      </span>
    </li>
  )
}

export interface UltimateSplitDemoProps {
  className?: string
  autoplay?: boolean
}

export default function UltimateSplitDemo({ className, autoplay }: UltimateSplitDemoProps) {
  const [preset, setPreset] = useState<UltimatePreset>(initialPreset)
  const [state, setState] = useState<PlaybackState>('idle')
  const [announcement, setAnnouncement] = useState('Chọn kiểu đại chiêu rồi bấm Tung chiêu.')
  const regionRef = useRef<HTMLElement>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const autoplayed = useRef(false)
  const reduced = motionReduced()
  const plan = useMemo(() => createUltimatePlan(preset, reduced), [preset, reduced])
  const teams = useMemo(() => createUltimateTeams(), [])

  const finish = useCallback((message: string) => {
    window.clearTimeout(timerRef.current)
    setState('done')
    setAnnouncement(message)
  }, [])

  const play = useCallback(() => {
    window.clearTimeout(timerRef.current)
    if (reduced || plan.totalMs === 0) {
      finish('Đã chia xong Đội Xanh và Đội Đỏ. Hiệu ứng được rút gọn theo cài đặt chuyển động.')
      return
    }
    setState('playing')
    setAnnouncement(`Đang tung ${preset === 'ilumia' ? 'Thần trận của Ilumia' : 'Triệu hồi hắc ám của Evita'}.`)
    timerRef.current = window.setTimeout(() => finish('Đã lộ diện đủ 10 người chơi: Đội Xanh đối đầu Đội Đỏ.'), plan.totalMs)
  }, [finish, plan.totalMs, preset, reduced])

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  useEffect(() => {
    if (autoplayed.current || !(autoplay ?? queryAutoplay())) return
    const timer = window.setTimeout(() => {
      if (autoplayed.current) return
      autoplayed.current = true
      play()
    }, 350)
    return () => window.clearTimeout(timer)
  }, [autoplay, play])

  const changePreset = (next: UltimatePreset) => {
    window.clearTimeout(timerRef.current)
    setPreset(next)
    setState('idle')
    setAnnouncement(`Đã chọn ${next === 'ilumia' ? 'Thần trận của Ilumia' : 'Triệu hồi hắc ám của Evita'}.`)
  }

  const skip = () => {
    finish('Đã bỏ qua hiệu ứng. Kết quả Đội Xanh và Đội Đỏ đã hiện đầy đủ.')
    window.requestAnimationFrame(() => regionRef.current?.focus())
  }

  const style: UltimateStyle = {
    '--ult-cast': `${plan.castMs}ms`,
    '--ult-travel': `${plan.travelMs}ms`,
    '--ult-stagger': `${plan.staggerMs}ms`,
    '--ult-reveal': `${plan.revealMs}ms`,
    '--ult-settle': `${plan.settleMs}ms`,
    '--ult-total': `${plan.totalMs}ms`,
  }

  const teamColumns = [
    { id: 'blue', label: 'Đội Xanh', players: teams.teamA, score: ultimateTeamScore(teams.teamA) },
    { id: 'red', label: 'Đội Đỏ', players: teams.teamB, score: ultimateTeamScore(teams.teamB) },
  ] as const

  return (
    <section
      ref={regionRef}
      tabIndex={-1}
      aria-label="Demo đại chiêu chia đội"
      className={cn('ult-demo min-w-0 rounded-card border border-line bg-surface-2 p-4 outline-none sm:p-6', className)}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="font-display text-2xl font-bold text-fg">Đại chiêu chia đội</h2>
          <p className="max-w-2xl text-sm text-fg-muted">Kết quả do team-core chốt trước. Đại chiêu chỉ biến khoảnh khắc công bố thành một màn đối đầu.</p>
        </div>

        <fieldset className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2" disabled={state === 'playing'}>
          <legend className="sr-only">Chọn kiểu đại chiêu</legend>
          {PRESETS.map(item => (
            <label key={item.id} className={cn('ult-preset min-w-0 rounded-btn border p-3', preset === item.id ? 'border-gold/80 bg-gold-tint' : 'border-line-strong bg-surface')}>
              <input className="sr-only" type="radio" name="ultimate-preset" value={item.id} checked={preset === item.id} onChange={() => changePreset(item.id)} />
              <span className="block text-sm font-bold text-fg">{item.label} <span className="font-normal text-fg-muted">· {item.hero}</span></span>
              <span className="mt-1 block text-xs text-fg-muted">{item.note}</span>
            </label>
          ))}
        </fieldset>

        <div
          className="ult-stage relative min-w-0 overflow-hidden rounded-card border border-line-strong bg-bg p-2 sm:p-4"
          data-preset={preset}
          data-state={state}
          style={style}
        >
          <div className="ult-cast-core pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
            <span className="ult-core-ring" />
            <span className="ult-core-mark">{preset === 'ilumia' ? '✦' : '◆'}</span>
          </div>
          <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)] sm:gap-4" aria-hidden={state === 'playing'}>
            {teamColumns.map((team, teamIndex) => (
              <div key={team.id} className={cn('ult-team min-w-0', team.id === 'blue' ? 'ult-team-blue' : 'ult-team-red', teamIndex === 1 && 'col-start-3')}>
                <div className="mb-2 flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-sm font-bold sm:text-lg">{team.label}</h3>
                  <span className="text-xs font-semibold text-fg-muted">{team.score} điểm</span>
                </div>
                <ol className="flex min-w-0 flex-col gap-2">
                  {team.players.map((player, slot) => {
                    const entry = plan.entries.find(item => item.id === player.id)!
                    return <PlayerSlot key={player.id} entry={{ ...entry, slot: slot + 1 }} state={state} />
                  })}
                </ol>
              </div>
            ))}
            <span className="ult-vs col-start-2 row-start-1 grid size-8 place-items-center self-center justify-self-center rounded-full border border-gold/60 bg-gold-tint text-xs font-bold italic text-gold sm:size-12 sm:text-base">VS</span>
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-fg-muted">10 người mẫu, chia theo Tier, kết quả cố định</p>
          {state === 'playing' ? (
            <Button variant="outline" onClick={skip}>Bỏ qua</Button>
          ) : (
            <Button onClick={play}>{state === 'done' ? 'Tung lại' : 'Tung chiêu'}</Button>
          )}
        </div>
      </div>
    </section>
  )
}
