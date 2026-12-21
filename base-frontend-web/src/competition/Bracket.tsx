import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../components/ui/Modal'
import { Crest } from './Shared'
import { layout, sourceLabel } from './layout'
import {
  rosterName,
  teamName,
  when,
  localDate,
  type Admin,
  type EventData,
  type Match,
  type Standing,
  type Graph,
  type Source,
} from './types'
import { useData } from './useData'
import { tied } from './mockGraph'
type Query = ReturnType<typeof useData<EventData>>
function label(m: Match) {
  if (m.result_type === 'BYE') return 'Miễn đấu'
  if (m.result_type === 'FORFEIT') return 'Xử thua'
  if (m.finalized_at) return 'Đã kết thúc'
  if (m.room_phase === 'IN_GAME') return 'Đang thi đấu'
  if (m.room_phase === 'BETWEEN_GAMES') return 'Giữa hai ván'
  if (m.series_id) return 'Loạt trận đang diễn ra'
  if (!m.team_a || !m.team_b) return 'Chờ đội'
  return m.room_id ? 'Đã mở phòng' : 'Sẵn sàng'
}
function MatchSummary({ match }: { match: Match }) {
  return (
    <p>
      {label(match)} · BO{match.best_of} · {when(match.scheduled_at)}
      {match.result_type !== 'BYE' && <strong> · Tỉ số {match.score_a} – {match.score_b}</strong>}
    </p>
  )
}

// Only fetch a selected organizer Room when the graph lacks an authoritative phase.
function RoomSummary({ match, roomId }: { match: Match; roomId: string }) {
  const { data } = useData('room:' + roomId, (api) => api.readRoom(roomId))
  const current = data && data.match.node_id === match.node_id &&
    data.match.tournament_id === match.tournament_id &&
    data.match.team_a === match.team_a && data.match.team_b === match.team_b &&
    data.match.score_a >= match.score_a && data.match.score_b >= match.score_b
  return <MatchSummary match={current ? { ...data.match, room_phase: data.phase } : match} />
}

