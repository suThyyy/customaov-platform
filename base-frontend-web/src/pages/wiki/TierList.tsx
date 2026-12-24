import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, Download, Link2, Pencil, Plus, Redo2, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import { searchHeroes } from '../../broadcast/v2/lineup/heroSearch'
import { getHeroPortrait } from '../../broadcast/v2/lineup/heroArt'
import { Button, IconButton } from '../../components/ui/Button'
import { FilterChips } from '../../components/ui/FilterChips'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../context/AppContext'
import { HEROES, type HeroRole, type HeroSummary } from '../../game-data'
import { cn } from '../../lib/cn'
import { HERO_ROLES, inputClass } from './shared'
import { WikiPage } from './WikiPage'
import {
  addTier, COLORS, decodeBoard, editTier, emptyBoard, encodeBoard, historyReducer, loadBoard, MAX_LABEL, MAX_TIERS, MAX_TITLE,
  moveHeroes, placedCount, removeTier, saveBoard, shiftTier, type Board, type Drop, type Tier,
} from './tierBoard'
import { drawBoard } from './tierImage'
import { useHeroDrag } from './useHeroDrag'

const BY_ID = new Map(HEROES.map(hero => [hero.id, hero]))
const BY_NAME = new Map(HEROES.map(hero => [hero.name, hero]))
const KNOWN: ReadonlySet<string> = new Set(BY_ID.keys())
const heroInfo = (id: string) => ({ name: BY_ID.get(id)!.name, portrait: getHeroPortrait(BY_ID.get(id)!.name) })
const tierName = (tier: Tier) => tier.label.trim() || 'không tên'

