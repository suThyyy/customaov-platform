import { Suspense, lazy, useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { openingEnabled, pendingContract } from './eligibility'
import { Studio } from '../broadcast/Broadcast'
import { BROADCAST_V2_ENABLED } from '../broadcast/v2/flags'
import { buildTournamentBroadcastSource } from '../broadcast/v2/control/sourceAdapters'

const ControlPanelV2 = lazy(() =>
  import('../broadcast/v2/control/ControlPanel').then((m) => ({ default: m.ControlPanel })),
)
import { RoomStage } from '../components/domain/RoomStage'
import { matchLabel } from './types'
import { heroesRoomV2 } from '../api/roomModes'
import type { GameAssignment, GameLane, Side } from '../api/supabase/series'
import { LANES } from '../components/domain/room-modes/roomFlow'
import { Modal } from '../components/ui/Modal'
import { Crest, Loading, Member, Persona } from './Shared'
import { useData, type Api } from './useData'
import { teamName, threshold, when, type Room, type Game, type Starter, type EventData } from './types'
type Op = Parameters<Api['play']>[1]
type Send = (a: Op) => Promise<unknown>
const sides = ['a', 'b'] as const
function Preparation({ r, t, send }: { r: Room; t: EventData; send: Send }) {
  const [line, set] = useState(r.preparation.players)
  const edit = r.preparation.editable
  function change(p: Starter) {
    const copy = line.filter((x) => x.account_id !== p.account_id && (x.side !== p.side || x.slot !== p.slot))
    set(p.account_id ? [...copy, p] : copy)
  }
  return (
    <>
      <div className="duel selection-board">
        {sides.map((side) => {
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
function Snapshot({ g, send }: { g: Game; send?: Send }) {
  const catalog = useData('heroes', async () => (send ? heroesRoomV2() : []), 60000)
  const [draft, update] = useState<GameAssignment[]>(g.game.assignments || [])
  function change(member_id: string, hero: string | null, lane: GameLane | null) {
    update([...draft.filter((p) => p.member_id !== member_id), { member_id, hero, lane }])
  }
  return (
    <>
      <div className="duel snapshot-board">
        {sides.map((side) => (
          <div className="plate stack" key={side}>
            <h3>{side === 'a' ? 'Bên xanh' : 'Bên đỏ'}</h3>
            {g.roster.players
              .filter((p) => p.team === side)
              .map((p) => {
                const a = (send ? draft : g.game.assignments || []).find((x) => x.member_id === p.member_id)
                return (
                  <div key={p.member_id} className="line">
                    <Member game p={{ ...p, account_id: p.account_id ?? p.member_id, captain: !!p.captain }} />
                    {send ? (
                      <>
                        <select
                          aria-label={'Tướng của ' + p.display_name}
                          value={a?.hero || ''}
                          onChange={(e) => change(p.member_id, e.target.value || null, a?.lane || null)}
                        >
                          <option value="">Tướng</option>
                          {catalog.data?.map((h) => <option key={h}>{h}</option>)}
                        </select>
                        <select
                          aria-label={'Đường của ' + p.display_name}
                          value={a?.lane || ''}
                          onChange={(e) =>
                            change(p.member_id, a?.hero || null, (e.target.value || null) as GameLane | null)
                          }
                        >
                          <option value="">Đường</option>
                          {LANES.map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <small>
                        {a?.hero || 'Tướng: Chưa có dữ liệu'} · {LANES.find(([k]) => k === a?.lane)?.[1] || 'Đường: Chưa có dữ liệu'}
                      </small>
                    )}
                  </div>
                )
              })}
          </div>
        ))}
      </div>
      {send && (
        <button
          onClick={() =>
            send({
              type: 'assign',
              players: draft.some((p) => p.hero || p.lane) ? g.roster.players.map(
                (p) =>
                  draft.find((d) => d.member_id === p.member_id) ?? {
                    member_id: p.member_id,
                    hero: null,
                    lane: null,
                  },
              ) : [],
            })
          }
        >
          Lưu tướng và đường
        </button>
      )}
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
  const q = useData('room:' + roomId, async (api) => {
    const r = await api.readRoom(roomId)
    const t = await api.detail(slug)
    if (!t.matches.some((m) => m.room_id === roomId)) throw Error('STALE_GRAPH')
    return { r, t }
  })
  const back = <Link to={'/tournaments/' + slug + '?view=bracket'}>← Sơ đồ thi đấu</Link>
  if (!q.data)
    return (
      <div className="cup">
        {back}
        <Loading {...q} />
      </div>
    )
  const { t } = q.data,
    r = t.state === 'CANCELLED' ? { ...q.data.r, can_manage: false } : q.data.r,
    m = r.match,
    g = r.active_game
  const send: Send = (a) => q.run([roomId, r.version, a], (api, id) => api.play(r, a, id))
  const name = (s: Side) => teamName(t, s === 'a' ? m.team_a : m.team_b)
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
  return (
    <>
    <fieldset disabled={q.busy||!openingEnabled} className="cup stack tournament-desk">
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
      {r.can_manage && (
        BROADCAST_V2_ENABLED ? (
          <Suspense fallback={null}>
            <ControlPanelV2
              key={t.id}
              target={{ tournamentId: t.id }}
              initialRoomId={r.room_id}
              mockSource={buildTournamentBroadcastSource(t, r)}
            />
          </Suspense>
        ) : (
          <Studio key={r.room_id} input={{room:r.room_id,title:t.name+' · '+m.node_id,bo:m.best_of,
            game:g?.game.game_no??r.completed_games.length,blue:r.official_score.a,red:r.official_score.b,playing:!!g,
            winner:g?null:r.completed_games.at(-1)?.game.winner,a:stageTeam('a'),b:stageTeam('b'),cup:t}}/>
        )
      )}
      <RoomStage title={t.name + ' · BO' + m.best_of}
        phase={matchLabel({ ...m, room_phase: r.phase })} live={r.phase === 'IN_GAME' && !m.finalized_at}
        seriesLabel={`BO${m.best_of}` + (g ? ' · Ván ' + g.game.game_no : '')}
        score={r.official_score.a + ' – ' + r.official_score.b} blue={stageTeam('a')} red={stageTeam('b')} />
      {!m.finalized_at && !['IN_GAME', 'CLOSED'].includes(r.phase) && (
        <Preparation
          key={JSON.stringify([r.room_id, r.version, r.preparation, r.live_roster.map((p) => p.account_id)])}
          r={r}
          t={t}
          send={send}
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
      {g && r.can_read_games && (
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
          <Snapshot g={g} send={r.can_manage ? send : undefined} />
          {r.can_manage && (
            <div className="line match-outcome">
            {forfeit}
            <form
              className="line"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget),
                  winner = f.get('winner') as Side
                if (confirm('Xác nhận ' + name(winner) + ' thắng ván này?'))
                  void send({
                    type: 'result',
                    game_id: g.game.id,
                    winner,
                    match_id: String(f.get('match')).trim() || null,
                    confirm: true,
                  })
              }}
            >
              <input name="match" placeholder="Mã trận (nếu có)" aria-label="Mã trận" />
              <select name="winner" required aria-label="Đội thắng">
                <option value="">Đội thắng</option>
                {sides.map((s) => (
                  <option key={s} value={s}>
                    {name(s)}
                  </option>
                ))}
              </select>
              <button className="gold">Xác nhận kết quả</button>
            </form>
            </div>
          )}
        </div>
      )}
      {!r.can_read_games && <p>Bạn chưa có quyền xem chi tiết các ván đấu.</p>}
      {(!g || !r.can_read_games) && forfeit}
      {[...r.completed_games, ...r.cancelled_games].map((game) => (
        <details className="plate" key={game.game.id}>
          <summary>
            Ván {game.game.game_no} · {game.game.winner ? name(game.game.winner) + ' thắng' : 'Đã hủy'}
          </summary>
          <Snapshot g={game} />
        </details>
      ))}
    </fieldset>
    </>
  )
}