function Ranking({ t, s, q, manage }: { t: EventData; s: Standing; q: Query; manage: boolean }) {
  const { rows, complete, unresolved } = s.standing
  const [ids, set] = useState(rows.map((r) => r.team_id))
  const ordered = ids.map((id) => rows.find((r) => r.team_id === id)!)
  const manual = complete && unresolved && manage
  const showResults = rows.length > 0 && rows.every((row) => row.wins != null && row.losses != null)
  return (
    <section className="plate stack">
      <h3>
        Bảng {s.group} · {complete ? (unresolved ? 'Cần phân hạng' : 'Hai đội đầu đi tiếp') : 'Vòng tròn'}
      </h3>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              {['Hạng', 'Đội', 'Trận', ...(showResults ? ['Thắng', 'Thua'] : []), 'Điểm', 'Hiệu số', 'Đối đầu'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered
              .filter((r) => r?.team_id)
              .map((r, i) => (
                <tr key={r.team_id} className={complete && !unresolved && i < 2 ? 'text-success' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    {teamName(t, r.team_id)}
                    {complete && !unresolved && (i < 2 ? ' · Đi tiếp' : ' · Bị loại')}
                    {manual && i > 0 && tied(ordered[i - 1], r) && (
                      <button
                        aria-label={'Đưa lên ' + teamName(t, r.team_id)}
                        onClick={() => {
                          const next = [...ids]
                          next.splice(i - 1, 2, ids[i], ids[i - 1])
                          set(next)
                        }}
                      >
                        ↑
                      </button>
                    )}
                  </td>
                  <td>{r.played}</td>
                  {showResults && <><td>{r.wins ?? 0}</td><td>{r.losses ?? 0}</td></>}
                  <td>{r.points}</td>
                  <td>{r.difference}</td>
                  <td>{r.h2h}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {manual && (
        <button
          onClick={() =>
            confirm('Chốt thứ hạng và chuyển đội đi tiếp?') && q.run(ids, (api) => api.tie(t, s.group, ids))
          }
        >
          Chốt thứ hạng
        </button>
      )}
    </section>
  )
}
export function Bracket({
  t,
  q,
  send,
  schedule,
}: {
  t: EventData
  q: Query
  send: (a: Admin) => Promise<unknown>
  schedule: boolean
}) {
  const [zoom, scale] = useState(1),
    [show, present] = useState(false),
    [pick, select] = useState(''),
    [id, focus] = useState('')
  const ref = useRef<HTMLDivElement>(null),
    nav = useNavigate()
  const close = useCallback(() => focus(''), [])
  const graph = t.graph!,
    { cards, edges, width, height, top } = layout(graph)
  const approved = t.registrations.filter((r) => r.status === 'approved')
  const matches = new Map(t.matches.map((m) => [m.node_id, m]))
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]))
  const rounds = new Map<string, number>()
  for (const node of graph.nodes) {
    const round = node.id.split('-')[0]
    rounds.set(round, (rounds.get(round) ?? 0) + 1)
  }
  const editable = t.can_manage && !t.locked_at && !show && !schedule
  const m = matches.get(id)
  const place = async (slot: number, team_id: string | null) => {
    if (editable && (await send({ type: 'place', slot: String(slot), team_id }))) select('')
  }
  function side(s: Source, team: string | null | undefined, score: number, winner: boolean, eliminated: boolean, isBye: boolean) {
    const r = approved.find((r) => r.team_id === team)
    const champion = team && team === t.champion_team_id
    const bye = s.kind === 'BYE' || (isBye && !team)
    const name = bye ? 'Miễn đấu (BYE)' : r?.team_name || sourceLabel(s)
    const state = champion
      ? 'champ'
      : eliminated
        ? 'out'
        : winner
          ? 'win'
          : team
            ? 'assigned'
            : bye
              ? 'bye'
              : s.kind === 'INITIAL'
                ? 'empty'
                : 'future'
    return (
      <span className={'side ' + state} title={name + ' · ' + sourceLabel(s)}>
        <Crest name={name} url={r?.team_logo} />
        <span>
          {champion ? '🏆 ' : eliminated ? 'Loại · ' : winner ? '✓ ' : s.kind === 'GROUP_RANK' && team ? '↑ ' : ''}
          {name}
        </span>
        <b>{team ? score : '–'}</b>
      </span>
    )
  }
  function card(match: Match) {
    const n = nodes.get(match.node_id)!
    const out = match.result_type !== 'BYE' && n.stage !== 'GROUP' && (t.format !== 'DE' || n.stage !== 'W')
    const roundSize = rounds.get(n.id.split('-')[0])
    const title =
      n.id === graph.final
        ? 'Chung kết'
        : n.stage === 'L'
          ? 'Nhánh thua'
          : n.stage === 'GROUP'
            ? 'Bảng ' + n.group
            : t.format === 'DE'
              ? 'Nhánh thắng'
              : roundSize === 2
                ? 'Bán kết'
                : roundSize === 4
                  ? 'Tứ kết'
                  : 'Vòng loại'
    return (
      <button
        key={n.id}
        data-live={!!match.room_id && !match.finalized_at}
        className="bout"
        onClick={() => !show && focus(n.id)}
      >
        <small>
          {title} · {n.id.split(':').pop()} · BO{match.best_of}
        </small>
        {side(
          n.sources[0],
          match.team_a,
          match.score_a,
          !!match.winner_id && match.winner_id === match.team_a,
          !!match.loser_id && out && match.loser_id === match.team_a,
          match.result_type === 'BYE',
        )}
        {side(
          n.sources[1],
          match.team_b,
          match.score_b,
          !!match.winner_id && match.winner_id === match.team_b,
          !!match.loser_id && out && match.loser_id === match.team_b,
          match.result_type === 'BYE',
        )}
        <small>
          {label(match)} {match.scheduled_at && ' · ' + when(match.scheduled_at)}
        </small>
      </button>
    )
  }
  const control = (s: Graph['initial'][number]) => {
    const team = t.placements[s.slot]
    return (
      <div className="line" key={s.slot}>
        <button
          className="target"
          aria-pressed={!!team && pick === team}
          data-slot={s.slot}
          draggable={!!team}
          onDragStart={(e) => e.dataTransfer.setData('text/plain', team)}
          onDragOver={(e) => {
            e.preventDefault()
            e.currentTarget.dataset.over = 'true'
          }}
          onDragLeave={(e) => delete e.currentTarget.dataset.over}
          onDrop={(e) => {
            e.preventDefault()
            delete e.currentTarget.dataset.over
            const value = e.dataTransfer.getData('text/plain')
            if (approved.some((r) => r.team_id === value)) void place(s.slot, value)
          }}
          onClick={() => (pick ? place(s.slot, pick) : team && select(team))}
        >
          {s.group && 'Bảng ' + s.group + ' · '}
          {s.slot} · {team ? teamName(t, team) : 'Chọn vị trí'}
        </button>
        {team && (
          <button aria-label={'Gỡ ' + teamName(t, team)} onClick={() => place(s.slot, null)}>
            ×
          </button>
        )}
      </div>
    )
  }
  return (
    <div
      className={'stack ' + (show ? 'broadcast' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') present(false)
      }}
    >
      {show && (
        <h2>
          {t.name} {t.champion_team_id && ' · 🏆 ' + teamName(t, t.champion_team_id)}
        </h2>
      )}
      {editable && (
        <section className="plate stack">
          <h3>
            Xếp đội · {Object.keys(t.placements).length}/{approved.length}
          </h3>
          <p>Kéo đội vào vị trí hoặc chọn đội rồi chọn ô. Chọn ô đã có đội để đổi chỗ.</p>
          <div className="line">
            {approved.map((r) => {
              const captain = r.roster.find((p) => p.account_id === r.captain_id || p.captain)
              const slot = Object.keys(t.placements).find((key) => t.placements[key] === r.team_id)
              return (
                <button
                  draggable
                  className="line"
                  key={r.id}
                  aria-pressed={pick === r.team_id}
                  onClick={() => select(pick === r.team_id ? '' : r.team_id)}
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', r.team_id)}
                >
                  <Crest name={r.team_name} url={r.team_logo} />
                  <span>
                    <strong>{r.team_name}</strong>
                    <small>Đội trưởng · {captain ? rosterName(captain) : 'Chưa có thông tin'}</small>
                    <small>
                      {r.roster.length ? r.roster.length + ' thành viên' : 'Chưa có thông tin đội hình'}
                      {' · '}{slot ? '✓ Vị trí ' + slot : 'Chưa xếp'}
                    </small>
                  </span>
                </button>
              )
            })}
          </div>
          <div className="tiles">{graph.initial.map(control)}</div>
        </section>
      )}
      {t.locked_at && !show && <small>Đã khóa xếp đội từ khi giải bắt đầu.</small>}
      {schedule ? (
        <div className="tiles">
          {[...t.matches].sort((a, b) => (a.scheduled_at || 'z').localeCompare(b.scheduled_at || 'z')).map(card)}
        </div>
      ) : (
        <>
          <div className="line">
            <button onClick={() => scale(Math.max(0.25, zoom - 0.15))}>−</button>
            <button onClick={() => scale(1)}>{Math.round(zoom * 100)}%</button>
            <button onClick={() => scale(Math.min(2, zoom + 0.15))}>+</button>
            <button
              onClick={() =>
                scale(
                  Math.max(
                    0.1,
                    Math.min(2, (ref.current?.clientWidth || 800) / width, (innerHeight * 0.72) / height),
                  ),
                )
              }
            >
              Vừa khung
            </button>
            <button
              onClick={() =>
                ref.current
                  ?.querySelector('[data-live=true]')
                  ?.scrollIntoView({ block: 'center', inline: 'center' })
              }
            >
              Tới phòng mở
            </button>
            <button onClick={() => present(!show)}>{show ? 'Thoát trình chiếu' : 'Trình chiếu'}</button>
          </div>
          {t.standings.map((s) => (
            <div className="stack" key={s.group}>
              <Ranking key={JSON.stringify(s)} t={t} s={s} q={q} manage={!show && t.can_manage} />
              <div className="tiles">
                {graph.nodes.filter((n) => n.group === s.group).map((n) => card(matches.get(n.id)!))}
              </div>
            </div>
          ))}
          <div className="canvas" ref={ref} tabIndex={0}>
            <div style={{ width: width * zoom, height: height * zoom, overflow: 'hidden', marginInline: 'auto' }}>
              <div
                style={{
                  position: 'relative',
                  width,
                  height,
                  transform: 'scale(' + zoom + ')',
                  transformOrigin: 'top left',
                }}
              >
                <svg width={width} height={height} aria-hidden>
                  {edges.map((edge, i) => (
                    <path
                      key={i}
                      d={edge.path}
                      fill="none"
                      stroke={edge.loss ? '#e39770' : '#8298b1'}
                      strokeWidth={2}
                      strokeDasharray={edge.loss ? '5 4' : undefined}
                    />
                  ))}
                </svg>
                {t.format === 'DE' && <b style={{ position: 'absolute', top, left: 8 }}>Nhánh thua · đường đứt</b>}
                {cards.map(({ n, x, y }) => (
                  <div style={{ position: 'absolute', left: x, top: y, width: 264 }} key={n.id}>
                    {card(matches.get(n.id)!)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
      {m && !show && (
        <Modal open onClose={close} title={teamName(t, m.team_a) + ' – ' + teamName(t, m.team_b)}>
          <div className="cup stack">
            {t.can_manage && m.room_id && !m.finalized_at && !m.room_phase ? (
              <RoomSummary match={m} roomId={m.room_id} />
            ) : <MatchSummary match={m} />}
            {graph.nodes.find((n) => n.id === id)?.sources.map((s, i) => <small key={i}>{sourceLabel(s)}</small>)}
            {m.reason && <p>{m.reason}</p>}
            {t.can_manage && !m.finalized_at && (
              <form
                key={JSON.stringify([id, m.best_of, m.scheduled_at])}
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget),
                    date = f.get('date')
                  if (
                    await send({
                      type: 'configure_match',
                      node_id: id,
                      best_of: Number(f.get('bo') || m.best_of),
                      scheduled_at: date ? new Date(String(date)).toISOString() : null,
                    })
                  )
                    close()
                }}
              >
                <label>
                  Thể thức trận
                  <select name="bo" disabled={!!m.series_id} defaultValue={m.best_of}>
                    {[1, 3, 5, 7].map((k) => (
                      <option value={k} key={k}>
                        BO{k}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Giờ đấu
                  <input type="datetime-local" name="date" defaultValue={localDate(m.scheduled_at)} />
                </label>
                <button disabled={q.busy}>Lưu lịch và thể thức</button>
              </form>
            )}
            {m.team_a && m.team_b && (m.room_id || (t.can_manage && !m.finalized_at)) && q.actor && (
              <button
                className="gold"
                disabled={q.busy}
                onClick={async () => {
                  const rid =
                    t.can_manage && !m.finalized_at
                      ? (await q.run(id, (api) => api.open(t.id, id)))?.result
                      : m.room_id
                  if (rid) nav('/tournaments/' + t.id + '/rooms/' + rid)
                }}
              >
                Vào phòng đấu
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
