import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccountAvatars } from '../api/avatars'
import { defaultAvatar, defaultCup } from '../brand/defaults'
import { TeamCrest } from '../brand/TeamCrest'
import { communityIsDemo, setCommunityPersona } from '../api/community'
import { COMMUNITY_PERSONAS } from '../mocks/communityFlow'
import { laneName, rankName } from '../components/domain/community/communityUi'
import { useCommunityActor } from '../components/domain/community/useCommunity'
import { useData } from './useData'
import { rosterName, when, type RosterMember } from './types'
import './competition.css'
export function Loading({ error, reload }: { error?: string; reload: () => void }) {
  return error ? (
    <div className="cup block" role="alert">
      {error} <button onClick={reload}>Thử lại</button>
    </div>
  ) : (
    <div role="status" className="mt-4 rounded-card bg-surface-2 p-6 motion-safe:animate-pulse">
      Đang tải…
    </div>
  )
}
export function Persona() {
  const actor = useCommunityActor()
  return communityIsDemo && actor ? (
    <label className="line">
      Dữ liệu mẫu
      <select aria-label="Xem với tư cách" value={actor.id} onChange={(e) => setCommunityPersona(e.target.value)}>
        {COMMUNITY_PERSONAS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </label>
  ) : null
}
/** Thiếu ảnh hoặc ảnh lỗi: `team` hiện logo chữ, `person` hiện nhân vật mặc định, không có cả hai thì hiện chữ cái. */
export function Crest({ name, url, team, person }: { name: string; url?: string; team?: string | null; person?: string }) {
  const [failed, set] = useState<string[]>([])
  const accountAvatar = useAccountAvatars([url ? undefined : person])
  const own = url && /^https?:\/\//i.test(url) && !failed.includes(url) ? url : undefined
  if (!own && team) return <TeamCrest name={name} id={team} className="crest crest-default" />
  const src = own ?? [accountAvatar(person), person && defaultAvatar(person)].find((x) => x && !failed.includes(x))
  return src ? (
    <img loading="lazy" className="crest" alt="" draggable={false} referrerPolicy="no-referrer" src={src}
      onError={() => set((urls) => [...urls, src])} />
  ) : (
    <span aria-hidden className="crest">
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Member({ p, game = false }: { p: RosterMember; game?: boolean }) {
  const name = rosterName(p)
  return (
    <div className="line">
      {p.mock_avatar ? <img className="crest" alt="" src={p.mock_avatar} /> : <Crest name={name} url={p.avatar_url ?? undefined} person={p.account_id} />}
      <div>
        <strong>
          {name} {p.captain && '· Đội trưởng'}
        </strong>
        <small>
          {[p.display_name && p.handle && '@' + p.handle, rankName(p.rank ?? null) || p.rank || 'Hạng: Chưa có dữ liệu',
            game ? '' : laneName(p.lane ?? null) || p.lane || 'Đường: Chưa có dữ liệu',
            p.mock_reserve === undefined ? '' : p.mock_reserve ? 'Dự bị mặc định' : 'Đội hình chính mặc định',
          ].filter(Boolean).join(' · ')}
        </small>
      </div>
    </div>
  )
}
export function Awards({ account }: { account?: string }) {
  const q = useData('awards:' + account, (api) => api.awards(account!), 0)
  return (
    <section className="cup stack">
      <h2>Danh hiệu giải đấu</h2>
      {communityIsDemo && (
        <small>
          Hồ sơ giải đấu mẫu · {COMMUNITY_PERSONAS.find((p) => p.id === account)?.label ?? 'Thành viên'}
        </small>
      )}
      {!q.data ? (
        <Loading {...q} />
      ) : q.data.length ? (
        q.data.map((a) => (
          <Link className="plate line" key={a.tournament_id} to={'/tournaments/' + a.tournament_id}>
            <img className="size-12 object-contain" alt="" src={defaultCup(a.tournament_id)} />
            <div>
              Vô địch giải <b>{a.tournament_name}</b> cùng {a.team_name}
              <small>{when(a.earned_at)}</small>
            </div>
          </Link>
        ))
      ) : (
        <p>Chưa có danh hiệu vô địch.</p>
      )}
    </section>
  )
}
