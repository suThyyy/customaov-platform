import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, DoorOpen, Plus } from 'lucide-react'
import { roomFullTitle, type LoadStatus, type Room } from '../../api'
import { cn } from '../../lib/cn'
import { Button, ButtonLink } from '../ui/Button'
import { ListStatus, SkeletonRows } from '../ui/ListStatus'
import { Card, SectionTitle } from '../ui/primitives'
import { RoomStatusBadge } from './RoomsTable'

const PREVIEW = 4

/** "Phòng bạn đang tham gia": chỉ phòng còn mở, phòng đang đấu lên đầu. */
export function MyRoomsCard({ rooms, userId, status, onRetry, canOrganize }: {
  rooms: Room[]; userId?: string; status: LoadStatus; onRetry: () => void; canOrganize: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const open = rooms.filter(r => r.status !== 'finished').sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'))
  const shown = expanded ? open : open.slice(0, PREVIEW)
  return (
    <Card className="p-4">
      <SectionTitle size="sm" icon={<DoorOpen size={20} />} title={open.length ? `Phòng bạn đang tham gia (${open.length})` : 'Phòng bạn đang tham gia'} />
      <ListStatus status={status} onRetry={onRetry} label="phòng của bạn" className="mt-3" skeleton={<SkeletonRows count={1} />}>
        {!open.length ? (
          <div className="mt-3 flex flex-col items-start gap-3">
            <p className="text-sm text-fg-muted">Bạn chưa ở trong phòng nào.</p>
            {canOrganize && <ButtonLink to="/rooms/new" variant="outline" size="sm" leftIcon={<Plus size={16} aria-hidden />}>Tạo phòng</ButtonLink>}
          </div>
        ) : <>
          <ul className="mt-2 flex flex-col">
            {shown.map((r, i) => (
              <li key={r.id} className={cn(i > 0 && 'border-t border-line')}>
                <Link to={`/rooms/${r.id}`} className="group flex items-center gap-2 rounded-btn px-2 py-3 transition-colors hover:bg-white/[0.03]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold break-words text-fg">{roomFullTitle(r)}</span>
                    <span className="block text-xs text-fg-muted">{[userId && r.host.id === userId && 'Chủ phòng', r.formatLabel].filter(Boolean).join(' · ')}</span>
                  </span>
                  <RoomStatusBadge status={r.status} />
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-fg-muted transition-[transform,color] group-hover:translate-x-0.5 group-hover:text-gold" />
                </Link>
              </li>
            ))}
          </ul>
          {open.length > PREVIEW && <Button variant="ghost" size="sm" className="mt-2 w-full" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
            {expanded ? 'Thu gọn' : `Xem thêm ${open.length - PREVIEW} phòng`}
          </Button>}
        </>}
      </ListStatus>
    </Card>
  )
}
