import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { currentUser } from '../../../api'
import { communityPersona } from '../../../api/community'
import { useAuth, useToast } from '../../../context/AppContext'
import { commandRoomV2, detailGameV2, heroesRoomV2, historyRoomV2, lobbyCodeRoomV2, participateRoomV2, readRoomV2, roomModesIsDemo, subscribeRoomV2 } from '../../../api/roomModes'
import type { RoomV2Action, RoomV2Actor, RoomV2Detail, RoomV2History, RoomV2LobbyCode, RoomV2State } from '../../../api/roomModesTypes'
import type { GameAssignment, Side } from '../../../api/supabase/series'
import { PageHeader } from '../../layout/PageHeader'
import { RoomStage } from '../RoomStage'
import { loginHref } from '../../layout/nav'
import { Button, ButtonLink } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Avatar, Badge } from '../../ui/primitives'
import { cn } from '../../../lib/cn'
import { buildLineup, fillTeams, FORMATS, formatLabel, formatOf, LANES, laneLabel, levelScore, levelText, missingDeclarations, missingLevels, openGameHref, previousLanesOf, roomStepOf, seriesGameNumber, splitRoster, SPLIT_TOOLS, stageOf, usedAssignments, winTarget, type Format, type SplitTool } from './roomFlow'
import { BalanceStrip, card, ChoiceList, FormatPicker, LevelControl, LevelSheet, MatchupDivider, PlayerActions, PlayerRow, RosterBoard, SeriesPill, StepBar, stickyBar, StylePicker, TeamColumn, type Row } from './RoomFlowParts'

type Send = (action: RoomV2Action) => Promise<RoomV2State>
type Work = (send: Send, current: RoomV2State) => Promise<unknown>
type Sheet =
  | { kind: 'level' | 'player'; id: string }
  | { kind: 'add'; slot: number }
  | { kind: 'history' | 'leave' }
  | { kind: 'start'; version:number }
  | { kind: 'result'; version:number; error?: string }
  | { kind: 'next'; change: boolean }
  | { kind: 'confirm'; title: string; text: string; label: string; work: Work; done?: string; danger?: boolean }
  | { kind: 'confirm'; title: string; text: string; label: string; run: () => void; danger?: boolean }

import { turnPreview } from './roomFlow'
import { BatchAdd } from './BatchAdd'
import { Studio } from '../../../broadcast/Broadcast'
import { BROADCAST_V2_ENABLED } from '../../../broadcast/v2/flags'
import { buildRoomBroadcastSource } from '../../../broadcast/v2/control/sourceAdapters'
import type { BroadcastControlProviderProps } from '../../../broadcast/v2/control/BroadcastControl'
import type { LineupAirButtonProps } from '../../../broadcast/v2/control/LineupAirButton'
import type { LineupPreviewButtonProps } from '../../../broadcast/v2/control/LineupPreviewButton'
import { QuickPick, type QuickPickPlayer } from '../quick-pick'
import { lineupKey, useLineupAutosave, type LineupSaveResult } from '../quick-pick/useLineupAutosave'

const ControlPanelV2 = lazy(() =>
  import('../../../broadcast/v2/control/ControlPanel').then((m) => ({ default: m.ControlPanel })),
)
// OBS code loads on demand; if a chunk fails to load the room itself must keep working.
const loadBroadcastProvider = () => import('../../../broadcast/v2/control/BroadcastControl').then(
  m => ({ default: m.BroadcastControlProvider }),
  () => ({ default: ({ children }: BroadcastControlProviderProps) => <>{children}</> }),
)
if (BROADCAST_V2_ENABLED) void loadBroadcastProvider()
const BroadcastProviderV2 = lazy(loadBroadcastProvider)
const NoButton: ComponentType<object> = () => null
const LineupAirButton = lazy<ComponentType<LineupAirButtonProps>>(() => import('../../../broadcast/v2/control/LineupAirButton').then(m => ({ default: m.LineupAirButton }), () => ({ default: NoButton })))
const LineupPreviewButton = lazy<ComponentType<LineupPreviewButtonProps>>(() => import('../../../broadcast/v2/control/LineupPreviewButton').then(m => ({ default: m.LineupPreviewButton }), () => ({ default: NoButton })))
const levelsKey = (roomId: string) => `customaov.room-levels.${roomId}`
function readLevels(roomId: string): Record<'tier' | 'rank', Record<string, string>> {
  try { const v = JSON.parse(localStorage.getItem(levelsKey(roomId)) ?? '') as Record<'tier' | 'rank', Record<string, string>>; return { tier: v.tier ?? {}, rank: v.rank ?? {} } }
  catch { return { tier: {}, rank: {} } }
}
const waitingIds = (s: RoomV2State) => s.queue
  .filter(q => q.status === 'waiting' && s.members.some(m => m.id === q.member_id && m.status === 'active'))
  .sort((a, b) => a.queue_seq - b.queue_seq).map(q => q.member_id)
function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const sideName = (side: Side | null | undefined) => (side === 'a' ? 'Đội Xanh' : 'Đội Đỏ')
const styleName = (style: string) => (style === 'tryhard' ? 'Nghiêm túc' : 'Vui vẻ')

const STEP_ACTIONS = new Set<RoomV2Action['kind']>(['start', 'confirm', 'prepare', 'rotate', 'nextSeries', 'fifo', 'format', 'cancel', 'abort', 'close'])
const NO_ROWS: GameAssignment[] = []

