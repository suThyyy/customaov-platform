import { useState, type ReactNode } from 'react'
import { Avatar, Badge } from '../../ui/primitives'
import { Button } from '../../ui/Button'
import { cn } from '../../../lib/cn'
import { RANK_GROUPS, rankGroupOf, rankLabel, TIER_META } from '../../../features/quick-team/model'
import type { GameLane, Side } from '../../../api/supabase/series'
import { FORMATS, LANES, laneLabel, levelScore, levelText, type Format, type SplitTool } from './roomFlow'

export const card = 'min-w-0 rounded-card border border-line bg-surface p-4 md:p-6'
export const stickyBar = 'max-md:sticky max-md:bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+8px)] max-md:z-10 max-md:border-line-strong max-md:bg-surface-2 max-md:p-3 max-md:shadow-[0_-8px_24px_rgb(0_0_0/0.45)]'
const pick = (on: boolean) => cn('grid min-w-0 gap-1 rounded-btn border p-3 text-left transition-colors', on ? 'border-gold bg-gold-tint' : 'border-line-strong bg-surface-2 hover:bg-surface-3')

const STEPS = [['Cấu hình', 'Thể thức, mức độ'], ['Chia đội', 'Đủ 10 người, chia 5v5'], ['Đang đấu', 'Đội hình đã chốt'], ['Kết quả', 'Lưu kết quả, chơi tiếp']]
export function StepBar({ active }: { active: number | null }) {
  return <ol aria-label="Tiến trình phòng" className="grid grid-cols-4 gap-2">
    {STEPS.map(([label, sub], i) => {
      const done = active !== null && i < active, on = i === active
      return <li key={label} aria-current={on ? 'step' : undefined} className={cn('flex min-w-0 items-center gap-2 rounded-btn border px-2 py-2 md:px-3', on ? 'border-gold/60 bg-gold-tint' : 'border-line bg-surface')}>
        <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold', on ? 'bg-gold text-gold-ink' : done ? 'bg-success-bg text-success' : 'bg-surface-3 text-fg-muted')}>{done ? '✓' : i + 1}</span>
        <span className="min-w-0"><span className={cn('block text-xs font-semibold md:text-sm', on ? 'text-gold' : done ? 'text-fg' : 'text-fg-muted')}>{label}</span><span className="hidden text-xs text-fg-muted lg:block">{sub}</span></span>
      </li>
    })}
  </ol>
}

export function FormatPicker({ value, onChange, label = 'Thể thức' }: { value: Format | undefined; onChange: (bo: Format) => void; label?: string }) {
  return <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 md:grid-cols-4">
    {FORMATS.map(f => <button key={f.label} type="button" role="radio" aria-checked={value === f.bo} className={pick(value === f.bo)} onClick={() => onChange(f.bo)}>
      <strong className={cn('text-sm', value === f.bo && 'text-gold')}>{f.label}</strong><span className="text-xs text-fg-muted">{f.desc}</span>
    </button>)}
  </div>
}
export function StylePicker({ value, onChange }: { value: 'fun' | 'tryhard' | undefined; onChange: (v: 'fun' | 'tryhard') => void }) {
  return <div role="radiogroup" aria-label="Mức độ" className="grid grid-cols-2 gap-2">
    {([['fun', 'Vui vẻ', 'Giao lưu, thử tướng, không nặng thắng thua.'], ['tryhard', 'Nghiêm túc', 'Đánh hết sức, chọn đúng đường sở trường.']] as const).map(([key, title, desc]) =>
      <button key={key} type="button" role="radio" aria-checked={value === key} className={pick(value === key)} onClick={() => onChange(key)}>
        <strong className={cn('text-sm', value === key && 'text-gold')}>{title}</strong><span className="text-xs text-fg-muted">{desc}</span>
      </button>)}
  </div>
}

export function SeriesPill({ blue, red, label }: { blue: number; red: number; label: string }) {
  return <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-line-strong bg-surface-2 px-3 py-1 text-sm">
    <strong className="text-team-blue-fg">Xanh {blue}</strong><span aria-hidden>—</span><strong className="text-team-red-fg">{red} Đỏ</strong><span className="text-fg-muted">· {label}</span>
  </span>
}

