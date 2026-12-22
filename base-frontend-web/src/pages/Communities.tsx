import { useParams } from 'react-router-dom'
import { CommunityList, CreateCommunity, CommunityNotice } from '../components/domain/community/CommunityList'
import { PageHeader } from '../components/layout/PageHeader'
import { CommunityDetail } from '../components/domain/community/CommunityDetail'
import { useCommunityActor } from '../components/domain/community/useCommunity'

/** /communities, /communities/new, /communities/:communityId (docs/flow-mock/community.html). */
export default function Communities({ create = false }: { create?: boolean }) {
  const { communityId } = useParams()
  const actor = useCommunityActor()
  return <div className={create ? 'creation-scene' : 'min-w-0 space-y-4 pb-8'}>
    {create ? <>
      <PageHeader art="community-create" title="Tạo cộng đồng mới" description="Mời đồng đội, đặt nội quy và hẹn kèo đầu tiên." />
      <CommunityNotice actor={actor} />
      <CreateCommunity key={actor?.id} actor={actor} />
    </> : communityId ? <CommunityDetail key={communityId+':'+actor?.id} actor={actor} id={communityId} /> : <CommunityList key={actor?.id} actor={actor} />}
  </div>
}
