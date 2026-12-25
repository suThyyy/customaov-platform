import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { openingEnabled, pendingContract } from './eligibility'
import { Studio } from '../broadcast/Broadcast'
import { BROADCAST_V2_ENABLED } from '../broadcast/v2/flags'
import type { BroadcastControlProviderProps } from '../broadcast/v2/control/BroadcastControl'
import { Presentation } from '../presentation/Presentation'
import { Advanced } from '../presentation/Advanced'
import { useStreamer } from '../presentation/Privacy'
import { tournamentFeed } from '../presentation/model'
import '../components/domain/room-modes/roomV3.css'
import { type RoomStep } from '../broadcast/v2/control/broadcastControlContext'
import { buildTournamentBroadcastSource } from '../broadcast/v2/control/sourceAdapters'

const ControlPanelV2 = lazy(() =>
  import('../broadcast/v2/control/ControlPanel').then((m) => ({ default: m.ControlPanel })),
)
const LineupAirButton = lazy(()=>broadcastControl().then(m=>({default:m.LineupAirButton})))
const broadcastControl = () => import('../broadcast/v2/control/BroadcastControl')
// Phần OBS tải lỗi thì phòng vẫn phải chạy.
const BroadcastProvider = lazy(() =>
  broadcastControl().then(
    (m) => ({ default: m.BroadcastControlProvider }),
    () => ({ default: ({ children }: BroadcastControlProviderProps) => <>{children}</> }),
  ),
)
import { RoomStage } from '../components/domain/RoomStage'
import { matchLabel } from './types'
import { heroesRoomV2 } from '../api/roomModes'
import type { GameLane, Side } from '../api/supabase/series'
import { LANES } from '../components/domain/room-modes/roomFlow'
import {
  computeGlobalBan,
  missingNames,
  readGlobalBanSetting,
  writeGlobalBanSetting,
  type GlobalBanGameInput,
  type QuickPickPlayer,
  type QuickPickRow,
} from '../components/domain/quick-pick'
import { DraftDesk } from '../live-draft/DraftDesk'
import { useLiveDraft } from '../live-draft/useLiveDraft'
import type { DraftView } from '../live-draft/state'
import { useLineupAutosave, type LineupSaveResult } from '../components/domain/quick-pick/useLineupAutosave'
import { Modal } from '../components/ui/Modal'
import { Crest, Loading, Member, Persona } from './Shared'
import { useData, type Api } from './useData'
import { blueTeamOf, gameNoInView, otherSide } from './sides'
import { teamName, threshold, when, type Room, type Game, type Starter, type EventData } from './types'
type Op = Parameters<Api['play']>[1]
type Send = (a: Op) => Promise<unknown>
type Result = Extract<Op, { type: 'result' }>
type RoomData = { r: Room; t: EventData; offline?: boolean }
const isOffline = (e: unknown) =>
  !navigator.onLine || /failed to fetch|networkerror|load failed/i.test(e instanceof Error ? e.message : '')
