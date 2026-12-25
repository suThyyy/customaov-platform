import { useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Box,
  ChevronRight,
  Clock3,
  Trophy,
  UsersRound,
  Zap,
} from 'lucide-react'
import { cn } from '../lib/cn'
import { isRoomMember } from '../lib/room'
import { ListStatus, SkeletonRows } from '../components/ui/ListStatus'
import { useAuth, useToast } from '../context/AppContext'
import {
  activitiesAdapter,
  roomsAdapter,
  currentUser,
  joinRoom,
  useActivities,
  useRooms,
  type Room,
} from '../api'
import { ButtonLink } from '../components/ui/Button'
import { Card, SectionTitle, SeeAllLink } from '../components/ui/primitives'
import { PageHeader } from '../components/layout/PageHeader'
import { MyRoomsCard } from '../components/domain/MyRoomsCard'
import { ActiveRoomsCard, RemoteActiveRoomsCard } from '../components/domain/RoomsTable'
import { Tournaments } from '../competition/TournamentList'
import { Today } from '../components/domain/Today'
import { useCommunityActor } from '../components/domain/community/useCommunity'
import { ActivityList } from './Activities'
import { SampleDataBadge } from '../components/ui/SampleDataBadge'
import { useAppConfig } from '../platform/store'

/** "Hoạt động gần đây": 5 mục mới nhất; xem đủ ở /activities */
const RECENT_ACTIVITIES = { page: 1, pageSize: 5 }

const QUICK_TOOLS: Array<{ icon: ReactNode; title: string; description: string; to: string }> = [
  {
    icon: <UsersRound size={20} />,
    title: 'Chia đội công bằng',
    description: 'Cân bằng trình độ, tự động chia đội',
    to: '/quick-team',
  },
  {
    icon: <Box size={20} />,
    title: 'Tạo phòng custom',
    description: 'Tập hợp người chơi và chia đội',
    to: '/rooms/new',
  },
  { icon: <BarChart3 size={20} />, title: 'Thống kê & hồ sơ', description: 'Lịch sử trận, thành tích, chỉ số', to: '/profile' },
]
const ORGANIZE_TOURNAMENTS = { icon: <Trophy size={20} />, title: 'Tổ chức giải đấu', description: 'Tạo và quản lý giải đấu mini', to: '/tournaments' }
const JOIN_TOURNAMENTS = { ...ORGANIZE_TOURNAMENTS, title: 'Giải đấu cộng đồng', description: 'Xem và đăng ký giải đấu' }

export default function HomeUser() {
  const { hash, search } = useLocation()
  if (hash === '#rooms') return <Navigate replace to={{ pathname: '/rooms', search }} />
  return <Lobby />
}

