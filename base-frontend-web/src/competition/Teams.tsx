import { useDecision } from '../components/ui/useDecision'
import { useEffect, useState } from 'react'
import { ArtBackdrop } from '../components/domain/ArtBackdrop'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import type { CommunitySnapshot } from '../api/communityTypes'
import { useData } from './useData'
import { Crest, Member, Loading } from './Shared'
import { statusText, type Team, type Action } from './types'

export function Teams({ snap, locked = false }: { snap: CommunitySnapshot; locked?: boolean }) {
  const {state} = useLocation()
  const [params, set] = useSearchParams(),
    [filter, search] = useState(''),
    [mine, onlyMine] = useState(false)
  const q = useData('teams:' + snap.id, (api) => api.directory(snap.id), 30000)
  const review = useDecision(snap.id + ':' + snap.version)
  if (!q.data) return <Loading {...q} />
  const { teams, requests } = q.data,
    me = q.actor?.id
  const own = teams.find((x) => x.members.some((p) => p.account_id === me))
  const team = teams.find((x) => x.id === params.get('team'))
  const list = teams.filter((x) => (!mine || x === own) && x.name.toLowerCase().includes(filter.toLowerCase()))
  const back = () => set({ tab: 'teams' }, {state})
  return (
    <fieldset disabled={q.busy} className="cup stack">
      {review.panel}
      <div className="line">
        <Link to={'/tournaments?community=' + snap.id}>Giải của cộng đồng ↗</Link>
        {team && <button onClick={back}>← Danh sách đội</button>}
      </div>
      {team ? (
        <Manage key={team.id + me} x={locked ? {...team,can_manage:false} : team} back={back} community={snap.name} command={q.command} />
      ) : (
        <>
          <div className="line">
            <input
              type="search"
              aria-label="Tìm đội"
              placeholder="Tìm đội theo tên"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            {own && (
              <button aria-pressed={mine} onClick={() => onlyMine(!mine)}>
                Đội của tôi
              </button>
            )}
          </div>
          {own && !mine && !filter && <section className="journey-focus">
            <div><small>ĐỘI CỦA TÔI · {own.can_manage ? 'Đội trưởng' : 'Thành viên'}</small>
              <h2>{own.name}</h2><p>{own.members.length}/10 thành viên</p>
            </div>
            <button onClick={() => set({tab:'teams', team:own.id}, {state})}>{own.can_manage ? 'Quản lý đội' : 'Xem đội hình'}</button>
          </section>}
          {!own && !locked && <p>Để gia nhập một đội, hãy liên hệ đội trưởng để được thêm vào danh sách.</p>}
          {!locked && !own && !requests.some((r) => r.requester_id === me && r.status === 'pending') && (
            <details className="plate">
              <summary>+ Đề nghị thành lập đội</summary>
              <Identity
                submit="Gửi yêu cầu"
                send={(name, logo) => q.command({ type: 'request_team', community_id: snap.id, name, logo })}
              />
            </details>
          )}
          {requests
            .filter((r) => r.requester_id === me || r.status === 'pending')
            .map((r) => (
              <article className="plate stack" key={r.id}>
                <div className="line">
                  <Crest name={r.name} url={r.logo} />
                  <b>{r.name}</b>
                  {statusText[r.status]} ·{' '}
                  {snap.members.find((p) => p.user_id === r.requester_id)?.display_name || 'Cựu thành viên'}{' '}
                  {r.reason}
                </div>
                {!locked && snap.my_role !== 'member' && r.status === 'pending' && (
                  <div className="line">
                    <button
                      onClick={() => q.command({ type: 'review_team', request_id: r.id, decision: 'approve' })}
                    >
                      Duyệt đội
                    </button>
                    <button
                      onClick={async () => {
                        const reason = await review.ask({title:'Từ chối thành lập ' + r.name + '?',body:'Người đề nghị sẽ thấy lý do từ chối.',action:'Từ chối yêu cầu',reason:true})
                        if (reason !== null)
                          void q.command({ type: 'review_team', request_id: r.id, decision: 'reject', reason })
                      }}
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </article>
            ))}
          {!list.length && <p>Không có đội phù hợp.</p>}
          {list.map((x) => (
            <button key={x.id} className="line plate" onClick={() => set({ tab: 'teams', team: x.id }, {state})}>
              <Crest name={x.name} url={x.logo} team={x.id} />
              <span>
                <b>
                  {x.name} {x === own && '· Đội của tôi'}
                </b>
                <small>Đội trưởng · {x.members.find((p) => p.account_id === x.captain_id)?.display_name}</small>
              </span>
              <strong className="ml-auto">{x.members.length}/10 ›</strong>
            </button>
          ))}
        </>
      )}
    </fieldset>
  )
}
function Identity({
  x,
  submit,
  send,
}: {
  x?: Team
  submit: string
  send: (name: string, logo: string) => Promise<unknown>
}) {
  const [version, review] = useState(x?.version)
  const stale = x && x.version !== version
  const [name, rename] = useState(x?.name ?? '')
  const [logo, changeLogo] = useState(x?.logo ?? '')
  const tag = name.trim().split(/\s+/).map(word => word[0]).join('').slice(0,4).toUpperCase()
  return (
    <form
      className={x ? 'stack' : 'team-application'}
      onSubmit={(e) => {
        e.preventDefault()
        if (stale) return
        const f = new FormData(e.currentTarget)
        void send(String(f.get('name')).trim(), String(f.get('logo')).trim()).then(result => {
          if (result && x) review(x.version + 1)
        })
      }}
    >
      <label>
        Tên đội
        <input name="name" required pattern=".*\S.*" maxLength={80} value={name} onChange={e=>rename(e.target.value)} />
      </label>
      <label>
        Liên kết biểu trưng
        <input type="url" pattern="https://.+" name="logo" value={logo} onChange={e=>changeLogo(e.target.value)} placeholder="https://…" />
      </label>
      {stale && <div role="alert">Đội vừa thay đổi · {x.name} · {x.logo}
        <button type="button" onClick={()=>review(x.version)}>Đã kiểm tra, giữ bản sửa</button>
      </div>}
      <button className="gold" disabled={stale}>{submit}</button>
      <div className="team-poster tq-art-panel">
        <ArtBackdrop placement="team-create"/>
        <Crest name={name.trim() || 'Đội'} url={logo.startsWith('https://')?logo:undefined}/>
        <strong>{name.trim() || 'Tên đội tuyển'}</strong>
        <span>{tag || 'Mã viết tắt'} · {x ? 'Xem trước nhận diện' : 'Chờ chủ cộng đồng duyệt'}</span>
      </div>
    </form>
  )
}
type Command = ReturnType<typeof useData>['command']
function Manage({
  x,
  back,
  command,
  community,
}: {
  x: Team
  back: () => void
  command: Command
  community: string
}) {
  const base = { team_id: x.id, version: x.version }
  const [confirm, set] = useState('')
  const decision = useDecision(x.id + ':' + x.version)
  const action = async (type: 'kick_member' | 'appoint_captain', account_id: string, name: string) => {
    const kick = type === 'kick_member'
    if (await decision.ask({
      title: kick ? 'Loại ' + name + ' khỏi ' + x.name + '?' : 'Trao quyền đội trưởng cho ' + name + '?',
      body: kick ? 'Thay đổi áp dụng cho đội hiện tại và có thể ảnh hưởng danh sách giải chưa khóa.' : 'Bạn sẽ trở thành thành viên và mất quyền quản lý đội.',
      action: kick ? 'Loại khỏi đội' : 'Bàn giao đội trưởng', danger: true
    }) !== null) await command({ ...base, type, account_id })
  }
  return (
    <>
      {decision.panel}
      <header className="hero line">
        <Crest name={x.name} url={x.logo} team={x.id} />
        <div>
          <small>{community}</small>
          <h2>{x.name}</h2>
          {x.members.length}/10 thành viên
        </div>
      </header>
      {x.can_manage && (
        <>
          <details className="plate">
            <summary>Chỉnh sửa đội</summary>
            <Identity
              x={x}
              submit="Lưu thay đổi"
              send={(name, logo) => command({ ...base, type: 'edit_team', name, logo })}
            />
          </details>
          {x.members.length < 10 ? (
            <details className="plate">
              <summary>Thêm thành viên</summary>
              <Search x={x} command={command} />
            </details>
          ) : (
            <p>Đội đã đủ 10 thành viên.</p>
          )}
        </>
      )}
      {x.members.map((p) => (
        <div key={p.account_id} className="line spread">
          <Member p={p} />
          {x.can_manage && !p.captain && (
            <div className="line">
              <button onClick={() => action('appoint_captain', p.account_id, p.display_name)}>Trao quyền</button>
              <button onClick={() => action('kick_member', p.account_id, p.display_name)}>Loại</button>
            </div>
          )}
        </div>
      ))}
      <section className="journey-focus"><div><small>ĐỘI HÌNH HIỆN TẠI</small>
        <p>{x.members.length < 5 ? 'Cần bổ sung ' + (5-x.members.length) + ' người trước khi thi đấu.' : 'Đội đã có ít nhất 5 người.'} Danh sách đã chốt trong giải được lưu riêng.</p>
        </div><Link to="/tournaments?filter=REGISTRATION_OPEN">Tìm giải đang nhận đội →</Link>
      </section>
      <Link to={'/tournaments?team=' + x.id}>Xem các giải đã xếp đội ↗</Link>
      {x.can_manage && (
        <details className="plate">
          <summary className="text-danger">Giải thể đội</summary>
          <label>
            Nhập chính xác tên đội để giải thể. Thành tích cũ vẫn được giữ.
            <input value={confirm} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            disabled={confirm !== x.name}
            onClick={async () => {
              if (await command({ ...base, type: 'dissolve_team', confirm_name: confirm })) back()
            }}
          >
            Xác nhận giải thể
          </button>
        </details>
      )}
    </>
  )
}
function Search({ x, command }: { x: Team; command: Command }) {
  const [term, set] = useState('')
  const [query, search] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => search(term.trim()), 300)
    return () => clearTimeout(timer)
  }, [term])
  const q = useData('search:' + x.id + ':' + query + ':' + x.version, (api) => query ? api.search(x.id, query) : Promise.resolve([]), 0)
  return (
    <div className="stack">
      <input
        aria-label="Tìm thành viên"
        placeholder="Tên hoặc tài khoản"
        value={term}
        onChange={(e) => set(e.target.value)}
      />
      <p>Tìm người theo tên hoặc tài khoản. Việc thêm người không thay đổi danh sách đã khóa.</p>
      {!query || query !== term.trim() ? null : !q.data ? (
        <Loading {...q} />
      ) : q.data.length ? (
        q.data.map((p) => (
          <div key={p.account_id} className="line spread">
            <Member p={p} />
            {p.current_team_id ? (
              'Đã có đội'
            ) : (
              <button
                onClick={() =>
                  command({
                    type: 'add_member',
                    account_id: p.account_id,
                    team_id: x.id,
                    version: x.version,
                  } satisfies Action)
                }
              >
                Thêm
              </button>
            )}
          </div>
        ))
      ) : (
        'Không tìm thấy thành viên.'
      )}
    </div>
  )
}
