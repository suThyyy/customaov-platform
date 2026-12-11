import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import type { TeamSplitMode } from '@customaov/team-core'
import { PageHeader } from '../components/layout/PageHeader'
import { Avatar, Badge, Card } from '../components/ui/primitives'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../context/AppContext'
import { cn } from '../lib/cn'
import {
  analyze, emptyPlayers, fillNames, fmtNum, generate, MODE_LABEL, nextMissing, parseLines, pasteStart, RANK_GROUPS,
  rankGroupOf, rankLabel, scoreGap, shareText, swap, teamScore, TIER_META, type QuickPlayer, type QuickResult,
} from '../features/quick-team/model'

const MODES: TeamSplitMode[] = ['random', 'tier', 'rank']
const TIERS = ['1', '2', '3', '4', '5']
const isPhone = () => window.matchMedia?.('(max-width: 767px)')?.matches ?? false
const focusById = (id: string) => window.setTimeout(() => document.getElementById(id)?.focus(), 0)
const levelWord = (mode: TeamSplitMode) => (mode === 'tier' ? 'mâm' : 'rank')
const levelOf = (p: QuickPlayer, mode: TeamSplitMode) => (mode === 'tier' ? `Mâm ${p.tier}` : mode === 'rank' ? rankLabel(p.rank) : '')
const field = 'w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 p-3 text-base text-fg placeholder:text-fg-subtle focus:border-gold/60 focus:outline-none'
const stickyBar = 'max-md:sticky max-md:bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+8px)] max-md:z-10 max-md:border-line-strong max-md:bg-surface-2 max-md:p-3 max-md:shadow-[0_-8px_24px_rgb(0_0_0/0.45)]'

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
  const [players, setPlayers] = useState(emptyPlayers)
  const [mode, setMode] = useState<TeamSplitMode>('tier')
  const [result, setResult] = useState<QuickResult | null>(null)
  const [manual, setManual] = useState(false)
  const [stale, setStale] = useState(false)
  const [showValidation, setShowValidation] = useState(false)
  const [pasteNotice, setPasteNotice] = useState('')
  const [view, setView] = useState<'list' | 'result'>('list')
  const [gameRoomCode, setGameRoomCode] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [tierIdx, setTierIdx] = useState<number | null>(null)
  const [rankSheet, setRankSheet] = useState<{ idx: number; group: string } | null>(null)
  const [swapFor, setSwapFor] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [undo, setUndo] = useState<{ result: QuickResult; manual: boolean; message: string } | null>(null)
  const undoTimer = useRef<number | undefined>(undefined)
  const info = analyze(players, mode)
  const showResult = view === 'result' && result !== null

  const clearUndo = useCallback(() => { window.clearTimeout(undoTimer.current); setUndo(null) }, [])
  useEffect(() => () => window.clearTimeout(undoTimer.current), [])
  const closePaste = useCallback(() => setPasteOpen(false), [])
  const closeTier = useCallback(() => setTierIdx(null), [])
  const closeRank = useCallback(() => setRankSheet(null), [])
  const closeSwap = useCallback(() => setSwapFor(null), [])
  const closeShare = useCallback(() => setShareOpen(false), [])
  const closeClear = useCallback(() => setClearOpen(false), [])

  const markEdited = () => { clearUndo(); if (result) setStale(true) }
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
      notify(`Đã điền ${filled.placed} tên vào danh sách.`)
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
      if (info.duplicates > 0) {
        focusById(`qk-name-${info.duplicate.findIndex(Boolean)}`)
        notify('Có tên trùng nhau. Hãy sửa lại trước khi chia đội.')
      } else if (info.firstEmpty >= 0) {
        focusById(`qk-name-${info.firstEmpty}`)
        notify(`Thiếu ${10 - info.filled} người để đủ 10.`)
      } else {
        const first = info.missingLevel.findIndex(Boolean)
        if (mode === 'rank') openRank(first)
        else if (isPhone()) setTierIdx(first)
        else focusById(`qk-tier-${first}-1`)
        notify(`Còn ${info.missingLevelAll} người chưa chọn ${levelWord(mode)}.`)
      }
      return
    }
    clearUndo()
    setResult(generate(players, mode, result?.teamA.map(p => p.id)))
    setManual(false)
    setStale(false)
    setView('result')
    notify('Đã chia đội.')
  }

  const doSwap = (targetId: string) => {
    if (!result || !swapFor) return
    const me = [...result.teamA, ...result.teamB].find(p => p.id === swapFor)
    const other = [...result.teamA, ...result.teamB].find(p => p.id === targetId)
    const previous = { result, manual }
    setResult(swap(result, swapFor, targetId))
    setManual(true)
    setSwapFor(null)
    window.clearTimeout(undoTimer.current)
    setUndo({ ...previous, message: `Đã đổi chỗ ${me?.name} và ${other?.name}.` })
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000)
  }

  const clearAll = () => {
    clearUndo()
    setPlayers(emptyPlayers())
    setResult(null)
    setStale(false)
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

  const statusParts = [`${info.filled}/10 người`]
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
    <PageHeader className={cn(showResult && 'max-md:hidden')} title="Chia đội nhanh" description="Nhập đủ 10 người rồi chia 5v5 ngay. Không cần đăng nhập hay tạo phòng." />

    <div className={cn('mt-6 flex flex-wrap items-center justify-between gap-3', showResult && 'max-md:hidden')}>
      <div role="radiogroup" aria-label="Cách chia đội" className="inline-flex gap-1 rounded-btn border border-line-strong bg-surface p-1 max-md:grid max-md:w-full max-md:grid-cols-3">
        {MODES.map(m => (
          <button key={m} type="button" role="radio" aria-checked={mode === m}
            className={cn('min-h-9 rounded-btn px-4 text-sm font-semibold whitespace-nowrap transition-colors max-md:px-2', mode === m ? 'bg-gold-tint text-gold ring-1 ring-gold/40' : 'text-fg-muted hover:text-fg')}
            onClick={() => { if (mode !== m) { setMode(m); markEdited() } }}>{MODE_LABEL[m]}</button>
        ))}
      </div>
      <div className="flex gap-2 max-md:w-full max-md:[&>*]:flex-1">
        <Button variant="outline" size="lg" onClick={() => setPasteOpen(true)}>Dán danh sách</Button>
        <Button variant="ghost" size="lg" onClick={() => (players.some(p => p.name || p.tier || p.rank) || result ? setClearOpen(true) : clearAll())}>Xóa danh sách</Button>
      </div>
    </div>

    <div className="mt-6 grid min-w-0 items-start gap-6 max-md:mt-4 max-md:gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className={cn('grid min-w-0 gap-4', showResult && 'max-md:hidden')}>
        <Card className="min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-3">
            <h2 className="text-base font-semibold">Danh sách người chơi</h2>
            <span className="text-xs text-fg-muted max-md:hidden">{mode === 'tier' ? 'Mâm 1 mạnh nhất · Mâm 5 mới chơi' : mode === 'rank' ? 'Chọn bậc rank cho từng người' : 'Chia ngẫu nhiên 5v5'}</span>
          </div>
          <ol aria-label="Danh sách 10 người chơi">
            {players.map((p, i) => {
              const dup = info.duplicate[i], missName = showValidation && !info.names[i], missLevel = showValidation && info.missingLevel[i]
              return (
                <li key={p.id} className={cn('flex min-h-12 items-center gap-2 border-b border-line py-1 pr-3 pl-4 transition-colors last:border-b-0 focus-within:bg-surface-2 max-md:min-h-11 max-md:pr-2 max-md:pl-3',
                  dup ? 'bg-danger-bg/30 shadow-[inset_3px_0_0_var(--color-danger)]' : (missName || missLevel) ? 'bg-warning-bg/30 shadow-[inset_3px_0_0_var(--color-warning)]' : 'focus-within:shadow-[inset_3px_0_0_var(--color-gold)]')}>
                  <span aria-hidden className="w-5 shrink-0 text-right text-xs font-semibold text-fg-subtle tabular-nums">{i + 1}</span>
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    <input id={`qk-name-${i}`} aria-label={`Tên người chơi ${i + 1}`} maxLength={60} autoComplete="off" value={p.name}
                      placeholder={!p.name && i === info.firstEmpty ? 'Nhập tên' : ''} aria-invalid={dup || missName}
                      className="h-9 w-full min-w-0 rounded-btn border border-transparent bg-transparent px-2 text-sm font-medium text-fg placeholder:font-normal placeholder:text-fg-subtle focus:border-gold/60 focus:bg-surface-3 focus:outline-none max-md:h-10 max-md:text-base"
                      onChange={e => update(i, { name: e.target.value })}
                      onKeyDown={e => {
                        if (e.key === 'Enter') { e.preventDefault(); focusById(i < 9 ? `qk-name-${i + 1}` : 'qk-split') }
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
                    <div role="radiogroup" aria-label={`Mâm cho người chơi ${i + 1}`} className={cn('flex shrink-0 overflow-hidden rounded-btn border bg-surface-2 max-md:hidden', missLevel ? 'border-warning' : 'border-line-strong')}>
                      {TIERS.map(t => (
                        <button key={t} id={`qk-tier-${i}-${t}`} type="button" role="radio" aria-checked={p.tier === t} aria-label={`Mâm ${t}`}
                          tabIndex={(p.tier ? p.tier === t : t === '1') ? 0 : -1}
                          className={cn('size-8 border-r border-line text-xs font-semibold tabular-nums transition-colors last:border-r-0', p.tier === t ? 'bg-gold-tint font-bold text-gold' : 'text-fg-muted hover:bg-surface-3 hover:text-fg')}
                          onClick={() => update(i, { tier: t })} onKeyDown={e => tierKey(e, i, Number(t))}>{t}</button>
                      ))}
                    </div>
                    <LevelChip className="md:hidden" set={Boolean(p.tier)} missing={missLevel} label={`Chọn mâm cho người chơi ${i + 1}`} onClick={() => setTierIdx(i)}>{p.tier ? `Mâm ${p.tier}` : 'Chọn mâm'}</LevelChip>
                  </>}
                  {mode === 'rank' && <LevelChip set={Boolean(rankLabel(p.rank))} missing={missLevel} label={`Chọn rank cho người chơi ${i + 1}`} onClick={() => openRank(i)}>{rankLabel(p.rank) || 'Chọn rank'}</LevelChip>}
                </li>
              )
            })}
          </ol>
        </Card>

        {pasteNotice && <div role="status" className="flex items-center justify-between gap-3 rounded-btn border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-warning">
          <span className="min-w-0">{pasteNotice}</span>
          <Button variant="ghost" size="sm" onClick={() => setPasteNotice('')}>Đóng</Button>
        </div>}

        <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 max-md:flex-col max-md:items-stretch max-md:gap-2', stickyBar)}>
          <p role="status" className={cn('min-w-0 text-sm', statusTone)}><strong className="font-semibold">{statusParts[0]}</strong>{statusParts.slice(1).map(s => ` · ${s}`)}</p>
          <div className={cn('grid gap-2 md:flex', result && 'max-md:grid-cols-[auto_minmax(0,1fr)]')}>
            {result && <Button variant="outline" size="lg" className="md:hidden" onClick={() => setView('result')}>Xem kết quả</Button>}
            <Button id="qk-split" size="lg" variant={result ? 'outline' : 'primary'} onClick={runSplit}>{result ? 'Chia lại' : 'Chia đội'}</Button>
          </div>
        </div>
      </div>

      <div className={cn('min-w-0', !showResult && 'max-md:hidden')}>
        {!result ? (
          <section aria-label="Kết quả chia đội" className="grid justify-items-center gap-3 rounded-card border border-dashed border-line-strong bg-surface px-6 py-8 text-center">
            <h2 className="text-lg font-semibold">Kết quả chia đội</h2>
            <p className="max-w-80 text-sm text-fg-muted">Nhập đủ 10 người rồi bấm Chia đội. Sau đó có thể đổi chỗ và chia sẻ đội hình.</p>
          </section>
        ) : (
          <section aria-label="Kết quả chia đội" className="grid gap-4 rounded-card border border-line bg-surface/90 p-4 shadow-[var(--shadow-card)] lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="md:hidden" onClick={() => setView('list')}>← Sửa danh sách</Button>
                <h2 className="text-lg font-semibold">Kết quả</h2>
              </div>
              <div className="flex gap-2"><Badge>{MODE_LABEL[result.mode]}</Badge>{manual && <Badge tone="gold-outline">Chỉnh tay</Badge>}</div>
            </div>
            {stale && <p role="status" className="rounded-btn border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-warning">Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.</p>}
            {result.mode !== 'random' && <BalanceStrip result={result} />}
            <div className="grid gap-3 md:grid-cols-2">
              {(['teamA', 'teamB'] as const).map(key => (
                <TeamColumn key={key} blue={key === 'teamA'} team={result[key]} mode={result.mode} disabled={stale} onSwap={setSwapFor} />
              ))}
            </div>
            <div className={cn('grid grid-cols-[auto_minmax(0,1fr)] gap-2 md:flex md:justify-between md:pt-2', stickyBar, 'max-md:rounded-card max-md:border')}>
              <Button size="lg" variant={stale ? 'primary' : 'outline'} onClick={runSplit}>Chia lại</Button>
              <Button size="lg" variant={stale ? 'outline' : 'primary'} disabled={stale} onClick={() => setShareOpen(true)}>Chia sẻ đội hình</Button>
            </div>
          </section>
        )}
      </div>
    </div>

    {undo && <div role="status" className="fixed top-[calc(var(--header-h)+8px)] left-1/2 z-[80] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-btn border border-gold bg-surface-4 py-2 pr-3 pl-4 text-sm shadow-[0_12px_32px_rgb(0_0_0/0.6)]">
      <span className="min-w-0">{undo.message}</span>
      <Button variant="ghost" size="sm" className="text-gold" onClick={() => { setResult(undo.result); setManual(undo.manual); clearUndo(); notify('Đã hoàn tác đổi chỗ.') }}>Hoàn tác</Button>
    </div>}

    <Modal open={pasteOpen} onClose={closePaste} title="Dán danh sách người chơi" placement="sheet" className="md:max-w-lg">
      <PasteDialog onCancel={closePaste} onApply={names => { setPasteOpen(false); applyNames(names, pasteStart(players, names.length)) }} />
    </Modal>

    <Modal open={tierPlayer !== undefined} onClose={closeTier} title={tierPlayer ? sheetName(tierPlayer, tierIdx!) : ''} placement="sheet">
      {tierPlayer && <div className="flex flex-col gap-3">
        <p className="text-xs text-fg-muted">Người {tierIdx! + 1}/10 · {remaining('tier') > 0 ? `Còn ${remaining('tier')} người chưa chọn mâm` : 'Đã đủ mâm'}</p>
        <div role="radiogroup" aria-label={`Chọn mâm cho ${sheetName(tierPlayer, tierIdx!)}`} className="grid gap-2">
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
                <span>{g.label}</span><span className="text-xs font-normal text-fg-muted">{g.single ? 'Chọn' : `${g.items.length} bậc`}</span>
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
                <span className="flex min-w-0 flex-1 items-center gap-2"><Avatar alt="" name={op.name} size={24} /><span className="text-sm font-semibold break-words">{op.name}</span></span>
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
        <p className="text-sm text-fg-muted">Toàn bộ tên, mâm/rank và kết quả chia đội sẽ bị xóa.</p>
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
  return (
    <div className={cn('min-w-0 overflow-hidden rounded-card border', blue ? 'border-team-blue/30 bg-team-blue-body' : 'border-team-red/30 bg-team-red-body')}>
      <div className={cn('flex items-center justify-between gap-2 border-b border-line px-3 py-2', blue ? 'bg-team-blue-bg' : 'bg-team-red-bg')}>
        <h3 className={cn('font-display text-base font-bold', blue ? 'text-team-blue-fg' : 'text-team-red-fg')}>{title}</h3>
        <span className="text-xs text-fg-muted">{mode !== 'random' ? `${fmtNum(teamScore(team, mode))}đ · ` : ''}{team.length}/5</span>
      </div>
      <ul aria-label={title}>
        {team.map(p => (
          <li key={p.id} className="flex h-11 min-w-0 items-center gap-2 border-b border-line pr-2 pl-3 last:border-b-0">
            <Avatar alt="" name={p.name} size={24} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={p.name}>{p.name}</span>
            {mode !== 'random' && <span className="shrink-0 text-xs whitespace-nowrap text-fg-muted">{levelOf(p, mode)}</span>}
            <button type="button" disabled={disabled} aria-label={`Đổi chỗ ${p.name}`} onClick={() => onSwap(p.id)}
              className="min-h-7 shrink-0 rounded-btn border border-line-strong bg-surface-3 px-2 text-xs font-semibold whitespace-nowrap text-fg transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-45 max-md:min-h-8 max-md:px-3">Đổi chỗ</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
