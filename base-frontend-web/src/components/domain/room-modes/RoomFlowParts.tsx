import { useState, type DragEvent, type ReactNode } from 'react'
import { MoreVertical } from 'lucide-react'
import { RankName } from '../RankName'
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

export interface Row { id: string; name: string; tags?: string[]; right?: ReactNode; me?: boolean; warn?: boolean; onOpen?: () => void; action?: ReactNode; menu?: ReactNode; position?: number }
export function PlayerRow({ row, slot, draggable, onDragStart, onDragOver, onDrop, dropTarget }: { row: Row; slot?: number; draggable?: boolean; onDragStart?: (event: DragEvent<HTMLElement>) => void; onDragOver?: (event: DragEvent<HTMLLIElement>) => void; onDrop?: (event: DragEvent<HTMLLIElement>) => void; dropTarget?: boolean }) {
  const body = <>
    {slot !== undefined && <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-btn bg-surface-3 text-xs font-bold text-fg-muted tabular-nums">{slot.toString().padStart(2, '0')}</span>}
    <Avatar alt="" name={row.name} size={32} />
    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg" title={row.name}>{row.name}</span>
    {row.tags?.map(t => <Badge key={t} tone={t === 'Bạn' || t === 'Chủ' ? 'gold-outline' : 'neutral'} className="shrink-0">{t}</Badge>)}
  </>
  return <li onDragOver={onDragOver} onDrop={onDrop} className={cn('group flex min-h-14 min-w-0 items-center gap-2 border-b border-line px-3 py-2 last:border-b-0', row.me && 'bg-gold-tint/60', row.warn && 'border-l-2 border-l-warning bg-warning-bg/30', dropTarget && 'bg-gold-tint/40 ring-2 ring-inset ring-gold')}>
    {row.onOpen ? <button type="button" draggable={draggable} onDragStart={event => { event.dataTransfer.setData('text/plain', row.id); event.dataTransfer.effectAllowed = 'move'; onDragStart?.(event) }} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-btn text-left focus-visible:outline-offset-2" onClick={row.onOpen}>{body}</button> : <div draggable={draggable} onDragStart={event => { event.dataTransfer.setData('text/plain', row.id); event.dataTransfer.effectAllowed = 'move'; onDragStart?.(event) }} className="flex min-w-0 flex-1 items-center gap-2">{body}</div>}
    {row.right && <span className={cn('shrink-0 rounded-btn border px-2 py-1 text-xs font-semibold whitespace-nowrap', row.warn ? 'border-warning/40 bg-warning-bg text-warning' : 'border-line bg-surface-2 text-fg-muted')}>{row.right}</span>}
    {row.action}
    {row.menu}
  </li>
}

export function RosterBoard({ rows, capacity = 10, onAdd }: { rows: Row[]; capacity?: number; onAdd?: () => void }) {
  const remaining = Math.max(0, capacity - rows.length)
  return <div className="overflow-hidden rounded-card border border-line-strong bg-surface">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-3">
      <div><h2 className="text-base font-semibold">Danh sách ván này ({rows.length}/{capacity})</h2><p className="text-xs text-fg-muted">Đội hình trung lập · chưa gán đội</p></div>
    </div>
    {rows.length === 0
      ? <div className="grid min-h-32 place-items-center p-6 text-center"><div><span aria-hidden className="mx-auto mb-2 grid size-9 place-items-center rounded-full bg-surface-3 text-fg-muted">＋</span><p className="text-sm font-semibold">Chưa có người chơi</p><p className="text-xs text-fg-muted">Mời người chơi hoặc thêm tên từ khu vực Hàng chờ.</p></div></div>
      : <ol aria-label="Danh sách người chơi trung lập" className="grid sm:grid-cols-2">{rows.map((row, i) => <PlayerRow key={row.id} slot={i + 1} row={row} />)}</ol>}
    {remaining > 0 && <div className="empty-seats" aria-label={`${remaining} vị trí còn trống`}>
      {Array.from({ length: remaining }, (_, i) => onAdd ?
        <button type="button" key={i} className="min-w-11 rounded-btn border border-dashed border-line-strong text-team-blue-fg" aria-label={'Thêm người · suất ' + (rows.length+i+1)} onClick={onAdd}>{String(rows.length+i+1).padStart(2,'0')} · + Thêm người</button>
        : <span key={i}>{rows.length+i+1}</span>)}
    </div>}
  </div>
}

export function PlayerActions({ onRequeue, onKick }: { onRequeue?: () => void; onKick?: () => void }) {
  const [open, setOpen] = useState(false)
  return <div className="relative shrink-0">
    <button type="button" aria-label="Thao tác người chơi" title="Thao tác người chơi" onClick={event => { event.stopPropagation(); setOpen(v => !v) }} className="grid size-9 place-items-center rounded-btn text-fg-muted hover:bg-surface-3 hover:text-fg focus-visible:outline-offset-2">
      <MoreVertical size={18} aria-hidden />
    </button>
    {open && <div role="menu" className="absolute top-10 right-0 z-20 grid min-w-48 gap-1 rounded-card border border-line-strong bg-surface p-1 shadow-card">
      {onRequeue && <button type="button" role="menuitem" className="rounded-btn px-3 py-2 text-left text-sm hover:bg-surface-3" onClick={() => { setOpen(false); onRequeue() }}>Chuyển xuống hàng chờ</button>}
      {onKick && <button type="button" role="menuitem" className="rounded-btn px-3 py-2 text-left text-sm text-danger hover:bg-danger-bg" onClick={() => { setOpen(false); onKick() }}>Kick</button>}
    </div>}
  </div>
}

export function TeamColumn({ side, rows, note, onDragStart, onDragOver, onDrop, onAddSlot, draggable = false, dropTargetId }: { side: Side; rows: Row[]; note?: string; onDragStart?: (id: string) => void; onDragOver?: (event: DragEvent<HTMLLIElement>, targetId: string) => void; onDrop?: (targetId: string) => void; onAddSlot?: (slot: number) => void; draggable?: boolean; dropTargetId?: string }) {
  const blue = side === 'a', title = blue ? 'Đội Xanh' : 'Đội Đỏ'
  return <section aria-label={title} className={cn('relative min-w-0 overflow-hidden rounded-card border', blue ? 'border-team-blue/40 bg-team-blue-body' : 'border-team-red/40 bg-team-red-body')}>
    <div className={cn('flex min-h-16 items-center justify-between gap-3 border-b border-line px-4 py-3', blue ? 'bg-team-blue-bg' : 'bg-team-red-bg')}>
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-btn border text-xs font-black tracking-wide', blue ? 'border-team-blue/50 bg-team-blue/10 text-team-blue-fg' : 'border-team-red/50 bg-team-red/10 text-team-red-fg')}>{blue ? 'BLU' : 'RED'}</span>
        <div className="min-w-0"><span className="block text-xs font-semibold uppercase tracking-wider text-fg-muted">{blue ? 'Blue team' : 'Red team'}</span>
          <h3 className={cn('font-display text-lg font-bold', blue ? 'text-team-blue-fg' : 'text-team-red-fg')}>{title}</h3></div>
      </div>
      <div className="shrink-0 text-right"><span className={cn('block font-display text-lg font-bold tabular-nums', blue ? 'text-team-blue-fg' : 'text-team-red-fg')}>{rows.length}<span className="text-sm font-medium text-fg-muted">/5</span></span>
        {note && <span className="block text-xs text-fg-muted">{note}</span>}</div>
    </div>
    <ul>{rows.map((r, i) => <PlayerRow key={r.id} row={r} slot={r.position ?? i + 1} draggable={draggable} onDragStart={() => onDragStart?.(r.id)} onDragOver={event => onDragOver?.(event, r.id)} onDrop={() => onDrop?.(r.id)} dropTarget={dropTargetId === r.id} />)}</ul>
    {rows.length < 5 && <div className="grid gap-2 border-t border-line p-3 sm:grid-cols-2">{Array.from({ length: 5 }, (_, i) => i + 1).filter(slot => !rows.some(r => (r.position ?? 0) === slot)).map(slot => onAddSlot
      ? <button key={slot} type="button" onClick={() => onAddSlot(slot)} className="flex min-h-12 items-center gap-2 rounded-btn border border-dashed border-line-strong px-3 text-left text-xs text-fg-subtle hover:border-gold hover:bg-gold-tint hover:text-gold"><span aria-hidden className="grid size-7 place-items-center rounded-btn bg-surface-3 text-base">+</span><span><strong className="block text-fg-muted">Vị trí {slot.toString().padStart(2, '0')}</strong><span>Thêm người chơi</span></span></button>
      : <div key={slot} className="flex min-h-12 items-center gap-2 rounded-btn border border-dashed border-line px-3 text-xs text-fg-subtle"><span aria-hidden className="grid size-7 place-items-center rounded-btn bg-surface-3 text-base">＋</span><span><strong className="block text-fg-muted">Vị trí {slot.toString().padStart(2, '0')}</strong><span>Chờ bổ sung</span></span></div>)}</div>}
  </section>
}

export function BalanceStrip({ blue, red, mode }: { blue: number; red: number; mode: Extract<SplitTool, 'tier' | 'rank'> }) {
  const gap = Math.round(Math.abs(blue - red) * 10) / 10
  return <div aria-label={`Điểm quy đổi theo ${mode === 'tier' ? 'Tier' : 'rank'}`} className="grid gap-3 rounded-card border border-line-strong bg-surface-2 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
    <div className="flex items-center justify-between gap-3 rounded-btn border border-team-blue/30 bg-team-blue-bg px-3 py-2 sm:justify-start"><span className="text-xs font-semibold text-team-blue-fg">XANH</span><strong className="font-display text-lg tabular-nums text-team-blue-fg">{blue}<span className="ml-1 text-xs font-medium">điểm</span></strong></div>
    <div className="flex items-center justify-center gap-2 sm:flex-col sm:gap-1"><span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">Chênh lệch</span><Badge tone={gap === 0 ? 'success' : 'neutral'}>{gap} điểm</Badge></div>
    <div className="flex items-center justify-between gap-3 rounded-btn border border-team-red/30 bg-team-red-bg px-3 py-2 sm:justify-end"><strong className="font-display text-lg tabular-nums text-team-red-fg">{red}<span className="ml-1 text-xs font-medium">điểm</span></strong><span className="text-xs font-semibold text-team-red-fg">ĐỎ</span></div>
    <p className="text-xs text-fg-muted sm:col-span-3">Điểm quy đổi theo {mode === 'tier' ? 'Tier' : 'rank'} đã chọn · dùng để so sánh cách chia, không phải MMR trong game.</p>
  </div>
}

export function MatchupDivider({ method }: { method: string }) {
  return <div className="flex items-center justify-center gap-2 py-1 md:flex-col md:px-1" aria-label="Đối đầu hai đội">
    <span aria-hidden className="h-px min-w-6 flex-1 bg-line-strong md:h-8 md:min-w-0 md:flex-none md:w-px" />
    <span className="grid size-11 shrink-0 place-items-center rounded-full border border-gold/50 bg-gold-tint font-display text-sm font-bold tracking-wider text-gold">VS</span>
    <Badge>{method}</Badge>
    <span aria-hidden className="h-px min-w-6 flex-1 bg-line-strong md:h-8 md:min-w-0 md:flex-none md:w-px" />
  </div>
}

/** Tier pills on wide screens, a chip that opens the sheet on phones; rank always uses the chip. */
export function LevelControl({ mode, name, value, onPick, onOpen }: { mode: SplitTool; name: string; value: string | undefined; onPick: (v: string) => void; onOpen: () => void }) {
  const missing = levelScore(mode, value) === null
  const chip = <button type="button" aria-label={`Chọn ${mode === 'tier' ? 'Tier' : 'rank'} cho ${name}`} onClick={onOpen}
    className={cn('inline-flex min-h-8 max-w-32 shrink-0 items-center justify-center truncate rounded-btn border px-3 text-xs font-semibold whitespace-nowrap', mode === 'tier' && 'md:hidden',
      missing ? 'border-warning bg-warning-bg text-warning' : 'border-gold/40 bg-gold-tint text-gold')}>{missing ? (mode === 'tier' ? 'Chọn Tier' : 'Chọn rank') : levelText(mode, value)}</button>
  if (mode !== 'tier') return chip
  return <>
    <div role="radiogroup" aria-label={`Tier cho ${name}`} className={cn('flex shrink-0 overflow-hidden rounded-btn border bg-surface-2 max-md:hidden', missing ? 'border-warning' : 'border-line-strong')}>
      {['1', '2', '3', '4', '5'].map(t => <button key={t} type="button" role="radio" aria-checked={value === t} aria-label={`Tier ${t}`} onClick={() => onPick(t)}
        className={cn('size-8 border-r border-line text-xs font-semibold tabular-nums last:border-r-0', value === t ? 'bg-gold-tint font-bold text-gold' : 'text-fg-muted hover:bg-surface-3 hover:text-fg')}>{t}</button>)}
    </div>
    {chip}
  </>
}

export function LevelSheet({ mode, value, onPick }: { mode: SplitTool; value: string | undefined; onPick: (v: string) => void }) {
  const [group, setGroup] = useState(rankGroupOf(value ?? ''))
  if (mode === 'tier') return <div role="radiogroup" aria-label="Chọn Tier" className="grid gap-2">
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
          <RankName id={g.key} label={g.label}/><span className="text-xs font-normal text-fg-muted">{g.single ? 'Chọn' : `${g.items.length} bậc`}</span></button> })}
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
  const [query,search]=useState('')
  const normalize=(s:string)=>s.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/đ/g,'d')
  const visible=heroes.filter(h=>normalize(h).includes(normalize(query.trim())))
  return <div className="flex flex-col gap-4">
    <div role="radiogroup" aria-label="Đường" className="grid grid-cols-5 gap-2">
      {LANES.map(([id, label]) => <button key={id} data-lane={id} type="button" role="radio" aria-checked={lane === id} disabled={lane !== id && takenLanes.includes(id)} onClick={() => onChange({ lane: lane === id ? null : id })}
        className={cn('min-h-11 rounded-btn border text-sm font-semibold disabled:opacity-40', lane === id ? 'border-gold bg-gold-tint text-gold' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>{label}</button>)}
    </div>
    <input aria-label="Tìm tướng" className="rounded-btn bg-surface-2 p-3" value={query} placeholder="Tìm tên tướng" onChange={e=>search(e.target.value)}/>
    {!visible.length&&<p role="status">Không tìm thấy tướng.</p>}
    <div role="radiogroup" aria-label="Tướng" className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
      {visible.map(h => <button key={h} type="button" role="radio" aria-checked={hero === h} disabled={hero !== h && takenHeroes.includes(h)} onClick={() => onChange({ hero: hero === h ? null : h })}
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
