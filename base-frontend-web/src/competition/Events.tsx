import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useCommunityActor, useCommunityList } from '../components/domain/community/useCommunity'
import { loginHref } from '../components/layout/nav'
import { PageHeader } from '../components/layout/PageHeader'
import { useData } from './useData'
import { Crest, Loading, Member, Persona } from './Shared'
import { defaultCup } from '../brand/defaults'
import {
  formats,
  scopes,
  states,
  statusText,
  teamName,
  when,
  localDate,
  isOver,
  type EventData,
  type Settings,
  type Admin,
} from './types'
import { Bracket } from './Bracket'
import { useToast } from '../context/AppContext'
import { DATA_SOURCE } from '../api'
import { createFixture, deleteFixture } from './api'
import { ArtBackdrop, type ArtPlacement } from '../components/domain/ArtBackdrop'
import { FeatureOff } from '../components/domain/FeatureOff'
import { featureOn, useAppConfig } from '../platform/store'

const eventArt: Record<EventData['state'], ArtPlacement> = {
  DRAFT: 'tournament-ready',
  REGISTRATION_OPEN: 'tournament-registration',
  REGISTRATION_CLOSED: 'tournament-ready',
  READY: 'tournament-ready',
  IN_PROGRESS: 'tournament-live',
  COMPLETED: 'tournament-completed',
  CANCELLED: 'tournament-ready',
}
const formatOn = (format: Settings['format']) => featureOn(({ SE: 'se', DE: 'de', GROUP_KNOCKOUT: 'gk' } as const)[format])
/** The current format stays listed so an existing tournament can still be saved unchanged. */
const formatOptions = (current?: Settings['format']) =>
  (Object.keys(formats) as Settings['format'][]).filter((k) => k === current || formatOn(k)).map((k) => <option value={k} key={k}>{formats[k]}</option>)

