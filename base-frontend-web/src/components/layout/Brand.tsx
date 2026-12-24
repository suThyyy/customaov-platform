import { Link } from 'react-router-dom'
import logo from '../../brand/customaov.svg'
import { cn } from '../../lib/cn'
import { useAppConfig } from '../../platform/store'

/**
 * Logo và tên nền tảng.
 * - compact: dùng trong TopNav (logo 40px; tên 1 dòng, ẩn dưới 1024px)
 */
export function Brand({ to }: { to: string; variant?: 'compact' }) {
  const { logoUrl } = useAppConfig()
  return (
    <Link
      to={to}
      className="group flex min-h-11 shrink-0 items-center gap-2.5 rounded-btn"
      aria-label="Đấu Trường Lập Đội - về trang chủ"
    >
      <img
        src={logoUrl ?? logo}
        alt=""
        aria-hidden
        className={cn('size-10 shrink-0 object-contain transition-transform duration-200 group-hover:scale-[1.04]', !logoUrl && 'mix-blend-lighten')}
      />
      <span className="hidden font-display text-base leading-tight font-bold whitespace-nowrap text-fg lg:block">
        Đấu Trường Lập Đội
      </span>
    </Link>
  )
}
