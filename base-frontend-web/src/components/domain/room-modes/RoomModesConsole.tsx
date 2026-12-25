import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeftRight, Eye, EyeOff, Settings } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { currentUser } from '../../../api'
import { communityPersona } from '../../../api/community'
import { useAuth, useToast } from '../../../context/AppContext'
import { commandRoomV2, detailGameV2, heroesRoomV2, historyRoomV2, lobbyCodeRoomV2, participateRoomV2, readRoomV2, roomModesIsDemo, subscribeRoomV2 } from '../../../api/roomModes'
import type { RoomV2Action, RoomV2Actor, RoomV2Detail, RoomV2History, RoomV2LobbyCode, RoomV2State } from '../../../api/roomModesTypes'
import type { GameAssignment, Side } from '../../../api/supabase/series'
import { Presentation } from '../../../presentation/Presentation'
import { Advanced } from '../../../presentation/Advanced'
import { useStreamer } from '../../../presentation/Privacy'
import { roomFeed } from '../../../presentation/model'
import { RoomResultBoard } from './RoomResultBoard'
import { useRoomReveal } from './useRoomReveal'
import './roomV4.css'
import { Bench } from './Bench'
import { RoomStage } from '../RoomStage'
import { loginHref } from '../../layout/nav'
import { Button, ButtonLink } from '../../ui/Button'
import { officialScore } from '../../../platform/forfeit'
import { Forfeit } from '../Forfeit'
import { Modal } from '../../ui/Modal'
import { Avatar, Badge } from '../../ui/primitives'
import { cn } from '../../../lib/cn'
import { buildLineup, fillTeams, formatLabel, formatOf, LANES, laneLabel, levelScore, levelText, missingDeclarations, missingLevels, openGameHref, previousLanesOf, roomStepOf, seriesGameNumber, splitRoster, SPLIT_TOOLS, stageOf, usedAssignments, type Format, type SplitTool } from './roomFlow'
import { BalanceStrip, card, ChoiceList, FormatPicker, LevelControl, LevelSheet, PlayerActions, RosterBoard, StepBar, stickyBar, StylePicker, TeamColumn, type Row } from './RoomFlowParts'

type Send = (action: RoomV2Action) => Promise<RoomV2State>
type Work = (send: Send, current: RoomV2State) => Promise<unknown>
type RoomSettings = Pick<RoomV2State['room'], 'play_style' | 'visibility'> & { bo: Format }
type Sheet =
  | { kind: 'settings'; initial: RoomSettings; draft: RoomSettings }
  | { kind: 'level' | 'player'; id: string }
  | { kind: 'add'; slot: number }
  | { kind: 'history' | 'leave' }
  | { kind: 'start'; version:number }
  | { kind: 'result'; version:number; error?: string }
  | { kind: 'next' }
  | { kind: 'confirm'; title: string; text: string; label: string; work: Work; done?: string; danger?: boolean }
  | { kind: 'confirm'; title: string; text: string; label: string; run: () => void; danger?: boolean }

import { turnPreview } from './roomFlow'
import { stateAfterGame } from './historyResult'
import { ShareImageButton } from './ShareImageButton'
import { BatchAdd } from './BatchAdd'
import { Studio } from '../../../broadcast/Broadcast'
import { BROADCAST_V2_ENABLED } from '../../../broadcast/v2/flags'
import { buildRoomBroadcastSource } from '../../../broadcast/v2/control/sourceAdapters'
import type { BroadcastControlProviderProps } from '../../../broadcast/v2/control/BroadcastControl'
import {
  availableHeroesForSide,
  computeGlobalBan,
  drawUniqueHeroes,
  readGlobalBanSetting,
  requiresUniqueHeroes,
  writeGlobalBanSetting,
  type GlobalBanGameInput,
  type QuickPickPlayer,
} from '../quick-pick'
import { DraftDesk } from '../../../live-draft/DraftDesk'
import { useLiveDraft } from '../../../live-draft/useLiveDraft'
import { useAccountAvatars } from '../../../api/avatars'
import { defaultAvatar, roomAvatars } from '../../../brand/defaults'
import { lineupKey, useLineupAutosave, type LineupSaveResult } from '../quick-pick/useLineupAutosave'

const LineupAirButton = lazy(() => import('../../../broadcast/v2/control/LineupAirButton').then(m=>({default:m.LineupAirButton})))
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

const STEP_ACTIONS = new Set<RoomV2Action['kind']>(['start', 'confirm', 'prepare', 'rotate', 'nextSeries', 'fifo', 'format', 'cancel', 'abort', 'forfeit', 'close'])
const NO_ROWS: GameAssignment[] = []