function Portrait({ hero }: { hero: HeroSummary }) {
  const src = getHeroPortrait(hero.name)
  return <>
    {src && <img src={src} alt="" width={72} height={72} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full object-cover" />}
    <span className="absolute inset-x-0 bottom-0 truncate bg-black/75 px-1 text-center text-xs text-white">{hero.name}</span>
  </>
}

function HeroTile({ hero, picked, moving, mark, where, onPick }: {
  hero: HeroSummary; picked: boolean; moving: boolean; mark?: 'before' | 'after'; where: string; onPick: () => void
}) {
  return <button type="button" data-hero={hero.id} aria-pressed={picked} aria-label={`${hero.name}, ${where}`} title={hero.name} onClick={onPick}
    onContextMenu={e => e.preventDefault()}
    className={cn('relative size-16 shrink-0 cursor-grab overflow-hidden rounded-btn bg-surface-3 select-none [-webkit-touch-callout:none] sm:size-[72px]',
      picked && 'ring-3 ring-gold', moving && 'opacity-35',
      mark === 'before' && 'shadow-[-4px_0_0_0_var(--color-gold)]', mark === 'after' && 'shadow-[4px_0_0_0_var(--color-gold)]')}>
    <Portrait hero={hero} />
  </button>
}

/** Read-only board, for a link someone shared. */
function SharedBoard({ board }: { board: Board }) {
  return <section aria-label={board.title} className="grid gap-1">
    <h2 className="mb-2 text-lg font-semibold break-words">{board.title}</h2>
    {board.tiers.map(tier => <div key={tier.id} className="flex min-h-20 overflow-hidden rounded-btn bg-surface">
      <strong style={{ backgroundColor: tier.color }} className="grid w-16 shrink-0 place-items-center p-1 text-center text-base break-words text-gold-ink sm:w-24">{tier.label}</strong>
      <ul className="flex min-w-0 flex-1 flex-wrap content-start gap-1.5 p-1.5">
        {tier.heroes.map(id => <li key={id} className="relative size-16 overflow-hidden rounded-btn bg-surface-3 sm:size-[72px]"><Portrait hero={BY_ID.get(id)!} /></li>)}
      </ul>
    </div>)}
  </section>
}

function TierEditor({ tier, first, last, only, onChange, onShift, onRemove }: {
  tier: Tier; first: boolean; last: boolean; only: boolean
  onChange: (change: Partial<Pick<Tier, 'label' | 'color'>>) => void; onShift: (step: -1 | 1) => void; onRemove: () => void
}) {
  const [label, setLabel] = useState(tier.label)
  return <form className="grid gap-4" onSubmit={e => { e.preventDefault(); onChange({ label: label.trim() }) }}>
    <label className="grid gap-1 text-sm font-semibold">Tên hàng
      <span className="flex gap-2"><input data-autofocus className={inputClass} value={label} maxLength={MAX_LABEL} onChange={e => setLabel(e.target.value)} />
        <Button type="submit" size="lg">Lưu tên</Button></span>
    </label>
    <div role="group" aria-label="Màu hàng" className="flex flex-wrap gap-2">
      {COLORS.map((color, i) => <button key={color} type="button" aria-label={`Màu ${i + 1}`} aria-pressed={tier.color === color} onClick={() => onChange({ color })}
        style={{ backgroundColor: color }} className={cn('size-11 rounded-btn', tier.color === color && 'ring-3 ring-gold ring-offset-2 ring-offset-surface')} />)}
    </div>
    <div className="flex flex-wrap gap-2 border-t border-line pt-4">
      <Button variant="outline" size="lg" disabled={first} leftIcon={<ArrowUp size={16} aria-hidden />} onClick={() => onShift(-1)}>Lên</Button>
      <Button variant="outline" size="lg" disabled={last} leftIcon={<ArrowDown size={16} aria-hidden />} onClick={() => onShift(1)}>Xuống</Button>
      <Button variant="ghost" size="lg" disabled={only} className="ml-auto" leftIcon={<Trash2 size={16} aria-hidden />} onClick={onRemove}>Xóa hàng</Button>
    </div>
  </form>
}

function Editor({ board, dispatch, canUndo, canRedo }: {
  board: Board; dispatch: (action: Parameters<typeof historyReducer>[1]) => void; canUndo: boolean; canRedo: boolean
}) {
  const { notify } = useToast()
  const [picked, setPicked] = useState<string[]>([])
  const [query, setQuery] = useState(''), [role, setRole] = useState<HeroRole | 'all'>('all')
  const [editing, setEditing] = useState<string | null>(null), closeEditor = useCallback(() => setEditing(null), [])
  const [said, say] = useState('')
  const [drawing, setDrawing] = useState(false)
  const rows = useRef<HTMLElement>(null)
  const set = (change: (board: Board) => Board) => dispatch({ type: 'set', change })

  function drop(ids: string[], to: Drop) {
    set(b => moveHeroes(b, ids, to))
    setPicked([])
    const tier = board.tiers.find(t => t.id === to.tier), who = ids.length > 1 ? `${ids.length} tướng` : BY_ID.get(ids[0])!.name
    say(tier ? `Đã xếp ${who} vào hàng ${tierName(tier)}.` : `Đã bỏ ${who} khỏi bảng.`)
  }
  const { drag, root, ghost, onPointerDown, justDropped } = useHeroDrag({
    idsFor: id => picked.includes(id) ? picked : [id],
    onDrop: drop,
  })
  const pick = (id: string) => { if (!justDropped()) setPicked(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id]) }
  /** The button that was pressed disappears with the selection, so focus returns to the board. */
  function send(tier: Tier | null) {
    drop(picked, { tier: tier?.id ?? null, index: tier?.heroes.length ?? 0 })
    rows.current?.focus({ preventScroll: true })
  }

  const placed = new Set(board.tiers.flatMap(tier => tier.heroes)), total = placed.size
  const pool = useMemo(() => searchHeroes(HEROES.map(hero => hero.name), query).map(found => BY_NAME.get(found.name)!)
    .filter(hero => role === 'all' || hero.role === role), [query, role]).filter(hero => !placed.has(hero.id))
  const edited = board.tiers.find(tier => tier.id === editing), at = edited ? board.tiers.indexOf(edited) : -1

  async function copyLink() {
    const url = `${location.origin}/wiki/tier-list#${encodeBoard(board)}`
    try { await navigator.clipboard.writeText(url); notify('Đã sao chép link.') } catch { notify('Không sao chép được', url) }
  }
  async function download() {
    setDrawing(true)
    try {
      const blob = await drawBoard(board, heroInfo), file = new File([blob], 'tier-list.png', { type: 'image/png' })
      // Phones save pictures through the share sheet; a download there lands in a files folder.
      if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] })
      } else {
        const url = URL.createObjectURL(blob), a = document.createElement('a')
        a.href = url
        a.download = file.name
        a.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 10000)
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') notify('Chưa tạo được ảnh. Hãy thử lại.')
    } finally { setDrawing(false) }
  }

  return <div ref={root} onPointerDown={onPointerDown} className={cn('grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,440px)]', picked.length > 0 && 'pb-32', drag && 'cursor-grabbing select-none')}>
    <section ref={rows} tabIndex={-1} aria-label="Bảng xếp hạng" className="grid min-w-0 gap-1 outline-none">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input key={board.title} aria-label="Tên bảng" className={cn(inputClass, 'min-w-0 flex-1 basis-60 font-semibold')} defaultValue={board.title} maxLength={MAX_TITLE}
          onBlur={e => { const title = e.target.value.trim(); if (title) set(b => ({ ...b, title })); else e.target.value = board.title }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        <IconButton label="Hoàn tác" className="size-11" disabled={!canUndo} onClick={() => dispatch({ type: 'undo' })}><Undo2 size={18} aria-hidden /></IconButton>
        <IconButton label="Làm lại thao tác" className="size-11" disabled={!canRedo} onClick={() => dispatch({ type: 'redo' })}><Redo2 size={18} aria-hidden /></IconButton>
        <Button variant="outline" size="lg" disabled={!total} leftIcon={<Link2 size={18} aria-hidden />} onClick={() => void copyLink()}>Sao chép link</Button>
        <Button size="lg" disabled={!total || drawing} leftIcon={<Download size={18} aria-hidden />} onClick={() => void download()}>{drawing ? 'Đang tạo ảnh' : 'Tải ảnh'}</Button>
      </div>
      {board.tiers.map(tier => {
        const over = drag?.over?.tier === tier.id ? drag.over.index : -1
        return <div key={tier.id} className="flex min-h-20 overflow-hidden rounded-btn bg-surface">
          <button type="button" aria-label={`Sửa hàng ${tierName(tier)}`} title="Sửa hàng" onClick={() => setEditing(tier.id)} style={{ backgroundColor: tier.color }}
            className="relative grid w-16 shrink-0 place-items-center p-1 text-center text-base font-bold break-words text-gold-ink sm:w-24">
            <span className="max-w-full min-w-0">{tier.label}</span><Pencil size={12} aria-hidden className="absolute right-1.5 bottom-1.5 opacity-60" />
          </button>
          <div data-drop={tier.id} role="group" aria-label={`Hàng ${tierName(tier)}, ${tier.heroes.length} tướng`}
            onClick={e => { if (picked.length && !justDropped() && !(e.target as Element).closest('[data-hero]')) send(tier) }}
            className={cn('flex min-w-0 flex-1 flex-wrap content-start gap-1.5 p-1.5 transition-colors', over >= 0 && 'bg-gold-tint')}>
            {tier.heroes.map((id, i) => <HeroTile key={id} hero={BY_ID.get(id)!} where={`hàng ${tierName(tier)}`} picked={picked.includes(id)} moving={!!drag?.ids.includes(id)}
              mark={over === i ? 'before' : over === tier.heroes.length && i === over - 1 ? 'after' : undefined} onPick={() => pick(id)} />)}
          </div>
        </div>
      })}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" size="lg" disabled={board.tiers.length >= MAX_TIERS} leftIcon={<Plus size={18} aria-hidden />} onClick={() => set(addTier)}>Thêm hàng</Button>
        <Button variant="ghost" size="lg" disabled={!total && !canUndo} leftIcon={<RotateCcw size={16} aria-hidden />} onClick={() => { set(emptyBoard); setPicked([]); notify('Đã xóa bảng.', 'Chọn Hoàn tác để lấy lại.') }}>Xóa bảng</Button>
      </div>
    </section>

    <section aria-labelledby="pool-title" className="grid min-w-0 gap-3 rounded-card border border-line bg-surface/90 p-3 lg:sticky lg:top-[calc(var(--header-h)+16px)]">
      <h2 id="pool-title" className="text-base font-semibold">Tướng chưa xếp ({HEROES.length - total})</h2>
      <p className="text-sm text-fg-muted">Kéo tướng vào hàng, hoặc chọn nhiều tướng rồi chọn hàng. Trên điện thoại, giữ vào tướng để kéo.</p>
      <input type="search" aria-label="Tìm tướng" placeholder="Tìm tướng" className={inputClass} value={query} onChange={e => setQuery(e.target.value)} />
      <FilterChips label="Lọc vai trò" value={role} onChange={setRole} options={[{ id: 'all', label: 'Tất cả' }, ...HERO_ROLES.map(id => ({ id, label: id }))]} />
      <div data-drop="" role="group" aria-label="Tướng chưa xếp" className={cn('flex min-h-24 flex-wrap content-start gap-1.5 rounded-btn p-1.5 lg:max-h-[calc(100dvh-24rem)] lg:min-h-48 lg:overflow-y-auto', drag?.over && !drag.over.tier && 'bg-gold-tint')}>
        {pool.map(hero => <HeroTile key={hero.id} hero={hero} where="chưa xếp" picked={picked.includes(hero.id)} moving={!!drag?.ids.includes(hero.id)} onPick={() => pick(hero.id)} />)}
        {!pool.length && <p className="p-3 text-sm text-fg-muted">{total === HEROES.length ? 'Đã xếp hết tướng.' : 'Không còn tướng nào khớp bộ lọc.'}</p>}
      </div>
    </section>

    {picked.length > 0 && !drag && <div role="toolbar" aria-label="Xếp tướng đã chọn"
      className="fixed inset-x-2 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+8px)] z-50 mx-auto grid max-w-2xl gap-2 rounded-card border border-gold/60 bg-surface-2 p-3 shadow-[var(--shadow-card)] md:bottom-4 lg:right-auto lg:left-8 lg:w-[min(36rem,50vw)]">
      <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">Xếp {picked.length} tướng vào hàng</span>
        <Button variant="ghost" size="sm" onClick={() => { setPicked([]); rows.current?.focus({ preventScroll: true }) }}>Bỏ chọn</Button></div>
      <div className="flex flex-wrap gap-2">
        {board.tiers.map(tier => <button key={tier.id} type="button" aria-label={`Xếp vào hàng ${tierName(tier)}`} onClick={() => send(tier)} style={{ backgroundColor: tier.color }}
          className="h-11 min-w-11 max-w-32 truncate rounded-btn px-3 text-sm font-bold text-gold-ink">{tier.label}</button>)}
        {picked.some(id => placed.has(id)) && <Button variant="outline" size="lg" onClick={() => send(null)}>Bỏ khỏi bảng</Button>}
      </div>
    </div>}

    {drag && <div ref={ghost} aria-hidden className="pointer-events-none fixed top-0 left-0 z-[95]">
      <div className="relative size-[72px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-btn shadow-[var(--shadow-card)] ring-3 ring-gold"><Portrait hero={BY_ID.get(drag.ids[0])!} /></div>
      {drag.ids.length > 1 && <span className="absolute -top-12 left-5 rounded-full bg-gold px-2 text-sm font-bold text-gold-ink">{drag.ids.length}</span>}
    </div>}
    <p role="status" className="sr-only">{said}</p>

    <Modal open={!!edited} onClose={closeEditor} title="Sửa hàng" placement="sheet">
      {edited && <TierEditor key={edited.id} tier={edited} first={at === 0} last={at === board.tiers.length - 1} only={board.tiers.length === 1}
        onChange={change => { set(b => editTier(b, edited.id, change)); if (change.label !== undefined) closeEditor() }}
        onShift={step => set(b => shiftTier(b, edited.id, step))} onRemove={() => { set(b => removeTier(b, edited.id)); closeEditor() }} />}
    </Modal>
  </div>
}

