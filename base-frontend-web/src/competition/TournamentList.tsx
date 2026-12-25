import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCommunityList } from '../components/domain/community/useCommunity'
import { PageHeader } from '../components/layout/PageHeader'
import { useData } from './useData'
import { Loading, Persona } from './Shared'
import { formats, states, when, type EventData } from './types'
import { DATA_SOURCE } from '../api'
import { ArtBackdrop, type ArtPlacement } from '../components/domain/ArtBackdrop'
import { Pagination } from '../components/ui/Pagination'
import { usePage } from '../components/ui/usePage'
import { useAppConfig } from '../platform/store'

const eventArt: Record<EventData['state'], ArtPlacement> = {
  DRAFT: 'tournament-ready',
  REGISTRATION_OPEN: 'tournament-registration',
  REGISTRATION_CLOSED: 'tournament-ready',
  READY: 'tournament-ready',
  IN_PROGRESS: 'tournament-live',
  COMPLETED: 'tournament-completed',
  CANCELLED: 'tournament-ready',
}

export function Banner({ t, placement, sizes }: { t: Pick<EventData,'banner'>; placement: ArtPlacement; sizes?: string }) {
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
  const { items, list: top, pager } = usePage<EventData, HTMLDivElement>(events ?? [], featured ? 1 : 12, [community, team, filter, query].join())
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
        <div ref={top} className={featured ? '' : 'tiles scroll-mt-24'}>
          {items.map((t) => (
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
    {!featured && <Pagination className="mt-6" label="Phân trang danh sách giải" {...pager} />}
    </>
  )
}