function ResultForm({ gameNo, missing, unsaved, busy, error, onSubmit, onResume, onCancel }: { gameNo: number; missing: number; unsaved: boolean; busy: boolean; error?: string; onSubmit: (winner: Side, matchId: string, discard: boolean) => void; onResume: () => void; onCancel: () => void }) {
  const [winner, setWinner] = useState<Side | null>(null), [matchId, setMatchId] = useState(''), [ok, setOk] = useState(false)
  const discard = missing > 0 || unsaved
  const hint = !winner ? 'Chọn bên thắng để tiếp tục.' : !ok ? 'Đánh dấu xác nhận để khóa kết quả ván này.'
    : discard ? 'Bỏ khai báo thì ván này không có tướng và đường trong lịch sử.' : 'Kết quả và đội hình ván này sẽ được lưu vào lịch sử.'
  return <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (winner && ok && !busy) onSubmit(winner, matchId, discard) }}>
    {error && <p role="alert" className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
    {discard && <p className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm font-semibold text-warning">{missing > 0 ? `Còn ${missing} người chưa khai` : 'Khai báo chưa lưu được'}</p>}
    <div className="grid gap-2"><span className="text-sm font-semibold">Bên thắng</span>
      <div role="radiogroup" aria-label="Chọn bên thắng" className="grid grid-cols-2 gap-2">
        {(['a', 'b'] as const).map(side => <button key={side} type="button" role="radio" aria-checked={winner === side} onClick={() => setWinner(side)}
          className={cn('min-h-12 rounded-btn border text-sm font-semibold', winner === side ? (side === 'a' ? 'border-team-blue bg-team-blue-bg text-team-blue-fg' : 'border-team-red bg-team-red-bg text-team-red-fg') : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>{sideName(side)} thắng</button>)}
      </div>
    </div>
    <label className="grid gap-1 text-sm"><span className="flex items-center gap-2 font-semibold">Mã trận <Badge>Không bắt buộc</Badge></span>
      <input className="h-11 w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 px-3 text-base" maxLength={128} autoComplete="off" placeholder="VD: 7731 0458 2210" value={matchId} onChange={e => setMatchId(e.target.value)} />
    </label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /><span>Tôi xác nhận kết quả chính xác. Kết quả do chủ phòng nhập, chưa xác minh từ game.</span></label>
    <p role="status" className="text-sm text-fg-muted">{hint}</p>
    <div className="flex flex-wrap justify-end gap-2"><Button variant={discard ? 'outline' : 'ghost'} onClick={discard ? onResume : onCancel}>{discard ? 'Khai tiếp' : 'Hủy'}</Button>
      <Button type="submit" disabled={busy || !winner || !ok}>{discard ? 'Bỏ khai báo và lưu kết quả' : 'Xác nhận kết quả'}</Button></div>
    <span className="sr-only">Ván {gameNo}</span>
  </form>
}

function NextForm({ state, initial, busy, onSubmit, onCancel }: { state:RoomV2State; initial: Format; busy: boolean; onSubmit: (bo: Format, keep: boolean) => void; onCancel: () => void }) {
  const [version]=useState(state.version)
  const [bo, setBo] = useState<Format>(initial), [keep, setKeep] = useState(true)
  return <div className="flex flex-col gap-4">
    <p className="text-sm text-fg-muted">Chọn thể thức, tính từ 0–0.</p>
    <FormatPicker value={bo} onChange={setBo} />
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /><span>Giữ người và hai đội vừa đấu. Bỏ chọn để xoay lượt theo thứ tự chờ. Có thể chỉnh tay trước khi bắt đầu.</span></label>
    <p role="status">{version===state.version?turnPreview(state,keep):'Phòng đã thay đổi. Hủy và mở lại để xem lượt mới.'}</p>
    <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onCancel}>Hủy</Button><Button disabled={busy||version!==state.version} onClick={() => onSubmit(bo, keep)}>Chơi tiếp</Button></div>
  </div>
}

export function RoomModesConsole({ roomId }: { roomId: string }) {
  const { user, role, canOrganize, loggedIn } = useAuth(), { notify } = useToast(), location = useLocation()
  // Mock: the Community page's "Xem với tư cách" persona also acts in rooms.
  const actorId = roomModesIsDemo && loggedIn ? communityPersona() : user?.id ?? currentUser.id, actorRole = (role ?? 'guest') as RoomV2Actor['role']
  const actor = useMemo<RoomV2Actor>(() => ({ id: actorId, role: actorRole }), [actorId, actorRole])
  const [state, setState] = useState<RoomV2State | null>(null), [history, setHistory] = useState<RoomV2History[]>([]), [detail, setDetail] = useState<RoomV2Detail | null>(null)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [online, setOnline] = useState(navigator.onLine)
  const [refreshing, setRefreshing] = useState(true), [connection, setConnection] = useState<'connecting' | 'connected' | 'disconnected'>('connecting')
  const [heroes, setHeroes] = useState<string[]>([]), [lobby, setLobby] = useState<RoomV2LobbyCode | null>(null)
  const [guestName, setGuestName] = useState(''), [codeDraft, setCodeDraft] = useState(''), [codeEditing, setCodeEditing] = useState(false), [showLobbyCode, setShowLobbyCode] = useState(false)
  const [slotPlayerName, setSlotPlayerName] = useState('')
  const [draggedPlayer, setDraggedPlayer] = useState<string | null>(null), [dropTarget, setDropTarget] = useState<string | null>(null)
  const [openingResult, setOpeningResult] = useState(false), [sheet, setSheet] = useState<Sheet | null>(null)
  const [levels, setLevels] = useState(() => readLevels(roomId))
  const [configured, setConfigured] = useState(true)
  const [setup, setSetup] = useState<{ bo: Format | undefined; style: 'fun' | 'tryhard' | undefined }>({ bo: undefined, style: undefined })
  const [params, setParams] = useSearchParams(), detailId = params.get('game')

  const request=useRef(0)
  const retry=useRef({body:'',id:''})
  const assignRetry=useRef({body:'',id:''}), [saveError, setSaveError] = useState('')
  const stateRef = useRef<RoomV2State | null>(null), declaringRef = useRef(false)
  /** A slow read must not roll the room back to an older version. */
  const accept = useCallback((next: RoomV2State) => {
    if (stateRef.current && next.version < stateRef.current.version) return
    stateRef.current = next; setState(next)
  }, [])
  /** Room writes run one at a time, so autosave and other commands never compete for a version. */
  const writes = useRef<Promise<unknown>>(Promise.resolve())
  const exclusive = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const run = writes.current.then(job)
    writes.current = run.catch(() => undefined)
    return run
  }, [])
  const refresh = useCallback(async (quiet = false) => {
    const seq=++request.current
    if(!quiet)setRefreshing(true)
    try {
      const [s,h]=await Promise.all([readRoomV2(roomId),historyRoomV2(roomId)])
      if(seq===request.current){accept(s);setHistory(h)}
    } catch (e) {
      if(seq===request.current){
        // Dropping the room would also drop picks the host has not saved yet.
        if(!declaringRef.current){stateRef.current=null;setState(null)}
        setError(e instanceof Error ? e.message : 'Không tải được phòng.')
      }
    } finally { if(seq===request.current)setRefreshing(false) }
  }, [accept, roomId])
  useEffect(() => {
    void refresh()
    // Every autosave echoes back here; locking the page each time would interrupt declaring.
    const off = subscribeRoomV2(roomId, () => { void refresh(stateRef.current?.room.phase_v2 === 'IN_GAME') }, setConnection)
    const network = () => { setOnline(navigator.onLine); if (navigator.onLine) void refresh() }
    window.addEventListener('online', network); window.addEventListener('offline', network)
    void heroesRoomV2().then(setHeroes, () => setHeroes([]))
    return () => { off(); window.removeEventListener('online', network); window.removeEventListener('offline', network) }
  }, [roomId, refresh])
  useEffect(() => { localStorage.setItem(levelsKey(roomId), JSON.stringify(levels)) }, [levels, roomId])
  // Levels saved with a lineup on the server seed the local picker (another device, reload).
  useEffect(() => {
    if (!state || state.room.allocation_mode === 'random') return
    const mode = state.room.allocation_mode
    const known = [...state.currentPlayers, ...state.gamePlayers].filter(p => p.skill_mode === mode && p.skill_value)
    setLevels(l => { const add = known.filter(p => !l[mode][p.member_id]); return add.length ? { ...l, [mode]: { ...l[mode], ...Object.fromEntries(add.map(p => [p.member_id, p.skill_value!])) } } : l })
  }, [state])
  const liveGameId = state?.room.phase_v2 === 'IN_GAME' ? state.games.at(-1)?.id ?? '' : '', version = state?.version ?? 0
  useEffect(() => { setLobby(null); setCodeEditing(false); setCodeDraft(''); setShowLobbyCode(false) }, [liveGameId])
  // An event room already has the event's format; the host only confirms it and picks the style.
  const eventFormat = state?.room.community_event_id ? formatOf(state.room) : undefined
  useEffect(() => { if (eventFormat !== undefined) setSetup(v => (v.bo === undefined ? { ...v, bo: eventFormat } : v)) }, [eventFormat])
  useEffect(() => {
    let active = true
    if (liveGameId) void lobbyCodeRoomV2(actor, liveGameId).then(v => { if (active) setLobby(v) }, () => undefined)
    return () => { active = false }
  }, [actor, liveGameId, version])
  useEffect(() => {
    let active = true; setDetail(null)
    if (detailId) void detailGameV2(detailId).then(d => { if (active && d.roster.room_id === roomId) setDetail(d) }, e => { if (active) setError(e instanceof Error ? e.message : 'Không tải được ván.') })
    return () => { active = false }
  }, [detailId, roomId, version])
  const closeSheet = useCallback(() => setSheet(null), [])
  // Automatic OBS scenes only follow what the host just did in this tab.
  const hostActionRef = useRef(0)
  const markHostAction = useCallback(() => { hostActionRef.current = Date.now() }, [])
  const closeResult = useCallback(() => { markHostAction(); setSheet(null) }, [markHostAction])
  const closeHistory = useCallback(() => { setSheet(null); setParams({}) }, [setParams])

  const saveLineupRows = useCallback((gameId: string, rows: GameAssignment[]) => exclusive(async (): Promise<LineupSaveResult> => {
    const before = stateRef.current
    if (before?.room.phase_v2 !== 'IN_GAME' || before.games.at(-1)?.id !== gameId) return 'error'
    const players = usedAssignments(rows), action: RoomV2Action = { kind: 'assign', gameId, mode: 'manual', players }
    const body = JSON.stringify([actor.id, roomId, before.version, action])
    if (assignRetry.current.body !== body) assignRetry.current = { body, id: crypto.randomUUID() }
    let committed: number
    try { committed = await commandRoomV2(actor, roomId, before.version, assignRetry.current.id, action) }
    catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Không lưu được khai báo.')
      try {
        const latest = await readRoomV2(roomId), game = latest.games.find(g => g.id === gameId)
        accept(latest)
        if (!game || game.ended_at) return 'error'
        // The command may have committed even though its response was lost.
        if (lineupKey(game.assignments) === lineupKey(players)) return 'ok'
        return latest.version === before.version ? 'error' : { conflict: game.assignments }
      } catch { return 'error' }
    }
    try {
      const latest = await readRoomV2(roomId)
      accept(latest)
      // Our own save must not make an open result form look outdated.
      if (latest.version === committed) setSheet(v => v?.kind === 'result' && v.version === before.version ? { ...v, version: committed } : v)
    } catch { void refresh(true) }
    return 'ok'
  }), [accept, actor, exclusive, refresh, roomId])
  const liveGame = liveGameId ? state?.games.at(-1) : undefined
  const pickPlayers = useMemo<QuickPickPlayer[]>(() => (state?.gamePlayers ?? []).filter(p => p.game_id === liveGameId)
    .map(p => ({ id: p.member_id, name: p.display_name, side: p.team, slot: p.slot })), [state?.gamePlayers, liveGameId])
  const autosave = useLineupAutosave({ gameId: liveGameId, serverRows: liveGame?.assignments ?? NO_ROWS, players: pickPlayers, save: saveLineupRows })
  const lastLanes = useMemo(() => state && liveGameId ? previousLanesOf(state, liveGameId) : undefined, [state, liveGameId])
  const broadcastTarget = useMemo(() => ({ roomId }), [roomId])
  const pickerRef = useRef<HTMLDivElement>(null)
  const [pickerFocus, setPickerFocus] = useState(0)
  const focusPicker = useCallback(() => { setSheet(null); setPickerFocus(n => n + 1) }, [])
  // An effect, not a timer: the closing Modal gives focus back to its opener in its own effect cleanup, which runs first.
  useEffect(() => {
    if (!pickerFocus) return
    const picker = pickerRef.current
    picker?.scrollIntoView?.({ block: 'start' })
    ;(picker?.querySelector<HTMLElement>('button[aria-pressed="true"]') ?? picker)?.focus({ preventScroll: true })
  }, [pickerFocus])

  const perform = async (work: Work, done?: string, options: { before?: () => Promise<void>; onError?: (message: string) => void } = {}) => {
    if (!state || busy) return
    setBusy(true); setError('')
    let current = state, failure: string | undefined
    const send: Send = async action => {
      const body=JSON.stringify([actor.id,roomId,current.version,action])
      if(retry.current.body!==body)retry.current={body,id:crypto.randomUUID()}
      const before=current.version
      let committed:number
      if(STEP_ACTIONS.has(action.kind))markHostAction()
      try{
        committed=await commandRoomV2(actor,roomId,before,retry.current.id,action)
      }catch(e){
        if(action.kind!=='confirm')throw e
        const latest=await readRoomV2(roomId)
        const saved=latest.games.find(g=>g.id===action.gameId)
        if(!saved?.winner)throw e
        throw Error('Ván đã chốt cho '+sideName(saved.winner)+'. Kiểm tra lịch sử trước khi tiếp tục.')
      }
      current=await readRoomV2(roomId)
      if(current.version!==committed)throw Error('Phòng vừa thay đổi ở phiên khác. Kiểm tra lại trước khi tiếp tục.')
      retry.current.body=''
      return current
    }
    try {
      await options.before?.()
      await autosave.flush()
      await exclusive(async () => {
        current = stateRef.current ?? state
        // Show the new state before the sheet closes, so the room step never goes back to "playing".
        try { await work(send, current) } finally { accept(current) }
      })
      setSheet(null); if (done) notify(done); return true
    }
    catch (e) { failure = e instanceof Error ? e.message : 'Không thể thực hiện thao tác.'; if (!options.onError) { setSheet(null); setError(failure) } }
    finally { setBusy(false); await refresh(); if (failure !== undefined) options.onError?.(failure) }
  }
  const participate = async (action: 'join' | 'leave' | 'queue') => {
    setBusy(true); setError('')
    try { await exclusive(() => participateRoomV2(actor, roomId, action, user?.displayName ?? currentUser.name)); setSheet(null); notify(action === 'leave' ? 'Bạn đã rời phòng.' : 'Đã vào hàng chờ.') }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể thay đổi trạng thái tham gia.') }
    finally { setBusy(false); await refresh() }
  }
  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); notify(done) } catch { notify('Không sao chép được.', text) }
  }

  // Event rooms (Community) are run by the event host, who may be a plain member.
  const host = Boolean(state) && (canOrganize || Boolean(state?.room.community_event_id) && loggedIn) && actor.id === state?.room.host_user_id
  useEffect(() => { declaringRef.current = host && Boolean(liveGameId) }, [host, liveGameId])

  if (!state) return <div className="mt-6 space-y-3" role={error ? 'alert' : 'status'}><p>{error || 'Đang tải phòng…'}</p>{error && <Button variant="outline" onClick={() => void refresh()}>Thử lại</Button>}</div>

  const s = state, tool: SplitTool = s.room.allocation_mode, lv = tool === 'random' ? {} : levels[tool]
  const open = s.room.status === 'open', stage = stageOf(s)
  const bo = formatOf(s.room), isBo = s.room.room_mode === 'COMPETITIVE', series = s.series, seriesRunning = Boolean(series && !series.complete)
  const boRunning = isBo && seriesRunning
  const canEditSetup = host && open && ['OPEN', 'PREPARING'].includes(s.room.phase_v2) && !seriesRunning
  const needsSetup = canEditSetup && !configured
  const disabled = busy || !online || refreshing || connection !== 'connected'
  const nameOf = (id: string) => s.members.find(m => m.id === id)?.display_name ?? 'Người chơi'
  const me = s.members.find(m => m.user_id === actor.id && m.status === 'active')
  const waiting = waitingIds(s)
  const gatherIds = s.room.phase_v2 === 'OPEN' ? waiting.slice(0, 10) : s.currentPlayers.map(p => p.member_id)
  const queueIds = s.room.phase_v2 === 'OPEN' ? waiting.slice(10) : waiting
  const prepTeams = fillTeams(s.currentPlayers), teamOf = (side: Side) => prepTeams.filter(p => p.team === side).map(p => p.member_id)
  const game = s.games.at(-1), live = stage === 'ingame' ? game : undefined
  const lastPlayed = [...s.games].reverse().find(g => g.ended_at && !g.cancelled_at)
  const roster = live ? s.gamePlayers.filter(p => p.game_id === live.id) : []
  const assigns = autosave.value, assignOf = (id: string) => assigns.find(a => a.member_id === id)
  const declared = usedAssignments(assigns).length > 0
  const gameNo = seriesGameNumber(s)
  const missing = missingLevels(gatherIds, tool, lv)
  const midway = Boolean(s.preparation?.series_id) && seriesRunning
  const inLineup = Boolean(me && live && roster.some(p => p.member_id === me.id))
  const inviteUrl = `${window.location.origin}/join/${s.room.invite_code}`
  const gameHref = openGameHref(navigator.userAgent)
  const tags = (id:string)=>{
    const m=s.members.find(member=>member.id===id)
    return [m?.user_id===s.room.host_user_id && 'Chủ',!host&&me?.id===id&&'Bạn',
      m?.member_kind==='guest'&&s.members.some(x=>x.user_id&&x.display_name===m.display_name)&&'Khách'].filter(Boolean) as string[]
  }
  const setLevel = (id: string, value: string) => { if (tool !== 'random') setLevels(l => ({ ...l, [tool]: { ...l[tool], [id]: value } })) }
  const nextMissing = (after: string) => { const i = gatherIds.indexOf(after); return [...gatherIds.slice(i + 1), ...gatherIds.slice(0, i)].find(id => levelScore(tool, lv[id]) === null) }

  const saveLineup = (send: Send, st: RoomV2State, teams: Record<string, Side>) => send({ kind: 'lineup', preparationId: st.preparation!.id,
    players: buildLineup(st.currentPlayers.map(p => ({ member_id: p.member_id, team: teams[p.member_id] })), st.room.allocation_mode, st.room.allocation_mode === 'random' ? {} : levels[st.room.allocation_mode]) })
  const autoSplit = async (send: Send, st: RoomV2State) => {
    const ids = st.currentPlayers.map(p => p.member_id)
    if (st.room.phase_v2 !== 'PREPARING' || ids.length !== 10 || st.currentPlayers.some(p => p.team) || missingLevels(ids, tool, lv).length) return
    await saveLineup(send, st, splitRoster(ids, tool, lv))
  }
  const splitNow = () => perform(async (send, st) => {
    splitRoster(gatherIds, tool, lv) // Validates the ten players before any command.
    if (st.room.phase_v2 !== 'PREPARING') st = await send({ kind: 'prepare' })
    await saveLineup(send, st, splitRoster(st.currentPlayers.map(p => p.member_id), st.room.allocation_mode, lv))
  }, 'Đã chia đội.')
  const startGame = () => perform(async (send, st) => {
    st = await saveLineup(send, st, Object.fromEntries(fillTeams(st.currentPlayers).map(p => [p.member_id, p.team])))
    await send({ kind: 'start', preparationId: st.preparation!.id })
  }, `Ván ${gameNo} đã bắt đầu. Đội hình đã chốt.`).then(started => { if (started) focusPicker() })
  const kick = (id: string) => setSheet({ kind: 'confirm', title: `Xóa ${nameOf(id)} khỏi phòng?`, label: 'Xóa khỏi phòng',
    text: 'Người chơi bị xóa sẽ không vào lại được bằng link mời. Nếu đã xếp đội, vị trí sẽ để trống.',
    done: `Đã xóa ${nameOf(id)} khỏi phòng.`,
    work: send => send({ kind: 'kick', memberId: id }) })
  const swap = (first: string, second: string) => perform(send => send({ kind: 'swap', preparationId: s.preparation!.id, first, second }), `Đã đổi chỗ ${nameOf(first)} và ${nameOf(second)}.`)
  const requeue = (id: string) => perform(send => send({ kind: 'requeue', memberId: id }), `Đã chuyển ${nameOf(id)} xuống hàng chờ.`)
  const kickWithoutFill = (id: string) => setSheet({ kind: 'confirm', title: `Xóa ${nameOf(id)} khỏi phòng?`, label: 'Kick', danger: true,
    text: 'Người chơi sẽ bị xóa khỏi phòng và vị trí hiện tại sẽ để trống.', work: send => send({ kind: 'kick', memberId: id }), done: `Đã xóa ${nameOf(id)} khỏi phòng.` })
  const swapDragged = (target: string) => {
    if (!draggedPlayer || draggedPlayer === target || !s.preparation) return
    setDraggedPlayer(null); setDropTarget(null)
    void swap(draggedPlayer, target)
  }
  const nextVacantRosterSlot = (current: RoomV2State) => Array.from({ length: 10 }, (_, i) => i + 1).find(slot => !current.currentPlayers.some(p => p.slot === slot))
  const fillSlot = (slot: number, memberId: string) => s.preparation && void perform(send => send({ kind: 'fill', preparationId: s.preparation!.id, slot: nextVacantRosterSlot(s) ?? slot, memberId }), `${nameOf(memberId)} đã vào vị trí ${slot}.`)
  const addToSlot = (slot: number, name: string) => perform(async (send, current) => {
    const existingIds = new Set(current.members.map(m => m.id))
    const addedState = await send({ kind: 'add', name })
    const added = addedState.members.find(m => !existingIds.has(m.id) && m.status === 'active')
    if (!added || !addedState.preparation) throw new Error('Không xác định được người chơi vừa thêm. Hãy tải lại rồi thử lại.')
    await send({ kind: 'fill', preparationId: addedState.preparation.id, slot: nextVacantRosterSlot(addedState) ?? nextVacantRosterSlot(current) ?? slot, memberId: added.id })
  }, `Đã thêm ${name} vào vị trí ${slot}.`)
  const declare = (rows: GameAssignment[]) => { autosave.onChange(rows); return autosave.flush() }
  const randomHeroes = () => void declare((['a', 'b'] as const).flatMap(team => {
    const ids = shuffle(roster.filter(p => p.team === team).map(p => p.member_id)), pool = shuffle(heroes)
    return ids.map((id, i) => ({ member_id: id, lane: LANES[i]?.[0] ?? null, hero: pool[i] ?? null }))
  }))
  const askRandomHeroes = () => declared ? setSheet({ kind: 'confirm', title: 'Thay khai báo hiện tại?', label: 'Chọn ngẫu nhiên',
    text: 'Tướng và đường của cả 10 người sẽ được chọn lại ngẫu nhiên.', run: randomHeroes }) : randomHeroes()
  const openResult = async () => {
    setOpeningResult(true)
    await autosave.flush()
    setOpeningResult(false)
    const latest = stateRef.current
    if (live && latest?.room.phase_v2 === 'IN_GAME' && latest.games.at(-1)?.id === live.id) { markHostAction(); setSheet({ kind: 'result', version: latest.version }) }
  }
  const submitResult = (winner: Side, matchId: string, discard: boolean) => {
    if (!live) return
    const gameId = live.id
    let cleared = false
    void perform(send => send({ kind: 'confirm', gameId, matchId, winner, confirm: true }), `Đã lưu ${sideName(winner)} thắng ván ${gameNo}.`, {
      before: async () => {
        if (!discard) return
        const rows = autosave.value
        if (!await declare([])) { autosave.onChange(rows); throw Error('Chưa bỏ được khai báo nên kết quả chưa được lưu. Hãy thử lại.') }
        // A conflict merges picks made on another device, so check what was really saved.
        if (usedAssignments(stateRef.current?.games.find(g => g.id === gameId)?.assignments ?? []).length) throw Error('Thiết bị khác vừa khai thêm nên kết quả chưa được lưu. Hãy thử lại.')
        cleared = true
      },
      onError: message => {
        const latest = stateRef.current
        if (!latest?.games.some(g => g.id === gameId && !g.ended_at)) { setSheet(null); setError(message); return }
        setSheet(v => v?.kind === 'result' ? { ...v, version: latest.version, error: cleared ? `Đã bỏ khai báo nhưng chưa lưu được kết quả. ${message}` : message } : v)
      },
    })
  }
  const confirmSetup = () => {
    const { bo: nextBo, style } = setup
    if (nextBo === undefined || !style) return
    void perform(async (send, st) => {
      if (formatOf(st.room) !== nextBo) st = await send({ kind: 'format', roomMode: nextBo === null ? 'NORMAL' : 'COMPETITIVE', bestOf: nextBo })
      if (st.room.play_style !== style) await send({ kind: 'configure', playStyle: style, splitTool: st.room.allocation_mode })
      setConfigured(true)
    }, 'Đã lưu cấu hình.')
  }
  const editSetup = () => { setConfigured(false); setSetup({ bo, style: s.room.play_style }) }
  /** Next Series or next NORMAL match, optionally in a new format (decisions C1 and I1). */
  const playOn = (nextBo: Format, keep: boolean) => perform(async (send, st) => {
    if (formatOf(st.room) !== nextBo) st = await send({ kind: 'format', roomMode: nextBo === null ? 'NORMAL' : 'COMPETITIVE', bestOf: nextBo })
    if (st.room.phase_v2 === 'OPEN') st = await send({ kind: 'prepare' })
    else if (st.room.phase_v2 === 'MATCH_COMPLETE') st = await send({ kind: 'rotate', gameId: st.games.at(-1)!.id, action: keep ? 'keep' : 'requeue' })
    else st = await send(keep ? { kind: 'nextSeries', keepPlayers: true } : {kind:'fifo'})
    if (!keep) await autoSplit(send, st)
  }, `Thể thức: ${formatLabel(nextBo)}.`)
  const shareText = () => {
    const teams = live ? roster : s.currentPlayers.map(p => ({ member_id: p.member_id, team: p.team }))
    const line = (side: Side) => `${sideName(side)}: ${teams.filter(p => p.team === side).map(p => { const a = assignOf(p.member_id); return [nameOf(p.member_id), laneLabel(a?.lane), a?.hero].filter(Boolean).join(' · ') }).join(', ')}`
    return [`${s.room.room_name} · Ván ${gameNo}`, line('a'), line('b')].join('\n')
  }

  const vis = s.room.visibility === 'public' ? 'Công khai' : 'Riêng tư'
  const summary = needsSetup ? 'Chưa cấu hình' : `${formatLabel(bo)} · ${styleName(s.room.play_style)}`
  const stepActive = stage === 'closed' ? null : needsSetup ? 0 : stage === 'gather' || stage === 'split' ? 1 : stage === 'ingame' ? 2 : 3
  const phaseLabel = needsSetup ? 'Cấu hình' : stage === 'gather' ? 'Đang lập đội hình' : stage === 'split' ? 'Sẵn sàng thi đấu' : stage === 'ingame' ? 'Đang trong trận' : stage === 'result' ? 'Chờ trận tiếp theo' : 'Phòng đã đóng'
  const levelWord = tool === 'tier' ? 'Tier' : 'rank'
  const preparing = stage === 'gather' || stage === 'split'
  const isHostMember = (id: string) => s.members.find(m => m.id === id)?.user_id === s.room.host_user_id
  const rowFor = (id: string, extra: Partial<Row> = {}): Row => ({
    id, name: nameOf(id), tags: tags(id), me: !host && me?.id === id,
    warn: preparing && tool !== 'random' && levelScore(tool, lv[id]) === null,
    right: !host && preparing && tool !== 'random' ? levelText(tool, lv[id]) : undefined,
    action: host && open && preparing && tool !== 'random' ? <LevelControl mode={tool} name={nameOf(id)} value={lv[id]} onPick={v => setLevel(id, v)} onOpen={() => setSheet({ kind: 'level', id })} /> : undefined,
    onOpen: host && open && preparing ? () => setSheet({ kind: 'player', id }) : undefined, ...extra,
  })
  const abortSeries = () => series && setSheet({ kind: 'confirm', title: `Dừng loạt ${formatLabel(bo)} ở tỷ số ${series.blue_wins}–${series.red_wins}?`, label: 'Dừng loạt', danger: true,
    text: 'Loạt được ghi nhận là đã dừng; các ván đã lưu vẫn giữ nguyên. Sau đó bạn có thể chơi tiếp hoặc đóng phòng.', work: send => send({ kind: 'abort' }), done: 'Đã dừng loạt.' })
  const closeRoom = () => setSheet({ kind: 'confirm', title: 'Đóng phòng?', label: 'Đóng phòng', danger: true,
    text: 'Phòng không còn nhận người mới hay mở thêm ván. Lịch sử các ván đã đấu vẫn giữ nguyên.', work: send => send({ kind: 'close' }), done: 'Đã đóng phòng.' })
  const share = () => void copy(shareText(), 'Đã sao chép đội hình.')
  const openGame = (label: string) => gameHref ? <a href={gameHref} target="_blank" rel="noopener" onClick={() => { if (lobby?.code) void navigator.clipboard?.writeText(lobby.code).catch(() => undefined) }}
    className="inline-flex h-11 items-center justify-center rounded-btn border border-line-strong px-5 text-base font-semibold whitespace-nowrap md:hidden">{label}</a> : null

  const toolPanel = host && open && !midway ? <section aria-label="Công cụ chia đội" className="grid gap-3 rounded-card border border-line-strong bg-surface-2 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-semibold">Phương pháp chia đội</h2><p className="text-xs text-fg-muted">Chọn cách lập hai đội 5v5 cho ván này.</p></div>
      {stage === 'split' ? <Button variant="outline" size="sm" disabled={disabled || missing.length > 0 || gatherIds.length !== 10} onClick={() => void splitNow()}>Chia lại</Button>
        : null}
    </div>
    <div role="radiogroup" aria-label="Cách chia đội" className="grid gap-2 lg:grid-cols-3">
      {SPLIT_TOOLS.map(t => <button key={t.key} type="button" role="radio" aria-checked={tool === t.key} disabled={disabled}
        onClick={() => { if (tool !== t.key) void perform(send => send({ kind: 'configure', playStyle: s.room.play_style, splitTool: t.key }), `Cách chia đội: ${t.label}.`) }}
        className={cn('grid min-w-0 gap-1 rounded-card border p-4 text-left transition-colors focus-visible:outline-offset-2', tool === t.key ? 'border-gold bg-gold-tint shadow-card' : 'border-line-strong bg-surface hover:border-gold/40 hover:bg-surface-3')}>
        <span className="flex items-center justify-between gap-2"><strong className={cn('text-sm', tool === t.key && 'text-gold')}>{t.label}</strong>{tool === t.key && <Badge tone="gold-outline">Đang chọn</Badge>}</span><span className="text-xs text-fg-muted">{t.desc}</span>
      </button>)}
    </div>
  </section> : host && midway ? <p className="text-sm text-fg-muted">Đang trong loạt {formatLabel(bo)}. Giữ nguyên hai đội, chọn tên để đổi chỗ nếu cần.</p>
    : <div className="flex flex-wrap items-center gap-2"><Badge>{SPLIT_TOOLS.find(t => t.key === tool)?.label}</Badge></div>
  const missingStrip = host && tool !== 'random' && missing.length > 0 && <p role="status" className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning">Còn {missing.length} người chưa chọn {levelWord}. Điền đủ rồi bấm {stage === 'split' ? 'Chia lại' : 'Chia đội'}.</p>

  const setupCard = <section aria-label="Cấu hình trận" className={cn(card, 'grid gap-5 border-line-strong')}>
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-gold">Thiết lập trước trận</p><h2 className="mt-1 font-display text-lg font-bold">Cấu hình trận</h2>
        <p className="mt-1 text-sm text-fg-muted">Chọn thể thức và mức độ. Người chơi vẫn có thể vào phòng trong lúc thiết lập.</p></div>
      <Badge tone="neutral">{s.members.filter(m => m.status === 'active').length} người trong phòng</Badge>
    </div>
    <div className="grid gap-2"><span className="flex items-center gap-2 text-sm font-semibold"><span className="grid size-6 place-items-center rounded-full bg-gold-tint text-xs text-gold">1</span>Thể thức {setup.bo === undefined && <Badge tone="waiting">Cần chọn</Badge>}</span><FormatPicker value={setup.bo} onChange={v => setSetup(x => ({ ...x, bo: v }))} /></div>
    <div className="grid gap-2"><span className="flex items-center gap-2 text-sm font-semibold"><span className="grid size-6 place-items-center rounded-full bg-gold-tint text-xs text-gold">2</span>Mức độ {!setup.style && <Badge tone="waiting">Cần chọn</Badge>}</span><StylePicker value={setup.style} onChange={v => setSetup(x => ({ ...x, style: v }))} /></div>
    <p className="border-l-2 border-gold/50 pl-3 text-xs text-fg-muted">Sau khi trận bắt đầu, thể thức được giữ đến khi ván hoặc loạt kết thúc.</p>
  </section>

  const need = Math.max(0, 10 - gatherIds.length)
  const gatherCard = <section aria-label="Chờ đủ người" className={cn(card, 'grid gap-4 border-line-strong')}>
    {toolPanel}
    {missingStrip}
    <RosterBoard rows={gatherIds.map(id => rowFor(id))} onAdd={host && open ? () => {
      if (s.preparation) setSheet({kind:'add',slot:nextVacantRosterSlot(s)??1})
      else document.querySelector<HTMLInputElement>('#room-guest')?.focus()
    } : undefined}/>
    {host && need>0 && s.preparation && <Button disabled={disabled} onClick={()=>setSheet({kind:'add',slot:nextVacantRosterSlot(s)??1})}>Bổ sung vào đội hình</Button>}
    {!host && need > 0 && <p className="text-sm text-fg-muted">Thiếu {need} người để đủ 5v5.</p>}
  </section>

  const blueIds = teamOf('a'), redIds = teamOf('b'), sum = (ids: string[]) => ids.reduce((t, id) => t + (levelScore(tool, lv[id]) ?? 0), 0)
  function splitSide(side: Side, ids: string[]) {
    const editable = host && open
    return <TeamColumn side={side}
      rows={ids.map((id, index) => rowFor(id, {
        position: index + 1,
        menu: editable ? <PlayerActions onRequeue={() => void requeue(id)}
          onKick={isHostMember(id) ? undefined : () => kickWithoutFill(id)} /> : undefined,
      }))}
      note={tool !== 'random' && !missing.length ? `${sum(ids)} điểm quy đổi` : undefined}
      draggable={editable} onDragStart={setDraggedPlayer}
      onDragOver={(event, target) => {
        if (!draggedPlayer) return
        event.preventDefault()
        setDropTarget(target)
      }}
      onDrop={swapDragged} dropTargetId={dropTarget ?? undefined}
      onAddSlot={editable ? slot => setSheet({kind:'add', slot}) : undefined}
    />
  }
  const splitCard = <section aria-label="Đội hình đã chia" className={cn(card, 'grid gap-4')}>
    {toolPanel}
    {isBo && host && midway && <Button variant="ghost" className="text-danger justify-self-end" disabled={disabled} onClick={abortSeries}>Dừng loạt</Button>}
    {tool !== 'random' && missing.length === 0 && gatherIds.length === 10 && <BalanceStrip blue={sum(blueIds)} red={sum(redIds)} mode={tool} />}
    {missingStrip}
    {s.currentPlayers.length < 10 && <p role="status" className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning">Còn thiếu {10 - s.currentPlayers.length} người trong đội hình. Chọn người ở Hàng chờ để thay vào.</p>}
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-stretch">
      {splitSide('a', blueIds)}
      <MatchupDivider method={tool === 'random' ? 'Chia ngẫu nhiên' : `Cân theo ${tool === 'tier' ? 'Tier' : 'rank'}`} />
      {splitSide('b', redIds)}
    </div>
    <nav aria-label="Thứ tự vào sân" className="bench-strip">
      <a href="#queue-title">Hàng chờ · {queueIds.length}</a>
      {queueIds.map(id => host && open
        ? <button type="button" key={id} onClick={() => setSheet({kind:'player', id})}>
            <Avatar alt="" name={nameOf(id)} size={28} />{nameOf(id)}
          </button>
        : <span key={id}>{nameOf(id)}</span>)}
      {host && open && <a href="#queue-title">+ Thêm người</a>}
    </nav>
    {host && <p className="rounded-btn border border-line bg-surface-2 px-3 py-2 text-xs text-fg-muted">Chọn người chơi để đổi chỗ, thay bằng người đang chờ hoặc quản lý thành viên. Bắt đầu trận sẽ khóa đội hình.</p>}
  </section>

  const lobbyBlock = live && (host || inLineup) ? host && (!lobby?.code || codeEditing)
    ? <form className="flex flex-wrap items-end gap-2 rounded-btn border border-line bg-surface-2 p-3" onSubmit={e => { e.preventDefault(); const code = codeDraft.trim(); void perform(send => send({ kind: 'lobby', gameId: live.id, code }), 'Đã lưu ID phòng trong game.').then(() => { setCodeEditing(false); setCodeDraft('') }) }}>
      <label className="grid min-w-0 flex-1 basis-40 gap-1 text-sm"><span className="font-semibold">ID phòng trong game</span>
        <input className="h-11 w-full min-w-0 rounded-btn border border-line-strong bg-surface px-3 text-base" inputMode="numeric" autoComplete="off" maxLength={20} placeholder="Ví dụ: 482913" value={codeDraft} onChange={e => setCodeDraft(e.target.value)} /></label>
      <Button type="submit" variant="outline" size="lg" disabled={disabled || codeDraft.trim().length < 4}>Gửi ID</Button>
      {lobby?.code ? <Button variant="ghost" size="lg" onClick={() => setCodeEditing(false)}>Hủy</Button> : null}
    </form>
    : <div className="flex flex-wrap items-center gap-3 rounded-card border border-gold/30 bg-surface-2 p-4">
      <span className="grid size-9 place-items-center rounded-btn bg-gold-tint text-sm font-bold text-gold">ID</span>
      <div className="grid min-w-0 flex-1 gap-0.5"><span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">Phòng trong game</span><span className="text-sm text-fg-muted">Chia sẻ mã lobby với hai đội</span></div>
      {lobby?.code ? <><strong className="font-display text-2xl tabular-nums tracking-wider">{showLobbyCode ? lobby.code : '••••••'}</strong>
        <button type="button" aria-label={showLobbyCode ? 'Ẩn ID phòng trong game' : 'Hiện ID phòng trong game'} title={showLobbyCode ? 'Ẩn ID' : 'Hiện ID'} onClick={() => setShowLobbyCode(v => !v)} className="grid size-9 place-items-center rounded-btn text-fg-muted hover:bg-surface-3 hover:text-fg">{showLobbyCode ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
        <Button variant="outline" size="sm" onClick={() => void copy(lobby.code!, 'Đã sao chép mã lobby.')}>Sao chép</Button>
        {host && <Button variant="ghost" size="sm" onClick={() => { setCodeDraft(lobby.code!); setCodeEditing(true) }}>Sửa</Button>}</>
        : <span className="text-sm text-fg-muted">Chủ phòng chưa gửi ID.</span>}
    </div> : null

  const heroPicker = live && <div ref={pickerRef} tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-2">
    <QuickPick key={live.id} resetKey={live.id} players={pickPlayers} value={autosave.value} heroes={heroes} previousLanes={lastLanes}
      readOnly={!host || !open} saveState={autosave.saveState} onChange={autosave.onChange} onRetry={autosave.retry}
      actions={<>
        {host && open && <><Button variant="ghost" size="sm" disabled={disabled || !declared} onClick={() => void declare([])}>Xóa hết</Button>
          <Button variant="outline" size="sm" disabled={disabled || heroes.length < 5} onClick={askRandomHeroes}>Tướng ngẫu nhiên</Button></>}
        <Suspense fallback={null}><LineupPreviewButton eventLabel={s.room.room_name} gameNumber={gameNo} bestOf={isBo ? bo : null}
          teams={{ a: { label: sideName('a'), wins: series?.blue_wins ?? 0 }, b: { label: sideName('b'), wins: series?.red_wins ?? 0 } }}
          players={roster.map(p => ({ name: p.display_name, side: p.team, lane: assignOf(p.member_id)?.lane ?? null, hero: assignOf(p.member_id)?.hero ?? null }))} /></Suspense>
        {/* The scene is read from the server, so airing waits for the last pick to be saved. */}
        {host && BROADCAST_V2_ENABLED && <Suspense fallback={null}><LineupAirButton disabledReason={autosave.saveState === 'saved' ? null : autosave.saveState === 'saving' ? 'Đang lưu đội hình' : 'Đội hình chưa lưu được'} /></Suspense>}
      </>} />
    {host && autosave.saveState === 'error' && saveError && <p role="alert" className="text-sm text-danger">{saveError}</p>}
  </div>
  const ingameCard = <section aria-label="Đang đấu" className={cn(card, 'border-line-strong')}>
    {/* thienQuang.css restyles and hides direct <div> children of this region, hence the inner section. */}
    <section className="col-span-full grid min-w-0 gap-3">
      <div className="grid items-center gap-3 lg:grid-cols-2">
        <div className="grid min-w-0 gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"><h2 className="font-display text-lg font-bold">{host && open ? 'Khai đội hình' : 'Đội hình'} ván {gameNo}</h2>
            {isBo && series && <SeriesPill blue={series.blue_wins} red={series.red_wins} label={formatLabel(bo)} />}</div>
          {host && open && !declared && <p className="text-sm text-fg-muted">Khai tướng và đường để có cảnh giới thiệu đội hình và lưu vào lịch sử ván.</p>}
        </div>
        {lobbyBlock}
      </div>
      {heroPicker}
    </section>
  </section>

  const resultRoster = lastPlayed ? s.gamePlayers.filter(p => p.game_id === lastPlayed.id) : []
  const aborted = Boolean(series?.aborted), clinched = Boolean(series?.complete) && !aborted
  const bannerSide: Side = isBo && clinched && series ? (series.blue_wins >= winTarget(series.best_of) ? 'a' : 'b') : lastPlayed?.winner ?? 'a'
  const headline = isBo && aborted && series ? `Loạt ${formatLabel(bo)} đã dừng (${series.blue_wins}–${series.red_wins})`
    : isBo && clinched ? `${sideName(bannerSide)} thắng chung cuộc` : lastPlayed ? `${sideName(lastPlayed.winner)} thắng${isBo ? ` ván ${gameNo}` : ''}` : 'Chưa có ván nào hoàn tất'
  const resultCard = <section aria-label="Kết quả ván đấu" className={cn(card, 'grid gap-4 border-line-strong')}>
    <div className={cn('grid gap-3 rounded-card border p-5', bannerSide === 'a' ? 'border-team-blue/40 bg-team-blue-bg' : 'border-team-red/40 bg-team-red-bg')}>
      <div className="flex flex-wrap items-center justify-between gap-2"><Badge tone="gold-outline">HOST_REPORTED · UNVERIFIED</Badge><span className="text-xs text-fg-muted">{lastPlayed?.match_id ? `Mã trận ${lastPlayed.match_id}` : 'Không có mã trận'}</span></div>
      {isBo && series && <div className="flex flex-wrap items-center justify-between gap-2">
        <SeriesPill blue={series.blue_wins} red={series.red_wins} label={`${formatLabel(bo)}${aborted ? ' · Đã dừng' : clinched ? ' · Xong loạt' : ` · Thắng ${winTarget(series.best_of)} ván`}`} />
        {host && open && seriesRunning && <Button variant="ghost" className="text-danger" disabled={disabled} onClick={abortSeries}>Dừng loạt</Button>}
      </div>}
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-display text-2xl font-bold">{headline}</h2>
        {lastPlayed && <span className="text-sm text-fg-muted">Ván {lastPlayed.game_no}{isBo && series ? ` · Loạt ${series.blue_wins}–${series.red_wins}` : ''}</span>}</div>
      <p className="text-sm text-fg-muted">Kết quả do chủ phòng báo cáo, chưa xác minh từ dữ liệu trong game.{aborted ? ' Các ván đã đấu vẫn được giữ trong lịch sử.' : ''}</p>
    </div>
    {resultRoster.length > 0 && <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-stretch">{(['a', 'b'] as const).map((side, i) => <Fragment key={side}>{i === 1 && <MatchupDivider method="Tóm tắt ván đã lưu" />}<TeamColumn side={side} note={side === bannerSide ? 'Đội thắng' : 'Đối thủ'} rows={resultRoster.filter(p => p.team === side).map(p => {
      const a = lastPlayed?.assignments.find(x => x.member_id === p.member_id)
      return { id: p.member_id, name: p.display_name, me: !host && me?.id === p.member_id, tags: !host && me?.id === p.member_id ? ['Bạn'] : [], right: [laneLabel(a?.lane), a?.hero].filter(Boolean).join(' · ') || 'Chưa phân công' }
    })} /></Fragment>)}</div>}
  </section>

  const closedCard = <section aria-label="Phòng đã đóng" className={cn(card, 'grid gap-3')}>
    <h2 className="text-lg font-semibold">Phòng đã đóng</h2>
    <p className="text-sm text-fg-muted">Phòng không còn nhận người mới hay mở thêm ván. Lịch sử {history.length} ván đã đấu vẫn giữ nguyên.</p>
    <div><Button variant="outline" onClick={() => setSheet({ kind: 'history' })}>Xem lịch sử ván ({history.length})</Button></div>
  </section>
  const main = stage === 'closed' ? closedCard : needsSetup ? setupCard : stage === 'gather' ? gatherCard : stage === 'split' ? splitCard : stage === 'ingame' ? ingameCard : resultCard

  const bar = (hint: string, important: boolean, buttons: ReactNode, extra?: ReactNode) => <div role="group" aria-label="Hành động chính"
    className={cn('flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 max-md:flex-col max-md:items-stretch', stickyBar)}>
    <div className="flex min-w-0 flex-wrap items-center gap-2">{extra}<p className={cn('min-w-0 text-sm', important ? 'text-warning' : 'text-fg-muted')}>{hint}</p></div>
    <div className="grid gap-2 max-md:grid-cols-[auto_minmax(0,1fr)] md:flex">{buttons}</div>
  </div>
  const waitCount = queueIds.length
  const rotateRequeue = () => game && setSheet({ kind: 'confirm', title: 'Đổi người cho ván sau?', label: 'Đổi người',
    text: 'Xoay lượt · '+turnPreview(s,false),
    work: async (send,current) => {
      if(current.version!==s.version) throw Error('Phòng đã thay đổi. Hãy xem lại lượt mới.')
      await autoSplit(send, await send({ kind: 'rotate', gameId: game.id, action: 'requeue' }))
    }, done: 'Đã đổi người cho ván sau.' })
  const actionBar = !open ? null : host ? (
    needsSetup ? bar(setup.bo === undefined || !setup.style ? `Chọn ${[setup.bo === undefined && 'thể thức', !setup.style && 'mức độ'].filter(Boolean).join(' và ')} để tiếp tục.` : `${formatLabel(setup.bo)} · ${styleName(setup.style)}`,
      setup.bo === undefined || !setup.style, <Button size="lg" disabled={disabled || setup.bo === undefined || !setup.style} onClick={confirmSetup}>Xác nhận cấu hình</Button>)
    : stage === 'gather' ? bar(need > 0 ? `Thiếu ${need} người để đủ 5v5.` : missing.length ? `Chọn đủ ${levelWord} cho ${missing.length} người.` : 'Đã đủ 10 người. Bấm Chia đội để xếp 5v5.',
      need > 0 || missing.length > 0, <Button size="lg" disabled={disabled || need > 0 || missing.length > 0} onClick={() => void splitNow()}>Chia đội</Button>)
    : stage === 'split' ? bar(s.currentPlayers.length < 10 ? `Còn thiếu ${10 - s.currentPlayers.length} người trong đội hình.` : missing.length ? `Chọn đủ ${levelWord} cho ${missing.length} người.` : 'Chọn tên để đổi chỗ, hoặc Bắt đầu trận.',
      s.currentPlayers.length < 10 || missing.length > 0, <><Button variant="outline" size="lg" onClick={share}>Chia sẻ đội hình</Button>
        <Button size="lg" disabled={disabled || s.currentPlayers.length !== 10 || missing.length > 0} onClick={() => setSheet({ kind: 'start',version:s.version })}>Bắt đầu trận</Button></>)
    : stage === 'ingame' && live ? bar('Xong ván thì nhập kết quả.', false,
      <><Button variant="outline" size="lg" onClick={share}>Chia sẻ đội hình</Button><Button size="lg" disabled={disabled || openingResult} onClick={() => void openResult()}>Nhập kết quả</Button></>,
      <><Button variant="ghost" className="text-danger" disabled={disabled} onClick={() => setSheet({ kind: 'confirm', title: `Hủy ván ${gameNo}?`, label: 'Hủy ván', danger: true,
        text: 'Ván đang đấu sẽ không tính điểm và không ghi vào lịch sử. Hai đội hình được giữ nguyên để chỉnh lại hoặc bắt đầu lại.',
        work: send => send({ kind: 'cancel', gameId: live.id }), done: `Đã hủy ván ${gameNo} (không tính điểm).` })}>Hủy ván</Button>{openGame('Mở Liên Quân')}</>)
    : s.room.phase_v2 === 'MATCH_COMPLETE' && game ? bar(waitCount > 0 ? `Đang có ${waitCount} người chờ lượt sau.` : 'Chọn giữ đội, đổi người hoặc đóng phòng.', waitCount > 0,
      <><Button variant="outline" size="lg" disabled={disabled} onClick={rotateRequeue}>Đổi người{waitCount > 0 ? ` (${waitCount} chờ)` : ''}</Button>
        <Button size="lg" disabled={disabled} onClick={() => void perform(send => send({ kind: 'rotate', gameId: game.id, action: 'keep' }), 'Giữ đội, chơi tiếp.')}>Giữ đội, chơi tiếp</Button></>,
      <><Button variant="ghost" className="text-danger" disabled={disabled} onClick={closeRoom}>Đóng phòng</Button><Button variant="ghost" disabled={disabled} onClick={() => setSheet({ kind: 'next', change: true })}>Đổi thể thức</Button></>)
    : s.room.phase_v2 === 'BETWEEN_GAMES' && series ? bar(`Loạt ${formatLabel(bo)} đang ${series.blue_wins}–${series.red_wins}. Dùng Dừng loạt nếu muốn nghỉ sớm.`, true,
      <Button size="lg" disabled={disabled} onClick={() => void perform(send => send({ kind: 'prepare' }))}>Ván tiếp theo</Button>)
    : s.room.phase_v2 === 'SERIES_COMPLETE' ? bar(`${aborted ? 'Loạt đã dừng.' : `Loạt ${formatLabel(bo)} đã xong.`} Chơi tiếp với thể thức mới hoặc đóng phòng.`, false,
      <><Button variant="outline" size="lg" className="text-danger" disabled={disabled} onClick={closeRoom}>Đóng phòng</Button><Button size="lg" disabled={disabled} onClick={() => setSheet({ kind: 'next', change: false })}>Chơi tiếp</Button></>)
    : null
  ) : live && inLineup && gameHref ? <div className="md:hidden">{openGame(lobby?.code ? 'Sao chép ID và mở game' : 'Mở Liên Quân')}</div> : null

  const you = (title: string, desc: string, action?: ReactNode) => <section aria-label="Trạng thái của bạn" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-gold/30 bg-surface p-4">
    <div className="min-w-0"><p className="text-sm font-semibold">{title}</p><p className="text-xs text-fg-muted">{desc}</p></div>{action}</section>
  const youCard = (() => {
    if (!open) return null
    if (actor.role === 'guest') return you('Bạn đang xem phòng', `Đăng nhập để vào hàng chờ${live ? ' cho ván sau' : ''}.`, <ButtonLink variant="outline" to={loginHref('login', location.pathname)}>Đăng nhập</ButtonLink>)
    const joinButton = (label: string, action: 'join' | 'queue') => <Button variant="outline" disabled={disabled} onClick={() => void participate(action)}>{label}</Button>
    if (!me) return you('Bạn chưa vào hàng chờ', live ? 'Ván đang diễn ra — bạn vẫn vào hàng chờ cho ván sau được.' : 'Đang xem phòng trước khi tham gia.', joinButton(`Vào hàng chờ${live ? ' ván sau' : ''}`, 'join'))
    const queued = s.queue.some(q => q.member_id === me.id && ['waiting', 'selected'].includes(q.status))
    const playing = live ? roster.find(p => p.member_id === me.id) : stage === 'result' ? resultRoster.find(p => p.member_id === me.id) : undefined
    if (host) return queued || playing ? null : you('Bạn chưa có trong hàng chờ', 'Vào hàng chờ để chơi cùng mọi người.', joinButton('Vào hàng chờ', 'queue'))
    const prepSide = prepTeams.find(p => p.member_id === me.id)?.team
    if (live && playing) { const a = assignOf(me.id); return you([`Bạn ở ${sideName(playing.team)}`, laneLabel(a?.lane), a?.hero].filter(Boolean).join(' · '), `Ván ${gameNo} đang diễn ra — chờ nhập kết quả.`) }
    if (playing) return you(`Bạn ở ${sideName(playing.team)} — ${lastPlayed?.winner === playing.team ? 'Đội bạn thắng' : 'Đội bạn thua'}`, seriesRunning ? 'Chờ chủ phòng mở ván tiếp theo.' : 'Chờ chủ phòng chơi tiếp hoặc đóng phòng.')
    if (stage === 'split' && prepSide && s.currentPlayers.some(p => p.member_id === me.id)) return you(`Bạn ở ${sideName(prepSide)}`, 'Chủ phòng đang rà soát đội hình trước khi bắt đầu trận.')
    const pos = gatherIds.indexOf(me.id)
    if (stage === 'gather' && pos >= 0) return you(`Bạn đã vào phòng · số ${pos + 1}`, gatherIds.length >= 10 ? 'Đã đủ 10 người — chờ chia đội.' : `Chờ đủ 10 người (thiếu ${need}).`)
    const wait = queueIds.indexOf(me.id)
    if (wait >= 0) return you(`Bạn đứng thứ ${wait + 1} trong hàng chờ`, boRunning ? `Đang loạt ${formatLabel(bo)} — bạn vào khi xong loạt hoặc có người nghỉ.` : live ? `Ván ${gameNo} đang diễn ra — bạn được ưu tiên khi đổi người.` : 'Chờ chủ phòng chia đội cho lượt sau.')
    return queued ? null : you('Bạn chưa có trong hàng chờ', 'Vào lại hàng chờ để chơi các ván sau.', joinButton('Vào lại hàng chờ', 'queue'))
  })()

  const formatNote = boRunning ? 'Đổi được khi xong loạt.' : live && !isBo ? 'Đổi được khi xong ván này.' : FORMATS.find(f => f.bo === bo)?.desc ?? ''
  const info = <section aria-labelledby="room-info-title" className={cn(card, 'grid gap-4')}>
    <h2 id="room-info-title" className="text-base font-semibold">Thông tin phòng</h2>
    <div className="flex min-w-0 items-center gap-2 rounded-btn border border-line bg-surface-2 p-2">
      <span className="min-w-0 flex-1 truncate text-xs text-fg-muted" title={inviteUrl}>{inviteUrl}</span>
      <Button variant="outline" size="sm" onClick={() => void copy(inviteUrl, 'Đã sao chép link mời.')}>Sao chép</Button>
    </div>
    <div className="grid gap-1"><span className="text-xs font-semibold text-fg-muted">Thể thức</span>
      {needsSetup ? <span className="text-sm text-fg-muted">Chưa cấu hình.</span> : <><strong className="text-sm">{formatLabel(bo)}{isBo && series && seriesRunning ? ` · Xanh ${series.blue_wins}–${series.red_wins} Đỏ` : ''}</strong><span className="text-xs text-fg-muted">{formatNote}</span></>}
      {host && open && isBo && series && seriesRunning && series.best_of < 7 && <div className="mt-2 flex flex-wrap gap-2">
        {([3, 5, 7] as const).filter(n => n > series.best_of).map(n => <Button key={n} size="sm" variant="outline" disabled={disabled} onClick={() => void perform(send => send({ kind: 'upgrade', bestOf: n }), `Đã lên BO${n}, giữ tỷ số.`)}>Lên BO{n}, giữ tỷ số</Button>)}
      </div>}
    </div>
    <div className="grid gap-1"><span className="text-xs font-semibold text-fg-muted">Mức độ</span><span className="text-sm">{needsSetup ? 'Chưa cấu hình.' : styleName(s.room.play_style)}</span></div>
    {canEditSetup && !needsSetup && <Button variant="outline" size="sm" onClick={editSetup}>Sửa cấu hình</Button>}
    <div className="grid gap-2"><span className="text-xs font-semibold text-fg-muted">Quyền riêng tư</span>
      {host && open ? <div role="radiogroup" aria-label="Quyền riêng tư" className="grid grid-cols-2 gap-1 rounded-btn border border-line-strong bg-surface-2 p-1">
        {(['private', 'public'] as const).map(v => <button key={v} type="button" role="radio" aria-checked={s.room.visibility === v} disabled={disabled}
          onClick={() => { if (s.room.visibility !== v) void perform(send => send({ kind: 'visibility', visibility: v }), v === 'public' ? 'Phòng đã công khai.' : 'Phòng đã chuyển sang riêng tư.') }}
          className={cn('min-h-9 rounded-btn text-sm font-semibold', s.room.visibility === v ? 'bg-gold-tint text-gold ring-1 ring-gold/40' : 'text-fg-muted hover:text-fg')}>{v === 'public' ? 'Công khai' : 'Riêng tư'}</button>)}
      </div> : <span className="text-sm">{vis}</span>}
      <span className="text-xs text-fg-muted">{s.room.visibility === 'public' ? 'Mọi người đều thấy và vào được.' : 'Chỉ người có link mời mới vào được.'}</span>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => setSheet({ kind: 'history' })}>Lịch sử ván ({history.length})</Button>
      {host && open ? <Button variant="ghost" size="sm" className="text-danger" disabled={disabled || seriesRunning} onClick={closeRoom}>Đóng phòng</Button>
        : me && open ? <Button variant="ghost" size="sm" className="text-danger" disabled={disabled} onClick={() => setSheet({ kind: 'leave' })}>Rời phòng</Button> : null}
    </div>
    {host && open && seriesRunning && <p className="text-xs text-fg-muted">{boRunning ? `Đang trong loạt ${formatLabel(bo)} — dùng Dừng loạt nếu muốn kết thúc sớm.` : 'Đóng phòng được khi xong ván này.'}</p>}
  </section>

  const queue = <section aria-labelledby="queue-title" className={cn(card, 'grid gap-3')}>
    <div className="flex items-center justify-between gap-2"><h2 id="queue-title" className="text-base font-semibold">Hàng chờ</h2><Badge>{queueIds.length} người</Badge></div>
    {host && open && <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const n = guestName.trim(); if (n) void perform(send => send({ kind: 'add', name: n }), `Đã thêm ${n} vào phòng.`).then(() => setGuestName('')) }}>
      <label className="min-w-0 flex-1"><span className="sr-only">Tên người chơi khách</span>
        <input id="room-guest" className="h-11 w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 px-3 text-base md:text-sm" maxLength={40} placeholder="Nhập tên người chơi" value={guestName} onChange={e => setGuestName(e.target.value)} /></label>
      <Button type="submit" variant="outline" disabled={disabled || !guestName.trim()}>Thêm</Button>
    </form>}
    {host&&open&&<BatchAdd key={actor.id+roomId} actor={actor} event={s.room.community_event_id} disabled={disabled} submit={people=>perform(send=>send({kind:'batch',people}),'Đã thêm '+people.length+' người.')}/>}
    {queueIds.length ? <ol aria-label="Danh sách hàng chờ" className="overflow-hidden rounded-btn border border-line">{queueIds.map((id, i) => <PlayerRow key={id} slot={i + 1} row={{ id, name: nameOf(id), tags: tags(id), me: !host && me?.id === id,
      action: host && open ? <span className="flex shrink-0 gap-1">
        {stage === 'split' && <Button size="sm" variant="outline" onClick={() => setSheet({ kind: 'player', id })}>Thay vào</Button>}
        {!isHostMember(id) && <Button size="sm" variant="ghost" className="text-danger" aria-label={`Xóa ${nameOf(id)} khỏi phòng`} onClick={() => kick(id)}>Xóa</Button>}
      </span> : undefined }} />)}</ol>
      : <p className="rounded-btn border border-dashed border-line-strong p-4 text-center text-sm text-fg-muted">Chưa có ai ở hàng chờ.</p>}
  </section>

  const sheetId = sheet && 'id' in sheet ? sheet.id : ''
  const playerItems = (id: string) => {
    const inPrep = s.currentPlayers.some(p => p.member_id === id), side = prepTeams.find(p => p.member_id === id)?.team, waitingNow = queueIds.includes(id)
    const vacant = Array.from({ length: 10 }, (_, i) => i + 1).find(n => !s.currentPlayers.some(p => p.slot === n))
    const items: { key: string; label: ReactNode; hint?: ReactNode; onClick: () => void; danger?: boolean }[] = []
    if (stage === 'split' && inPrep && side) {
      const other: Side = side === 'a' ? 'b' : 'a'
      items.push(...teamOf(other).map(o => ({ key: `t${o}`, label: nameOf(o), hint: `Đổi chỗ · ${sideName(other)}`, onClick: () => void swap(id, o) })))
      items.push(...queueIds.map(w => ({ key: `w${w}`, label: nameOf(w), hint: 'Thay vào từ hàng chờ', onClick: () => void swap(id, w) })))
    }
    if (stage === 'split' && waitingNow && s.preparation) {
      if (vacant && s.currentPlayers.length < 10) items.push({ key: 'fill', label: 'Vào chỗ trống', hint: `Vị trí ${vacant}`, onClick: () => void perform(send => send({ kind: 'fill', preparationId: s.preparation!.id, slot: vacant, memberId: id }), `${nameOf(id)} đã vào đội hình.`) })
      items.push(...prepTeams.map(p => ({ key: `r${p.member_id}`, label: `Thay ${nameOf(p.member_id)}`, hint: sideName(p.team), onClick: () => void swap(p.member_id, id) })))
    }
    if (!waitingNow && ['OPEN', 'PREPARING'].includes(s.room.phase_v2)) items.push({ key: 'requeue', label: 'Chuyển xuống hàng chờ', onClick: () => void requeue(id) })
    if (!isHostMember(id)) items.push({ key: 'kick', label: 'Xóa khỏi phòng', danger: true, onClick: () => kick(id) })
    return items
  }
  const stageTeam = (side: Side) => ({
    name: sideName(side),
    players: live ? roster.filter(p => p.team === side).map(p => {
      const pick = live.assignments?.find(a => a.member_id === p.member_id)
      return { name: p.display_name, hero: pick?.hero, lane: pick?.lane, detail: [laneLabel(pick?.lane), pick?.hero].filter(Boolean).join(' · ') }
    }) : s.currentPlayers.filter(p => p.team === side).map(p => ({ name: nameOf(p.member_id) })),
  })

  const airing = host && BROADCAST_V2_ENABLED
  // OBS reads the saved lineup, not picks that are still on their way to the server.
  const mockSource = airing && roomModesIsDemo ? buildRoomBroadcastSource({ state: s, gameNo, isBo, bo, stage, preparing, midway, queueIds, prepTeams, roster,
    assigns: live?.assignments ?? [], live, lastPlayed, teamLabel: side => stageTeam(side).name, authorized: host }) : undefined

  const page = <>
    <div className="room-desk min-w-0 pb-6" data-stage={stage}>
    <PageHeader art="room" title={s.room.room_name} description={summary} />
    <StepBar active={stepActive} />
    {stage!=='gather' && <RoomStage title={s.room.room_name} phase={phaseLabel} live={!!live}
      seriesLabel={isBo ? `${formatLabel(bo)} · Ván ${gameNo}` : undefined}
      score={preparing && !midway ? undefined : series && (isBo||live||stage==='result') ? series.blue_wins + ' – ' + series.red_wins : undefined}
      blue={stageTeam('a')} red={stageTeam('b')} />}
    <section aria-label="Bảng điều khiển phòng" className="grid min-w-0 gap-3 rounded-card border border-line-strong bg-surface-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-4">
      <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex min-w-0 items-center gap-2"><span aria-hidden className={cn('size-2 shrink-0 rounded-full', open ? connection === 'connected' && online ? 'bg-success' : 'bg-warning' : 'bg-fg-subtle')} />
          <span className="min-w-0 text-sm font-semibold">{phaseLabel}</span>
          <Badge tone={open ? 'success' : 'danger'}>{open ? 'Đang mở' : 'Đã đóng'}</Badge></div>
        {stage !== 'gather' && <span className="text-xs text-fg-muted">{s.currentPlayers.length}/10 đội hình · {queueIds.length} chờ</span>}
        {(stage==='gather' && isBo && series) && <SeriesPill blue={preparing&&!midway?0:series.blue_wins} red={preparing&&!midway?0:series.red_wins} label={`${formatLabel(bo)} · Ván ${gameNo}`} />}
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end"><span className="text-xs font-semibold text-fg-muted">{connection === 'connected' && online ? 'Đã kết nối' : !online ? 'Mất kết nối' : 'Đang kết nối'} · {vis}</span>
        {open && <Button variant="outline" size="sm" onClick={() => void copy(inviteUrl, 'Đã sao chép link mời.')}>Mời người chơi</Button>}</div>
    </section>
    {!online && <p role="status" className="text-sm text-warning">Mất kết nối. Thao tác tạm khóa; kết nối lại sẽ tải trạng thái mới.</p>}
    {online && connection !== 'connected' && <p role="status" className="text-sm text-warning">Đang kết nối lại cập nhật phòng. Thao tác tạm khóa.</p>}
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">
      <span className="min-w-0">{error}</span><Button variant="ghost" size="sm" onClick={() => { setError(''); void refresh() }}>Tải lại trạng thái</Button></div>}
    {youCard}
    {host && (
      BROADCAST_V2_ENABLED ? (
        <Suspense fallback={null}>
          <ControlPanelV2 key={roomId} onEditLineup={live ? focusPicker : undefined} />
        </Suspense>
      ) : (
        <Studio key={roomId} input={{room:roomId,title:s.room.room_name,game:gameNo,bo:bo??1,
          blue:preparing&&!midway?0:series?.blue_wins??0,red:preparing&&!midway?0:series?.red_wins??0,
          playing:!!live,winner:stage==='result'?lastPlayed?.winner:null,a:stageTeam('a'),b:stageTeam('b')}}/>
      )
    )}
    <div className={cn('grid min-w-0 items-start gap-4', stage === 'split' || stage === 'ingame' || stage === 'result' ? 'grid-cols-1' : 'lg:grid-cols-[minmax(0,1fr)_360px]')}>
      <div className="grid min-w-0 gap-4">{main}{actionBar}</div>
      <aside aria-label="Thông tin phòng và hàng chờ" className="grid min-w-0 gap-4">
        {queue}
        <details><summary>Thiết lập và lịch sử phòng</summary>{info}</details>
      </aside>
    </div>

    <Modal open={sheet?.kind === 'level'} onClose={closeSheet} title={sheetId ? nameOf(sheetId) : ''} placement="sheet" className="md:max-w-lg">
      {sheet?.kind === 'level' && tool !== 'random' && <div className="grid gap-3">
        <p className="text-xs text-fg-muted">{missing.length ? `Còn ${missing.length} người chưa chọn ${levelWord}` : `Đã đủ ${levelWord}`}</p>
        <LevelSheet key={sheetId} mode={tool} value={lv[sheetId]} onPick={v => { setLevel(sheetId, v); const n = nextMissing(sheetId); setSheet(n ? { kind: 'level', id: n } : null) }} />
      </div>}
    </Modal>
    <Modal open={sheet?.kind === 'player'} onClose={closeSheet} title={sheetId ? nameOf(sheetId) : ''} placement="sheet">
      {sheet?.kind === 'player' && <div className="grid gap-3">
        <Badge className="w-fit">{queueIds.includes(sheetId) ? 'Hàng chờ' : stage === 'split' ? sideName(prepTeams.find(p => p.member_id === sheetId)?.team) : 'Ván này'}</Badge>
        <ChoiceList items={playerItems(sheetId)} />
      </div>}
    </Modal>
    <Modal open={sheet?.kind === 'add'} onClose={closeSheet} title={sheet?.kind === 'add' ? `Bổ sung vị trí ${sheet.slot}` : ''} placement="sheet">
      {sheet?.kind === 'add' && <div className="grid gap-4">
        <section className="grid gap-2"><h3 className="text-sm font-semibold">Chọn từ hàng chờ</h3>
          {queueIds.length ? <ul className="grid max-h-56 gap-2 overflow-y-auto">{queueIds.map(id => <li key={id}><button type="button" disabled={disabled} onClick={() => fillSlot(sheet.slot, id)} className="flex min-h-12 w-full items-center gap-3 rounded-btn border border-line-strong bg-surface-2 px-3 text-left text-sm hover:border-gold"><Avatar alt="" name={nameOf(id)} size={28} /><span className="min-w-0 flex-1 truncate font-semibold">{nameOf(id)}</span><span className="text-xs text-fg-muted">Thêm vào</span></button></li>)}</ul>
            : <p className="rounded-btn border border-dashed border-line-strong p-3 text-sm text-fg-muted">Hàng chờ hiện chưa có người chơi.</p>}
        </section>
        <form className="grid gap-2 border-t border-line pt-4" onSubmit={event => { event.preventDefault(); const name = slotPlayerName.trim(); if (name && sheet?.kind === 'add') { void addToSlot(sheet.slot, name).then(() => setSlotPlayerName('')); setSlotPlayerName('') } }}>
          <label className="grid gap-1 text-sm font-semibold">Thêm người chơi
            <input name="slot-player-name" autoComplete="off" maxLength={40} placeholder="Nhập tên người chơi" value={slotPlayerName} onChange={event => setSlotPlayerName(event.target.value)} className="h-11 rounded-btn border border-line-strong bg-surface-2 px-3 text-base font-normal" />
          </label>
          <Button type="submit" variant="outline" disabled={disabled || !slotPlayerName.trim()}>Thêm và xếp vào vị trí</Button>
        </form>
      </div>}
    </Modal>
    <Modal open={sheet?.kind === 'start'} onClose={closeSheet} title={`Bắt đầu ván ${gameNo}?`} placement="sheet">
      <div className="grid gap-4">
        <p className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning">Đội hình hai bên sẽ khóa sau khi bắt đầu và không thể đổi người.</p>
        <div className="grid grid-cols-2 gap-3 text-sm">{(['a', 'b'] as const).map(side => <div key={side} className="grid min-w-0 gap-1">
          <strong className={side === 'a' ? 'text-team-blue-fg' : 'text-team-red-fg'}>{sideName(side)} (5)</strong>
          {teamOf(side).map((id, i) => <span key={id} className="truncate">{i + 1}. {nameOf(id)}</span>)}</div>)}</div>
        {sheet?.kind==='start'&&sheet.version!==s.version&&<p role="alert">Phòng vừa thay đổi. Quay lại kiểm tra đội hình.</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={closeSheet}>Quay lại</Button><Button disabled={disabled||sheet?.kind!=='start'||sheet.version!==s.version} onClick={() => void startGame()}>Bắt đầu trận</Button></div>
      </div>
    </Modal>
    <Modal open={sheet?.kind === 'result'} onClose={closeResult} title={`Nhập kết quả ván ${gameNo}`} placement="sheet">
      {sheet?.kind==='result'&&sheet.version!==s.version&&<p role="alert">Phòng vừa thay đổi. Đóng hộp thoại và kiểm tra lại kết quả đã lưu.</p>}
      {sheet?.kind === 'result' && live && <ResultForm gameNo={gameNo} busy={disabled||sheet.version!==s.version} missing={missingDeclarations(assigns)} unsaved={autosave.saveState === 'error'}
        error={sheet.error} onCancel={closeResult} onResume={() => { markHostAction(); focusPicker() }} onSubmit={submitResult} />}
    </Modal>
    <Modal open={sheet?.kind === 'next'} onClose={closeSheet} title={sheet?.kind === 'next' && sheet.change ? 'Đổi thể thức' : 'Chơi tiếp'} placement="sheet" className="md:max-w-xl">
      {sheet?.kind === 'next' && <NextForm state={s} initial={bo} busy={disabled} onCancel={closeSheet} onSubmit={(nextBo, keep) => void playOn(nextBo, keep)} />}
    </Modal>
    <Modal open={sheet?.kind === 'confirm'} onClose={closeSheet} title={sheet?.kind === 'confirm' ? sheet.title : ''}>
      {sheet?.kind === 'confirm' && <div className="grid gap-4"><p className="text-sm text-fg-muted">{sheet.text}</p>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={closeSheet}>Hủy</Button>
          <Button variant="outline" className={cn(sheet.danger && 'border-danger/50 text-danger hover:bg-danger-bg')} disabled={disabled} onClick={() => { if ('run' in sheet) { closeSheet(); sheet.run() } else void perform(sheet.work, sheet.done) }}>{sheet.label}</Button></div></div>}
    </Modal>
    <Modal open={sheet?.kind === 'leave'} onClose={closeSheet} title="Rời khỏi phòng?">
      <div className="grid gap-4"><p className="text-sm text-fg-muted">Bạn sẽ rời danh sách thi đấu và hàng chờ. Lịch sử các ván đã đấu được giữ nguyên.</p>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={closeSheet}>Ở lại</Button>
          <Button variant="outline" className="border-danger/50 text-danger hover:bg-danger-bg" disabled={disabled} onClick={() => void participate('leave')}>Rời phòng</Button></div></div>
    </Modal>
    <Modal open={sheet?.kind === 'history' || Boolean(detailId)} onClose={closeHistory} title={`Lịch sử ván (${history.length})`} placement="sheet" className="md:max-w-lg">
      {detailId ? detail ? <div className="grid gap-3">
        <p className="text-sm font-semibold">Ván {detail.game.game_no} · {detail.game.winner ? `${sideName(detail.game.winner)} thắng` : 'Chưa xác nhận'}{detail.game.match_id ? ` · Mã ${detail.game.match_id}` : ''}</p>
        <ul className="grid gap-1 text-sm">{detail.roster.players.map(p => { const a = detail.game.assignments.find(x => x.member_id === p.member_id)
          return <li key={p.member_id} className="break-words">{p.display_name} · {sideName(p.team)} · {[laneLabel(a?.lane), a?.hero].filter(Boolean).join(' · ') || 'Chưa xếp'}</li> })}</ul>
        <p className="text-xs text-fg-muted">Kết quả do chủ phòng nhập, chưa xác minh từ game.</p>
        <div><Button variant="ghost" onClick={() => { setSheet({ kind: 'history' }); setParams({}) }}>Quay lại danh sách</Button></div>
      </div> : <p role="status" className="text-sm">Đang tải chi tiết…</p>
        : history.length ? <ul className="grid gap-2">{history.map(g => <li key={g.id}><button type="button" onClick={() => setParams({ game: g.id })}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-btn border border-line bg-surface-2 px-3 text-left text-sm hover:bg-surface-3">
          <span className="min-w-0 break-words">Loạt {g.round_no} · Ván {g.game_no}{g.match_id ? ` · ${g.match_id}` : ''}</span>
          <span className={cn('shrink-0 text-xs font-semibold', g.winner === 'a' ? 'text-team-blue-fg' : 'text-team-red-fg')}>{g.winner ? `${sideName(g.winner)} thắng` : 'Đang đấu'}</span></button></li>)}</ul>
          : <p className="text-sm text-fg-muted">Chưa có ván nào.</p>}
    </Modal>
    </div>
  </>
  return airing ? <Suspense fallback={<p role="status" className="mt-6">Đang tải phòng…</p>}><BroadcastProviderV2 key={roomId} target={broadcastTarget} mockSource={mockSource} refreshKey={String(s.version)} hostActionRef={hostActionRef} step={roomStepOf(s, sheet?.kind === 'result')}>{page}</BroadcastProviderV2></Suspense> : page
}
