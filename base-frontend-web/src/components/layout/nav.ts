import { BookOpen, Gamepad2, Plus, Sparkles, Trophy, UsersRound, type LucideIcon } from 'lucide-react'

export interface NavItem {
  label: string
  icon: LucideIcon
  to: string
  isActive: (pathname: string) => boolean
  /** Nút "Tạo (+)" nổi bật ở giữa thanh dưới */
  primary?: boolean
}

const isRooms = (p: string) => p === '/rooms' || (p.startsWith('/rooms/') && p !== '/rooms/new') || p.startsWith('/join/')

/** Menu chính, giống nhau cho mọi vai. Trang chủ vào bằng logo, Hồ sơ vào bằng avatar. */
export const MAIN_NAV: NavItem[] = [
  { label: 'Chia đội', icon: Sparkles, to: '/quick-team', isActive: p => p === '/quick-team' },
  { label: 'Phòng', icon: Gamepad2, to: '/rooms', isActive: isRooms },
  { label: 'Giải đấu', icon: Trophy, to: '/tournaments', isActive: p => p.startsWith('/tournaments') },
  { label: 'Cộng đồng', icon: UsersRound, to: '/communities', isActive: p => p.startsWith('/communities') },
]

/** Chỉ có chỗ trên header từ 1024px; khổ nhỏ hơn vào từ menu tài khoản và chân trang. */
export const WIKI_NAV: NavItem = { label: 'Bách khoa', icon: BookOpen, to: '/wiki/heroes', isActive: p => p.startsWith('/wiki') }

const CREATE_ROOM: NavItem = { label: 'Tạo phòng', icon: Plus, to: '/rooms/new', isActive: p => p === '/rooms/new', primary: true }

export const bottomNavItems = (canCreateRoom = false): NavItem[] =>
  canCreateRoom ? [...MAIN_NAV.slice(0, 2), CREATE_ROOM, ...MAIN_NAV.slice(2)] : MAIN_NAV

/** Đường dẫn mở hộp đăng nhập ở landing rồi quay lại `next` */
export const loginHref = (intent: 'login' | 'register' | 'start', next?: string): string =>
  `/?login=${intent}${next ? `&next=${encodeURIComponent(next)}` : ''}`
