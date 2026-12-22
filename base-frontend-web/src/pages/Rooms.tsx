import { Gamepad2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { roomsAdapter, useRooms } from '../api'
import { useAuth } from '../context/AppContext'
import { PageHeader } from '../components/layout/PageHeader'
import { loginHref } from '../components/layout/nav'
import { RoomCard } from '../components/domain/RoomsTable'
import { EmptyState } from '../components/domain/EmptyState'
import { ListStatus, SkeletonRows } from '../components/ui/ListStatus'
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

/** Chỉ hiển thị phần xem trước công khai như trên trang chủ. */
export function GuestRoomPreview({ load }: { load: ReturnType<typeof useRooms> }) {
  const navigate = useNavigate()
  const goRoom = (id: string) => navigate(loginHref('login', `/rooms/${id}`))
  const openRooms = load.data.filter(r => r.status === 'waiting')
    .sort((a, b) => b.capacity - b.playerCount - (a.capacity - a.playerCount))
    .slice(0, 3)
  return (
    <ListStatus status={load.status} onRetry={load.retry} label="phòng đang mở"
      skeleton={<SkeletonRows count={3} className="rounded-card border border-line bg-surface/90 px-4" />}>
      {openRooms.length === 0 ? (
        <EmptyState icon={<Gamepad2 size={28} />} title="Chưa có phòng nào đang chờ"
          description="Xem kèo sắp tới ở trang Cộng đồng." />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {openRooms.map(r => <RoomCard key={r.id} room={r} onJoin={() => goRoom(r.id)} onWatch={() => goRoom(r.id)} />)}
        </ul>
      )}
    </ListStatus>
  )
}
