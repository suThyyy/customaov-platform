import { useDecision } from '../components/ui/useDecision'
import { Modal } from '../components/ui/Modal'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useCommunityActor, useCommunityList } from '../components/domain/community/useCommunity'
import { loginHref } from '../components/layout/nav'
import { PageHeader } from '../components/layout/PageHeader'
import { useData } from './useData'
import { Crest, Loading, Member, Persona } from './Shared'
import { defaultCup } from '../brand/defaults'
import {
  matchLabel,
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
import { Banner } from './TournamentList'
import { FeatureOff } from '../components/domain/FeatureOff'
import { featureOn, useAppConfig } from '../platform/store'

const formatOn = (format: Settings['format']) => featureOn(({ SE: 'se', DE: 'de', GROUP_KNOCKOUT: 'gk' } as const)[format])
/** The current format stays listed so an existing tournament can still be saved unchanged. */
const formatOptions = (current?: Settings['format']) =>
  (Object.keys(formats) as Settings['format'][]).filter((k) => k === current || formatOn(k)).map((k) => <option value={k} key={k}>{formats[k]}</option>)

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
  const decision = useDecision(String(t?.version))
  const [base, reviewVersion] = useState(t?.version)
  const stale = base !== t?.version
  const [dateError, showDateError] = useState('')
  const [preview, change] = useState({name:t?.name ?? '',banner:t?.banner ?? ''})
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
      onChange={e => {
        const input = e.target
        if (!(input instanceof HTMLInputElement)) return
        if (input.name === 'name' || input.name === 'banner') change(old => ({...old,[input.name]:input.value}))
      }}
      noValidate={!t}
      onSubmit={async (e) => {
        e.preventDefault()
        if (locked.current || stale) return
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
          showDateError('Ngày kết thúc phải từ ngày bắt đầu trở đi.')
          notify('Ngày kết thúc phải từ ngày bắt đầu trở đi.')
          return
        }
        showDateError('')
        if (
          t?.graph &&
          (format !== t.format || points_per_win !== t.points_per_win) &&
          await decision.ask({title:'Xóa sơ đồ của ' + t.name + '?',body:'Đổi thể thức hoặc điểm sẽ xóa vị trí, đóng các phòng chuẩn bị và đưa giải về trạng thái đã đóng đăng ký.',action:'Lưu và xóa sơ đồ',danger:true}) === null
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
          if (t && error && !(error instanceof Error)) reviewVersion(t.version + 1)
          if (!t && error instanceof Error) {
            const reason = error.message
            if (/points_per_win|format_check|scope_check/.test(reason)) move(1, form)
            else if (/starts_at|ends_at|date\/time|timestamp/.test(reason)) move(2, form)
            else if (/NOT_FOUND|NOT_MEMBER|MANAGER|NOT_ALLOWED|name_check/.test(reason)) move(0, form)
          }
        } finally { locked.current = false }
      }}
    >
      {decision.panel}
      {stale && t && <section role="alert" className="plate stack">
        <b>Giải vừa thay đổi. Bản sửa của bạn vẫn được giữ.</b>
        <p>{t.name} · {formats[t.format]} · {scopes[t.scope]} · {when(t.starts_at)}</p>
        <p>{t.description} {t.rules}</p>
        <p>{t.banner} · Hạn đăng ký {when(t.registration_ends_at)} · Kết thúc {when(t.ends_at)} {t.points_per_win && '· ' + t.points_per_win + ' điểm mỗi trận thắng'}</p>
        <button type="button" onClick={() => reviewVersion(t.version)}>Đã kiểm tra, giữ bản sửa của tôi</button>
      </section>}
      {!t && <ol className="wizard-steps">{steps.map((label,i) =>
        <li key={label} aria-current={i===step?'step':undefined}><b>0{i+1}</b> {label}</li>)}</ol>}
      <div data-step="0" hidden={!t && step!==0}>
      {!t && <div className="creation-preview tq-art-panel"><Banner t={preview} placement="tournament-create"/>
        <strong>{preview.name || 'Tên giải đấu'}</strong><span>{community} · Bản nháp chưa công khai</span>
      </div>}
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
          {!!t?.registrations.length && <small>Đã có đơn đăng ký nên không thể đổi phạm vi.</small>}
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
        <div className="journey-focus"><div><small>{formats[format]}</small>
          <p>{format === 'SE' ? 'Tứ kết → Bán kết → Chung kết · Thua một trận sẽ bị loại.' :
            format === 'DE' ? 'Nhánh thắng ↘ Nhánh thua → Chung kết · Đội thua ở nhánh thắng còn cơ hội đi tiếp.' :
            'Vòng bảng → Xếp hạng → Loại trực tiếp · Hai đội đầu mỗi bảng đi tiếp.'}</p>
        </div></div>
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
      {dateError && <p role="alert">{dateError}</p>}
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
        <button type="submit" disabled={stale} className="gold">{t ? 'Lưu thay đổi' : step===3 ? 'Tạo bản nháp' : 'Tiếp tục'}</button>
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
            <select value={options.find(c => c.id === id)?.id ?? options[0].id} onChange={(e) => set(e.target.value)}>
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
function Register({ t, q, token, groups }: { t: EventData; q: Query; token: string; groups: ReturnType<typeof useCommunityList> }) {
  const { list } = groups
  const options = list?.filter((c) => c.my_role && (t.scope !== 'INTERNAL' || c.id === t.community_id))
  const [cid, choose] = useState(''),
    [tid, pick] = useState('')
  const community = options?.find((c) => c.id === cid) ?? options?.[0]
  const teams = useData(
    'register:' + community?.id,
    async (api) => (community ? (await api.directory(community.id)).teams.filter((x) => x.can_manage) : []),
    0,
  )
  const invite = useData(
    'invitation:' + t.id + token,
    async (api) => t.scope !== 'INVITATION' || !!(q.actor && token && (await api.validate(t.id, token))),
    0,
  )
  const x = teams.data?.find((x) => x.id === tid) ?? teams.data?.[0]
  const decision = useDecision(JSON.stringify([q.actor?.id,t.version,x?.id,x?.version,token]))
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
  if (invite.data === undefined && !invite.error) return <p role="status">Đang kiểm tra điều kiện đăng ký…</p>
  if (!invite.data) return <div role="alert">{invite.error || 'Cần liên kết mời hợp lệ. Hãy xin liên kết mới từ BTC.'} <button onClick={invite.reload}>Kiểm tra lại</button></div>
  if (!list) return <Loading error={groups.error} reload={groups.reload}/>
  if (!community) return <p>{t.scope === 'INTERNAL' ? 'Giải chỉ nhận đội thuộc cộng đồng tổ chức.' : 'Bạn cần tham gia cộng đồng trước.'} <Link to={t.scope === 'INTERNAL' ? '/communities/'+t.community_id : '/communities'}>Xem cộng đồng →</Link></p>
  return (
    <div className="plate stack">
      {decision.panel}
      <h2>Đăng ký cả đội</h2>
      <p>{scopes[t.scope]} · {t.registration_ends_at ? 'Hạn đăng ký ' + when(t.registration_ends_at) : 'Giải đang nhận đội'}</p>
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
        <p>Chỉ đội trưởng của đội đủ điều kiện mới đăng ký được. <Link to={'/communities/'+community.id+'?tab=teams'}>Xem hoặc đề nghị lập đội →</Link></p>
      ) : (
        <div className="registration-grid">
          <div className="tiles">
            {x.members.map((p) => (
              <Member key={p.account_id} p={p} />
            ))}
          </div>
          <aside className="registration-checks">
          <div className="journey-focus"><div><small>KIỂM TRA TRƯỚC KHI GỬI</small>
            <p>✓ Bạn là đội trưởng · Đúng phạm vi · {x.members.length} thành viên</p>
            <p>Đội hình hiện tại có thể thay đổi trước khi chốt. BTC kiểm tra trùng người khi duyệt.</p>
            <Link to={'/communities/'+community.id+'?tab=teams&team='+x.id}>Quản lý đội hình →</Link>
          </div></div>
          {x.members.length < 5 && <p>Cần bổ sung người để có đủ 5 tuyển thủ khi thi đấu.</p>}
          {overlap && <p role="alert">Có thành viên đã được duyệt cùng đội khác.</p>}
          {reg ? (
            <p role="status">{reg.status === 'pending' ? 'Đã gửi đăng ký ' + reg.team_name + ' · Đang chờ BTC xét duyệt' : statusText[reg.status]}</p>
          ) : (
            <button
              className="gold"
              onClick={async () => {
                if (await decision.ask({title:'Gửi ' + x.name + ' dự ' + t.name + '?',action:'Gửi đăng ký',
                  body:<><p>{x.members.map(p=>p.display_name).join(' · ')}</p><p>Đơn sẽ được chuyển đến BTC để xét duyệt.</p></>}) !== null)
                  await q.run({ type:'register_team', team:x.id, tournament:t.id, version:x.version }, async (api, commandId) => {
                    const fresh = (await api.directory(community.id)).teams.find(team => team.id === x.id)
                    if (!fresh?.can_manage || fresh.version !== x.version) {
                      teams.reload()
                      throw new Error('STALE_VERSION')
                    }
                    return api.command({
                    type: 'register_team',
                    team_id: x.id,
                    tournament_id: t.id,
                    ...(t.scope === 'INVITATION' ? { token, confirm: true } : {}),
                    },commandId)
                  }, () => { if (t.scope === 'INVITATION') invite.reload() })
              }}
            >
              Xác nhận đăng ký đội
            </button>
          )}
          </aside>
        </div>
      )}
    </div>
  )
}
const eventDelay = (t: EventData) => isOver(t) ? 0 : t.can_manage || t.state === 'IN_PROGRESS' ? 10000 : 30000

