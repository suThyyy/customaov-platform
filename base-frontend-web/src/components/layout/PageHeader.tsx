import type { ReactElement, ReactNode } from 'react'
import { ArtBackdrop, type ArtPlacement } from '../domain/ArtBackdrop'
import { PageArt } from './PageArt'

/** Vị trí do AppShell tự đặt nền theo route. */
const SHELL_ART: ReadonlyArray<unknown> = ['room', 'tournament-room', 'quick-team'] satisfies ArtPlacement[]

/** Đầu trang và nền toàn màn hình của trang. Đặt bộ lọc, tab và nội dung dài sau phần này. */
export function PageHeader({
  title, description, actions, leading, meta, eyebrow, art, variant,
}: {
  title: ReactNode
  description: ReactNode
  actions?: ReactNode
  leading?: ReactNode
  meta?: ReactNode
  eyebrow?: ReactNode
  art: ArtPlacement | ReactElement
  variant?: 'desk' | 'cover' | 'discover' | 'create'
}) {
  const layout = variant ?? (art === 'landing' ? 'landing' : art === 'profile' ? 'profile' :
    art === 'quick-team' ? 'quick' : art === 'tournaments' ? 'events' :
    art === 'room' || art === 'tournament-room' ? 'desk' :
    typeof art === 'string' && art.endsWith('-create') ? 'create' : 'discover')
  return (
    <header className="tq-page-header" data-layout={layout}>
      {!SHELL_ART.includes(art) && <PageArt>{typeof art === 'string' ? <ArtBackdrop placement={art} priority /> : art}</PageArt>}
      <div className="tq-heading">
        {eyebrow && <div className="text-sm font-bold text-gold">{eyebrow}</div>}
        <div className="flex min-w-0 items-center gap-4">
          {leading && <div className="shrink-0">{leading}</div>}
          <h1>{title}</h1>
        </div>
        <p className="tq-intro">{description}</p>
        {meta}
        {actions && <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