const sides = ['a', 'b'] as const
function roomStep(r: Room, preparing: boolean, entering: boolean): RoomStep {
  if (r.active_game) return entering ? 'entering-result' : 'playing'
  if (r.match.finalized_at) return 'result-saved'
  return r.completed_games.length && !preparing ? 'result-saved' : 'waiting'
}
function Preparation({ r, t, blue, send, onEdit }: { r: Room; t: EventData; blue: Side; send: Send; onEdit: () => void }) {
  const [line, set] = useState(r.preparation.players)
  const edit = r.preparation.editable
  function change(p: Starter) {
    onEdit()
    const copy = line.filter((x) => x.account_id !== p.account_id && (x.side !== p.side || x.slot !== p.slot))
    set(p.account_id ? [...copy, p] : copy)
  }
  return (
    <>
      <div className="duel selection-board">
        {[blue, otherSide(blue)].map((side) => {
          const members = r.live_roster.filter((p) => p.side === side),
            starters = line.filter((p) => p.side === side)
          return (
            <article key={side} className="plate stack">
              <h2>
                {teamName(t, side === 'a' ? r.match.team_a : r.match.team_b)} · {starters.length}/5
              </h2>
              {[1, 2, 3, 4, 5].map((slot) => (
                <label key={slot} className="line">
                  {slot}
                  <select
                    disabled={!edit}
                    aria-label={'Đội ' + side + ' vị trí ' + slot}
                    value={starters.find((p) => p.slot === slot)?.account_id || ''}
                    onChange={(e) => change({ side, slot, account_id: e.target.value })}
                  >
                    <option value="">Chọn tuyển thủ</option>
                    {members.map((p) => (
                      <option value={p.account_id} key={p.account_id}>
                        {p.display_name}{p.captain && t.mock_fixture ? ' · Đội trưởng' : ''}
                        {p.mock_reserve ? ' · Dự bị mặc định' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <small>{starters.length === 5 ? 'Dự bị' : 'Chưa xếp'} · {members.length - starters.length}</small>
              <div className="line">
                {members
                  .filter((p) => !line.some((x) => x.account_id === p.account_id))
                  .map((p) => (
                    <button
                      disabled={!edit || starters.length === 5}
                      key={p.account_id}
                      onClick={() =>
                        change({
                          side,
                          account_id: p.account_id,
                          slot: [1, 2, 3, 4, 5].find((i) => !starters.some((x) => x.slot === i))!,
                        })
                      }
                    >
                      {p.display_name}
                    </button>
                  ))}
              </div>
            </article>
          )
        })}
      </div>
      {edit && (
        <div className="line">
          <button onClick={() => send({ type: 'lineup', players: line })}>Lưu đội hình</button>
          <button
            className="gold"
            disabled={
              line.length !== 10 ||
              JSON.stringify(line) !== JSON.stringify(r.preparation.players) ||
              Object.keys(t.placements).length !== t.graph?.count
            }
            onClick={() => send({ type: 'start' })}
          >
            Bắt đầu ván
          </button>
          <small>Xếp đủ các đội và lưu đủ 5 người mỗi bên trước khi bắt đầu.</small>
        </div>
      )}
    </>
  )
}
function Lobby({ game }: { game: string }) {
  const q = useData('code:' + game, (api) => api.lobby(game))
  const [visible, show] = useState(false)
  const code = q.data?.code
  return code ? (
    <div className="line">
      Mã phòng · {visible ? code : '••••••'}
      <button onClick={() => show(!visible)}>{visible ? 'Ẩn' : 'Hiện mã'}</button>
      <button onClick={() => navigator.clipboard.writeText(code).catch(() => show(true))}>Sao chép</button>
    </div>
  ) : (
    <small>{q.error || 'Chưa có mã phòng'}</small>
  )
}
function Snapshot({ g, blue, name }: { g: Game; blue: Side; name: (side: Side) => string }) {
  return (
    <div className="duel snapshot-board">
      {[blue, otherSide(blue)].map((side) => (
        <div className="plate stack" key={side}>
          <h3>{side === blue ? 'Bên xanh' : 'Bên đỏ'} · {name(side)}</h3>
          {g.roster.players
            .filter((p) => p.team === side)
            .map((p) => {
              const a = (g.game.assignments || []).find((x) => x.member_id === p.member_id)
              return (
                <div key={p.member_id} className="line">
                  <Member game p={{ ...p, account_id: p.account_id ?? p.member_id, captain: !!p.captain }} />
                  <small>
                    {a?.hero || 'Tướng: Chưa có dữ liệu'} · {LANES.find(([k]) => k === a?.lane)?.[1] || 'Đường: Chưa có dữ liệu'}
                  </small>
                </div>
              )
            })}
        </div>
      ))}
    </div>
  )
}
/** Rosters are snapshots per game, so a player is followed across games by account, not by member_id. */
function lanesOfPreviousGame(g: Game, completed: Game[]): Record<string, GameLane> {
  const previous = completed
    .filter((x) => x.game.game_no < g.game.game_no)
    .sort((x, y) => y.game.game_no - x.game.game_no)[0]
  const byAccount = new Map(
    previous?.roster.players.map((p) => [
      p.account_id ?? p.member_id,
      previous.game.assignments?.find((a) => a.member_id === p.member_id)?.lane,
    ]),
  )
  return Object.fromEntries(
    g.roster.players.flatMap((p) => {
      const lane = byAccount.get(p.account_id ?? p.member_id)
      return lane ? [[p.member_id, lane]] : []
    }),
  )
}
/** Phần của ván đang đấu mà màn trình chiếu cần ngay, không chờ lưu. */
type OnStage = { draft: DraftView | null; locked: boolean }
const OFF_STAGE: OnStage = { draft: null, locked: false }

function LiveGame({ streamer, advanced, r, t, g, blocked, send, saveLineup, forfeit, focusLineup, onEntering, globalBanEnabled, onGlobalBanChange, onStage }: {
  streamer: boolean
  advanced: ReactNode
  r: Room
  t: EventData
  g: Game
  blocked: boolean
  send: Send
  saveLineup: (gameId: string, rows: QuickPickRow[]) => Promise<LineupSaveResult>
  forfeit: ReactNode
  focusLineup: () => void
  onEntering: (open: boolean) => void
  globalBanEnabled: boolean
  onGlobalBanChange: (enabled: boolean) => void
  onStage: (stage: OnStage) => void
}) {
  const editable = r.can_manage && openingEnabled
  const lastHeroes = useRef<string[] | null>(null)
  const catalog = useData('heroes', async () => {
    if (!editable) return []
    try {
      return (lastHeroes.current = await heroesRoomV2())
    } catch (e) {
      if (lastHeroes.current) return lastHeroes.current
      throw e
    }
  }, 60000)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  // Polling returns a new roster object every time; key it by content so the picker is not rebuilt.
  const roster = JSON.stringify(g.roster.players)
  const players = useMemo<QuickPickPlayer[]>(
    () =>
      (JSON.parse(roster) as Game['roster']['players']).map((p) => ({
        id: p.member_id,
        name: p.display_name,
        side: p.team,
        slot: p.slot,
        avatar: p.avatar_url ?? undefined,
      })),
    [roster],
  )
  const { value, saveState, onChange, retry, flush } = useLineupAutosave({
    gameId: g.game.id,
    players,
    serverRows: g.game.assignments || [],
    save: saveLineup,
  })
  const rows = useRef(value)
  useEffect(() => {
    rows.current = value
  })
  const name = (s: Side) => teamName(t, s === 'a' ? r.match.team_a : r.match.team_b)
  const globalBan = useMemo(() => {
    const seriesId = r.match.series_id ?? r.room_id
    const earlierGames: GlobalBanGameInput[] = [
      ...r.completed_games.map((item) => ({
        id: item.game.id,
        seriesId,
        gameNo: item.game.game_no,
        cancelled: false,
        assignments: item.game.assignments ?? [],
        roster: item.roster.players.map((p) => ({ member_id: p.member_id, side: p.team })),
      })),
      ...r.cancelled_games.map((item) => ({
        id: item.game.id,
        seriesId,
        gameNo: item.game.game_no,
        cancelled: true,
        assignments: item.game.assignments ?? [],
        roster: item.roster.players.map((p) => ({ member_id: p.member_id, side: p.team })),
      })),
    ]
    return computeGlobalBan({
      bestOf: r.match.best_of,
      seriesId,
      currentGameNo: g.game.game_no,
      currentGameId: g.game.id,
      earlierGames,
    })
  }, [r.match.best_of, r.match.series_id, r.room_id, r.completed_games, r.cancelled_games, g.game.game_no, g.game.id])

  const [working, setWorking] = useState(false)
  const workingRef = useRef(false)
  const [ask, setAsk] = useState<{ result: Result; missing: number; saved: boolean } | null>(null)
  const [askError, setAskError] = useState('')
  const [notice, setNotice] = useState('')
  const [lineupLocked, setLineupLocked] = useState(false)
  const blueSide = blueTeamOf(r, g.game.game_no)
  const previousLanes = lanesOfPreviousGame(g, r.completed_games)
  const draftSession = useLiveDraft({
    roomId: r.room_id,
    gameId: g.game.id,
    players,
    rows: value,
    onRows: onChange,
    blueSide,
    globalBan,
    globalBanEnabled,
    previousLanes,
    enabled: editable,
  })
  const draftView = draftSession.view
  useEffect(() => {
    onStage({ draft: draftView, locked: lineupLocked })
  }, [onStage, draftView, lineupLocked])
  useEffect(() => () => onStage(OFF_STAGE), [onStage])
  const work = (on: boolean) => {
    workingRef.current = on
    setWorking(on)
  }
  const closeAsk = useCallback(() => {
    if (!workingRef.current) setAsk(null)
  }, [])

  async function submitResult(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (workingRef.current) return
    const f = new FormData(e.currentTarget),
      winner = f.get('winner') as Side
    const result: Result = {
      type: 'result',
      game_id: g.game.id,
      winner,
      match_id: String(f.get('match')).trim() || null,
      confirm: true,
    }
    setNotice('')
    setAskError('')
    onEntering(true)
    work(true)
    const saved = await flush()
    if (!mounted.current) return
    work(false)
    const declared = rows.current.some((x) => x.hero || x.lane)
    const missing = missingNames(players, rows.current).length
    if (!saved || (declared && missing)) setAsk({ result, missing, saved })
    else if (confirm('Xác nhận ' + name(winner) + ' thắng ván này?')) void send(result)
  }
  async function discardAndSave() {
    if (!ask || workingRef.current) return
    const before = rows.current
    setAskError('')
    work(true)
    onChange([])
    const cleared = await flush()
    if (!mounted.current) return
    if (!cleared) {
      onChange(before)
      setAskError('Chưa bỏ được khai báo nên chưa lưu kết quả. Thử lại.')
      work(false)
      return
    }
    const done = await send(ask.result)
    if (!mounted.current) return
    work(false)
    setAsk(null)
    if (!done) setNotice('Đã bỏ khai báo nhưng chưa lưu được kết quả. Hãy xác nhận lại kết quả.')
  }

  return (
    <>
      <section id="tournament-lineup" tabIndex={-1} aria-label="Đường và tướng" className="tournament-lineup">
        {catalog.error && !catalog.data && (
          <p role="alert" className="text-sm text-danger">
            Chưa tải được danh sách tướng.{' '}
            <button type="button" className="underline" onClick={() => catalog.reload()}>
              Thử lại
            </button>
          </p>
        )}
        <fieldset disabled={blocked || working} className="min-w-0">
          <DraftDesk
            session={draftSession}
            players={players}
            value={value}
            heroes={catalog.data ?? []}
            previousLanes={previousLanes}
            sideLabels={{ a: name('a'), b: name('b') }}
            readOnly={!editable}
            saveState={saveState}
            onRetry={retry}
            onChange={onChange}
            resetKey={g.game.id}
            globalBan={globalBan}
            globalBanEnabled={globalBanEnabled}
            onGlobalBanChange={onGlobalBanChange}
            uniqueAcrossTeams
            blueSide={blueSide}
            showFirstPick
            onLockedChange={setLineupLocked}
          />
        </fieldset>
      </section>
      {advanced && <Advanced>
        {BROADCAST_V2_ENABLED && <Suspense fallback={null}>
          <LineupAirButton disabledReason={saveState === 'saving' ? 'Đang lưu khai báo' : saveState === 'error' ? 'Chưa lưu được khai báo' : null}/>
        </Suspense>}
        {advanced}
      </Advanced>}
      {r.can_manage && (
        <fieldset disabled={blocked || working || !openingEnabled} className="cup stack tournament-desk">
          <div className="stack match-live">
          <div className="line match-outcome">
            {forfeit}
            <form className="line" onSubmit={(e) => void submitResult(e)}>
              <input type={streamer?'password':'text'} autoComplete="off" name="match" placeholder="Mã trận (nếu có)" aria-label="Mã trận" />
              <select
                name="winner"
                required
                aria-label="Đội thắng"
                onChange={(e) => onEntering(!!e.target.value)}
              >
                <option value="">Đội thắng</option>
                {sides.map((s) => (
                  <option key={s} value={s}>
                    {name(s)}
                  </option>
                ))}
              </select>
              <button className={lineupLocked ? 'gold' : undefined}>Xác nhận kết quả</button>
            </form>
          </div>
          {notice && <p role="alert" className="result-notice">{notice}</p>}
          </div>
        </fieldset>
      )}
      <Modal
        open={!!ask}
        title={ask?.saved === false ? 'Chưa lưu được khai báo' : `Còn ${ask?.missing} người chưa khai`}
        onClose={closeAsk}
      >
        {ask && (
          <div className="cup stack">
            <p>
              {ask.saved
                ? 'Kết quả chỉ lưu được khi khai đủ 10 người hoặc không khai ai.'
                : 'Tướng và đường vừa chọn chưa được lưu. Khai tiếp để thử lưu lại.'}
            </p>
            <p>Đội thắng · {name(ask.result.winner)}</p>
            {askError && <p role="alert" className="result-notice">{askError}</p>}
            <button
              type="button"
              className="gold"
              data-autofocus
              disabled={working}
              onClick={() => {
                setAsk(null)
                onEntering(false)
                // Modal gives focus back to the submit button when it closes, so move it afterwards.
                window.setTimeout(focusLineup, 0)
              }}
            >
              Khai tiếp
            </button>
            <button type="button" disabled={working} onClick={() => void discardAndSave()}>
              Bỏ khai báo và lưu kết quả
            </button>
          </div>
        )}
      </Modal>
    </>
  )
}
function Forfeit({ r, t, send }: { r: Room; t: EventData; send: Send }) {
  const close = useCallback(() => show(false), [])
  const [open, show] = useState(false),
    [loser, set] = useState(''),
    [reason, explain] = useState('')
  const m = r.match,
    target = threshold(m.best_of)
  return (
    <>
      <button className="text-danger" onClick={() => show(true)}>
        Xử thua
      </button>
      <Modal open={open} title="Xác nhận xử thua" onClose={close}>
        <div className="cup stack">
          <label>
            Đội bị xử thua
            <select value={loser} onChange={(e) => set(e.target.value)}>
              <option value="">Chọn đội</option>
              {[m.team_a, m.team_b].map((id) => (
                <option key={id} value={id!}>
                  {teamName(t, id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lý do
            <textarea value={reason} onChange={(e) => explain(e.target.value)} />
          </label>
          {loser && (
            <p>
              Tỉ số chính thức · {loser === m.team_a ? r.actual_score.a : target} –{' '}
              {loser === m.team_b ? r.actual_score.b : target}. Trận sẽ kết thúc ngay. Ván đang chơi sẽ bị hủy.
            </p>
          )}
          <button
            disabled={!loser || !reason.trim()}
            onClick={() => send({ type: 'forfeit', reason, loser_team_id: loser, confirm: true })}
          >
            Xác nhận xử thua
          </button>
        </div>
      </Modal>
    </>
  )
}
export function TournamentRoom() {
  const { roomId = '', slug = '' } = useParams()
  const held = useRef<{ actor?: string; data: RoomData } | null>(null)
  const actorId = useRef<string | undefined>(undefined)
  const q = useData<RoomData>('room:' + roomId, async (api) => {
    try {
      const r = await api.readRoom(roomId)
      const t = await api.detail(slug)
      if (!t.matches.some((m) => m.room_id === roomId)) throw Error('STALE_GRAPH')
      return { r, t }
    } catch (e) {
      // A dropped connection must not unmount the page: that would lose the lineup being edited.
      const last = held.current
      if (isOffline(e) && last && last.actor === actorId.current && last.data.r.room_id === roomId)
        return { ...last.data, offline: true }
      throw e
    }
  })
  const actor = q.actor?.id
  // Room re-read right after a lineup save; it stays in use until polling catches up.
  const [saved, setSaved] = useState<{ actor?: string; room: Room } | null>(null)
  const polled = q.data?.r
  const current =
    polled && saved && saved.actor === actor && saved.room.room_id === polled.room_id && saved.room.version > polled.version
      ? saved.room
      : polled
  const latest = useRef<Room | undefined>(undefined)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const [running, setRunning] = useState(0)
  // Tells the broadcast provider that a step change came from this tab, not from polling.
  const hostAction = useRef(0)
  const [enteringGame, setEnteringGame] = useState<string | null>(null)
  const [streamer, streamerToggle] = useStreamer()
  const [preparedAfter, setPreparedAfter] = useState(-1)
  const [globalBanEnabled, setGlobalBanEnabled] = useState(() => readGlobalBanSetting(roomId))
  const [onStage, setOnStage] = useState(OFF_STAGE)
  useEffect(() => {
    setGlobalBanEnabled(readGlobalBanSetting(roomId))
  }, [roomId])
  const toggleGlobalBan = useCallback(
    (next: boolean) => {
      setGlobalBanEnabled(next)
      writeGlobalBanSetting(roomId, next)
    },
    [roomId],
  )
  useEffect(() => {
    actorId.current = actor
    held.current = q.data ? { actor, data: q.data } : null
  }, [actor, q.data])
  useEffect(() => {
    latest.current = current
  }, [current])
  const focusLineup = useCallback(() => {
    const node = document.getElementById('tournament-lineup')
    node?.scrollIntoView?.({ block: 'start' })
    node?.focus({ preventScroll: true })
  }, [])
  const back = <Link to={'/tournaments/' + slug + '?view=bracket'}>← Sơ đồ thi đấu</Link>
  if (!q.data)
    return (
      <div className="cup">
        {back}
        <Loading {...q} />
      </div>
    )
  const { t } = q.data,
    base = current ?? q.data.r,
    r = t.state === 'CANCELLED' ? { ...base, can_manage: false } : base,
    m = r.match,
    g = r.active_game
  // useData drops a command while another one runs, so autosaves and buttons take turns here.
  function inTurn<R>(job: () => Promise<R>) {
    const next = queue.current.then(job)
    queue.current = next.catch(() => undefined)
    return next
  }
  const send: Send = (a) => {
    if (a.type !== 'lobby' && a.type !== 'lineup' && a.type !== 'side') hostAction.current = Date.now()
    setRunning((n) => n + 1)
    return inTurn(() => {
      const at = latest.current ?? r
      return q.run([roomId, at.version, a], (api, id) => api.play(at, a, id))
    }).finally(() => setRunning((n) => n - 1))
  }
  const saveLineup = (gameId: string, rows: QuickPickRow[]) =>
    inTurn(async (): Promise<LineupSaveResult> => {
      const at = latest.current ?? r
      const game = at.active_game
      if (game?.game.id !== gameId) return 'error'
      const a: Op = {
        type: 'assign',
        players: rows.length
          ? game.roster.players.map(
              ({ member_id }) => rows.find((x) => x.member_id === member_id) ?? { member_id, hero: null, lane: null },
            )
          : [],
      }
      let outcome: LineupSaveResult = 'error'
      await q.run([roomId, at.version, a], async (api, id) => {
        const stale = await api.play(at, a, id).then(
          () => false,
          (e: unknown) => {
            if (e instanceof Error && e.message === 'STALE_VERSION') return true
            throw e
          },
        )
        if (!stale) outcome = 'ok'
        // The next save needs the new version before polling brings it.
        const fresh = await api.readRoom(roomId).catch(() => null)
        if (!fresh) return
        latest.current = fresh
        setSaved({ actor, room: fresh })
        if (stale && fresh.active_game?.game.id === gameId) outcome = { conflict: fresh.active_game.game.assignments || [] }
      })
      return outcome
    })
  const name = (s: Side) => teamName(t, s === 'a' ? m.team_a : m.team_b)
  const blue = blueTeamOf(r, gameNoInView(r)),
    red = otherSide(blue)
  const sidesOpen = m.team_a && m.team_b && !m.finalized_at && r.phase !== 'CLOSED'
  const forfeit = r.can_manage && !m.finalized_at && m.team_a && m.team_b && <Forfeit r={r} t={t} send={send} />
  const stageTeam = (side: Side) => ({
    name: name(side),
    logo: t.registrations.find(x => x.team_id === (side === 'a' ? m.team_a : m.team_b))?.team_logo || undefined,
    players: g ? g.roster.players.filter(p => p.team === side).map(p => {
      const pick = g.game.assignments?.find(a => a.member_id === p.member_id)
      return { name: p.display_name, captain: p.captain, avatar: p.avatar_url ?? undefined, hero: pick?.hero, lane: pick?.lane,
        detail: [LANES.find(([key]) => key === pick?.lane)?.[1], pick?.hero].filter(Boolean).join(' · ') }
    }) : r.phase === 'IN_GAME' ? [] : r.preparation.players.filter(p => p.side === side).map(p => ({
      name: r.live_roster.find(x => x.account_id === p.account_id)?.display_name ?? 'Tuyển thủ',
    })),
  })
  const source = r.can_manage && BROADCAST_V2_ENABLED ? buildTournamentBroadcastSource(t, r) : null
  const target = { tournamentId: t.id }
  const live = g && r.can_read_games
  const advanced = !streamer && r.can_manage && (source ? <Suspense fallback={null}>
          <ControlPanelV2 key={t.id} target={target} initialRoomId={r.room_id} mockSource={source}
            onEditLineup={live ? focusLineup : undefined}/>
        </Suspense> : <Studio key={r.room_id} input={{room:r.room_id,title:t.name+' · '+m.node_id,bo:m.best_of,
          game:g?.game.game_no??r.completed_games.length,blue:r.official_score.a,red:r.official_score.b,playing:!!g,
          winner:g?null:r.completed_games.at(-1)?.game.winner,a:stageTeam('a'),b:stageTeam('b'),cup:t}}/>)
  const page = (
    <>
    <fieldset disabled={running>0||!openingEnabled} className="cup stack tournament-desk">
      {q.data.offline&&<p role="status" className="result-notice">Mất kết nối. Đang hiện dữ liệu gần nhất.</p>}
      {!openingEnabled&&r.can_manage&&<p role="status">{pendingContract}</p>}
      <div className="line spread">
        {back}
        <Persona />
      </div>
      <header className="hero stack">
        <div>
          <h1>{t.name}</h1>
          <small>Trận {m.node_id.split(':').pop()} · BO{m.best_of} · {when(m.scheduled_at)}</small>
        </div>
        <h2 className="line sr-only">
          {sides.map((s) => (
            <span className="line" key={s}>
              <Crest
                name={name(s)}
                url={t.registrations.find((x) => x.team_id === (s === 'a' ? m.team_a : m.team_b))?.team_logo}
              />
              {name(s)} <b>{r.official_score[s]}</b>
            </span>
          ))}
        </h2>
        {m.finalized_at
          ? 'Chiến thắng · ' + teamName(t, m.winner_id)
          : r.phase === 'CLOSED'
            ? t.state === 'CANCELLED' ? 'Giải đã bị hủy, phòng đã đóng' : 'Phòng đã đóng'
          : r.phase === 'IN_GAME'
            ? 'Đang thi đấu'
            : r.phase === 'BETWEEN_GAMES'
              ? 'Thay người giữa hai ván'
              : 'Chuẩn bị đội hình'}
        {m.result_type === 'FORFEIT' && (
          <p>
            Xử thua {r.can_manage&&m.reason} · Tỉ số thực tế {r.actual_score.a} – {r.actual_score.b}
          </p>
        )}
        {m.winner_id &&
          t.matches
            .filter((next) => !next.finalized_at && [next.team_a, next.team_b].includes(m.winner_id))
            .map((next) => (
              <Link key={next.node_id} to={'/tournaments/' + slug + '?view=schedule'}>
                Trận tiếp theo · {next.node_id.split(':').pop()} · {when(next.scheduled_at)}
              </Link>
            ))}
        {t.champion_team_id && <b>🏆 Vô địch · {teamName(t, t.champion_team_id)}</b>}
      </header>
      {streamerToggle}
      <RoomStage presentation={r.can_manage && r.can_read_games ?
        <Presentation key={r.room_id} room={r.room_id} feed={tournamentFeed(r,stageTeam('a'),stageTeam('b'),
          m.node_id === t.graph?.final ? t.champion_team_id : null, preparedAfter === r.completed_games.length)}
          draft={onStage.draft} locked={onStage.locked}/> : null} title={t.name + ' · BO' + m.best_of}
        phase={matchLabel({ ...m, room_phase: r.phase })} live={r.phase === 'IN_GAME' && !m.finalized_at}
        seriesLabel={`BO${m.best_of}` + (g ? ' · Ván ' + g.game.game_no : '')}
        score={r.official_score[blue] + ' – ' + r.official_score[red]} blue={stageTeam(blue)} red={stageTeam(red)} />
      {sidesOpen && (
        <div className="line side-choice">
          <span>Ván {gameNoInView(r)} · {name(blue)} chọn trước</span>
          {r.can_manage && r.game_sides && (
            <button type="button" onClick={() => void send({ type: 'side', blue_side: red })}>Đổi bên</button>
          )}
        </div>
      )}
      {!m.finalized_at && !['IN_GAME', 'CLOSED'].includes(r.phase) && (
        <Preparation
          key={JSON.stringify([r.room_id, r.completed_games.length, r.preparation, r.live_roster.map((p) => p.account_id)])}
          r={r}
          t={t}
          blue={blue}
          send={send}
          onEdit={() => {
            if (preparedAfter === r.completed_games.length) return
            hostAction.current = Date.now()
            setPreparedAfter(r.completed_games.length)
          }}
        />
      )}
      {g && (
        <details className="match-roster">
          <summary>Danh sách thi đấu của hai đội · {r.live_roster.length} người</summary>
          <div className="duel">
            {sides.map((side) => (
              <div key={side}>
                <b>{name(side)}</b>
                {r.live_roster
                  .filter((p) => p.side === side)
                  .map((p) => (
                    <div key={p.account_id}>{p.display_name}</div>
                  ))}
              </div>
            ))}
          </div>
        </details>
      )}
      {!streamer && live && (
        <div key={g.game.id} className="stack match-live">
          <div className="line lobby-tools">
          <h2>Ván {g.game.game_no}</h2>
          <Lobby game={g.game.id} />
          {r.can_manage && (
            <form
              className="line"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                void send({ type: 'lobby', code: String(new FormData(form).get('code')) }).then((ok) => {
                  if (ok) form.reset()
                })
              }}
            >
              <input
                aria-label="Mã phòng"
                placeholder="Mã phòng"
                name="code"
                autoComplete="off"
                pattern="[a-zA-Z0-9]{1,20}"
                required
              />
              <button>Lưu mã phòng</button>
            </form>
          )}
          </div>
        </div>
      )}
      {!live && advanced && <Advanced>{advanced}</Advanced>}
    </fieldset>
    {live && (
      <LiveGame streamer={streamer} advanced={advanced}
        key={g.game.id}
        r={r}
        t={t}
        g={g}
        blocked={running > 0}
        send={send}
        saveLineup={saveLineup}
        forfeit={forfeit}
        focusLineup={focusLineup}
        onEntering={(open) => {
          hostAction.current = Date.now()
          setEnteringGame(open ? g.game.id : null)
        }}
        globalBanEnabled={globalBanEnabled}
        onGlobalBanChange={toggleGlobalBan}
        onStage={setOnStage}
      />
    )}
    <fieldset disabled={running>0||!openingEnabled} className="cup stack tournament-desk">
      {!r.can_read_games && <p>Bạn chưa có quyền xem chi tiết các ván đấu.</p>}
      {!live && forfeit}
      {[...r.completed_games, ...r.cancelled_games].map((game) => (
        <details className="plate" key={game.game.id}>
          <summary>
            Ván {game.game.game_no} · {game.game.winner ? name(game.game.winner) + ' thắng' : 'Đã hủy'}
          </summary>
          <Snapshot g={game} blue={blueTeamOf(r, game.game.game_no)} name={name} />
        </details>
      ))}
    </fieldset>
    </>
  )
  return source ? (
    <Suspense fallback={<div className="cup"><Loading reload={q.reload} /></div>}>
      <BroadcastProvider
        key={t.id}
        target={target}
        initialRoomId={r.room_id}
        mockSource={source}
        step={roomStep(r, preparedAfter === r.completed_games.length, enteringGame === g?.game.id)}
        refreshKey={r.room_id + ':' + r.version}
        hostActionRef={hostAction}
        roomSwapSides={r.game_sides ? blue === 'b' : null}
      >
        {page}
      </BroadcastProvider>
    </Suspense>
  ) : page
}