export function TournamentDetail() {
  const { slug = '' } = useParams(),
    { hash, state } = useLocation(),
    [params] = useSearchParams()
  const navigate = useNavigate()
  const q = useData('event:' + slug, (api) => api.detail(slug), eventDelay)
  const groups = useCommunityList(q.actor)
  const { list } = groups
  const decision = useDecision(JSON.stringify([slug,q.actor?.id,q.data?.version,q.error,params.get('view')]))
  const [selected, inspect] = useState('')
  const closeDetails = useCallback(() => inspect(''), [])
  const [status, filter] = useState('')
  const [query, search] = useState('')
  const { notify } = useToast()
  const t = q.data && isOver(q.data) ? { ...q.data, can_manage: false } : q.data
  if (!t) return <Loading {...q} />
  const token = new URLSearchParams(hash.slice(1)).get('invite') || ''
  const requested = params.get('view')
  const tab = requested && (['overview','teams'].includes(requested) ||
    (t.graph && ['bracket','schedule'].includes(requested)) || (requested === 'admin' && t.can_manage && !isOver(t)))
    ? requested : token ? 'teams' : 'overview'
  function view(target: string) {
    const next = new URLSearchParams(params)
    next.set('view',target)
    next.delete('match')
    navigate({search:next.toString(), hash},{state})
  }
  const send = (a: Admin) => q.command({ ...a, tournament_id: t.id, version: t.version })
  const approved = t.registrations.filter((r) => r.status === 'approved')
  const admin = t.can_manage && !isOver(t)
  const selectedTeam = t.registrations.find(r=>r.id===selected)
  const pending = t.registrations.filter(r => r.status === 'pending')
  const visible = t.registrations.filter(r => (!status || r.status === status) && r.team_name.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')))
  const ready = t.matches.filter(m => !m.finalized_at && !m.result_type && m.team_a && m.team_b)
    .sort((a,b) => (a.scheduled_at || 'z').localeCompare(b.scheduled_at || 'z'))
  const next = ready.find(m => m.room_phase === 'IN_GAME') ?? ready.find(m => m.room_id) ?? ready[0]
  const mine = q.actor && t.registrations.find(r => r.captain_id === q.actor?.id)
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      notify('Đã sao chép')
    } catch {
      notify('Không thể sao chép. Hãy kiểm tra quyền truy cập bộ nhớ tạm.')
    }
  }
  return (
    <div className="min-w-0">
    {q.error && <Loading error={q.error} reload={q.reload}/>}
    <fieldset className="cup stack" data-view={tab} disabled={q.busy || !!q.error}>
      {decision.panel}
      <PageHeader art={<Banner t={t} placement="tournament" />} title={t.name}
        variant={tab === 'overview' ? 'cover' : 'desk'}
        eyebrow={list?.find((c) => c.id === t.community_id)?.name}
        description={`${formats[t.format]} · ${scopes[t.scope]}`}
        meta={<b>{states[t.state]} · {approved.length} đội</b>}
      />
      {t.state === "COMPLETED" && t.champion_team_id && <h2 className="line champion-title"><img className="size-12 object-contain" alt="" src={defaultCup(t.id)}/> Vô địch
        <Crest name={teamName(t,t.champion_team_id)} url={approved.find(r=>r.team_id===t.champion_team_id)?.team_logo} team={t.champion_team_id}/>
        {teamName(t, t.champion_team_id)}</h2>}
      <div className="line spread">
        <Link to={"/tournaments"+(state?.listSearch?.startsWith("?") ? state.listSearch : "")}>← Giải đấu</Link>
        <Persona />
        {DATA_SOURCE === 'mock' && t.mock_fixture && t.state !== 'CANCELLED' && q.data?.can_manage && (
          <button
            onClick={async () => {
              if (await decision.ask({title:'Xóa giải thử ' + t.name + '?',body:'Toàn bộ đội mẫu, phòng và lịch sử ván của giải sẽ bị xóa.',action:'Xóa giải thử',danger:true}) === null) return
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
            onClick={() => view(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 'overview' && (
        <div className="plate stack">
          {t.state === 'CANCELLED' && <p role="status">Giải này đã bị hủy. Lịch sử thi đấu vẫn xem được.</p>}
          {admin && <button onClick={() => view('admin')}>Điều hành giải · {pending.length} đơn chờ</button>}
          {t.state === 'REGISTRATION_OPEN' && <section className="journey-focus">
            <div><small>{mine ? statusText[mine.status] : 'ĐANG NHẬN ĐỘI'}</small>
              <h2>{mine?.team_name || (t.registration_ends_at ? 'Hạn đăng ký ' + when(t.registration_ends_at) : 'Đăng ký tham gia giải')}</h2>
              <p>Đội trưởng gửi danh sách. Mỗi tuyển thủ chỉ được duyệt vào một đội trong giải.</p>
            </div><button className="gold" onClick={() => view('teams')}>{mine ? 'Xem đơn' : 'Đăng ký đội'}</button>
          </section>}
          {t.graph && <section className="journey-focus"><div>
            <small>{isOver(t) ? 'LỊCH SỬ THI ĐẤU' : next ? matchLabel(next) : 'SƠ ĐỒ THI ĐẤU'}</small>
            {next && !isOver(t) && <><h2>{teamName(t,next.team_a)} – {teamName(t,next.team_b)}</h2>
              <p>BO{next.best_of} · {when(next.scheduled_at)} · Tỉ số {next.score_a} – {next.score_b}</p></>}
            {ready.filter(m=>m!==next && m.scheduled_at && !isOver(t)).slice(0,2).map(m =>
              <p key={m.node_id}>{when(m.scheduled_at)} · {teamName(t,m.team_a)} – {teamName(t,m.team_b)}</p>)}
          </div><button className="gold" onClick={() => {
            if (next && !isOver(t)) {
              const target = new URLSearchParams(params)
              target.set('view','bracket')
              target.set('match',next.node_id)
              navigate({search:target.toString(),hash},{state})
            } else view('bracket')
          }}>{isOver(t) ? 'Xem kết quả' : next ? 'Xem trận' : 'Xem sơ đồ'}</button></section>}
          <p>{t.description}</p>
          <h2>Điều lệ</h2>
          <p>{t.rules || 'Chưa công bố điều lệ.'}</p>
          <div className="line">
            Hạn đăng ký · {when(t.registration_ends_at)} · Bắt đầu · {when(t.starts_at)} · Kết thúc ·{' '}
            {when(t.ends_at)}
          </div>

        </div>
      )}
      {tab === 'admin' && admin && (
        <div className="stack">
          <section className="journey-focus"><div>
            <small>BAN TỔ CHỨC · {states[t.state]}</small>
            <h2>{t.state === 'DRAFT' ? 'Kiểm tra nội dung trước khi công bố' : t.graph ?
              t.locked_at ? 'Sơ đồ đã khóa · Điều hành từng trận' : 'Kiểm tra vị trí và đội hình trước khi mở phòng' :
              pending.length ? pending.length + ' đơn chờ xét duyệt' :
              t.state === 'REGISTRATION_OPEN' ? 'Theo dõi đăng ký và đóng đơn khi sẵn sàng' :
              approved.length < 2 ? 'Cần ít nhất hai đội đã duyệt để tạo sơ đồ' : 'Sẵn sàng tạo sơ đồ'}</h2>
            <p>{approved.length} đội đã duyệt · {pending.length} đơn chờ · {t.registrations.length-approved.length-pending.length} từ chối</p>
            {t.graph && <p>{Object.keys(t.placements).length}/{t.graph.initial.length} vị trí đã xếp</p>}
          </div>
          {t.graph ? <button onClick={() => view('bracket')}>Đi tới sơ đồ</button> :
            pending.length > 0 && <button onClick={() => { filter('pending'); search(''); document.getElementById('registrations')?.scrollIntoView() }}>Xét duyệt đăng ký</button>}
          </section>
          <div className="line">
            {t.state === 'DRAFT' && (
              <button className="gold" onClick={() => send({ type: 'publish' })}>
                Công bố và mở đăng ký
              </button>
            )}
            {t.state === 'REGISTRATION_OPEN' && (
              <>
                <button onClick={async () => { if (await decision.ask({title:'Đóng đăng ký ' + t.name + '?',body:'Đội mới sẽ không gửi được đơn. Có thể mở lại trước khi tạo sơ đồ.',action:'Đóng đăng ký'}) !== null) await send({type:'close_registration'}) }}>
                  Đóng đăng ký
                </button>
                {t.scope === 'INVITATION' && (
                  <button
                    onClick={async () => {
                      if (await decision.ask({title:'Đổi liên kết mời của ' + t.name + '?',body:'Liên kết cũ sẽ hết hiệu lực ngay.',action:'Tạo liên kết mới'}) === null) return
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
            {!t.locked_at && !t.matches.some(m=>m.room_id) && ['READY', 'REGISTRATION_CLOSED'].includes(t.state) && (
              <button
                className="gold"
                disabled={approved.length < 2}
                onClick={async () => {
                  if (t.graph && await decision.ask({title:'Tạo lại sơ đồ ' + t.name + '?',body:'Các vị trí sẽ bị xóa và phòng đã chuẩn bị sẽ đóng.',action:'Tạo lại sơ đồ',danger:true}) === null) return
                  if (await send({ type: 'generate' })) view('bracket')
                }}
              >
                {t.graph ? 'Tạo lại sơ đồ' : 'Tạo sơ đồ thi đấu'}
              </button>
            )}
            <button onClick={() => copy(approved.map((r) => r.team_name).join('\n'))}>
              Sao chép đội đã duyệt
            </button>
          </div>
          {(t.locked_at || t.matches.some(m=>m.room_id)) && <p>Không thể sửa thiết lập hoặc tạo lại sơ đồ sau khi đã mở phòng.</p>}
          {!t.locked_at && !t.matches.some(m=>m.room_id) && (
            <details>
              <summary>Chỉnh sửa giải</summary>
              <Editor key={t.id + q.actor?.id} t={t} save={(s) => send({ ...s, type: 'edit_tournament' })} />
            </details>
          )}
        </div>
      )}
      {tab === 'teams' && t.state === 'REGISTRATION_OPEN' && (
        <Register key={slug + q.actor?.id} t={t} q={q} token={token} groups={groups} />
      )}
      {(tab === 'teams' || tab === 'admin') && <div id="registrations" className="line scroll-mt-24">
        <input type="search" aria-label="Tìm đội đăng ký" placeholder="Tìm đội đăng ký" value={query} onChange={e => search(e.target.value)}/>
        <button aria-pressed={!status} onClick={()=>filter('')}>Tất cả ({t.registrations.length})</button>
        {Object.entries(statusText).map(([k,label]) => {
          const count = t.registrations.filter(r=>r.status === k).length
          return (admin || count > 0) && <button key={k} aria-pressed={status===k} onClick={()=>filter(k)}>{label} ({count})</button>
        })}
      </div>}
      {(tab === 'teams' || tab === 'admin') && (
        <div className="tiles">
          {!t.registrations.length && 'Chưa có đội đăng ký.'}
          {!!t.registrations.length && !visible.length && <p>Không có đội phù hợp bộ lọc.</p>}
          {visible.map((r) => (
            <article className="plate stack" key={r.id}>
              <div className="line">
                <Crest name={r.team_name} url={r.team_logo} team={r.team_id} />
                <b>{r.team_name}</b>
                {statusText[r.status]}
              </div>
              {!!r.roster.length && <button onClick={()=>inspect(r.id)}>Xem đội hình · {r.roster.length} thành viên</button>}
              {admin && r.roster.length < 5 && <p>Cần kiểm tra danh sách trước khi mở phòng.</p>}
              {admin && r.status === 'pending' && approved.some(a=>a.roster.some(p=>r.roster.some(m=>p.account_id===m.account_id))) && <p role="alert">Trùng tuyển thủ với đội đã duyệt.</p>}
              {admin && !t.graph && ['REGISTRATION_OPEN','REGISTRATION_CLOSED'].includes(t.state) && r.status === 'pending' && (
                <div className="line">
                  <button
                    onClick={() =>
                      send({ type: 'review_registration', registration_id: r.id, decision: 'approve' })
                    }
                  >
                    Duyệt đăng ký
                  </button>
                  <button
                    onClick={async () => {
                      const reason = await decision.ask({title:'Từ chối đăng ký của ' + r.team_name + '?',body:'Đơn sẽ chuyển sang trạng thái từ chối.',reason:true,action:'Từ chối đăng ký',danger:true})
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
      {selectedTeam && !!selectedTeam.roster.length && ['teams','admin'].includes(tab) &&
        <Modal open placement="sheet" onClose={closeDetails} title={selectedTeam.team_name}>
          <div className="cup stack">
            <p>{statusText[selectedTeam.status]} · {selectedTeam.roster.length} thành viên</p>
            <small>{t.state === 'COMPLETED' ? 'Danh sách lịch sử' : t.locked_at ? 'Danh sách dự giải · Sơ đồ đã khóa' : 'Danh sách hiện tại · Có thể thay đổi trước khi chốt'}</small>
            {selectedTeam.roster.map(p=><Member key={p.account_id} p={{...p,captain:p.captain ?? p.account_id===selectedTeam.captain_id}}/>)}
            <button onClick={closeDetails}>Quay lại danh sách</button>
          </div>
        </Modal>}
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
    </div>
  )
}
