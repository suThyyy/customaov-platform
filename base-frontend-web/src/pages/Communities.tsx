import { useParams } from 'react-router-dom'
import { DATA_SOURCE } from '../api'
import { communityIsDemo, setCommunityPersona } from '../api/community'
import { COMMUNITY_PERSONAS } from '../mocks/communityFlow'
import { CommunityList, CreateCommunity, field } from '../components/domain/community/CommunityList'
import { CommunityDetail } from '../components/domain/community/CommunityDetail'
import { useCommunityActor } from '../components/domain/community/useCommunity'
import { cn } from '../lib/cn'

/** /communities, /communities/new, /communities/:communityId (docs/flow-mock/community.html). */
export default function Communities({ create = false }: { create?: boolean }) {
  const { communityId } = useParams()
  const actor = useCommunityActor()
  return <div className="min-w-0 space-y-4 pb-8">
    {communityIsDemo && <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-gold/30 bg-gold-tint p-4 text-sm">
      <p>{DATA_SOURCE === 'mock' ? 'Dữ liệu cộng đồng mẫu · Lưu trên trình duyệt này, chưa kết nối máy chủ.' : 'Dữ liệu cộng đồng mẫu · Cộng đồng chưa kết nối máy chủ, chỉ xem được.'}</p>
      {DATA_SOURCE === 'mock' && actor && <label className="flex min-w-0 items-center gap-2">Xem với tư cách
        <select className={cn(field, 'h-10 w-auto py-0 text-sm')} value={actor.id} onChange={e => setCommunityPersona(e.target.value)}>
          {COMMUNITY_PERSONAS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>}
    </div>}
    {create ?<CreateCommunity actor={actor} /> : communityId ? <CommunityDetail key={communityId} actor={actor} id={communityId} /> : <CommunityList actor={actor} />}
  </div>
}
