import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { useCommunityActor, useCommunityList } from '../components/domain/community/useCommunity'
import { loginHref } from '../components/layout/nav'
import { useData } from './useData'
import { Crest, Loading, Member, Persona } from './Shared'
import {
  formats,
  scopes,
  states,
  statusText,
  teamName,
  when,
  localDate,
  type EventData,
  type Settings,
  type Admin,
} from './types'
import { Bracket } from './Bracket'
import { useToast } from '../context/AppContext'
import { DATA_SOURCE } from '../api'
import { createFixture, deleteFixture } from './api'
function Banner({ t }: { t: EventData }) {
  return /^https?:\/\//.test(t.banner) ? (
    <img alt="" referrerPolicy="no-referrer" src={t.banner} className="art" />
  ) : (
    <Trophy aria-hidden className="art" />
  )
}
export function Tournaments({ featured = false }: { featured?: boolean }) {
  const [params] = useSearchParams(),
    community = params.get('community'),
    team = params.get('team')
  const q = useData('events', (api) => api.events(), 10000)
  const { list } = useCommunityList(q.actor)
  const [filter, set] = useState(''),
    [query, search] = useState('')
  const events = q.data?.filter(
    (t) =>
      (!community || community === t.community_id) &&
      (!team || Object.values(t.placements).includes(team)) &&
      (!filter || (filter === 'mine' ? t.can_manage : t.state === filter)) &&
      t.name.toLowerCase().includes(query.toLowerCase()),
  )
  const can = (DATA_SOURCE === 'mock' && q.actor) ||
    list?.some((c) => c.my_role && c.my_role !== 'member' && (!community || c.id === community))
  return (
    <div className="cup stack">
      {!featured && (
        <>
          <div className="line spread">
            <h1>Giải đấu</h1>
            <Persona />
            {can && (
              <Link className="gold" to={'/tournaments/new' + (community ? '?community=' + community : '')}>
                + Tạo giải đấu
              </Link>
            )}
          </div>
          <div className="line">
            <input
              type="search"
              placeholder="Tìm giải đấu"
              aria-label="Tìm giải đấu"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="Trạng thái" onChange={(e) => set(e.target.value)}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(states).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
              <option value="mine">Tôi tổ chức</option>
            </select>
            {(community || team) && <Link to="/tournaments">Xem tất cả giải</Link>}
          </div>
        </>
      )}
      {!events ? (
        <Loading {...q} />
      ) : !events.length ? (
        <p>Chưa có giải phù hợp.</p>
      ) : (
        <div className={featured ? '' : 'tiles'}>
          {events.slice(0, featured ? 1 : events.length).map((t) => (
            <Link className="hero stack" key={t.id} to={'/tournaments/' + t.id}>
              <Banner t={t} />
              <small>
                {list?.find((c) => c.id === t.community_id)?.name} · {formats[t.format]}
              </small>
              <h2>{t.name}</h2>
              <p>
                {when(t.starts_at)} {t.graph && ' · ' + t.graph.count + ' đội'}
              </p>
              <b>{states[t.state]} ↗</b>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
function Editor({ t, save }: { t?: EventData; save: (s: Settings) => void }) {
  const { notify } = useToast()
  const [format, set] = useState<Settings['format']>(t?.format ?? 'SE')
  return (
    <form
      className="plate stack"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget),
          get = (k: string) => String(f.get(k) ?? '').trim(),
          date = (k: string) => (get(k) ? new Date(get(k)).toISOString() : null)
        const points_per_win = format === 'GROUP_KNOCKOUT' ? Number(get('points')) : null
        if (get('ends_at') && get('starts_at') && get('ends_at') < get('starts_at')) {
          notify('Ngày kết thúc phải từ ngày bắt đầu trở đi.')
          return
        }
        if (
          t?.graph &&
          (format !== t.format || points_per_win !== t.points_per_win) &&
          !confirm('Thay đổi sẽ xóa sơ đồ và đóng các phòng đã chuẩn bị. Tiếp tục?')
        )
          return
        save({
          name: get('name'),
          description: get('description'),
          banner: get('banner'),
          rules: get('rules'),
          scope: (get('scope') || t?.scope) as Settings['scope'],
          format,
          points_per_win,
          starts_at: date('starts_at'),
          ends_at: date('ends_at'),
          registration_ends_at: date('registration_ends_at'),
        })
      }}
    >
      <label>
        Tên giải
        <input name="name" maxLength={120} required pattern=".*\S.*" defaultValue={t?.name} />
      </label>
      <div className="tiles">
        <label>
          Phạm vi
          <select name="scope" defaultValue={t?.scope} disabled={!!t?.registrations.length}>
            {Object.entries(scopes).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Thể thức
          <select value={format} onChange={(e) => set(e.target.value as Settings['format'])}>
            {Object.entries(formats).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {format === 'GROUP_KNOCKOUT' && (
          <label>
            Điểm mỗi trận thắng
            <input
              name="points"
              type="number"
              min={1}
              max={1000000}
              required
              defaultValue={t?.points_per_win ?? 3}
            />
          </label>
        )}
      </div>
      <label>
        Ảnh bìa
        <input type="url" name="banner" pattern="https://.+" defaultValue={t?.banner} />
      </label>
      <label>
        Giới thiệu
        <textarea name="description" defaultValue={t?.description} />
      </label>
      <label>
        Điều lệ
        <textarea name="rules" defaultValue={t?.rules} />
      </label>
      <div className="tiles">
        {(['registration_ends_at', 'starts_at', 'ends_at'] as const).map((k, i) => (
          <label key={k}>
            {['Hạn đăng ký', 'Bắt đầu', 'Kết thúc'][i]}
            <input type="datetime-local" name={k} defaultValue={localDate(t?.[k])} />
          </label>
        ))}
      </div>
      <button className="gold">{t ? 'Lưu thay đổi' : 'Tạo bản nháp'}</button>
    </form>
  )
}
export function CreateTournament() {
  return DATA_SOURCE === 'mock' ? <CreateMockTournament /> : <CreateCommunityTournament />
}
function CreateMockTournament() {
  const q = useData('create-mock', async () => true, 60000)
  const nav = useNavigate()
  return (
    <div className="cup stack">
      <h1>Tạo giải đấu</h1>
      <form
        className="plate stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const format = data.get('format') as Settings['format']
          const count = Number(data.get('count'))
          const response = await q.run({ format, count }, async () => createFixture(q.actor, format, count))
          if (response) nav('/tournaments/' + response.result + '?view=bracket')
        }}
      >
        <fieldset disabled={q.busy} className="stack">
          <label>
            Thể thức
            <select name="format" required>
              <option value="SE">Loại trực tiếp</option>
              <option value="DE">Nhánh thắng – Nhánh thua</option>
              <option value="GROUP_KNOCKOUT">Vòng bảng + Loại trực tiếp</option>
            </select>
          </label>
          <label>
            Số đội
            <input name="count" type="number" min={2} step={1} required />
          </label>
          <button className="gold">Tạo giải đấu</button>
        </fieldset>
      </form>
    </div>
  )
}
function CreateCommunityTournament() {
  const [params] = useSearchParams(),
    [id, set] = useState(params.get('community') || ''),
    nav = useNavigate()
  const actor = useCommunityActor(),
    q = useData('create', async () => true, 60000)
  const { list, error, reload } = useCommunityList(actor)
  const options = list?.filter((c) => c.my_role && c.my_role !== 'member')
  return (
    <fieldset disabled={q.busy} className="cup stack">
      <h1>Tạo giải đấu</h1>
      <Persona />
      {!options ? (
        <Loading error={error} reload={reload} />
      ) : options.length ? (
        <>
          <label>
            Cộng đồng tổ chức
            <select value={id || options[0].id} onChange={(e) => set(e.target.value)}>
              {options.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Editor
            save={async (s) => {
              const response = await q.command({
                ...s,
                type: 'create_tournament',
                community_id: options.find((c) => c.id === id)?.id || options[0].id,
              })
              if (response?.result.tournament_id) nav('/tournaments/' + response.result.tournament_id)
            }}
          />
        </>
      ) : (
        <p>Bạn cần quản lý một cộng đồng để tổ chức giải.</p>
      )}
    </fieldset>
  )
}
type Query = ReturnType<typeof useData<EventData>>
function Register({ t, q, token }: { t: EventData; q: Query; token: string }) {
  const { list } = useCommunityList(q.actor)
  const options = list?.filter((c) => c.my_role && (t.scope !== 'INTERNAL' || c.id === t.community_id))
  const [cid, choose] = useState(''),
    [tid, pick] = useState('')
  const community = options?.find((c) => c.id === cid) ?? options?.[0]
  const teams = useData(
    'register:' + community?.id,
    async (api) => (community ? (await api.directory(community.id)).teams.filter((x) => x.can_manage) : []),
    5000,
  )
  const invite = useData(
    'invitation:' + t.id + token,
    async (api) => t.scope !== 'INVITATION' || !!(q.actor && token && (await api.validate(t.id, token))),
    30000,
  )
  const x = teams.data?.find((x) => x.id === tid) ?? teams.data?.[0]
  const reg = t.registrations.find((r) => r.team_id === x?.id)
  const overlap = x?.members.some((p) =>
    t.registrations.some(
      (r) => r.status === 'approved' && r.team_id !== x.id && r.roster.some((m) => m.account_id === p.account_id),
    ),
  )
  if (!q.actor)
    return (
      <Link to={loginHref('login', location.pathname + '?view=teams') + location.hash}>
        Đăng nhập để đăng ký đội
      </Link>
    )
  if (!invite.data) return <p>{invite.error || 'Cần liên kết mời hợp lệ để đăng ký.'}</p>
  return (
    <div className="plate stack">
      <h2>Đăng ký cả đội</h2>
      <div className="line">
        <select
          aria-label="Cộng đồng của đội"
          value={community?.id ?? ''}
          onChange={(e) => choose(e.target.value)}
        >
          {options?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {x && (
          <select aria-label="Đội dự giải" value={x.id} onChange={(e) => pick(e.target.value)}>
            {teams.data?.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {!teams.data ? (
        <Loading {...teams} />
      ) : !x ? (
        <p>Chỉ đội trưởng của đội đủ điều kiện mới đăng ký được.</p>
      ) : (
        <>
          <div className="tiles">
            {x.members.map((p) => (
              <Member key={p.account_id} p={p} />
            ))}
          </div>
          {x.members.length < 5 && <p>Cần bổ sung người để có đủ 5 tuyển thủ khi thi đấu.</p>}
          {overlap && <p role="alert">Có thành viên đã được duyệt cùng đội khác.</p>}
          {reg ? (
            statusText[reg.status]
          ) : (
            <button
              className="gold"
              onClick={() => {
                if (confirm('Xác nhận đăng ký toàn đội ' + x.name + ' dự ' + t.name + '?'))
                  void q.command({
                    type: 'register_team',
                    team_id: x.id,
                    tournament_id: t.id,
                    ...(t.scope === 'INVITATION' ? { token, confirm: true } : {}),
                  })
              }}
            >
              Xác nhận đăng ký đội
            </button>
          )}
        </>
      )}
    </div>
  )
}
export function TournamentDetail() {
  const { slug = '' } = useParams(),
    { hash } = useLocation(),
    [params, set] = useSearchParams()
  const navigate = useNavigate()
  const q = useData('event:' + slug, (api) => api.detail(slug))
  const { list } = useCommunityList(q.actor)
  const { notify } = useToast()
  const t = q.data
  if (!t) return <Loading {...q} />
  const token = new URLSearchParams(hash.slice(1)).get('invite') || ''
  const tab =
    (params.get('view') === 'admin' && !t.can_manage ? null : params.get('view')) ||
    (t.graph ? 'bracket' : token ? 'teams' : 'overview')
  const send = (a: Admin) => q.command({ ...a, tournament_id: t.id, version: t.version })
  const approved = t.registrations.filter((r) => r.status === 'approved')
  const admin = t.can_manage && t.state !== 'COMPLETED'
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      notify('Đã sao chép')
    } catch {
      notify('Không thể sao chép. Hãy kiểm tra quyền truy cập bộ nhớ tạm.')
    }
  }
  return (
    <fieldset className="cup stack" disabled={q.busy}>
      <div className="line spread">
        <Link to="/tournaments">← Giải đấu</Link>
        <Persona />
        {DATA_SOURCE === 'mock' && t.mock_fixture && t.can_manage && (
          <button
            onClick={async () => {
              if (!confirm('Xóa giải thử cùng các đội, phòng và lịch sử ván của giải này?')) return
              if (await q.run(t.id, async () => deleteFixture(q.actor, t.id))) navigate('/tournaments')
            }}
          >
            Xóa giải thử
          </button>
        )}
      </div>
      <header className="hero stack">
        <Banner t={t} />
        <small>
          {list?.find((c) => c.id === t.community_id)?.name} · {formats[t.format]} · {scopes[t.scope]}
        </small>
        <h1>{t.name}</h1>
        <b>
          {states[t.state]} · {approved.length} đội
        </b>
        {t.champion_team_id && <h2>🏆 Vô địch · {teamName(t, t.champion_team_id)}</h2>}
      </header>
      <nav className="line">
        {Object.entries({
          overview: 'Tổng quan',
          teams: 'Đội tham gia',
          ...(t.graph ? { bracket: 'Sơ đồ thi đấu', schedule: 'Lịch thi đấu' } : {}),
          ...(admin ? { admin: 'Quản lý giải' } : {}),
        }).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => navigate({ search: '?view=' + id, hash }, { replace: true })}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 'overview' && (
        <div className="plate stack">
          <p>{t.description}</p>
          <h2>Điều lệ</h2>
          <p>{t.rules || 'Chưa công bố điều lệ.'}</p>
          <div className="line">
            Hạn đăng ký · {when(t.registration_ends_at)} · Bắt đầu · {when(t.starts_at)} · Kết thúc ·{' '}
            {when(t.ends_at)}
          </div>
          {t.state === 'REGISTRATION_OPEN' && (
            <button onClick={() => navigate({ search: '?view=teams', hash })}>Đăng ký đội</button>
          )}
        </div>
      )}
      {tab === 'admin' && admin && (
        <div className="stack">
          <div className="line">
            {t.state === 'DRAFT' && (
              <button className="gold" onClick={() => send({ type: 'publish' })}>
                Công bố và mở đăng ký
              </button>
            )}
            {t.state === 'REGISTRATION_OPEN' && (
              <>
                <button onClick={() => confirm('Đóng đăng ký giải?') && send({ type: 'close_registration' })}>
                  Đóng đăng ký
                </button>
                {t.scope === 'INVITATION' && (
                  <button
                    onClick={async () => {
                      if (!confirm('Tạo liên kết mới sẽ vô hiệu liên kết cũ. Tiếp tục?')) return
                      const r = await send({ type: 'issue_invitation' })
                      if (r?.result.token)
                        await copy(location.origin + location.pathname + '#invite=' + r.result.token)
                    }}
                  >
                    Tạo và sao chép lời mời
                  </button>
                )}
              </>
            )}
            {t.state === 'REGISTRATION_CLOSED' && (
              <button onClick={() => send({ type: 'open_registration' })}>Mở lại đăng ký</button>
            )}
            {['READY', 'REGISTRATION_CLOSED'].includes(t.state) && (
              <button
                className="gold"
                disabled={approved.length < 2}
                onClick={async () => {
                  if (t.graph && !confirm('Tạo lại sẽ xóa vị trí và đóng các phòng đã chuẩn bị. Tiếp tục?')) return
                  if (await send({ type: 'generate' })) set({ view: 'bracket' })
                }}
              >
                {t.graph ? 'Tạo lại sơ đồ' : 'Tạo sơ đồ thi đấu'}
              </button>
            )}
            <button onClick={() => copy(approved.map((r) => r.team_name).join('\n'))}>
              Sao chép đội đã duyệt
            </button>
          </div>
          {!t.locked_at && (
            <details>
              <summary>Chỉnh sửa giải</summary>
              <Editor key={t.version} t={t} save={(s) => send({ ...s, type: 'edit_tournament' })} />
            </details>
          )}
        </div>
      )}
      {tab === 'teams' && t.state === 'REGISTRATION_OPEN' && (
        <Register key={slug + q.actor?.id} t={t} q={q} token={token} />
      )}
      {(tab === 'teams' || tab === 'admin') && (
        <div className="tiles">
          {!t.registrations.length && 'Chưa có đội đăng ký.'}
          {t.registrations.map((r) => (
            <article className="plate stack" key={r.id}>
              <div className="line">
                <Crest name={r.team_name} url={r.team_logo} />
                <b>{r.team_name}</b>
                {statusText[r.status]}
              </div>
              {!!r.roster.length && (
                <details>
                  <summary>{r.roster.length} thành viên</summary>
                  {r.roster.map((p) => (
                    <Member key={p.account_id} p={{ ...p, captain: p.captain ?? p.account_id === r.captain_id }} />
                  ))}
                </details>
              )}
              {admin && !t.graph && r.status === 'pending' && (
                <div className="line">
                  <button
                    onClick={() =>
                      send({ type: 'review_registration', registration_id: r.id, decision: 'approve' })
                    }
                  >
                    Duyệt đăng ký
                  </button>
                  <button
                    onClick={() => {
                      const reason = prompt('Lý do từ chối')
                      if (reason !== null)
                        void send({
                          type: 'review_registration',
                          registration_id: r.id,
                          decision: 'reject',
                          reason,
                        })
                    }}
                  >
                    Từ chối
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {t.graph && ['bracket', 'schedule'].includes(tab) && (
        <Bracket
          key={t.id + t.graph_version + q.actor?.id}
          t={t}
          q={q}
          schedule={tab === 'schedule'}
          send={send}
        />
      )}
    </fieldset>
  )
}
