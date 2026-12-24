import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { PageHeader } from '../../components/layout/PageHeader'
import { cn } from '../../lib/cn'

const SECTIONS = [
  ['heroes', 'Tướng'], ['tier-list', 'Tier List'], ['items', 'Trang bị'], ['runes', 'Ngọc'], ['badges', 'Phù hiệu'], ['spells', 'Phép bổ trợ'],
] as const

export function WikiPage({ title, description, leading, variant = 'desk', children }: { variant?: 'desk' | 'discover'; title: string; description: string; leading?: ReactNode; children: ReactNode }) {
  return <div className="grid min-w-0 gap-6 pb-8">
    <PageHeader art="wiki" title={title} description={description} leading={leading} variant={variant} />
    <nav aria-label="Mục Bách khoa" className="min-w-0 overflow-x-auto py-1">
      <ul className="flex w-max gap-2 px-1">
        {SECTIONS.map(([path, label]) => <li key={path}>
          <NavLink to={`/wiki/${path}`} className={({ isActive }) => cn('inline-flex h-11 items-center rounded-btn px-4 text-sm font-semibold whitespace-nowrap',
            isActive ? 'bg-gold-tint text-gold ring-1 ring-gold/60' : 'border border-line-strong bg-surface/80 text-fg hover:bg-surface-3')}>{label}</NavLink>
        </li>)}
      </ul>
    </nav>
    {children}
    <p className="text-xs text-fg-muted">Hình ảnh và nội dung game thuộc Garena. Dữ liệu cập nhật ngày 11/12/2026.</p>
  </div>
}
