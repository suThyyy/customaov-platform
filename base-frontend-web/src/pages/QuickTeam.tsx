import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { X, Shuffle, Layers, Trophy } from 'lucide-react'
import type { TeamSplitMode } from '@customaov/team-core'
import { Badge } from '../components/ui/primitives'
import { Portrait, RankIcon } from '../features/quick-team/Portrait'
import { useReveal } from '../features/quick-team/arena'
import '../features/quick-team/arena.css'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../context/AppContext'
import { cn } from '../lib/cn'
import {
  analyze, emptyPlayers, fillNames, fmtNum, generate, MODE_LABEL, nextMissing, parseLines, pasteStart, RANK_GROUPS,
  rankGroupOf, rankLabel, scoreGap, shareText, swap, teamScore, TIER_META, type QuickPlayer, type QuickResult,
} from '../features/quick-team/model'
import { loadSession, saveSession, type Lineup } from '../features/quick-team/session'

const MODES: TeamSplitMode[] = ['random', 'tier', 'rank']
const TIERS = ['1', '2', '3', '4', '5']
const usesTierSheet = () => window.matchMedia?.('(max-width: 1023px)')?.matches ?? false
const focusById = (id: string) => window.setTimeout(() => document.getElementById(id)?.focus(), 0)
const levelWord = (mode: TeamSplitMode) => (mode === 'tier' ? 'Tier' : 'rank')
const levelOf = (p: QuickPlayer, mode: TeamSplitMode) => (mode === 'tier' ? `Tier ${p.tier}` : mode === 'rank' ? rankLabel(p.rank) : '')
const field = 'w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 p-3 text-base text-fg placeholder:text-fg-subtle focus:border-gold/60 focus:outline-none'

function PasteDialog({ onApply, onCancel }: { onApply: (names: string[]) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  const names = parseLines(text)
  const count = names.length === 0
    ? { text: 'Tối đa 10 người. Dán nhiều hơn thì chỉ lấy 10 người đầu.', tone: 'text-fg-muted' }
    : names.length > 10
      ? { text: `Có ${names.length} tên. Chỉ lấy 10 người đầu, bỏ ${names.length - 10} người cuối.`, tone: 'text-warning' }
      : { text: `${names.length}/10 người`, tone: 'text-success' }
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold text-fg">Danh sách tên</span>
        <span className="text-xs text-fg-muted">Mỗi người một dòng. Tự bỏ số thứ tự và gạch đầu dòng.</span>
        <textarea data-autofocus className={cn(field, 'mt-1 min-h-56 resize-y text-sm')} placeholder={'1. Nam\n2. Hùng\n3. Thảo Vy\n...'} value={text} onChange={e => setText(e.target.value)} />
      </label>
      <p role="status" className={cn('text-sm', count.tone)}>{count.text}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Hủy</Button>
        <Button disabled={names.length === 0} onClick={() => onApply(names)}>Điền vào danh sách</Button>
      </div>
    </div>
  )
}

