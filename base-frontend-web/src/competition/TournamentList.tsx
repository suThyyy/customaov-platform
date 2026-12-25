import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useCommunityList } from '../components/domain/community/useCommunity'
import { PageHeader } from '../components/layout/PageHeader'
import { useData } from './useData'
import { Loading, Persona } from './Shared'
import { formats, states, when, type EventSummary } from './types'
import { DATA_SOURCE } from '../api'
import { ArtBackdrop, type ArtPlacement } from '../components/domain/ArtBackdrop'
import { Pagination } from '../components/ui/Pagination'
import { useListQuery, useListPage } from '../components/ui/useListQuery'
import { normalizeVi } from '../lib/text'
import { useAppConfig } from '../platform/store'

const eventArt: Record<EventSummary['state'], ArtPlacement> = {
  DRAFT: 'tournament-ready',
  REGISTRATION_OPEN: 'tournament-registration',
  REGISTRATION_CLOSED: 'tournament-ready',
  READY: 'tournament-ready',
  IN_PROGRESS: 'tournament-live',
  COMPLETED: 'tournament-completed',
  CANCELLED: 'tournament-ready',
}

export function Banner({ t, placement, sizes }: { t: Pick<EventSummary,'banner'>; placement: ArtPlacement; sizes?: string }) {
  const [failed, setFailed] = useState('')
  return /^https?:\/\//.test(t.banner) && failed !== t.banner ? (
    <div className="tq-art" aria-hidden="true">
      <img loading={placement === "tournament" ? "eager" : "lazy"} alt="" referrerPolicy="no-referrer" src={t.banner} onError={() => setFailed(t.banner)} />
    </div>
  ) : (
    <ArtBackdrop placement={placement} sizes={sizes} priority={placement === 'tournament'} />
  )
}
export function Tournaments({ featured = false }: { featured?: boolean }) {
  const { search: listSearch } = useLocation()
  const { params, query: rawQuery, update } = useListQuery()
  const query = featured ? '' : rawQuery
  const filter = featured ? '' : params.get('filter')
  const community = featured ? null : params.get('community'),
    team = featured ? null : params.get('team')
  const q = useData('events', (api) => api.events(), 30000)
  const { settings } = useAppConfig()
  const { list } = useCommunityList(q.actor)

  const events = q.data?.filter(
    (t) =>
      (!community || community === t.community_id) &&
      (!team || Object.values(t.placements).includes(team)) &&
      (!filter || (filter === 'mine' ? t.can_manage : t.state === filter)) &&
      normalizeVi(t.name).includes(normalizeVi(query.trim())),
  )
  const priority = (t: EventSummary) => (t.can_manage && !['CANCELLED','COMPLETED'].includes(t.state) ? 4 : 0)
    + (t.state === 'IN_PROGRESS' ? 3 : t.state === 'REGISTRATION_OPEN' ? 2 : 0)
  const ranked = !query && !filter && events ? [...events].sort((a,b) => priority(b)-priority(a)) : events
  const lead = !query && !filter ? ranked?.[0] : undefined
  const { items, list: top, pager } = useListPage(ranked ?? [], featured ? 1 : 12, !featured)
  const back = { listSearch: featured ? "" : listSearch }
  const cta = (t: EventSummary) => t.can_manage && !['COMPLETED','CANCELLED'].includes(t.state) ? 'Quản lý giải' :
    t.state === 'COMPLETED' ? 'Xem kết quả' : t.graph ? 'Xem sơ đồ' : 'Xem giải'
  const can = (DATA_SOURCE === 'mock' && q.actor) ||
    list?.some((c) => c.my_role && c.my_role !== 'member' && (!community || c.id === community))
  return (
    <>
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
          {lead && pager.page === 1 && <section className="journey-focus tq-art-panel relative overflow-hidden">
            <Banner t={lead} placement={eventArt[lead.state]}/>
            <div className="relative"><small>{states[lead.state]}{lead.can_manage && ' · Bạn tổ chức'}</small>
              <h2>{lead.name}</h2><p>{formats[lead.format]} · {when(lead.starts_at)}</p>
            </div>
            <Link className="relative" aria-label={cta(lead)+' · '+lead.name} state={back} to={'/tournaments/'+lead.id+(cta(lead)==='Quản lý giải'?'?view=admin':cta(lead)==='Xem sơ đồ'?'?view=bracket':'')}>{cta(lead)} →</Link>
          </section>}
          <div className="line" role="group" aria-label="Lọc giải nhanh">
            {['','REGISTRATION_OPEN','IN_PROGRESS','mine','COMPLETED'].map(k =>
              <button key={k} aria-pressed={(filter || '') === k} onClick={() => update('filter',k)}>
                {k === 'mine' ? 'Tôi tổ chức' : states[k as EventSummary['state']] || 'Tất cả'}
              </button>)}
          </div>
          <div className="line">
            <input
              type="search"
              placeholder="Tìm giải đấu"
              aria-label="Tìm giải đấu"
              value={query}
              onChange={(e) => update('q',e.target.value)}
            />
            <select aria-label="Trạng thái" value={filter || ''} onChange={(e) => update('filter',e.target.value)}>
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
        <div ref={top} className={featured ? '' : 'tiles scroll-mt-24'}>
          {items.filter(t => featured || t !== lead).map((t) => (
            <Link className="hero tq-event-card" data-active={['IN_PROGRESS','REGISTRATION_OPEN'].includes(t.state)} key={t.id} state={back} to={'/tournaments/' + t.id}>
              <div className="tq-card-cover tq-art-panel">
                <Banner t={t} placement={featured ? 'tournament-feature' : eventArt[t.state]} sizes="(max-width: 640px) 100vw, 35vw" />
                <small className="tq-event-state" data-state={t.state}>{states[t.state]}</small>
                <h2>{t.name}</h2>
              </div>
              <div className="tq-event-meta">
                <small>{[list?.find((c) => c.id === t.community_id)?.name, formats[t.format]].filter(Boolean).join(' · ')}</small>
                <p>{when(t.starts_at)} {t.graph && ' · ' + t.graph.count + ' đội'}{t.can_manage && ' · Bạn tổ chức'}</p>
                <strong>{t.state === "COMPLETED" ? "Xem kết quả" : "Xem giải"} →</strong>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
    {!featured && <Pagination className="mt-6" label="Phân trang danh sách giải" {...pager} />}
    </>
  )
}
