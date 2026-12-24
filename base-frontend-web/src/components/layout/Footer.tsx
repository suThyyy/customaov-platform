import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AppContext'
import { cn } from '../../lib/cn'
import { httpsLink } from '../../platform/config'
import { useAppConfig } from '../../platform/store'
import { Brand } from './Brand'
import { Container } from './Container'
import { loginHref } from './nav'

/** Footer chung: liên kết, kênh cộng đồng (Super Admin nhập link), tuyên bố không liên kết với Garena/Tencent */
export function Footer() {
  const { loggedIn, canOrganize } = useAuth()
  const { ui, settings } = useAppConfig()
  const year = new Date().getFullYear()
  const social = ([['Discord', ui.discord], ['Facebook', ui.facebook], ['YouTube', ui.youtube]] as const).filter(([, url]) => httpsLink(url))

  const columns: Array<{ title: string; links: Array<{ label: string; to?: string; href?: string }> }> = [
    {
      title: 'Sản phẩm',
      links: [
        ...(canOrganize && settings.room ? [{ label: 'Tạo phòng custom', to: '/rooms/new' }] : settings.quick ? [{ label: 'Chia đội nhanh', to: '/quick-team' }] : []),
        { label: 'Giải đấu cộng đồng', to: '/tournaments' },
        { label: 'Bách khoa Liên Quân', to: '/wiki/heroes' },
        { label: 'Tier List tướng', to: '/wiki/tier-list' },
        { label: 'Câu chuyện CustomAOV', to: '/gioi-thieu' },
        { label: 'Hồ sơ người chơi', to: loggedIn ? '/profile' : loginHref('login', '/profile') },
      ],
    },
    ...(social.length ? [{ title: 'Cộng đồng', links: social.map(([label, href]) => ({ label, href })) }] : []),
  ]

  return (
    <footer className="mt-16 border-t border-line bg-sidebar">
      <Container wide className={cn('grid gap-8 py-10', columns.length > 1 ? 'md:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]' : 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]')}>
        <div className="flex flex-col gap-3">
          <Brand to={loggedIn ? '/dashboard' : '/'} variant="compact" />
          {ui.foot && <p className="max-w-[44ch] text-sm leading-relaxed break-words text-fg-muted">{ui.foot}</p>}
        </div>

        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-sm font-semibold text-fg">{col.title}</h2>
            <ul className="mt-3 flex flex-col">
              {col.links.map((l) => (
                <li key={l.label}>
                  {l.to ? (
                    <Link to={l.to} className="inline-flex min-h-11 items-center text-sm text-fg-muted transition-colors hover:text-fg">
                      {l.label}
                    </Link>
                  ) : (
                    <a href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-fg-muted transition-colors hover:text-fg">
                      {l.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>

      <div className="border-t border-line">
        <Container wide className="flex flex-col gap-2 py-5 text-xs leading-relaxed text-fg-muted md:flex-row md:justify-between">
          <p>© {year} customAOV · Đấu Trường Lập Đội. Dự án cộng đồng phi lợi nhuận.</p>
          <p className="max-w-[72ch]">
            customAOV không liên kết, không được tài trợ hay xác nhận bởi Garena hoặc Tencent. Liên Quân Mobile và các
            tài sản liên quan thuộc về chủ sở hữu tương ứng.
          </p>
        </Container>
      </div>
    </footer>
  )
}