function Banner({ t, placement, sizes }: { t: Pick<EventData,'banner'>; placement: ArtPlacement; sizes?: string }) {
  const [failed, setFailed] = useState('')
  return /^https?:\/\//.test(t.banner) && failed !== t.banner ? (
    <div className="tq-art" aria-hidden="true">
      <img alt="" referrerPolicy="no-referrer" src={t.banner} onError={() => setFailed(t.banner)} />
    </div>
  ) : (
    <ArtBackdrop placement={placement} sizes={sizes} priority={placement === 'tournament'} />
  )
}
export function Tournaments({ featured = false }: { featured?: boolean }) {
  const [params] = useSearchParams(),
    community = params.get('community'),
    team = params.get('team')
  const q = useData('events', (api) => api.events(), 10000)
  const { settings } = useAppConfig()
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
          <PageHeader art="tournaments" title="Giải đấu"
            description="Tìm giải, đăng ký đội và theo dõi lịch thi đấu."
            actions={can && settings.cup && (
              <Link className="gold" to={'/tournaments/new' + (community ? '?community=' + community : '')}>
                + Tạo giải đấu
              </Link>
            )}
          />
          <Persona />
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
            <Link className="hero tq-event-card" data-active={['IN_PROGRESS','REGISTRATION_OPEN'].includes(t.state)} key={t.id} to={'/tournaments/' + t.id}>
              <div className="tq-card-cover tq-art-panel">
                <Banner t={t} placement={featured ? 'tournament-feature' : eventArt[t.state]} sizes="(max-width: 640px) 100vw, 35vw" />
                <small className="tq-event-state" data-state={t.state}>{states[t.state]}</small>
                <h2>{t.name}</h2>
              </div>
              <div className="tq-event-meta">
                <small>{[list?.find((c) => c.id === t.community_id)?.name, formats[t.format]].filter(Boolean).join(' · ')}</small>
                <p>{when(t.starts_at)} {t.graph && ' · ' + t.graph.count + ' đội'}{t.can_manage && ' · Bạn tổ chức'}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
const steps = ['Thông tin giải', 'Thể thức', 'Lịch và điều lệ', 'Xác nhận']
export function Editor({ t, save, organizer, community }: {
  t?: EventData; save: (s: Settings) => unknown; organizer?: ReactNode; community?: string
}) {
  const { notify } = useToast()
  const [format, set] = useState<Settings['format']>(() => t?.format ?? (Object.keys(formats) as Settings['format'][]).find(formatOn) ?? 'SE')
  const [step, go] = useState(0)
  const [review, setReview] = useState<Settings>()
  const [points, setPoints] = useState(String(t?.points_per_win ?? 3))
  const locked = useRef(false)
  function move(index: number, form: HTMLFormElement, target?: HTMLElement) {
    go(index)
    requestAnimationFrame(() => {
      const field = target ?? form.querySelector<HTMLElement>('[data-step="'+index+'"] input, [data-step="'+index+'"] select, [data-step="'+index+'"] textarea, [data-step="'+index+'"] h2')
      field?.focus()
      if (target) (target as HTMLInputElement).reportValidity()
    })
  }
  return (
    <form
      className={t ? 'plate stack' : 'event-wizard'}
      noValidate={!t}
      onSubmit={async (e) => {
        e.preventDefault()
        if (locked.current) return
        const form = e.currentTarget
        if (!t) {
          const invalid = form.querySelector<HTMLElement>('input:invalid,textarea:invalid,select:invalid')
          if (invalid) {
            move(Number(invalid.closest<HTMLElement>('[data-step]')?.dataset.step), form, invalid)
            return
          }
        }
        const f = new FormData(e.currentTarget),
          get = (k: string) => String(f.get(k) ?? '').trim(),
          date = (k: string) => (get(k) ? new Date(get(k)).toISOString() : null)
        const points_per_win = format === 'GROUP_KNOCKOUT' ? Number(get('points')) : null
        if ((!t && step >= 2 || t) && get('ends_at') && get('starts_at') && get('ends_at') < get('starts_at')) {
          if (!t) move(2, form, form.querySelector<HTMLInputElement>('[name=ends_at]')!)
          notify('Ngày kết thúc phải từ ngày bắt đầu trở đi.')
          return
        }
        if (
          t?.graph &&
          (format !== t.format || points_per_win !== t.points_per_win) &&
          !confirm('Thay đổi sẽ xóa sơ đồ và đóng các phòng đã chuẩn bị. Tiếp tục?')
        )
          return
        const settings: Settings = {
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
        }
        if (!t && step < 3) {
          setReview(settings)
          move(step + 1, form)
          return
        }
        locked.current = true
        try {
          const error = await save(settings)
          if (!t && error instanceof Error) {
            const reason = error.message
            if (/points_per_win|format_check|scope_check/.test(reason)) move(1, form)
            else if (/starts_at|ends_at|date\/time|timestamp/.test(reason)) move(2, form)
            else if (/NOT_FOUND|NOT_MEMBER|MANAGER|NOT_ALLOWED|name_check/.test(reason)) move(0, form)
          }
        } finally { locked.current = false }
      }}
    >
      {!t && <ol className="wizard-steps">{steps.map((label,i) =>
        <li key={label} aria-current={i===step?'step':undefined}><b>0{i+1}</b> {label}</li>)}</ol>}
      <div data-step="0" hidden={!t && step!==0}>
      {organizer}
      <label>Tên giải
        <input name="name" maxLength={120} required pattern=".*\S.*" defaultValue={t?.name} />
      </label>
      <label>Ảnh bìa
        <input type="url" name="banner" pattern="https://.+" defaultValue={t?.banner} placeholder="https://" />
      </label>
      <label>Giới thiệu
        <textarea name="description" defaultValue={t?.description} />
      </label>
      </div>
      <div className="tiles" data-step="1" hidden={!t && step!==1}>
        <label>Phạm vi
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
            {formatOptions(t?.format)}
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
              value={points}
              onChange={e=>setPoints(e.target.value)}
            />
          </label>
        )}
      </div>
      <div data-step="2" hidden={!t && step!==2}>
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
      </div>
      {!t && step===3 && review && <section data-step="3">
        <h2 tabIndex={-1}>Kiểm tra bản nháp</h2>
        {[ [community,review.name,review.description], [formats[format],scopes[review.scope],review.points_per_win && review.points_per_win + ' điểm mỗi trận thắng'],
           [review.registration_ends_at && 'Hạn đăng ký ' + when(review.registration_ends_at), when(review.starts_at),review.ends_at && when(review.ends_at),review.rules] ].map((values,i)=>
          <button type="button" key={i} onClick={e=>move(i,e.currentTarget.form!)}>
            <b>{steps[i]} · Sửa</b><p>{values.filter(Boolean).join(' · ')}</p>
          </button>)}
        <div className="creation-preview tq-art-panel">
          <Banner t={review} placement="tournament-create"/>
          <strong>{review.name}</strong><span>{formats[format]} · {when(review.starts_at)}</span>
        </div>
      </section>}
      <div className="line">
        {!t && step>0 && <button type="button" onClick={e=>move(step-1,e.currentTarget.form!)}>Quay lại</button>}
        <button type="submit" className="gold">{t ? 'Lưu thay đổi' : step===3 ? 'Tạo bản nháp' : 'Tiếp tục'}</button>
      </div>
    </form>
  )
}
export function CreateTournament() {
  const [params] = useSearchParams()
  const { cup, se, de, gk } = useAppConfig().settings
  if (!cup || !(se || de || gk)) return <FeatureOff title="Tạo giải đấu" art="tournament-create" back={['/tournaments', 'Xem các giải đấu']} />
  return DATA_SOURCE === 'mock' && params.get('fixture') === '1' ? <CreateMockTournament /> : <CreateCommunityTournament />
}
function CreateMockTournament() {
  const q = useData('create-mock', async () => true, 60000)
  const nav = useNavigate()
  return (
    <div className="cup creation-scene">
      <PageHeader art="tournament-create" title="Tạo giải đấu" description="Chọn thể thức thi đấu và số đội tham dự." />
      <Link to="/tournaments/new">Quay lại tạo bản nháp</Link>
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
    <fieldset disabled={q.busy} className="cup"><div className="creation-scene">
      <PageHeader art="tournament-create" title="Tạo giải đấu" description="Chọn cộng đồng tổ chức và thiết lập giải đấu." />
      {DATA_SOURCE === 'mock' && <Link to="?fixture=1">Tạo giải thử với đội mẫu</Link>}
      <Persona />
      {!options ? (
        <Loading error={error} reload={reload} />
      ) : options.length ? (
        <>
          <Editor community={options.find(c=>c.id===id)?.name ?? options[0].name} organizer={<label>
            Cộng đồng tổ chức
            <select value={id || options[0].id} onChange={(e) => set(e.target.value)}>
              {options.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>}
            save={async (s) => {
              let failure: unknown
              const response = await q.command({
                ...s,
                type: 'create_tournament',
                community_id: options.find((c) => c.id === id)?.id || options[0].id,
              }, error => { failure = error })
              if (response?.result.tournament_id) nav('/tournaments/' + response.result.tournament_id)
              return failure
            }}
          />
        </>
      ) : (
        <p>Bạn cần quản lý một cộng đồng để tổ chức giải.</p>
      )}
    </div></fieldset>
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
  const t = q.data?.state === 'CANCELLED' ? { ...q.data, can_manage: false } : q.data
  if (!t) return <Loading {...q} />
  const token = new URLSearchParams(hash.slice(1)).get('invite') || ''
  const tab =
    (params.get('view') === 'admin' && !t.can_manage ? null : params.get('view')) ||
    (t.graph ? 'bracket' : token ? 'teams' : 'overview')
  const send = (a: Admin) => q.command({ ...a, tournament_id: t.id, version: t.version })
  const approved = t.registrations.filter((r) => r.status === 'approved')
  const admin = t.can_manage && !isOver(t)
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      notify('Đã sao chép')
    } catch {
      notify('Không thể sao chép. Hãy kiểm tra quyền truy cập bộ nhớ tạm.')
    }
  }
  return (
    <fieldset className="cup stack" data-view={tab} disabled={q.busy}>
      <PageHeader art={<Banner t={t} placement="tournament" />} title={t.name}
        variant={tab === 'overview' ? 'cover' : 'desk'}
        eyebrow={list?.find((c) => c.id === t.community_id)?.name}
        description={`${formats[t.format]} · ${scopes[t.scope]}`}
        meta={<b>{states[t.state]} · {approved.length} đội</b>}
      />
      {t.champion_team_id && <h2 className="line champion-title"><img className="size-12 object-contain" alt="" src={defaultCup(t.id)}/> Vô địch
        <Crest name={teamName(t,t.champion_team_id)} url={approved.find(r=>r.team_id===t.champion_team_id)?.team_logo} team={t.champion_team_id}/>
        {teamName(t, t.champion_team_id)}</h2>}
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
          {t.state === 'CANCELLED' && <p role="status">Giải này đã bị hủy. Lịch sử thi đấu vẫn xem được.</p>}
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
            {!t.matches.some(m=>m.room_id) && ['READY', 'REGISTRATION_CLOSED'].includes(t.state) && (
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
          {!t.locked_at && !t.matches.some(m=>m.room_id) && (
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
                <Crest name={r.team_name} url={r.team_logo} team={r.team_id} />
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