export function Lobby({ roomsOnly = false }: { roomsOnly?: boolean }) {
  const navigate = useNavigate()
  const { notify } = useToast()
  const { user, canOrganize } = useAuth()
  const canCreateRoom = useAppConfig().settings.room && canOrganize
  const isApi = roomsAdapter.persistsWrites
  const userId = isApi ? user?.username : currentUser.id
  const displayName = isApi ? (user?.displayName ?? '') : currentUser.name
  // Với adapter lưu dữ liệu thật, chỉ lấy phòng của người dùng cho phần tổng quan.
  const roomLoad = useRooms(isApi ? { mine: true } : {})
  const rooms = roomLoad.data
  const actor=useCommunityActor()
  const myRooms = isApi ? rooms : rooms.filter((r) => r.isMember || isRoomMember(r, currentUser.id))
  /** Mã phòng đang gửi `POST /join` */
  const [joiningId, setJoiningId] = useState<string>()

  const openRoom = (r: Room) => navigate(`/rooms/${r.id}`)
  /**
   * "Vào phòng": chờ adapter xác nhận trước khi điều hướng; thành viên có thể vào thẳng.
   * Lỗi (409 phòng đầy / đang là người chơi ở phòng khác — thông báo của server có mã phòng hiện tại) → toast.
   */
  const join = async (r: Room) => {
    if (!isApi || r.isMember) return openRoom(r)
    if (joiningId) return
    setJoiningId(r.id)
    try {
      const { code } = await joinRoom(r.id)
      navigate(`/rooms/${code}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không kết nối được máy chủ. Thử lại sau.'
      notify(`Không vào được phòng #${r.id}`, message)
    } finally {
      setJoiningId(undefined)
    }
  }
  const roomsCardProps = {
    id: 'rooms',
    userId,
    pendingId: joiningId,
    onJoin: (room: Room) => {
      if (isApi && !room.isMember && room.inviteCode) {
        navigate('/join/discovery', { state: { inviteCode: room.inviteCode } })
        return
      }
      void join(room)
    },
    onWatch: openRoom,
    onCreate: canCreateRoom ? () => navigate('/rooms/new') : undefined,
  }

  return (
    <>
      {roomsOnly ? <PageHeader art="rooms" title="Tìm phòng đấu"
        description="Tìm phòng đang mở hoặc quay lại phòng bạn đã tham gia."
        actions={canCreateRoom && <ButtonLink to="/rooms/new">Tạo phòng</ButtonLink>}
      /> : <PageHeader art="landing"
        eyebrow={`Chào ${displayName} · Sảnh custom`}
        title="Lập đội xuất trận"
        description="Vào phòng, chia đội và theo dõi các giải đấu cộng đồng."
        actions={
          <>{canCreateRoom && <ButtonLink to="/rooms/new">Tạo phòng</ButtonLink>}
          <ButtonLink to="/quick-team" variant="gold-outline">Chia đội ngay</ButtonLink></>
        }
      />}

      {!roomsOnly && <Today />}
      {/*
        < 1024: 1 cột theo thứ tự DOM — phòng → cột phụ → hoạt động gần đây.
        ≥ 1024: cột chính = phòng + hoạt động gần đây (hàng 1, 2); cột phụ chiếm cả 2 hàng.
      */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:items-start xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Cột chính: danh sách phòng */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {isApi ? (
            <RemoteActiveRoomsCard {...roomsCardProps} />
          ) : (
            <ActiveRoomsCard {...roomsCardProps} rooms={rooms} status={roomLoad.status} onRetry={roomLoad.retry} />
          )}
        </div>

        {/* Cột phụ */}
        <aside
          className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1"
          aria-label="Thông tin của bạn"
        >
          <MyRoomsCard rooms={myRooms} userId={isApi ? user?.id : actor?.id} status={roomLoad.status} onRetry={roomLoad.retry} canOrganize={canCreateRoom} />

          {!roomsOnly && <>
          <Tournaments featured />

          <Card className="p-4">
            <SectionTitle size="sm" icon={<Zap size={20} />} title="Công cụ nhanh" />
            <ul className="mt-2 flex flex-col">
              {[...QUICK_TOOLS.filter(t => canCreateRoom ||!t.to.startsWith('/rooms/')), canOrganize ? ORGANIZE_TOURNAMENTS : JOIN_TOURNAMENTS].map((t, i) => (
                <li key={t.title} className={cn(i > 0 && 'border-t border-line')}>
                  <Link
                    to={t.to}
                    className="group flex items-center gap-3 rounded-btn px-2 py-3 transition-colors hover:bg-white/[0.03]"
                  >
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-btn bg-gold-tint text-gold">
                      {t.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-fg">{t.title}</span>
                      <span className="block text-xs text-fg-muted">{t.description}</span>
                    </span>
                    <ChevronRight
                      size={16}
                      aria-hidden
                      className="shrink-0 text-fg-muted transition-[transform,color] group-hover:translate-x-0.5 group-hover:text-gold"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          </>}
        </aside>

        {/* Hoạt động gần đây: ≥ 1024 nằm ở cột chính, dưới bảng phòng; < 1024 nằm cuối trang */}
        {!roomsOnly && <RecentActivities />}
      </div>
    </>
  )
}

function RecentActivities() {
  const activityLoad = useActivities(RECENT_ACTIVITIES)
  const activities = activityLoad.data.items
  return (
        <Card className="min-w-0 p-4 lg:col-start-1 lg:row-start-2">
          <SectionTitle
            size="sm"
            icon={<Clock3 size={20} />}
            title="Hoạt động gần đây"
            action={<span className="flex flex-wrap items-center gap-3"><SampleDataBadge show={activitiesAdapter.showsSampleBadge} /><SeeAllLink to="/activities" /></span>}
          />
          <ListStatus status={activityLoad.status} onRetry={activityLoad.retry} label="hoạt động gần đây" className="mt-2" skeleton={<SkeletonRows count={4} />}>
          {activities.length === 0 ? (
            <p className="mt-2 rounded-btn bg-surface-2/60 px-3 py-6 text-center text-sm text-fg-muted">
              Chưa có hoạt động nào. Tham gia một phòng hoặc theo dõi giải đấu để bắt đầu.
            </p>
          ) : (
            <ActivityList items={activities} className="mt-2" />
          )}
          </ListStatus>
        </Card>
  )
}
