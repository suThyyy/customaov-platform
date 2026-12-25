import { useDecision } from '../components/ui/useDecision'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Modal } from '../components/ui/Modal'
import { Crest } from './Shared'
import { openingEnabled, pendingContract, rosterErrors } from './eligibility'
import { cardHeight, cardWidth, layout, sourceLabel } from './layout'
import {
  matchLabel as label,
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
import type { useData } from './useData'
import { tied } from './mockGraph'
type Query = ReturnType<typeof useData<EventData>>

function MatchSummary({ match }: { match: Match }) {
  return (
    <p>
      {label(match)} · BO{match.best_of} · {when(match.scheduled_at)}
      {match.result_type !== 'BYE' && <strong> · Tỉ số {match.score_a} – {match.score_b}</strong>}
    </p>
  )
}


function Ranking({ t, s, q, manage }: { t: EventData; s: Standing; q: Query; manage: boolean }) {
  const { rows, complete, unresolved } = s.standing
  const [ids, set] = useState(rows.map((r) => r.team_id))
  const ordered = ids.map((id) => rows.find((r) => r.team_id === id)!)
  const decision = useDecision(t.id + ':' + t.version)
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
      {decision.panel}
      {manual && (
        <button
          onClick={async () => {
            if (await decision.ask({title:'Chốt thứ hạng bảng ' + s.group + '?',body:ids.map(id=>teamName(t,id)).join(' → ') + '. Hai đội đầu sẽ đi tiếp.',action:'Chốt thứ hạng'}) !== null)
              await q.run(ids, (api) => api.tie(t, s.group, ids))
          }}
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
  const [manualZoom, scale] = useState<number | 'fit'>(),
    [fit, setFit] = useState(1),
    [show, present] = useState(false),
    [pick, select] = useState(''),
    [query, search] = useState(''),
    [phase, filter] = useState('')
  const location = useLocation()
  const id = new URLSearchParams(location.search).get('match') ?? ''
  const decision = useDecision(JSON.stringify([t.id,t.version,t.can_manage,id]))
  const stage = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const exit = () => { if (!document.fullscreenElement) present(false) }
    document.addEventListener('fullscreenchange',exit)
    return () => document.removeEventListener('fullscreenchange',exit)
  }, [])
  const ref = useRef<HTMLDivElement>(null),
    nav = useNavigate()
  const focus = useCallback((node: string) => {
    const params = new URLSearchParams(location.search)
    if (node) params.set('match',node)
    else params.delete('match')
    nav({search:params.toString(),hash:location.hash},{replace:true,state:location.state})
  }, [location,nav])
  const close = useCallback(() => focus(''), [focus])
  const graph = t.graph!,
    { cards, edges, width, height, top } = layout(graph)
  const approved = t.registrations.filter((r) => r.status === 'approved')
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || typeof ResizeObserver === 'undefined') return
    function measure() {
      if (!canvas?.clientWidth) return
      const offset = canvas.getBoundingClientRect().top + (show ? 0 : window.scrollY)
      const available = Math.max(innerHeight * .44, innerHeight - offset - 16)
      canvas.style.setProperty('--canvas-height', available + 'px')
      setFit(Math.min((canvas.clientWidth - 2) / width, available / height))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(canvas)
    if (canvas.parentElement) observer.observe(canvas.parentElement)
    window.addEventListener('resize',measure)
    return () => { observer.disconnect(); window.removeEventListener('resize',measure) }
  }, [width, height, show, schedule])
  const zoom = manualZoom === 'fit' ? Math.min(2, fit) : manualZoom ?? Math.max(.8, Math.min(1.65, fit))
  const [follow,track]=useState('')
  const [round,chooseRound]=useState('')
  const groupOf=(id:string)=>id.split(':').at(-1)!.split('-')[0]
  const stages=[...new Set(cards.map(c=>groupOf(c.n.id)))]
  const involves=(m?:Match)=>!!follow && (m?.team_a===follow||m?.team_b===follow)
  const matches = new Map(t.matches.map((m) => [m.node_id, m]))
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]))
  const rounds = new Map<string, number>()
  for (const node of graph.nodes) {
    const round = node.id.split('-')[0]
    rounds.set(round, (rounds.get(round) ?? 0) + 1)
  }
  const opened=t.matches.some(x=>x.room_id)
  const issues=t.can_manage&&!opened?rosterErrors(t):[]
  if (t.can_manage && !opened && graph.initial.some(s => !t.placements[s.slot])) {
    issues.unshift('Xếp đủ đội vào tất cả vị trí ban đầu trước khi mở phòng đầu tiên.')
  }
  const editable = t.can_manage && !opened && !t.locked_at && !show && !schedule
  const m = matches.get(id)
  const results = t.matches.filter(match =>
    [match.node_id,teamName(t,match.team_a),teamName(t,match.team_b)].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    && (!schedule || !phase || label(match) === phase))
    .sort((a,b) => (a.scheduled_at || 'z').localeCompare(b.scheduled_at || 'z'))
  const day = (match: Match) => match.scheduled_at ? new Date(match.scheduled_at).toLocaleDateString('vi-VN') : 'Chưa xếp lịch'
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
        <Crest name={name} url={r?.team_logo} team={r?.team_id} />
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
        data-final={n.id === graph.final}
        data-follow={involves(match)}
        aria-description={involves(match) ? 'Trận của đội đang theo dõi' : undefined}
        data-live={match.room_phase === 'IN_GAME' && !match.finalized_at && !match.result_type}
        data-open={!!match.room_id && !match.finalized_at && !match.result_type && match.room_phase !== null &&
          (!match.room_phase || ['OPEN', 'PREPARING', 'BETWEEN_GAMES', 'IN_GAME'].includes(match.room_phase))}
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
          {involves(match) && '★ '}{label(match)} {match.scheduled_at && ' · ' + when(match.scheduled_at)}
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
      ref={stage}
      className={'stack ' + (show ? 'broadcast' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') present(false)
      }}
    >
      {decision.panel}
      {id && !m && <p role="status">Trận không còn trong sơ đồ hiện tại. <button onClick={close}>Quay lại</button></p>}
      {!show && <div className="line">
        <input type="search" placeholder="Tên đội hoặc mã trận" aria-label="Tìm trận" value={query} onChange={e => search(e.target.value)}/>
        {schedule && <select aria-label="Trạng thái trận" value={phase} onChange={e=>filter(e.target.value)}>
          <option value="">Mọi trạng thái</option>{[...new Set(t.matches.map(label))].map(value=><option key={value}>{value}</option>)}
        </select>}
        {!results.length && <span>Không có trận phù hợp.</span>}
        {!schedule && query.trim() && results.map(match=><button key={match.node_id} onClick={()=>focus(match.node_id)}>
          {match.node_id.split(':').pop()} · {teamName(t,match.team_a)} – {teamName(t,match.team_b)}
        </button>)}
      </div>}
      {show && (
        <h2>
          {t.name} {t.champion_team_id && ' · 🏆 ' + teamName(t, t.champion_team_id)}
        </h2>
      )}
      {editable && (
        <details className="plate" open={Object.keys(t.placements).length<approved.length}>
          <summary>
            Xếp đội · {Object.keys(t.placements).length}/{approved.length}
          </summary>
          <p>Kéo đội vào vị trí hoặc chọn đội rồi chọn ô. Chọn ô đã có đội để đổi chỗ.</p>
          <div className="line">
            {approved.filter(r=>!Object.values(t.placements).includes(r.team_id)).map((r) => {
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
                  <Crest name={r.team_name} url={r.team_logo} team={r.team_id} />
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
        </details>
      )}
      {t.locked_at && !show && <small>Đã khóa xếp đội. BTC vẫn có thể điều hành từng trận.</small>}
      {!t.locked_at && opened && !show && <small role="status">Giải đã có phòng nhưng máy chủ chưa xác nhận khóa. Tạm ngừng xếp đội.</small>}
      {schedule ? (
        <div className="stack">
          {[...new Set(results.map(day))].map(date => <section key={date} className="stack">
            <h3>{date}</h3><div className="tiles">{results.filter(match=>day(match)===date).map(card)}</div>
          </section>)}
        </div>
      ) : (
        <>
          <div className="line bracket-tools">
            <select aria-label="Theo dõi đội" value={follow} onChange={e=>track(e.target.value)}>
              <option value="">Đường đi của đội</option>
              {approved.map(r=><option key={r.id} value={r.team_id}>{r.team_name}</option>)}
            </select>
            <button onClick={() => scale(Math.max(0.25, zoom - 0.15))}>−</button>
            <button onClick={() => scale(1)}>{Math.round(zoom * 100)}%</button>
            <button onClick={() => scale(Math.min(2, zoom + 0.15))}>+</button>
            <button onClick={() => scale('fit')}>
              Vừa khung
            </button>
            <button
              onClick={() =>
                ref.current
                  ?.querySelector('[data-open=true]')
                  ?.scrollIntoView({ block: 'center', inline: 'center' })
              }
            >
              Tới phòng mở
            </button>
            {document.fullscreenEnabled && <button onClick={async () => {
              if (document.fullscreenElement) await document.exitFullscreen()
              else try { await stage.current?.requestFullscreen(); present(true) } catch { present(true) }
            }}>Toàn màn hình</button>}
            <button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); present(!show) }}>{show ? 'Thoát trình chiếu' : 'Trình chiếu'}</button>
          </div>
          {t.standings.map((s) => (
            <div className="stack" key={s.group}>
              <Ranking key={JSON.stringify(s)} t={t} s={s} q={q} manage={!show && t.can_manage} />
              <div className="tiles">
                {graph.nodes.filter((n) => n.group === s.group).map((n) => card(matches.get(n.id)!))}
              </div>
            </div>
          ))}
          <div className="round-view">
            <select aria-label="Chọn vòng" value={round||stages[0]} onChange={e=>chooseRound(e.target.value)}>
              {stages.map(s=><option key={s} value={s}>{s==='GF'?'Chung kết':s.startsWith('L')?'Nhánh thua':t.format==='DE'?'Nhánh thắng':'Vòng đấu'} · {s}</option>)}
            </select>
            {cards.filter(c=>groupOf(c.n.id)===(round||stages[0])).map(c=>card(matches.get(c.n.id)!))}
          </div>
          <div className="canvas" ref={ref} tabIndex={0} aria-label="Sơ đồ thi đấu"
            onPointerDown={e=>{
              if(e.pointerType!=='mouse'||e.button!==0||(e.target as Element).closest('button'))return
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={e=>{
              if(e.pointerType==='mouse' && e.currentTarget.hasPointerCapture(e.pointerId))
                e.currentTarget.scrollBy(-e.movementX,-e.movementY)
            }}>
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
                      stroke={involves(matches.get(edge.from))&&involves(matches.get(edge.to))?'var(--color-gold)':edge.loss ? '#e39770' : '#8298b1'}
                      strokeWidth={involves(matches.get(edge.from))&&involves(matches.get(edge.to))?4:2}
                      strokeDasharray={edge.loss ? '5 4' : undefined}
                    />
                  ))}
                </svg>
                {t.format === 'DE' && <b style={{ position: 'absolute', top, left: 8 }}>Nhánh thua · đường đứt</b>}
                {cards.map(({ n, x, y }) => (
                  <div style={{ position: 'absolute', left: x, top: y, width: cardWidth, height: cardHeight }} key={n.id}>
                    {card(matches.get(n.id)!)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
      {m && !show && (
        <Modal open placement="sheet" onClose={close} title={teamName(t, m.team_a) + ' – ' + teamName(t, m.team_b)}>
          <div className="cup stack">
            <MatchSummary match={m} />
            {graph.nodes.find((n) => n.id === id)?.sources.map((s, i) => <small key={i}>{sourceLabel(s)}</small>)}
            {t.can_manage&&m.reason && <p>{m.reason}</p>}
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
            {t.can_manage&&!m.room_id&&!m.finalized_at&&<>
              {!openingEnabled&&<p role="alert">{pendingContract}</p>}
              {!opened&&<p>Mở phòng đầu tiên sẽ chốt danh sách và nhánh của toàn giải, kể cả các đội chưa đấu.</p>}
              {issues.map((issue,i)=><p role="alert" key={i}>{issue}</p>)}
            </>}
            {m.team_a && m.team_b && (m.room_id || (t.can_manage && !m.finalized_at)) && q.actor && (
              <button
                className="gold"
                disabled={q.busy||(!m.room_id&&(!openingEnabled||!!issues.length))}
                onClick={async () => {
                  if (!opened && !m.room_id && await decision.ask({
                    title:'Mở phòng và khóa sơ đồ toàn giải?',
                    body:<><b>{t.name} · {teamName(t,m.team_a)} – {teamName(t,m.team_b)}</b>
                      <p>Khi mở phòng thành công, hệ thống chốt danh sách thi đấu của toàn bộ {approved.length} đội. Bạn sẽ không thể xếp lại đội hoặc tạo lại sơ đồ.</p></>,
                    action:'Mở phòng và khóa'
                  }) === null) return
                  const rid =
                    t.can_manage && !m.finalized_at && !m.room_id
                      ? (await q.run(id, (api) => api.open(t.id, id)))?.result
                      : m.room_id
                  if (rid) nav('/tournaments/' + t.id + '/rooms/' + rid, {state:{fromSchedule:schedule,match:id}})
                }}
              >
                {m.room_id ? 'Vào phòng đấu' : 'Mở phòng đấu'}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