export default function TierList() {
  const { hash } = useLocation(), navigate = useNavigate(), { notify } = useToast()
  const [history, dispatch] = useReducer(historyReducer, null, () => ({ past: [], now: loadBoard(KNOWN), next: [] }))
  // The skip link replaces the hash with #main; that must not close a shared board.
  const [link, setLink] = useState(hash)
  if (hash !== link && hash !== '#main') setLink(hash)
  const shared = useMemo(() => link ? decodeBoard(link, KNOWN) : null, [link])
  const first = useRef(true), warned = useRef(false)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (!saveBoard(history.now) && !warned.current) { warned.current = true; notify('Không lưu được bảng', 'Trình duyệt đang chặn lưu dữ liệu. Hãy tải ảnh trước khi rời trang.') }
  }, [history.now, notify])
  const mine = () => navigate('/wiki/tier-list', { replace: true })

  return <WikiPage title="Tier List tướng" description="Xếp hạng tướng theo ý bạn, rồi tải ảnh hoặc gửi link cho bạn bè. Bảng tự lưu trên máy này.">
    {shared ? <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 rounded-card border border-gold/40 bg-surface p-4">
        <p className="min-w-0 flex-1 basis-60 text-sm">Bạn đang xem bảng được chia sẻ.{placedCount(history.now) > 0 && ' Chỉnh sửa bảng này sẽ thay bảng của bạn, có thể hoàn tác.'}</p>
        <Button variant="outline" size="lg" onClick={mine}>Mở bảng của tôi</Button>
        <Button size="lg" onClick={() => { dispatch({ type: 'set', change: () => shared }); mine() }}>Chỉnh sửa bảng này</Button>
      </div>
      <SharedBoard board={shared} />
    </div> : <Editor board={history.now} dispatch={dispatch} canUndo={history.past.length > 0} canRedo={history.next.length > 0} />}
  </WikiPage>
}
