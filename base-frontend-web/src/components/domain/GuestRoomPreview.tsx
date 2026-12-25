import { Gamepad2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { useRooms } from '../../api'
import { loginHref } from '../layout/nav'
import { ListStatus, SkeletonRows } from '../ui/ListStatus'
import { EmptyState } from './EmptyState'
import { RoomCard } from './RoomsTable'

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