function ShareDialog({ text, code, onCode, onClose, onCopied }: {
  text: string
  code: string
  onCode: (code: string) => void
  onClose: () => void
  onCopied: () => void
}) {
  const preview = useRef<HTMLTextAreaElement>(null)
  const [fallback, setFallback] = useState(false)
  const canShare = typeof navigator.share === 'function'
  const copy = async () => {
    setFallback(false)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no-clipboard')
      await navigator.clipboard.writeText(text)
      onCopied()
    } catch {
      setFallback(true)
      preview.current?.focus()
      preview.current?.select()
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold text-fg">ID phòng trong game <span className="font-normal text-fg-muted">(không bắt buộc)</span></span>
        <input data-autofocus className={cn(field, 'h-11 py-2')} inputMode="numeric" autoComplete="off" maxLength={10} placeholder="Ví dụ: 482913" value={code} onChange={e => onCode(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold text-fg">Xem trước nội dung</span>
        <textarea ref={preview} readOnly className={cn(field, 'min-h-56 resize-y text-sm')} value={text} />
      </label>
      {fallback && <p role="status" className="text-sm text-warning">Không thể tự sao chép. Nội dung đã chọn sẵn — hãy sao chép thủ công.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Đóng</Button>
        {canShare && <Button variant="outline" onClick={() => void navigator.share({ title: 'Đội hình 5v5', text }).catch(() => undefined)}>Chia sẻ</Button>}
        <Button onClick={() => void copy()}>Sao chép</Button>
      </div>
    </div>
  )
}

export default function QuickTeam() {
  const { notify } = useToast()
  const [saved] = useState(loadSession)
  const [players, setPlayers] = useState(() => saved?.players ?? emptyPlayers())
  const [mode, setMode] = useState<TeamSplitMode>(saved?.mode ?? 'tier')
  const [lineup, setLineup] = useState<Lineup | null>(saved?.lineup ?? null)
  const [previous, setPrevious] = useState<Lineup | null>(saved?.previous ?? null)
  const { result, manual, stale } = lineup ?? { result: null, manual: false, stale: false }
  const [showValidation, setShowValidation] = useState(false)
  const [pasteNotice, setPasteNotice] = useState('')
  const [view, setView] = useState<'list' | 'result'>(saved?.view ?? 'list')
  const [gameRoomCode, setGameRoomCode] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [tierIdx, setTierIdx] = useState<number | null>(null)
  const [rankSheet, setRankSheet] = useState<{ idx: number; group: string } | null>(null)
  const [swapFor, setSwapFor] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [undoMessage, setUndoMessage] = useState('')
  const undoTimer = useRef<number | undefined>(undefined)
  const info = analyze(players, mode)
  const reveal = useReveal()
  const showResult = view === 'result' && result !== null
  const [full,setFull] = useState(false)
  useEffect(()=>{
    const exit = (e: globalThis.KeyboardEvent) => { if(e.key==='Escape') setFull(false) }
    const sync = ()=>setFull(Boolean(document.fullscreenElement))
    document.addEventListener('keydown',exit)
    document.addEventListener('fullscreenchange',sync)
    return ()=>{document.removeEventListener('keydown',exit);document.removeEventListener('fullscreenchange',sync)}
  },[])

  useEffect(() => saveSession({ players, mode, view, lineup, previous }), [players, mode, view, lineup, previous])
  const hideUndoBar = useCallback(() => { window.clearTimeout(undoTimer.current); setUndoMessage('') }, [])
  useEffect(() => () => window.clearTimeout(undoTimer.current), [])
  const closePaste = useCallback(() => setPasteOpen(false), [])
  const closeTier = useCallback(() => setTierIdx(null), [])
  const closeRank = useCallback(() => setRankSheet(null), [])
  const closeSwap = useCallback(() => setSwapFor(null), [])
  const closeShare = useCallback(() => setShareOpen(false), [])
  const closeClear = useCallback(() => setClearOpen(false), [])

  const asStale = (current: Lineup | null) => current && { ...current, stale: true }
  const markEdited = () => { hideUndoBar(); setLineup(asStale); setPrevious(asStale) }
  const edit = (next: QuickPlayer[]) => { setPlayers(next); markEdited() }
  const update = (index: number, patch: Partial<QuickPlayer>) => edit(players.map((p, i) => (i === index ? { ...p, ...patch } : p)))
  const openRank = (idx: number) => setRankSheet({ idx, group: rankGroupOf(players[idx].rank) })

  const applyNames = (names: string[], start: number) => {
    const filled = fillNames(players, names, start)
    edit(filled.players)
    if (filled.overflow.length > 0) {
      const sample = filled.overflow.slice(0, 3).join(', ') + (filled.overflow.length > 3 ? '…' : '')
      setPasteNotice(`Đã điền ${filled.placed} người (tối đa 10). Bỏ qua ${filled.overflow.length} người thừa: ${sample}.`)
    } else {
      setPasteNotice('')
    }
    focusById(`qk-name-${Math.min(9, start + filled.placed)}`)
  }

  const pickTier = (idx: number, tier: string) => {
    const next = players.map((p, i) => (i === idx ? { ...p, tier } : p))
    edit(next)
    const n = nextMissing(next, idx, 'tier')
    setTierIdx(n >= 0 ? n : null)
  }
  const pickRank = (idx: number, rank: string) => {
    const next = players.map((p, i) => (i === idx ? { ...p, rank } : p))
    edit(next)
    const n = nextMissing(next, idx, 'rank')
    setRankSheet(n >= 0 ? { idx: n, group: rankGroupOf(next[n].rank) } : null)
  }

  const runSplit = () => {
    setShowValidation(true)
    if (!info.valid) {
      setView('list')
      if (info.duplicates > 0) {
        focusById(`qk-name-${info.duplicate.findIndex(Boolean)}`)
        notify('Có tên trùng nhau. Hãy sửa lại trước khi chia đội.')
      } else if (info.firstEmpty >= 0) {
        focusById(`qk-name-${info.firstEmpty}`)
        notify(`Thiếu ${10 - info.filled} người để đủ 10.`)
      } else {
        const first = info.missingLevel.findIndex(Boolean)
        if (mode === 'rank') openRank(first)
        else if (usesTierSheet()) setTierIdx(first)
        else focusById(`qk-tier-${first}-1`)
        notify(`Còn ${info.missingLevelAll} người chưa chọn ${levelWord(mode)}.`)
      }
      return
    }
    hideUndoBar()
    setPrevious(lineup)
    setLineup({ result: generate(players, mode, result?.teamA.map(p => p.id)), manual: false, stale: false })
    setView('result')
    reveal.start()
  }

  const doSwap = (targetId: string) => {
    if (!lineup || !result || !swapFor) return
    const me = [...result.teamA, ...result.teamB].find(p => p.id === swapFor)
    const other = [...result.teamA, ...result.teamB].find(p => p.id === targetId)
    setPrevious(lineup)
    setLineup({ ...lineup, result: swap(result, swapFor, targetId), manual: true })
    setSwapFor(null)
    hideUndoBar()
    setUndoMessage(`Đã đổi chỗ ${me?.name} và ${other?.name}.`)
    undoTimer.current = window.setTimeout(() => setUndoMessage(''), 6000)
  }

  const openView = (next: 'list' | 'result') => {
    hideUndoBar()
    setView(next)
    if (window.scrollY) window.scrollTo(0, 0)
  }

  // Đổi chỗ hai đội hình cho nhau, nên bấm nhầm thì bấm lại lần nữa.
  const showPrevious = () => {
    hideUndoBar()
    setLineup(previous)
    setPrevious(lineup)
  }

  const clearAll = () => {
    hideUndoBar()
    setPlayers(emptyPlayers())
    setLineup(null)
    setPrevious(null)
    setShowValidation(false)
    setPasteNotice('')
    setView('list')
    setClearOpen(false)
    notify('Đã xóa danh sách.')
    focusById('qk-name-0')
  }

  const tierKey = (e: KeyboardEvent<HTMLButtonElement>, idx: number, current: number) => {
    let next: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = current === 5 ? 1 : current + 1
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = current === 1 ? 5 : current - 1
    else if (TIERS.includes(e.key)) next = Number(e.key)
    if (next === null) return
    e.preventDefault()
    update(idx, { tier: String(next) })
    focusById(`qk-tier-${idx}-${next}`)
  }

  const ready = info.names.filter((name,i)=>name && !info.duplicate[i] && !info.missingLevel[i]).length
  const statusParts: string[] = []
  if (info.duplicates > 0) statusParts.push('Có tên trùng nhau')
  else if (mode !== 'random' && (info.filled === 10 ? info.missingLevelAll : info.missingLevelNamed) > 0)
    statusParts.push(`Còn ${info.filled === 10 ? info.missingLevelAll : info.missingLevelNamed} người chưa chọn ${levelWord(mode)}`)
  else if (info.filled === 10) statusParts.push('Sẵn sàng chia đội')
  const statusTone = info.duplicates > 0 ? 'text-danger' : showValidation && !info.valid ? 'text-warning' : info.valid ? 'text-success' : 'text-fg-muted'

  const swapPlayer = result && swapFor ? [...result.teamA, ...result.teamB].find(p => p.id === swapFor) : undefined
  const swapInA = Boolean(result?.teamA.some(p => p.id === swapFor))
  const tierPlayer = tierIdx === null ? undefined : players[tierIdx]
  const rankPlayer = rankSheet ? players[rankSheet.idx] : undefined
  const activeGroup = RANK_GROUPS.find(g => g.key === rankSheet?.group)
  const sheetName = (p: QuickPlayer, i: number) => p.name.trim() || `Người chơi ${i + 1}`
  const remaining = (field: 'tier' | 'rank') => players.filter(p => p.name.trim() && !(field === 'tier' ? TIERS.includes(p.tier) : rankLabel(p.rank))).length

  return <>
    <div className={cn('arena',showResult && 'duel',reveal.running && 'casting',full && 'cinema')} ref={reveal.root}>
    {!full && !reveal.running && reveal.settings}
    {(!showResult || reveal.running) && <div className="assembly" inert={reveal.running}>
      <h1>Chia đội nhanh</h1>
      {result && !reveal.running
        ? <Button variant="outline" onClick={()=>openView('result')}>Xem lại đội hình</Button>
        : <p>Tập hợp chiến hữu. Phân chia đội hình. Sẵn sàng giao chiến.</p>}
      <div role="radiogroup" aria-label="Cách chia đội" className="split-options">
        {MODES.map(m => (
          <button key={m} type="button" role="radio" aria-checked={mode === m}
            className={cn('min-h-9 rounded-btn px-4 text-sm font-semibold whitespace-nowrap transition-colors max-md:px-2', mode === m ? 'bg-gold-tint text-gold ring-1 ring-gold/40' : 'text-fg-muted hover:text-fg')}
            aria-label={MODE_LABEL[m]}
            onClick={() => { if (mode !== m) { setMode(m); markEdited() } }}>
              {m==='random'?<Shuffle/>:m==='tier'?<Layers/>:<Trophy/>}
              {m==='rank'?'Theo Rank':MODE_LABEL[m]}
          </button>
        ))}
      </div>
          <ol aria-label="Danh sách 10 người chơi">
            {players.map((p, i) => {
              const dup = info.duplicate[i], missName = showValidation && !info.names[i], missLevel = info.missingLevel[i]
              return (
                <li key={p.id} data-source={p.id} className={cn(p.name.trim() && 'occupied',dup && 'invalid')}
                  onClick={e=>{if(!(e.target as HTMLElement).closest('button,input')) focusById('qk-name-'+i)}}>
                  <b> {String(i+1).padStart(2,'0')}</b>
                  {p.name.trim()?<Portrait player={p}/>:<strong>＋</strong>}
                  <div className="entry">
                    <input id={`qk-name-${i}`} aria-label={`Tên người chơi ${i + 1}`} maxLength={60} autoComplete="off" value={p.name}
                      placeholder="Nhập tên" aria-invalid={dup || missName}
                      className="h-9 w-full min-w-0 rounded-btn border border-transparent bg-transparent px-2 text-sm font-medium text-fg placeholder:font-normal placeholder:text-fg-subtle focus:border-gold/60 focus:bg-surface-3 focus:outline-none max-md:h-10 max-md:text-base"
                      onChange={e => update(i, { name: e.target.value })}
                      onKeyDown={e => {
                        if(e.nativeEvent.isComposing || e.keyCode===229) return
                        if (e.key === 'Enter') { e.preventDefault(); focusById(i < 9 ? 'qk-name-'+(i+1) : 'qk-split') }
                        else if (e.key === 'Backspace' && p.name === '' && i > 0) { e.preventDefault(); focusById(`qk-name-${i - 1}`) }
                      }}
                      onPaste={e => {
                        const names = parseLines(e.clipboardData.getData('text'))
                        if (names.length > 1) { e.preventDefault(); applyNames(names, i) }
                      }} />
                    {dup && <span className="shrink-0 rounded-full bg-danger-bg px-2 py-1 text-xs font-semibold whitespace-nowrap text-danger">Trùng tên</span>}
                    {p.name && <button type="button" aria-label={`Xóa tên người chơi ${i + 1}`} className="grid size-8 shrink-0 place-items-center rounded-btn text-fg-subtle hover:bg-surface-3 hover:text-fg"
                      onClick={() => { update(i, { name: '' }); focusById(`qk-name-${i}`) }}><X size={16} aria-hidden /></button>}
                  </div>
                  {mode === 'tier' && <>
                    <div role="radiogroup" aria-label={`Tier cho người chơi ${i + 1}`} className={cn('flex shrink-0 overflow-hidden rounded-btn border bg-surface-2 max-lg:hidden', missLevel ? 'border-warning' : 'border-line-strong')}>
                      {TIERS.map(t => (
                        <button key={t} id={`qk-tier-${i}-${t}`} type="button" role="radio" aria-checked={p.tier === t} aria-label={`Tier ${t}`}
                          tabIndex={(p.tier ? p.tier === t : t === '1') ? 0 : -1}
                          className={cn('size-8 border-r border-line text-xs font-semibold tabular-nums transition-colors last:border-r-0', p.tier === t ? 'bg-gold-tint font-bold text-gold' : 'text-fg-muted hover:bg-surface-3 hover:text-fg')}
                          onClick={() => update(i, { tier: t })} onKeyDown={e => tierKey(e, i, Number(t))}>{t}</button>
                      ))}
                    </div>
                    <LevelChip className="lg:hidden" set={Boolean(p.tier)} missing={missLevel} label={`Chọn Tier cho người chơi ${i + 1}`} onClick={() => setTierIdx(i)}>{p.tier ? `Tier ${p.tier}` : 'Chọn Tier'}</LevelChip>
                  </>}
                  {mode==='rank' && <button className="rank-choice" aria-label={'Chọn rank cho người chơi '+(i+1)} onClick={()=>openRank(i)}><RankIcon id={p.rank}/>{rankLabel(p.rank)||'Chọn rank'}</button>}
                </li>
              )
            })}
          </ol>

        {pasteNotice && <div role="status" className="flex items-center justify-between gap-3 rounded-btn border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-warning">
          <span className="min-w-0">{pasteNotice}</span>
          <Button variant="ghost" size="sm" onClick={() => setPasteNotice('')}>Đóng</Button>
        </div>}

      <div className="commands">
        <Button variant="outline" onClick={()=>setPasteOpen(true)}>Dán danh sách</Button>
        <div role="status" className={statusTone}>
          <b>{String(ready).padStart(2,'0')}/10</b>
          {players.map((p,i)=><i key={p.id} className={i<ready?'charged':''}/>)}
          <small>{statusParts[0] || 'Nhập đủ 10 người'}</small>
        </div>
        <Button variant="ghost" onClick={()=>setClearOpen(true)}>Xóa danh sách</Button>
      </div>
      {stale && <p>Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.</p>}
      <Button id="qk-split" disabled={!info.valid} onClick={runSplit}><Shuffle/>{result?'Chia lại':'Chia đội'}</Button>
    </div>}
    {showResult && <section aria-label="Kết quả chia đội" inert={reveal.running} className="lineup">
      <h1>Đội hình sẵn sàng</h1>
      <div className="versus">
        <TeamColumn blue team={result.teamA} mode={result.mode} disabled={full} onSwap={setSwapFor}/>
        <div className="emblem"><b>VS</b></div>
        <TeamColumn blue={false} team={result.teamB} mode={result.mode} disabled={full} onSwap={setSwapFor}/>
      </div>
      {!full && result.mode!=='random' && <BalanceStrip result={result}/>}
      {stale && <p>Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.</p>}
      <div className="commands">
        {manual && <Badge>Chỉnh tay</Badge>}
        {!full && <>
          <Button onClick={()=>setShareOpen(true)}>Chia sẻ đội hình</Button>
          <Button variant="outline" onClick={runSplit}>Chia lại</Button>
          {previous && <Button variant="outline" onClick={showPrevious}>Đội hình trước</Button>}
          <Button variant="ghost" onClick={()=>openView('list')}>Chỉnh danh sách</Button>
          <Button variant="ghost" onClick={()=>{hideUndoBar();reveal.start()}}>Phát lại</Button>
        </>}
        <Button variant="ghost" onClick={()=>{
          if(full){setFull(false);if(document.fullscreenElement) void document.exitFullscreen()}
          else {setFull(true);void reveal.root.current?.requestFullscreen?.().catch(()=>undefined)}
        }}>{full?'Thoát':'Toàn màn hình'}</Button>
      </div>
    </section>}
    {reveal.overlay}
    </div>

    {undoMessage && <div role="status" className="fixed top-[calc(var(--header-h)+8px)] left-1/2 z-[80] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-btn border border-gold bg-surface-4 py-2 pr-3 pl-4 text-sm shadow-[0_12px_32px_rgb(0_0_0/0.6)]">
      <span className="min-w-0">{undoMessage}</span>
      <Button variant="ghost" size="sm" className="text-gold" onClick={() => { showPrevious(); notify('Đã hoàn tác đổi chỗ.') }}>Hoàn tác</Button>
    </div>}

    <Modal open={pasteOpen} onClose={closePaste} title="Dán danh sách người chơi" placement="sheet" className="md:max-w-lg">
      <PasteDialog onCancel={closePaste} onApply={names => { setPasteOpen(false); applyNames(names, pasteStart(players, names.length)) }} />
    </Modal>

    <Modal open={tierPlayer !== undefined} onClose={closeTier} title={tierPlayer ? sheetName(tierPlayer, tierIdx!) : ''} placement="sheet">
      {tierPlayer && <div className="flex flex-col gap-3">
        <p className="text-xs text-fg-muted">Người {tierIdx! + 1}/10 · {remaining('tier') > 0 ? `Còn ${remaining('tier')} người chưa chọn Tier` : 'Đã đủ Tier'}</p>
        <div role="radiogroup" aria-label={`Chọn Tier cho ${sheetName(tierPlayer, tierIdx!)}`} className="grid gap-2">
          {TIER_META.map(t => (
            <button key={t.key} type="button" role="radio" aria-checked={tierPlayer.tier === t.key}
              className={cn('flex min-h-12 items-center justify-between gap-3 rounded-btn border px-4 py-2 text-left', tierPlayer.tier === t.key ? 'border-gold bg-gold-tint' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}
              onClick={() => pickTier(tierIdx!, t.key)}>
              <span className={cn('text-base font-bold', tierPlayer.tier === t.key ? 'text-gold' : 'text-fg')}>{t.label}</span>
              <span className="text-xs text-fg-muted">{t.desc}</span>
            </button>
          ))}
        </div>
      </div>}
    </Modal>

    <Modal open={rankPlayer !== undefined} onClose={closeRank} title={rankPlayer && rankSheet ? sheetName(rankPlayer, rankSheet.idx) : ''} placement="sheet" className="md:max-w-lg">
      {rankPlayer && rankSheet && <div className="flex flex-col gap-3">
        <p className="text-xs text-fg-muted">Người {rankSheet.idx + 1}/10 · {remaining('rank') > 0 ? `Còn ${remaining('rank')} người chưa chọn rank` : 'Đã đủ rank'}</p>
        <div className="grid grid-cols-2 gap-2" aria-label="Chọn bậc rank">
          {RANK_GROUPS.map(g => {
            const selected = g.single ? rankPlayer.rank === g.single : rankSheet.group === g.key
            return (
              <button key={g.key} type="button" aria-pressed={selected}
                className={cn('flex min-h-11 items-center justify-between gap-2 rounded-btn border px-3 py-2 text-left text-sm font-semibold', selected ? 'border-gold bg-gold-tint text-gold' : 'border-line-strong bg-surface-2 hover:bg-surface-3')}
                onClick={() => (g.single ? pickRank(rankSheet.idx, g.single) : setRankSheet({ ...rankSheet, group: g.key }))}>
                <RankIcon id={g.key}/>{g.label}<span className="text-xs font-normal text-fg-muted">{g.single ? 'Chọn' : `${g.items.length} bậc`}</span>
              </button>
            )
          })}
        </div>
        {activeGroup ? <div className="grid gap-2 rounded-btn border border-gold/35 bg-surface-2 p-3">
          <span className="text-xs font-semibold text-gold">Chọn phân hạng {activeGroup.label}</span>
          <div role="radiogroup" aria-label={`Phân hạng ${activeGroup.label}`} className="grid grid-cols-[repeat(auto-fit,minmax(48px,1fr))] gap-2">
            {activeGroup.items.map(([id, roman]) => (
              <button key={id} type="button" role="radio" aria-checked={rankPlayer.rank === id} aria-label={rankLabel(id)}
                className={cn('min-h-11 rounded-btn border px-2 text-sm font-bold', rankPlayer.rank === id ? 'border-gold bg-gold-tint text-gold' : 'border-line-strong bg-surface-3 text-fg hover:border-gold hover:text-gold')}
                onClick={() => pickRank(rankSheet.idx, id)}>{roman}</button>
            ))}
          </div>
        </div> : <p className="text-xs text-fg-muted">Chọn bậc rank trước, sau đó chọn phân hạng nếu có.</p>}
      </div>}
    </Modal>

    <Modal open={swapPlayer !== undefined} onClose={closeSwap} title={swapPlayer?.name ?? ''} placement="sheet">
      {result && swapPlayer && <div className="flex flex-col gap-3">
        <p className="text-xs text-fg-muted">{swapInA ? 'Đội Xanh' : 'Đội Đỏ'}{result.mode !== 'random' ? ` · ${levelOf(swapPlayer, result.mode)}` : ''}</p>
        <p className="text-xs font-semibold text-fg-muted">Đổi chỗ với {swapInA ? 'Đội Đỏ' : 'Đội Xanh'}</p>
        <div className="grid gap-2">
          {(swapInA ? result.teamB : result.teamA).map(op => {
            const gap = result.mode === 'random' ? null : scoreGap(swap(result, swapPlayer.id, op.id))
            return (
              <button key={op.id} type="button" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-btn border border-line bg-surface-2 px-3 py-2 text-left hover:border-line-strong hover:bg-surface-3" onClick={() => doSwap(op.id)}>
                <span className="flex min-w-0 flex-1 items-center gap-2"><Portrait player={op}/><span className="text-sm font-semibold break-words">{op.name}</span></span>
                <span className={cn('shrink-0 text-xs whitespace-nowrap', gap === 0 ? 'text-success' : 'text-fg-muted')}>{gap === null ? 'Đổi chỗ' : gap === 0 ? 'Cân bằng' : `Chênh ${fmtNum(gap)}đ`}</span>
              </button>
            )
          })}
        </div>
      </div>}
    </Modal>

    <Modal open={shareOpen && result !== null} onClose={closeShare} title="Chia sẻ đội hình" placement="sheet" className="md:max-w-lg">
      {result && <ShareDialog text={shareText(result, manual, gameRoomCode)} code={gameRoomCode} onCode={setGameRoomCode} onClose={closeShare} onCopied={() => notify('Đã sao chép đội hình.')} />}
    </Modal>

    <Modal open={clearOpen} onClose={closeClear} title="Xóa toàn bộ danh sách?">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-fg-muted">Toàn bộ tên, Tier/rank và kết quả chia đội sẽ bị xóa.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={closeClear}>Hủy</Button>
          <Button variant="outline" className="border-danger/50 text-danger hover:bg-danger-bg" onClick={clearAll}>Xóa danh sách</Button>
        </div>
      </div>
    </Modal>
  </>
}

function LevelChip({ set, missing, label, onClick, className, children }: { set: boolean; missing: boolean; label: string; onClick: () => void; className?: string; children: string }) {
  return (
    <button type="button" aria-label={label} title={children} onClick={onClick}
      className={cn('inline-flex min-h-8 max-w-32 shrink-0 items-center justify-center truncate rounded-btn border px-3 text-xs font-semibold whitespace-nowrap transition-colors max-md:min-h-9',
        missing ? 'border-warning bg-warning-bg text-warning' : set ? 'border-gold/40 bg-gold-tint text-gold' : 'border-line-strong bg-surface-2 text-fg-muted hover:bg-surface-3 hover:text-fg', className)}>
      {children}
    </button>
  )
}

function BalanceStrip({ result }: { result: QuickResult }) {
  const blue = teamScore(result.teamA, result.mode), red = teamScore(result.teamB, result.mode), gap = scoreGap(result)
  const pct = blue + red > 0 ? Math.round((blue / (blue + red)) * 100) : 50
  return (
    <div aria-label="Tổng điểm và chênh lệch" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-btn border border-line bg-surface-2 p-3 text-sm">
      <strong className="text-team-blue-fg">Xanh {fmtNum(blue)}đ</strong>
      <div aria-hidden className="h-2 min-w-20 flex-1 overflow-hidden rounded-full bg-team-red-bg"><div className="h-full rounded-full bg-team-blue transition-[width]" style={{ width: `${pct}%` }} /></div>
      <strong className="text-team-red-fg">{fmtNum(red)}đ Đỏ</strong>
      <Badge tone={gap === 0 ? 'success' : 'neutral'}>{gap === 0 ? 'Cân bằng' : `Chênh ${fmtNum(gap)}đ`}</Badge>
    </div>
  )
}

function TeamColumn({ blue, team, mode, disabled, onSwap }: { blue: boolean; team: QuickResult['teamA']; mode: TeamSplitMode; disabled: boolean; onSwap: (id: string) => void }) {
  const title = blue ? 'Đội Xanh' : 'Đội Đỏ'
  return <div className={blue?'azure':'ruby'}>
    <h3>{title}</h3>
    <ul aria-label={title}>{team.map(p=><li key={p.id} data-target={p.id}>
      <button disabled={disabled} aria-label={'Đổi chỗ '+p.name} onClick={()=>onSwap(p.id)}>
        <Portrait player={p}/>
        <strong title={p.name}>{p.name}</strong>
        {mode!=='random' && <small>{mode==='rank' && <RankIcon id={p.rank}/>}{levelOf(p,mode)}</small>}
        {!disabled && <span>⇄ Đổi vị trí</span>}
      </button>
    </li>)}</ul>
  </div>
}