function ResultForm({ streamer, gameNo, missing, unsaved, busy, error, onSubmit, onResume, onCancel }: { streamer: boolean; gameNo: number; missing: number; unsaved: boolean; busy: boolean; error?: string; onSubmit: (winner: Side, matchId: string, discard: boolean) => void; onResume: () => void; onCancel: () => void }) {
  const [winner, setWinner] = useState<Side | null>(null), [ok, setOk] = useState(false)
  const discard = missing > 0 || unsaved
  const hint = !winner ? 'Chọn bên thắng để tiếp tục.' : !ok ? 'Đánh dấu xác nhận để khóa kết quả ván này.'
    : discard ? 'Bỏ khai báo thì ván này không có tướng và đường trong lịch sử.' : 'Kết quả và đội hình ván này sẽ được lưu vào lịch sử.'
  return <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (winner && ok && !busy) onSubmit(winner, String(new FormData(e.currentTarget).get('match') ?? ''), discard) }}>
    {error && <p role="alert" className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
    {discard && <p className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm font-semibold text-warning">{missing > 0 ? `Còn ${missing} người chưa khai` : 'Khai báo chưa lưu được'}</p>}
    <div className="grid gap-2"><span className="text-sm font-semibold">Bên thắng</span>
      <div role="radiogroup" aria-label="Chọn bên thắng" className="grid grid-cols-2 gap-2">
        {(['a', 'b'] as const).map(side => <button key={side} type="button" role="radio" aria-checked={winner === side} onClick={() => setWinner(side)}
          className={cn('min-h-12 rounded-btn border text-sm font-semibold', winner === side ? (side === 'a' ? 'border-team-blue bg-team-blue-bg text-team-blue-fg' : 'border-team-red bg-team-red-bg text-team-red-fg') : 'border-line-strong bg-surface-2 hover:bg-surface-3')}>{sideName(side)} thắng</button>)}
      </div>
    </div>
    <label className="grid gap-1 text-sm"><span className="flex items-center gap-2 font-semibold">Mã trận <Badge>Không bắt buộc</Badge></span>
      <input className="h-11 w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 px-3 text-base" type={streamer?'password':'text'} maxLength={128} autoComplete="off" placeholder="VD: 7731 0458 2210" name="match" />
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
  const [streamer, streamerToggle] = useStreamer()
  const [guestName, setGuestName] = useState(''), [codeDraft, setCodeDraft] = useState(''), [codeEditing, setCodeEditing] = useState(false), [showLobbyCode, setShowLobbyCode] = useState(false)
  const [slotPlayerName, setSlotPlayerName] = useState('')
  const [draggedPlayer, setDraggedPlayer] = useState<string | null>(null), [dropTarget, setDropTarget] = useState<string | null>(null)
  const [openingResult, setOpeningResult] = useState(false), [sheet, setSheet] = useState<Sheet | null>(null)
  const [levels, setLevels] = useState(() => readLevels(roomId))
  const [globalBanEnabled, setGlobalBanEnabled] = useState(() => readGlobalBanSetting(roomId))
  const [randomError, setRandomError] = useState('')
  const [params, setParams] = useSearchParams(), detailId = params.get('game')

  const reveal = useRoomReveal(state, online && connection === 'connected')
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
  /** Các ván đã có trong lịch sử đang hiện; lưu tướng, đường hay sửa hàng chờ không làm lịch sử đổi. */
  const historyOf = useRef('')
  const refresh = useCallback(async (quiet = false) => {
    const seq=++request.current
    if(!quiet)setRefreshing(true)
    try {
      const [s,first]=await Promise.all([readRoomV2(roomId),historyOf.current ? undefined : historyRoomV2(roomId)])
      const games=JSON.stringify([roomId,s.games.map(g=>[g.id,g.ended_at,g.cancelled_at,g.winner,g.match_id])])
      const h=first ?? (games===historyOf.current ? undefined : await historyRoomV2(roomId))
      if(seq===request.current){
        accept(s)
        if(h){setHistory(h);historyOf.current=games}
      }
    } catch (e) {
      if(seq===request.current){
        // Dropping the room would also drop picks the host has not saved yet.
        const reason = e instanceof Error ? e.message : ''
        const disconnected = !navigator.onLine || /failed to fetch|networkerror|load failed/i.test(reason)
        if ((!disconnected && !declaringRef.current) || /forbidden|unauthori|permission|không có quyền|không tìm thấy phòng|access denied/i.test(reason)){stateRef.current=null;setState(null)}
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
  useEffect(() => {
    try { localStorage.setItem(levelsKey(roomId), JSON.stringify(levels)) } catch { /* blocked storage */ }
  }, [levels, roomId])
  // Levels saved with a lineup on the server seed the local picker (another device, reload).
  useEffect(() => {
    if (!state || state.room.allocation_mode === 'random') return
    const mode = state.room.allocation_mode
    const known = [...state.currentPlayers, ...state.gamePlayers].filter(p => p.skill_mode === mode && p.skill_value)
    setLevels(l => { const add = known.filter(p => !l[mode][p.member_id]); return add.length ? { ...l, [mode]: { ...l[mode], ...Object.fromEntries(add.map(p => [p.member_id, p.skill_value!])) } } : l })
  }, [state])
  const liveGameId = state?.room.phase_v2 === 'IN_GAME' ? state.games.at(-1)?.id ?? '' : '', version = state?.version ?? 0
  useEffect(() => { setGlobalBanEnabled(readGlobalBanSetting(roomId)) }, [roomId])
  useEffect(() => { setRandomError('') }, [liveGameId, globalBanEnabled])
  const toggleGlobalBan = useCallback((next: boolean) => {
    setGlobalBanEnabled(next)
    writeGlobalBanSetting(roomId, next)
  }, [roomId])
  useEffect(() => { setLobby(null); setCodeEditing(false); setCodeDraft(''); setShowLobbyCode(false) }, [liveGameId, streamer])
  // An event room already has the event's format; the host only confirms it and picks the style.
  useEffect(() => {
    let active = true
    if (!streamer && liveGameId) void lobbyCodeRoomV2(actor, liveGameId).then(v => { if (active) setLobby(v) }, () => undefined)
    return () => { active = false }
  }, [actor, liveGameId, version, streamer])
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
  const accountAvatar = useAccountAvatars(state?.members.map(m => m.user_id) ?? [])
  const accountOf = useCallback((id: string) => state?.members.find(m => m.id === id)?.user_id, [state?.members])
  const pickPlayers = useMemo<QuickPickPlayer[]>(() => (state?.gamePlayers ?? []).filter(p => p.game_id === liveGameId)
    .map(p => ({ id: p.member_id, name: p.display_name, side: p.team, slot: p.slot,
      avatar: accountOf(p.member_id) === actor.id ? user?.avatarUrl ?? undefined : accountAvatar(accountOf(p.member_id)) })),
    [state?.gamePlayers, liveGameId, actor.id, user?.avatarUrl, accountOf, accountAvatar])
  const autosave = useLineupAutosave({ gameId: liveGameId, serverRows: liveGame?.assignments ?? NO_ROWS, players: pickPlayers, save: saveLineupRows })
  const lastLanes = useMemo(() => state && liveGameId ? previousLanesOf(state, liveGameId) : undefined, [state, liveGameId])
  const globalBan = useMemo(() => {
    if (!state || !liveGame) return null
    const bestOf = state.room.room_mode === 'COMPETITIVE' ? (state.series?.best_of ?? state.room.best_of) : null
    const bySeriesCount = new Map<string, number>()
    const earlierGames: GlobalBanGameInput[] = [...state.games]
      .sort((a, b) => a.game_no - b.game_no)
      .map(g => {
        const cancelled = Boolean(g.cancelled_at)
        const ordinal = cancelled ? g.game_no : (bySeriesCount.get(g.series_id) ?? 0) + 1
        if (!cancelled) bySeriesCount.set(g.series_id, ordinal)
        return {
          id: g.id,
          seriesId: g.series_id,
          gameNo: ordinal,
          cancelled,
          assignments: g.assignments ?? [],
          roster: state.gamePlayers
            .filter(p => p.game_id === g.id)
            .map(p => ({ member_id: p.member_id, side: p.team })),
        }
      })
    return computeGlobalBan({
      bestOf,
      seriesId: liveGame.series_id,
      currentGameNo: seriesGameNumber(state),
      currentGameId: liveGame.id,
      earlierGames,
    })
  }, [state, liveGame])
  const broadcastTarget = useMemo(() => ({ roomId }), [roomId])
  const pickerRef = useRef<HTMLDivElement>(null)
  const [pickerFocus, setPickerFocus] = useState(0)
  // Gắn với mã ván: dấu chốt của ván trước không được lọt sang ván mới.
  const [lockedGame, setLockedGame] = useState('')
  const lineupLocked = Boolean(liveGameId) && lockedGame === liveGameId
  const setLineupLocked = useCallback((locked: boolean) => setLockedGame(locked ? liveGameId : ''), [liveGameId])
  // Event rooms (Community) are run by the event host, who may be a plain member.
  const host = Boolean(state) && (canOrganize || Boolean(state?.room.community_event_id) && loggedIn) && actor.id === state?.room.host_user_id
  const draftSession = useLiveDraft({ roomId, gameId: liveGameId ?? null, players: pickPlayers, rows: autosave.value, onRows: autosave.onChange,
    globalBan, globalBanEnabled, previousLanes: lastLanes, enabled: host && state?.room.status === 'open' })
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
    try { await navigator.clipboard.writeText(text); notify(done) } catch { notify('Không sao chép được.') }
  }

  useEffect(() => { declaringRef.current = host && Boolean(liveGameId) }, [host, liveGameId])

  if (!state) return <div className="mt-6 space-y-3" role={error ? 'alert' : 'status'}><p>{error || 'Đang tải phòng…'}</p>{error && <Button variant="outline" onClick={() => void refresh()}>Thử lại</Button>}</div>

  const s = state, tool: SplitTool = s.room.allocation_mode, lv = tool === 'random' ? {} : levels[tool]
  const open = s.room.status === 'open', stage = stageOf(s)
  const bo = formatOf(s.room), isBo = s.room.room_mode === 'COMPETITIVE', series = s.series, seriesRunning = Boolean(series && !series.complete)
  const score = officialScore(series)
  const boRunning = isBo && seriesRunning
  const canEditSetup = host && open && ['OPEN', 'PREPARING'].includes(s.room.phase_v2) && !seriesRunning
  const canChangeFormat = canEditSetup || (!seriesRunning && ['MATCH_COMPLETE', 'SERIES_COMPLETE'].includes(s.room.phase_v2))
  const disabled = busy || !online || refreshing || connection !== 'connected'
  const nameOf = (id: string) => s.members.find(m => m.id === id)?.display_name ?? 'Người chơi'
  const defaultAvatars = roomAvatars(s.members)
  const avatarOf = (id: string) => (accountOf(id) === actor.id && user?.avatarUrl)
    || accountAvatar(accountOf(id)) || (defaultAvatars.get(id) ?? defaultAvatar(id))
  const me = s.members.find(m => m.user_id === actor.id && m.status === 'active')
  const waiting = waitingIds(s)
  const gatherIds = s.room.phase_v2 === 'OPEN' ? waiting.slice(0, 10) : s.currentPlayers.map(p => p.member_id)
  const queueIds = s.room.phase_v2 === 'OPEN' ? waiting.slice(10) : waiting
  const prepTeams = fillTeams([...s.currentPlayers].sort((a,b) => a.slot - b.slot)), teamOf = (side: Side) => prepTeams.filter(p => p.team === side).map(p => p.member_id)
  const game = s.games.at(-1), live = stage === 'ingame' ? game : undefined
  const lastPlayed = [...s.games].reverse().find(g => g.ended_at && !g.cancelled_at && (!series || g.series_id === series.id))
  const resultWinner = series?.forfeit_loser ? (series.forfeit_loser === 'a' ? 'b' : 'a') : lastPlayed?.winner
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
    reveal.requested.current = 'again'
    try { await saveLineup(send, st, splitRoster(ids, tool, lv)) }
    catch (error) { reveal.requested.current = null; throw error }
  }
  const splitNow = () => perform(async (send, st) => {
    splitRoster(gatherIds, tool, lv) // Validates the ten players before any command.
    if (st.room.phase_v2 !== 'PREPARING') st = await send({ kind: 'prepare' })
    reveal.requested.current = stage === 'split' ? 'again' : 'split'
    try { await saveLineup(send, st, splitRoster(st.currentPlayers.map(p => p.member_id), st.room.allocation_mode, lv)) }
    catch (error) { reveal.requested.current = null; throw error }
  }, 'Đã chia đội.')
  const startGame = () => perform(async (send, st) => {
    st = await saveLineup(send, st, Object.fromEntries(fillTeams(st.currentPlayers).map(p => [p.member_id, p.team])))
    await send({ kind: 'start', preparationId: st.preparation!.id })
  }, `Ván ${gameNo} đã bắt đầu.`).then(started => { if (started) focusPicker() })
  const kick = (id: string) => setSheet({ kind: 'confirm', title: `Xóa ${nameOf(id)} khỏi phòng?`, label: 'Xóa khỏi phòng',
    text: 'Người chơi bị xóa sẽ không vào lại được bằng link mời. Nếu đã xếp đội, vị trí sẽ để trống.',
    done: `Đã xóa ${nameOf(id)} khỏi phòng.`,
    work: send => send({ kind: 'kick', memberId: id }) })
  const swap = (first: string, second: string) => {
    reveal.captureSwap(first, second)
    return perform(send => send({ kind: 'swap', preparationId: s.preparation!.id, first, second }),
      `Đã đổi chỗ ${nameOf(first)} và ${nameOf(second)}.`).then(saved => { if (!saved) reveal.clearSwap() })
  }
  // Tỉ số gắn với từng đội, nên có ván đã tính điểm trong loạt thì không đảo người nữa.
  const canSwapSides = host && open && stage === 'split' && !(midway && score.a + score.b > 0)
  const swapSides = () => perform((send, st) => saveLineup(send, st,
    Object.fromEntries(fillTeams(st.currentPlayers).map(p => [p.member_id, p.team === 'a' ? 'b' : 'a']))), 'Đã đổi bên hai đội.')
  const requeue = (id: string) => perform(send => send({ kind: 'requeue', memberId: id }), `Đã chuyển ${nameOf(id)} xuống hàng chờ.`)
  const kickWithoutFill = (id: string) => setSheet({ kind: 'confirm', title: `Xóa ${nameOf(id)} khỏi phòng?`, label: 'Kick', danger: true,
    text: 'Người chơi sẽ bị xóa khỏi phòng và vị trí hiện tại sẽ để trống.', work: send => send({ kind: 'kick', memberId: id }), done: `Đã xóa ${nameOf(id)} khỏi phòng.` })
  const swapDragged = (target: string) => {
    if (!host || disabled || stage !== 'split' || !draggedPlayer || draggedPlayer === target || !s.preparation) return
    setDraggedPlayer(null); setDropTarget(null)
    if (queueIds.includes(draggedPlayer)) {
      if (!queueIds.includes(target)) void swap(target, draggedPlayer)
    } else void swap(draggedPlayer, target)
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
  const declare = (rows: GameAssignment[]) => { setRandomError(''); autosave.onChange(rows); return autosave.flush() }
  const uniqueHeroes = requiresUniqueHeroes(s.room.play_style)
  const randomPools = () => {
    const pools = {
      a: availableHeroesForSide(heroes, 'a', globalBan, globalBanEnabled),
      b: availableHeroesForSide(heroes, 'b', globalBan, globalBanEnabled),
    }
    const needA = roster.filter(p => p.team === 'a').length
    const needB = roster.filter(p => p.team === 'b').length
    const shortA = pools.a.length < needA
    const shortB = pools.b.length < needB
    if (shortA || shortB) {
      return {
        pools: null,
        error: shortA && shortB
          ? 'Không đủ tướng chưa dùng cho hai đội để chọn ngẫu nhiên.'
          : shortA
            ? `Không đủ tướng chưa dùng cho ${sideName('a')} để chọn ngẫu nhiên (còn ${pools.a.length}/${needA}).`
            : `Không đủ tướng chưa dùng cho ${sideName('b')} để chọn ngẫu nhiên (còn ${pools.b.length}/${needB}).`,
      }
    }
    const drawn = uniqueHeroes
      ? drawUniqueHeroes(pools, { a: needA, b: needB }, shuffle)
      : { a: shuffle(pools.a), b: shuffle(pools.b) }
    return drawn
      ? { pools: drawn, error: '' }
      : { pools: null, error: 'Không đủ tướng để hai đội chọn ngẫu nhiên mà không trùng nhau.' }
  }
  const randomHeroes = () => {
    const { pools, error: poolError } = randomPools()
    if (!pools) { setRandomError(poolError); return }
    void declare((['a', 'b'] as const).flatMap(team => {
      const ids = shuffle(roster.filter(p => p.team === team).map(p => p.member_id)), pool = pools[team]
      return ids.map((id, i) => ({ member_id: id, lane: LANES[i]?.[0] ?? null, hero: pool[i] ?? null }))
    }))
  }
  const askRandomHeroes = () => {
    const { pools, error: poolError } = randomPools()
    if (!pools) { setRandomError(poolError); return }
    setRandomError('')
    if (declared) setSheet({ kind: 'confirm', title: 'Thay khai báo hiện tại?', label: 'Chọn ngẫu nhiên',
      text: 'Tướng và đường của cả 10 người sẽ được chọn lại ngẫu nhiên.', run: randomHeroes })
    else randomHeroes()
  }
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
  const settings = sheet?.kind === 'settings' ? sheet : null
  const editSetup = () => {
    const initial = { bo, play_style: s.room.play_style, visibility: s.room.visibility }
    setSheet({ kind: 'settings', initial, draft: initial })
  }
  const updateSettings = (patch: Partial<RoomSettings>) => {
    if (settings) setSheet({ ...settings, draft: { ...settings.draft, ...patch } })
  }
  const confirmSetup = () => {
    if (!settings || !host || !open) return
    const { initial, draft } = settings
    void perform(async (send, st) => {
      if (formatOf(st.room) !== initial.bo || st.room.play_style !== initial.play_style || st.room.visibility !== initial.visibility)
        throw Error('Cấu hình vừa thay đổi. Mở lại để kiểm tra trước khi lưu.')
      if (draft.bo !== initial.bo) {
        if (canChangeFormat) {
          st = await send({ kind: 'format', roomMode: draft.bo === null ? 'NORMAL' : 'COMPETITIVE', bestOf: draft.bo })
        } else if (boRunning && draft.bo && draft.bo !== 1 && draft.bo > (bo ?? 0)) {
          st = await send({ kind: 'upgrade', bestOf: draft.bo })
        } else throw Error('Không thể đổi thể thức trong ván này.')
      }
      if (draft.play_style !== initial.play_style) {
        if (!canEditSetup) throw Error('Chỉ đổi mức độ khi chuẩn bị trận.')
        await send({ kind: 'configure', playStyle: draft.play_style, splitTool: st.room.allocation_mode })
      }
      if (draft.visibility !== initial.visibility) await send({ kind: 'visibility', visibility: draft.visibility })
    }, 'Đã lưu cấu hình.')
  }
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
  const summary = `${formatLabel(bo)} · ${styleName(s.room.play_style)}`
  const stepActive = stage === 'closed' ? null : stage === 'gather' || stage === 'split' ? 0 : stage === 'ingame' ? 1 : 2
  const phaseLabel = stage === 'gather' ? 'Đang lập đội hình' : stage === 'split' ? 'Sẵn sàng thi đấu' : stage === 'ingame' ? 'Đang trong trận' : stage === 'result' ? 'Chờ trận tiếp theo' : 'Phòng đã đóng'
  const levelWord = tool === 'tier' ? 'Tier' : 'rank'
  const preparing = stage === 'gather' || stage === 'split'
  const isHostMember = (id: string) => s.members.find(m => m.id === id)?.user_id === s.room.host_user_id
  const rowFor = (id: string, extra: Partial<Row> = {}): Row => ({
    id, name: nameOf(id), tags: tags(id), avatar: avatarOf(id), me: !host && me?.id === id,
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
      {stage === 'split' ? <Button variant="outline" size="sm" disabled={!reveal.motion && (disabled || missing.length > 0 || gatherIds.length !== 10)}
        onClick={reveal.motion ? reveal.skip : () => void splitNow()}>{reveal.motion ? 'Bỏ qua' : 'Chia lại'}</Button>
        : null}
    </div>
    <div role="radiogroup" aria-label="Cách chia đội" className="grid grid-cols-3 gap-2">
      {SPLIT_TOOLS.map(t => <button key={t.key} type="button" role="radio" aria-checked={tool === t.key} disabled={disabled}
        onClick={() => { if (tool !== t.key) void perform(send => send({ kind: 'configure', playStyle: s.room.play_style, splitTool: t.key }), `Cách chia đội: ${t.label}.`) }}
        className={cn('grid min-w-0 gap-1 rounded-card border p-4 text-left transition-colors focus-visible:outline-offset-2', tool === t.key ? 'border-gold bg-gold-tint shadow-card' : 'border-line-strong bg-surface hover:border-gold/40 hover:bg-surface-3')}>
        <span className="flex items-center justify-between gap-2"><strong className={cn('text-sm', tool === t.key && 'text-gold')}>{t.label}</strong>{tool === t.key && <Badge tone="gold-outline">Đang chọn</Badge>}</span><span className="text-xs text-fg-muted">{t.desc}</span>
      </button>)}
    </div>
  </section> : host && midway ? <p className="text-sm text-fg-muted">Đang trong loạt {formatLabel(bo)}. Giữ nguyên hai đội, chọn tên để đổi chỗ nếu cần.{score.a + score.b > 0 && ' Đội đi trước chọn ở bước cấm chọn.'}</p>
    : <div className="flex flex-wrap items-center gap-2"><Badge>{SPLIT_TOOLS.find(t => t.key === tool)?.label}</Badge></div>
  const missingStrip = host && tool !== 'random' && missing.length > 0 && <p role="status" className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning">Còn {missing.length} người chưa chọn {levelWord}. Điền đủ rồi bấm {stage === 'split' ? 'Chia lại' : 'Chia đội'}.</p>

  const need = Math.max(0, 10 - gatherIds.length)
  const gatherCard = <section aria-label="Chờ đủ người" className="rv-setup">
    {toolPanel}
    {missingStrip}
    <RosterBoard rows={gatherIds.map(id => rowFor(id))} onAdd={host && open ? () => {
      if (s.preparation) setSheet({kind:'add',slot:nextVacantRosterSlot(s)??1})
      else {
        const input = document.querySelector<HTMLInputElement>('#room-guest')
        const menu = input?.closest('details')
        if (menu) menu.open = true
        input?.focus()
      }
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
  const splitCard = <section aria-label="Đội hình đã chia" className="rv-setup">
    {toolPanel}
    {isBo && host && midway && series && series.blue_wins + series.red_wins > 0 &&
      <Forfeit key={series.id} names={['Đội Xanh', 'Đội Đỏ']} disabled={disabled} bestOf={series.best_of}
        score={{ a: series.blue_wins, b: series.red_wins }}
        onConfirm={(loser, reason) => void perform(send => send({ kind: 'forfeit', loser, reason, confirm: true }), 'Đã ghi nhận xử thua và kết thúc loạt.')} />}
    {tool !== 'random' && missing.length === 0 && gatherIds.length === 10 && <BalanceStrip blue={sum(blueIds)} red={sum(redIds)} mode={tool} />}
    {missingStrip}
    {s.currentPlayers.length < 10 && <p role="status" className="rounded-btn border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning">Còn thiếu {10 - s.currentPlayers.length} người trong đội hình. Chọn người ở Hàng chờ để thay vào.</p>}
    {reveal.motion && (!host || midway) && <Button variant="outline" size="sm" className="justify-self-end" onClick={reveal.skip}>Bỏ qua</Button>}
    {canSwapSides && <Button variant="outline" className="justify-self-center" disabled={disabled || s.currentPlayers.length !== 10 || missing.length > 0}
      onClick={() => void swapSides()}><ArrowLeftRight size={18} aria-hidden /> Đổi bên</Button>}
    <div ref={reveal.board} className="rv-teams" onPointerDownCapture={reveal.skip} onKeyDownCapture={reveal.skip}>
      {splitSide('a', blueIds)}
      {splitSide('b', redIds)}
    </div>
  </section>

  const lobbyBlock = !streamer && live && (host || inLineup) ? host && (!lobby?.code || codeEditing)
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

  const heroPicker = () => live && <div ref={pickerRef} tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-2">
    <DraftDesk session={draftSession} key={live.id} resetKey={live.id} players={pickPlayers} value={autosave.value} heroes={heroes} previousLanes={lastLanes}
      readOnly={!host || !open} saveState={autosave.saveState} onChange={rows => { setRandomError(''); autosave.onChange(rows) }} onRetry={autosave.retry}
      globalBan={globalBan} globalBanEnabled={globalBanEnabled} onGlobalBanChange={toggleGlobalBan} uniqueAcrossTeams={uniqueHeroes} showFirstPick={uniqueHeroes} onLockedChange={setLineupLocked}
      actions={<>
        {host && open && !draftSession.running && <><Button variant="ghost" size="sm" disabled={disabled || !declared} onClick={() => setSheet({kind:'confirm',title:'Xóa toàn bộ khai báo?',text:'Bỏ tướng và đường của cả hai đội.',danger:true,label:'Xác nhận xóa',run:()=>{setSheet(null); void declare([])}})}>Xóa hết</Button>
          <Button variant="outline" size="sm" disabled={disabled || heroes.length < 5} onClick={askRandomHeroes}>Tướng ngẫu nhiên</Button></>}
        {actionBar}
      </>} />
    {host && randomError && <p role="alert" className="text-sm text-danger">{randomError}</p>}
    {host && autosave.saveState === 'error' && saveError && <p role="alert" className="text-sm text-danger">{saveError}</p>}
  </div>
  const ingameCard = () => <section aria-label="Đang đấu" className={cn(card, 'border-line-strong')}>
    <section className="col-span-full grid min-w-0 gap-3">
      {heroPicker()}
    </section>
  </section>

  const detailState = detail && detail.game.id === detailId ? stateAfterGame(s, detail, history) : null
  const resultRoster = lastPlayed ? s.gamePlayers.filter(p => p.game_id === lastPlayed.id) : []
  const aborted = Boolean(series?.aborted)
  const resultCard = <RoomResultBoard state={s} streamer={streamer} self={me?.id} avatar={avatarOf}
    actions={host && open && boRunning && <Button variant="ghost" className="text-danger" disabled={disabled} onClick={abortSeries}>Dừng loạt</Button>} />

  const closedCard = <section aria-label="Phòng đã đóng" className={cn(card, 'grid gap-3')}>
    <h2 className="text-lg font-semibold">Phòng đã đóng</h2>
    <p className="text-sm text-fg-muted">Phòng không còn nhận người mới hay mở thêm ván. Lịch sử {history.length} ván đã đấu vẫn giữ nguyên.</p>
    <div><Button variant="outline" onClick={() => setSheet({ kind: 'history' })}>Xem lịch sử ván ({history.length})</Button></div>
  </section>
  const main = () => stage === 'closed' ? closedCard : stage === 'gather' ? gatherCard : stage === 'split' ? splitCard : stage === 'ingame' ? ingameCard() : resultCard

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
    stage === 'gather' ? bar(need > 0 ? `Thiếu ${need} người để đủ 5v5.` : missing.length ? `Chọn đủ ${levelWord} cho ${missing.length} người.` : 'Đã đủ 10 người. Bấm Chia đội để xếp 5v5.',
      need > 0 || missing.length > 0, <Button size="lg" disabled={disabled || need > 0 || missing.length > 0} onClick={() => void splitNow()}>Chia đội</Button>)
    : stage === 'split' ? bar(s.currentPlayers.length < 10 ? `Còn thiếu ${10 - s.currentPlayers.length} người trong đội hình.` : missing.length ? `Chọn đủ ${levelWord} cho ${missing.length} người.` : 'Chọn tên để đổi chỗ, hoặc Bắt đầu trận.',
      s.currentPlayers.length < 10 || missing.length > 0, <><Button variant="outline" size="lg" onClick={share}>Chia sẻ đội hình</Button>
        <Button size="lg" disabled={disabled || s.currentPlayers.length !== 10 || missing.length > 0} onClick={() => setSheet({ kind: 'start',version:s.version })}>Bắt đầu trận</Button></>)
    : stage === 'ingame' && live ? bar('', false,
      <><Button variant="outline" size="lg" onClick={share}>Chia sẻ đội hình</Button><Button variant={lineupLocked ? 'primary' : 'outline'} size="lg" disabled={disabled || openingResult} onClick={() => void openResult()}>Nhập kết quả</Button></>,
      <><details><summary>Quản lý</summary><Button variant="ghost" className="text-danger" disabled={disabled} onClick={() => setSheet({ kind: 'confirm', title: `Hủy ván ${gameNo}?`, label: 'Hủy ván', danger: true,
        text: 'Ván đang đấu sẽ không tính điểm và không ghi vào lịch sử. Hai đội hình được giữ nguyên để chỉnh lại hoặc bắt đầu lại.',
        work: send => send({ kind: 'cancel', gameId: live.id }), done: `Đã hủy ván ${gameNo} (không tính điểm).` })}>Hủy ván</Button></details>{openGame('Mở Liên Quân')}</>)
    : s.room.phase_v2 === 'MATCH_COMPLETE' && game ? bar(waitCount > 0 ? `Đang có ${waitCount} người chờ lượt sau.` : 'Chọn giữ đội, đổi người hoặc đóng phòng.', waitCount > 0,
      <><Button variant="outline" size="lg" disabled={disabled} onClick={rotateRequeue}>Đổi người{waitCount > 0 ? ` (${waitCount} chờ)` : ''}</Button>
        <Button size="lg" disabled={disabled} onClick={() => void perform(send => send({ kind: 'rotate', gameId: game.id, action: 'keep' }), 'Giữ đội, chơi tiếp.')}>Giữ đội, chơi tiếp</Button></>,
      <Button variant="ghost" className="text-danger" disabled={disabled} onClick={closeRoom}>Đóng phòng</Button>)
    : s.room.phase_v2 === 'BETWEEN_GAMES' && series ? bar(`Loạt ${formatLabel(bo)} đang ${series.blue_wins}–${series.red_wins}. Dùng Dừng loạt nếu muốn nghỉ sớm.`, true,
      <Button size="lg" disabled={disabled} onClick={() => void perform(send => send({ kind: 'prepare' }))}>Ván tiếp theo</Button>)
    : s.room.phase_v2 === 'SERIES_COMPLETE' ? bar(`${aborted ? 'Loạt đã dừng.' : `Loạt ${formatLabel(bo)} đã xong.`} Chơi tiếp với thể thức mới hoặc đóng phòng.`, false,
      <><Button variant="outline" size="lg" className="text-danger" disabled={disabled} onClick={closeRoom}>Đóng phòng</Button><Button size="lg" disabled={disabled} onClick={() => setSheet({ kind: 'next' })}>Chơi tiếp</Button></>)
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
    if (playing) return you(`Bạn ở ${sideName(playing.team)} — ${resultWinner === playing.team ? 'Đội bạn thắng' : 'Đội bạn thua'}`, seriesRunning ? 'Chờ chủ phòng mở ván tiếp theo.' : 'Chờ chủ phòng chơi tiếp hoặc đóng phòng.')
    if (stage === 'split' && prepSide && s.currentPlayers.some(p => p.member_id === me.id)) return you(`Bạn ở ${sideName(prepSide)}`, 'Chủ phòng đang rà soát đội hình trước khi bắt đầu trận.')
    const pos = gatherIds.indexOf(me.id)
    if (stage === 'gather' && pos >= 0) return you(`Bạn đã vào phòng · số ${pos + 1}`, gatherIds.length >= 10 ? 'Đã đủ 10 người — chờ chia đội.' : `Chờ đủ 10 người (thiếu ${need}).`)
    const wait = queueIds.indexOf(me.id)
    if (wait >= 0) return you(`Bạn đứng thứ ${wait + 1} trong hàng chờ`, boRunning ? `Đang loạt ${formatLabel(bo)} — bạn vào khi xong loạt hoặc có người nghỉ.` : live ? `Ván ${gameNo} đang diễn ra — bạn được ưu tiên khi đổi người.` : 'Chờ chủ phòng chia đội cho lượt sau.')
    return queued ? null : you('Bạn chưa có trong hàng chờ', 'Vào lại hàng chờ để chơi các ván sau.', joinButton('Vào lại hàng chờ', 'queue'))
  })()

  const info = <section aria-labelledby="room-info-title" className={cn(card, 'grid gap-4')}>
    <h2 id="room-info-title" className="text-base font-semibold">Thông tin phòng</h2>
    {!streamer && <div className="flex min-w-0 items-center gap-2 rounded-btn border border-line bg-surface-2 p-2">
      <span className="min-w-0 flex-1 truncate text-xs text-fg-muted" title={inviteUrl}>{inviteUrl}</span>
      <Button variant="outline" size="sm" onClick={() => void copy(inviteUrl, 'Đã sao chép link mời.')}>Sao chép</Button>
    </div>}
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => setSheet({ kind: 'history' })}>Lịch sử ván ({history.length})</Button>
      {host && open ? <Button variant="ghost" size="sm" className="text-danger" disabled={disabled || seriesRunning} onClick={closeRoom}>Đóng phòng</Button>
        : me && open ? <Button variant="ghost" size="sm" className="text-danger" disabled={disabled} onClick={() => setSheet({ kind: 'leave' })}>Rời phòng</Button> : null}
    </div>
    {host && open && seriesRunning && <p className="text-xs text-fg-muted">{boRunning ? `Đang trong loạt ${formatLabel(bo)}. Có thể đóng phòng khi loạt kết thúc.` : 'Đóng phòng được khi xong ván này.'}</p>}
  </section>

  const queue = <Bench key={stage} phase={stage} ids={queueIds} name={nameOf}
    avatar={avatarOf}
    rank={id=>levels.rank[id] ? levelText('rank',levels.rank[id]) : ''}
    manage={host && open && !disabled ? id=>setSheet({kind:'player',id}) : undefined}
    drag={host && open && !disabled && stage==='split' ? setDraggedPlayer : undefined}
    drop={host && open && !disabled && stage==='split' ? swapDragged : undefined}
    add={host && open && <>
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const n = guestName.trim(); if (n) void perform(send => send({ kind: 'add', name: n }), `Đã thêm ${n} vào phòng.`).then(() => setGuestName('')) }}>
      <label className="min-w-0 flex-1"><span className="sr-only">Tên người chơi khách</span>
        <input id="room-guest" className="h-11 w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 px-3 text-base md:text-sm" maxLength={40} placeholder="Nhập tên người chơi" value={guestName} onChange={e => setGuestName(e.target.value)} /></label>
      <Button type="submit" variant="outline" disabled={disabled || !guestName.trim()}>Thêm</Button>
    </form>
    <BatchAdd key={actor.id+roomId} actor={actor} event={s.room.community_event_id} disabled={disabled} submit={people=>perform(send=>send({kind:'batch',people}),'Đã thêm '+people.length+' người.')}/>
    </>}/>

  const sheetId = sheet && 'id' in sheet ? sheet.id : ''
  const playerItems = (id: string) => {
    const inPrep = s.currentPlayers.some(p => p.member_id === id), side = prepTeams.find(p => p.member_id === id)?.team, waitingNow = queueIds.includes(id)
    const vacant = Array.from({ length: 10 }, (_, i) => i + 1).find(n => !s.currentPlayers.some(p => p.slot === n))
    if (!open || !host || disabled || (!waitingNow && !gatherIds.includes(id))) return []
    const items: { key: string; label: ReactNode; hint?: ReactNode; onClick: () => void; danger?: boolean }[] = []
    if (stage === 'split' && inPrep && side) {
      const other: Side = side === 'a' ? 'b' : 'a'
      items.push(...teamOf(other).map(o => ({ key: `t${o}`, label: nameOf(o), hint: `Đổi chỗ · ${sideName(other)}`, onClick: () => void swap(id, o) })))
      items.push(...queueIds.map(w => ({ key: `w${w}`, label: nameOf(w), hint: 'Thay vào từ hàng chờ', onClick: () => void swap(id, w) })))
    }
    if (preparing && waitingNow && s.preparation) {
      if (vacant && s.currentPlayers.length < 10) items.push({ key: 'fill', label: 'Vào chỗ trống', hint: `Vị trí ${vacant}`, onClick: () => void perform(send => send({ kind: 'fill', preparationId: s.preparation!.id, slot: vacant, memberId: id }), `${nameOf(id)} đã vào đội hình.`) })
      if (stage === 'split') items.push(...prepTeams.map(p => ({ key: `r${p.member_id}`, label: `Thay ${nameOf(p.member_id)}`, hint: sideName(p.team), onClick: () => void swap(p.member_id, id) })))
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
    <div className="room-desk min-w-0 pb-6" data-stage={stage} data-reveal={reveal.motion?.type}
      onDragEnd={()=>{setDraggedPlayer(null); setDropTarget(null)}}>
    <header className="v3-top">
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0"><h1>{s.room.room_name}</h1><small>{summary}</small></div>
        {host && open && <button type="button" aria-label="Cấu hình phòng" title="Cấu hình phòng" aria-haspopup="dialog"
          onClick={editSetup} className="grid size-11 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-surface-3 hover:text-gold focus-visible:ring-2 focus-visible:ring-gold">
          <Settings size={19} aria-hidden="true" />
        </button>}
      </div>
      <StepBar active={stepActive} />
      {open && <Button variant="outline" size="sm" onClick={() => void copy(inviteUrl, 'Đã sao chép link mời.')}>Mời người chơi</Button>}
    </header>
    <RoomStage presentation={host ? <Presentation key={roomId} room={roomId} feed={roomFeed(s,stageTeam('a'),stageTeam('b'))} draft={live ? draftSession.view : null} locked={lineupLocked}/> : null} title={s.room.room_name} phase={phaseLabel} live={!!live}
      seriesLabel={`${formatLabel(bo)} · Ván ${gameNo}`}
      score={preparing && !midway ? undefined : series && (isBo||live||stage==='result') ? score.a + ' – ' + score.b : undefined}
      blue={stageTeam('a')} red={stageTeam('b')} />
    <section aria-label="Bảng điều khiển phòng" className="grid min-w-0 gap-3 rounded-card border border-line-strong bg-surface-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm">{connection === 'connected' && online ? 'Đã kết nối' : !online ? 'Mất kết nối' : 'Đang kết nối'} · {vis}</span>
        {streamerToggle}
        {streamer && live && <small>Đã ẩn ID và link riêng. Chú ý thanh địa chỉ khi chia sẻ.</small>}
      </div>
      {lobbyBlock}
    </section>
    {!online && <p role="status" className="text-sm text-warning">Mất kết nối. Thao tác tạm khóa; kết nối lại sẽ tải trạng thái mới.</p>}
    {online && connection !== 'connected' && <p role="status" className="text-sm text-warning">Đang kết nối lại cập nhật phòng. Thao tác tạm khóa.</p>}
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">
      <span className="min-w-0">{error}</span><Button variant="ghost" size="sm" onClick={() => { setError(''); void refresh() }}>Tải lại trạng thái</Button></div>}
    {youCard}
    <div className="grid min-w-0 items-start gap-3">
      <div className="grid min-w-0 gap-4">{main()}{!live && actionBar}</div>
      <aside aria-label="Thông tin phòng và hàng chờ" className="grid min-w-0 gap-4">
        {queue}
        <details><summary>Thông tin và lịch sử phòng</summary>{info}</details>
      </aside>
    </div>
    {!streamer && host && <Advanced>{BROADCAST_V2_ENABLED ? (
        <Suspense fallback={null}>
          {live && <LineupAirButton disabledReason={autosave.saveState === 'saved' ? null : autosave.saveState === 'saving' ? 'Đang lưu đội hình' : 'Chưa lưu được đội hình'}/>}
          <ControlPanelV2 key={roomId} onEditLineup={live ? focusPicker : undefined} />
        </Suspense>
      ) : (
        <Studio key={roomId} input={{room:roomId,title:s.room.room_name,game:gameNo,bo:bo??1,
          blue:preparing&&!midway?0:score.a,red:preparing&&!midway?0:score.b,
          playing:!!live,winner:stage==='result'?resultWinner:null,a:stageTeam('a'),b:stageTeam('b')}}/>
      )}</Advanced>}

    <Modal open={!!settings && host && open} onClose={closeSheet} title="Cấu hình phòng" placement="sheet" className="md:max-h-[calc(100dvh-3rem)] md:max-w-xl md:py-4">
      {settings && <div className="grid gap-4">
        <div className="grid gap-2">
          <strong className="text-sm">Thể thức</strong>
          {canChangeFormat ? <FormatPicker value={settings.draft.bo} onChange={bo => updateSettings({ bo })} /> :
            <div className="grid gap-2 text-sm text-fg-muted">
              <span>{formatLabel(bo)} · {boRunning ? 'Chỉ có thể nâng thể thức và giữ tỷ số trong loạt.' : 'Đổi sau khi kết thúc ván.'}</span>
              {boRunning && series && series.best_of < 7 && <div className="flex flex-wrap gap-2">
                {([3, 5, 7] as const).filter(n => n > series.best_of).map(n =>
                  <Button key={n} size="sm" variant="outline" aria-pressed={settings.draft.bo === n}
                    className={cn(settings.draft.bo === n && 'border-gold text-gold')}
                    onClick={() => updateSettings({ bo: settings.draft.bo === n ? bo : n })}>Lên BO{n}, giữ tỷ số</Button>)}
              </div>}
            </div>}
        </div>
        <div className="grid gap-2">
          <strong className="text-sm">Mức độ</strong>
          {canEditSetup ? <StylePicker value={settings.draft.play_style} onChange={play_style => updateSettings({ play_style })} />
            : <span className="text-sm text-fg-muted">{styleName(s.room.play_style)} · Đổi khi chuẩn bị trận mới.</span>}
        </div>
        <div className="grid gap-2">
          <strong className="text-sm">Quyền riêng tư</strong>
          <div role="radiogroup" aria-label="Quyền riêng tư" className="grid grid-cols-2 gap-1 rounded-btn border border-line-strong bg-surface-2 p-1">
            {(['private', 'public'] as const).map(v => <button key={v} type="button" role="radio" aria-checked={settings.draft.visibility === v}
              onClick={() => updateSettings({ visibility: v })}
              className={cn('min-h-11 rounded-btn text-sm font-semibold', settings.draft.visibility === v ? 'bg-gold-tint text-gold ring-1 ring-gold/40' : 'text-fg-muted hover:text-fg')}>{v === 'public' ? 'Công khai' : 'Riêng tư'}</button>)}
          </div>
          <span className="text-xs text-fg-muted">{settings.draft.visibility === 'public' ? 'Mọi người đều thấy và vào được.' : 'Chỉ người có link mời mới vào được.'}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={closeSheet}>Hủy</Button>
          <Button disabled={disabled} onClick={confirmSetup}>Lưu cấu hình</Button>
        </div>
      </div>}
    </Modal>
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
          {queueIds.length ? <ul className="grid max-h-56 gap-2 overflow-y-auto">{queueIds.map(id => <li key={id}><button type="button" disabled={disabled} onClick={() => fillSlot(sheet.slot, id)} className="flex min-h-12 w-full items-center gap-3 rounded-btn border border-line-strong bg-surface-2 px-3 text-left text-sm hover:border-gold"><Avatar alt="" name={nameOf(id)} src={avatarOf(id)} seed={id} size={28} /><span className="min-w-0 flex-1 truncate font-semibold">{nameOf(id)}</span><span className="text-xs text-fg-muted">Thêm vào</span></button></li>)}</ul>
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
      {sheet?.kind === 'result' && live && <ResultForm streamer={streamer} gameNo={gameNo} busy={disabled||sheet.version!==s.version} missing={missingDeclarations(assigns)} unsaved={autosave.saveState === 'error'}
        error={sheet.error} onCancel={closeResult} onResume={() => { markHostAction(); focusPicker() }} onSubmit={submitResult} />}
    </Modal>
    <Modal open={sheet?.kind === 'next'} onClose={closeSheet} title="Chơi tiếp" placement="sheet" className="md:max-w-xl">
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
        <p className="text-sm font-semibold">Ván {detail.game.game_no} · {detail.game.winner ? `${sideName(detail.game.winner)} thắng` : 'Chưa xác nhận'}{!streamer && detail.game.match_id ? ` · Mã ${detail.game.match_id}` : ''}</p>
        <ul className="grid gap-1 text-sm">{detail.roster.players.map(p => { const a = detail.game.assignments.find(x => x.member_id === p.member_id)
          return <li key={p.member_id} className="break-words">{p.display_name} · {sideName(p.team)} · {[laneLabel(a?.lane), a?.hero].filter(Boolean).join(' · ') || 'Chưa xếp'}</li> })}</ul>
        <p className="text-xs text-fg-muted">Kết quả do chủ phòng nhập, chưa xác minh từ game.</p>
        <div className="flex flex-wrap gap-2">{detailState && <ShareImageButton state={detailState} />}<Button variant="ghost" onClick={() => { setSheet({ kind: 'history' }); setParams({}) }}>Quay lại danh sách</Button></div>
      </div> : <p role="status" className="text-sm">Đang tải chi tiết…</p>
        : history.length ? <ul className="grid gap-2">{history.map(g => <li key={g.id}><button type="button" onClick={() => setParams({ game: g.id })}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-btn border border-line bg-surface-2 px-3 text-left text-sm hover:bg-surface-3">
          <span className="min-w-0 break-words">Loạt {g.round_no} · Ván {g.game_no}{!streamer && g.match_id ? ` · ${g.match_id}` : ''}</span>
          <span className={cn('shrink-0 text-xs font-semibold', g.winner === 'a' ? 'text-team-blue-fg' : 'text-team-red-fg')}>{g.winner ? `${sideName(g.winner)} thắng` : 'Đang đấu'}</span></button></li>)}</ul>
          : <p className="text-sm text-fg-muted">Chưa có ván nào.</p>}
    </Modal>
    </div>
  </>
  return airing ? <Suspense fallback={<p role="status" className="mt-6">Đang tải phòng…</p>}><BroadcastProviderV2 key={roomId} target={broadcastTarget} mockSource={mockSource} refreshKey={String(s.version)} hostActionRef={hostActionRef} step={roomStepOf(s, sheet?.kind === 'result')}>{page}</BroadcastProviderV2></Suspense> : page
}