export interface Row { id: string; name: string; tags?: string[]; right?: ReactNode; me?: boolean; warn?: boolean; onOpen?: () => void; action?: ReactNode }
export function PlayerRow({ row, slot }: { row: Row; slot?: number }) {
  const body = <>
    {slot !== undefined && <span aria-hidden className="w-5 shrink-0 text-right text-xs font-semibold text-fg-subtle tabular-nums">{slot}</span>}
    <Avatar alt="" name={row.name} size={24} />
    <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={row.name}>{row.name}</span>
    {row.tags?.map(t => <Badge key={t} tone={t === 'Bạn' || t === 'Chủ' ? 'gold-outline' : 'neutral'} className="shrink-0">{t}</Badge>)}
  </>
  return <li className={cn('flex min-h-11 min-w-0 items-center gap-2 border-b border-line py-1 pr-2 pl-3 last:border-b-0', row.me && 'bg-gold-tint/60', row.warn && 'shadow-[inset_3px_0_0_var(--color-warning)]')}>
    {row.onOpen ? <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-gold" onClick={row.onOpen}>{body}</button> : <div className="flex min-w-0 flex-1 items-center gap-2">{body}</div>}
    {row.right && <span className="shrink-0 text-xs whitespace-nowrap text-fg-muted">{row.right}</span>}
    {row.action}
  </li>
}

export function TeamColumn({ side, rows, note }: { side: Side; rows: Row[]; note?: string }) {
  const blue = side === 'a', title = blue ? 'Đội Xanh' : 'Đội Đỏ'
  return <div className={cn('min-w-0 overflow-hidden rounded-card border', blue ? 'border-team-blue/30 bg-team-blue-body' : 'border-team-red/30 bg-team-red-body')}>
    <div className={cn('flex items-center justify-between gap-2 border-b border-line px-3 py-2', blue ? 'bg-team-blue-bg' : 'bg-team-red-bg')}>
      <h3 className={cn('font-display text-base font-bold', blue ? 'text-team-blue-fg' : 'text-team-red-fg')}>{title}</h3>
      <span className="text-xs text-fg-muted">{note ? `${note} · ` : ''}{rows.length}/5</span>
    </div>
    <ul aria-label={title}>{rows.map(r => <PlayerRow key={r.id} row={r} />)}</ul>
  </div>
}

export function BalanceStrip({ blue, red }: { blue: number; red: number }) {
  const gap = Math.round(Math.abs(blue - red) * 10) / 10, pct = blue + red > 0 ? Math.round(blue / (blue + red) * 100) : 50
  return <div aria-label="Chênh lệch sức mạnh hai đội" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-btn border border-line bg-surface-2 p-3 text-sm">
    <strong className="text-team-blue-fg">Xanh {blue}đ</strong>
    <div aria-hidden className="h-2 min-w-20 flex-1 overflow-hidden rounded-full bg-team-red-bg"><div className="h-full rounded-full bg-team-blue" style={{ width: `${pct}%` }} /></div>
    <strong className="text-team-red-fg">{red}đ Đỏ</strong>
    <Badge tone={gap === 0 ? 'success' : 'neutral'}>{gap === 0 ? 'Cân bằng' : `Chênh ${gap}đ`}</Badge>
  </div>
}

/** Tier pills on wide screens, a chip that opens the sheet on phones; rank always uses the chip. */
export function LevelControl({ mode, name, value, onPick, onOpen }: { mode: SplitTool; name: string; value: string | undefined; onPick: (v: string) => void; onOpen: () => void }) {
  const missing = levelScore(mode, value) === null
  const chip = <button type="button" aria-label={`Chọn ${mode === 'tier' ? 'mâm' : 'rank'} cho ${name}`} onClick={onOpen}
    className={cn('inline-flex min-h-8 max-w-32 shrink-0 items-center justify-center truncate rounded-btn border px-3 text-xs font-semibold whitespace-nowrap', mode === 'tier' && 'md:hidden',
      missing ? 'border-warning bg-warning-bg text-warning' : 'border-gold/40 bg-gold-tint text-gold')}>{missing ? (mode === 'tier' ? 'Chọn mâm' : 'Chọn rank') : levelText(mode, value)}</button>
  if (mode !== 'tier') return chip
  return <>
    <div role="radiogroup" aria-label={`Mâm cho ${name}`} className={cn('flex shrink-0 overflow-hidden rounded-btn border bg-surface-2 max-md:hidden', missing ? 'border-warning' : 'border-line-strong')}>
      {['1', '2', '3', '4', '5'].map(t => <button key={t} type="button" role="radio" aria-checked={value === t} aria-label={`Mâm ${t}`} onClick={() => onPick(t)}
        className={cn('size-8 border-r border-line text-xs font-semibold tabular-nums last:border-r-0', value === t ? 'bg-gold-tint font-bold text-gold' : 'text-fg-muted hover:bg-surface-3 hover:text-fg')}>{t}</button>)}
    </div>
    {chip}
  </>
}

export function LevelSheet({ mode, value, onPick }: { mode: SplitTool; value: string | undefined; onPick: (v: string) => void }) {
  const [group, setGroup] = useState(rankGroupOf(value ?? ''))
  if (mode === 'tier') return <div role="radiogroup" aria-label="Chọn mâm" className="grid gap-2">
    {TIER_META.map(t => <button key={t.key} type="button" role="radio" aria-checked={value === t.key} onClick={() => onPick(t.key)}
      className={cn('flex min-h-12 items-center justify-between gap-3 rounded-btn border px-4 py-2 text-left', value === t.key ? 'border-gold bg-gold-tint' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>
      <span className={cn('text-base font-bold', value === t.key ? 'text-gold' : 'text-fg')}>{t.label}</span><span className="text-xs text-fg-muted">{t.desc}</span>
    </button>)}
  </div>
  const active = RANK_GROUPS.find(g => g.key === group)
  return <div className="flex flex-col gap-3">
    <div className="grid grid-cols-2 gap-2" aria-label="Chọn bậc rank">
      {RANK_GROUPS.map(g => { const on = g.single ? value === g.single : group === g.key
        return <button key={g.key} type="button" aria-pressed={on} onClick={() => (g.single ? onPick(g.single) : setGroup(g.key))}
          className={cn('flex min-h-11 items-center justify-between gap-2 rounded-btn border px-3 py-2 text-left text-sm font-semibold', on ? 'border-gold bg-gold-tint text-gold' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>
          <span>{g.label}</span><span className="text-xs font-normal text-fg-muted">{g.single ? 'Chọn' : `${g.items.length} bậc`}</span></button> })}
    </div>
    {active && !active.single && <div role="radiogroup" aria-label={`Phân hạng ${active.label}`} className="grid grid-cols-[repeat(auto-fit,minmax(48px,1fr))] gap-2 rounded-btn border border-gold/35 bg-surface-2 p-3">
      {active.items.map(([id, roman]) => <button key={id} type="button" role="radio" aria-checked={value === id} aria-label={rankLabel(id)} onClick={() => onPick(id)}
        className={cn('min-h-11 rounded-btn border px-2 text-sm font-bold', value === id ? 'border-gold bg-gold-tint text-gold' : 'border-line-strong bg-surface-3 hover:border-gold hover:text-gold')}>{roman}</button>)}
    </div>}
  </div>
}

/** Lane and hero for one player; options already taken by a teammate are disabled. */
export function AssignSheet({ lane, hero, heroes, takenLanes, takenHeroes, onChange, onDone }: {
  lane: GameLane | null; hero: string | null; heroes: string[]; takenLanes: GameLane[]; takenHeroes: string[]
  onChange: (patch: { lane?: GameLane | null; hero?: string | null }) => void; onDone: () => void
}) {
  return <div className="flex flex-col gap-4">
    <div role="radiogroup" aria-label="Đường" className="grid grid-cols-5 gap-2">
      {LANES.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={lane === id} disabled={lane !== id && takenLanes.includes(id)} onClick={() => onChange({ lane: lane === id ? null : id })}
        className={cn('min-h-11 rounded-btn border text-sm font-semibold disabled:opacity-40', lane === id ? 'border-gold bg-gold-tint text-gold' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>{label}</button>)}
    </div>
    <div role="radiogroup" aria-label="Tướng" className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
      {heroes.map(h => <button key={h} type="button" role="radio" aria-checked={hero === h} disabled={hero !== h && takenHeroes.includes(h)} onClick={() => onChange({ hero: hero === h ? null : h })}
        className={cn('min-h-10 truncate rounded-btn border px-2 text-sm disabled:opacity-40', hero === h ? 'border-gold bg-gold-tint font-semibold text-gold' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>{h}</button>)}
    </div>
    <p className="text-xs text-fg-muted">{[laneLabel(lane), hero].filter(Boolean).join(' · ') || 'Chưa xếp đường và tướng.'}</p>
    <div className="flex justify-end"><Button variant="outline" onClick={onDone}>Xong</Button></div>
  </div>
}

export function ChoiceList({ items }: { items: { key: string; label: ReactNode; hint?: ReactNode; onClick: () => void; danger?: boolean }[] }) {
  return <div className="grid gap-2">{items.map(i => <button key={i.key} type="button" onClick={i.onClick}
    className={cn('flex min-h-11 w-full items-center justify-between gap-3 rounded-btn border px-3 py-2 text-left text-sm', i.danger ? 'border-danger/40 text-danger hover:bg-danger-bg' : 'border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3')}>
    <span className="min-w-0 break-words font-semibold">{i.label}</span>{i.hint && <span className="shrink-0 text-xs text-fg-muted">{i.hint}</span>}</button>)}</div>
}
