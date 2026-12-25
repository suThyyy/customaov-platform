import { roomsAdapter, useRooms } from '../api'
import { useAuth } from '../context/AppContext'
import { PageHeader } from '../components/layout/PageHeader'
import { loginHref } from '../components/layout/nav'
import { GuestRoomPreview } from '../components/domain/GuestRoomPreview'
import { SampleDataBadge } from '../components/ui/SampleDataBadge'
import { ButtonLink } from '../components/ui/Button'
import { Lobby } from './HomeUser'

export default function Rooms() {
  const { loggedIn, loading } = useAuth()
  if (loading) return <p role="status">Đang kiểm tra phiên đăng nhập…</p>
  if (loggedIn) return <Lobby roomsOnly />
  return <>
    <PageHeader art="rooms" title="Tìm phòng đấu" description="Đăng nhập để tìm phòng đang mở và tham gia cùng đồng đội."
      actions={<ButtonLink to={loginHref('login', '/rooms')}>Đăng nhập</ButtonLink>} />
    {roomsAdapter.isSampleData && <SampleRooms />}
  </>
}

function SampleRooms() {
  const load = useRooms()
  return (
    <section className="mt-6 space-y-4">
      <h2 className="text-2xl font-bold">Phòng đang mở</h2>
      <SampleDataBadge show={roomsAdapter.showsSampleBadge} />
      <GuestRoomPreview load={load} />
    </section>
  )
}
