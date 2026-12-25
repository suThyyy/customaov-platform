import { Fragment, useCallback, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Box,
  Check,
  DoorOpen,
  Gamepad2,
  Scale,
  Shuffle,
  Swords,
  Trophy,
  UsersRound,
} from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { cn } from '../lib/cn'
import { useAuth } from '../context/AppContext'
import { useAppConfig } from '../platform/store'
import { authAdapter, roomsAdapter, tournamentsAdapter, useRooms, type RoomMember } from '../api'
import { idleRecovery, safeNextPath } from '../api/supabase/auth'
import { SkipLink } from '../components/layout/AppShell'
import { BottomNav } from '../components/layout/BottomNav'
import { Container } from '../components/layout/Container'
import { Footer } from '../components/layout/Footer'
import { PageArtHost } from '../components/layout/PageArt'
import { TopNav } from '../components/layout/TopNav'
import { loginHref } from '../components/layout/nav'
import { useRouteScroll } from '../components/layout/hooks'
import { ButtonLink } from '../components/ui/Button'
import { Avatar, Card, Eyebrow, SeeAllLink } from '../components/ui/primitives'
import { FeatureCard } from '../components/domain/FeatureCard'
import { GuestRoomPreview } from '../components/domain/GuestRoomPreview'
import { Tournaments } from '../competition/TournamentList'
import { LoginModal, type LoginIntent } from '../components/LoginModal'
import { SampleDataBadge } from '../components/ui/SampleDataBadge'

const INTENTS: LoginIntent[] = ['login', 'register', 'start']
const COMMUNITY_HIGHLIGHTS = [
  'Xem lịch kèo của nhóm và đăng ký tham gia trước.',
  'Theo dõi bảng xếp hạng của từng nhóm.',
  'Đăng ký đội dự giải và xem sơ đồ thi đấu.',
]

const STEPS = [
  {
    icon: DoorOpen,
    title: 'Vào phòng & gọi bạn bè',
    description: 'Vào phòng bằng link mời hoặc đăng ký kèo trong cộng đồng, rồi rủ bạn bè cùng chơi.',
  },
  {
    icon: Scale,
    title: 'Chia đội công bằng',
    description: 'Hệ thống cân bằng trình độ hai đội, random lane hoặc tướng chỉ với một chạm.',
  },
  {
    icon: Swords,
    title: 'Vào trận & lưu kết quả',
    description: 'Xuất đội hình sang game, ghi kết quả và theo dõi thành tích trên hồ sơ.',
  },
]

function SampleRoomSections() {
  const roomLoad = useRooms()
  const room = roomLoad.data[0]
  return <>
    <Section id="preview" eyebrow="Xem trước" title="Chia đội công bằng, nhìn là hiểu"
      description="Hai đội được cân bằng theo trình độ, mỗi người một lane. Không ưng thì chia lại hoặc đổi chỗ thủ công."
      action={<SampleDataBadge show={roomsAdapter.showsSampleBadge} />}>
      {room && <TeamSplitPreview blue={room.teams.blue} red={room.teams.red} />}
    </Section>
    <Section id="rooms" eyebrow="Đang hoạt động" title="Phòng đang mở"
      description="Một vài phòng custom đang chờ người chơi. Đăng nhập để vào phòng."
      action={<span className="flex flex-wrap items-center gap-3"><SampleDataBadge show={roomsAdapter.showsSampleBadge} /><SeeAllLink to={loginHref('login', '/rooms')}>Xem tất cả phòng</SeeAllLink></span>}>
      <GuestRoomPreview load={roomLoad} />
    </Section>
  </>
}

/** Section bọc chung: tiêu đề + mô tả + nội dung, cách nhau 48px */
function Section({
  id,
  eyebrow,
  title,
  description,
  action,
  children,
  className,
}: {
  id?: string
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  const titleId = id ? `${id}-title` : undefined
  return (
    <section id={id} aria-labelledby={titleId} className={cn('mt-16', className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h2 id={titleId} className="mt-2 font-display text-2xl font-bold">
            {title}
          </h2>
          {description && <p className="mt-2 max-w-[65ch] text-base text-fg-muted">{description}</p>}
        </div>
        {action}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}

export default function HomeGuest() {
  const { loggedIn } = useAuth()
  const { ui, settings } = useAppConfig()
  const blocks = ui.blocks.filter(b => !ui.hide.includes(b))
  const mainRef = useRef<HTMLElement>(null)
  useRouteScroll(mainRef)

  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const rawIntent = params.get('login')
  const recoverySource = (authAdapter.authFlow === 'supabase' && authAdapter.emailAuth?.recovery) || idleRecovery
  const recovery = useSyncExternalStore(recoverySource.subscribe, recoverySource.get)
  const wantsReset = rawIntent === 'reset' || (rawIntent === null && recovery.status !== 'none')
  const intent: LoginIntent | null =
    rawIntent === '1'
      ? 'login'
      : wantsReset
        ? (authAdapter.authFlow === 'supabase' ? 'reset' : null)
        : INTENTS.includes(rawIntent as LoginIntent)
          ? (rawIntent as LoginIntent)
          : null
  const rawDestination = params.get('next')
  const next = safeNextPath(
    rawDestination?.startsWith('/tournaments/') && location.hash.startsWith('#invite=')
      ? rawDestination + location.hash
      : rawDestination,
  )
  const closeModal = useCallback(() => setParams({}, { replace: true }), [setParams])

  const stayForReset = intent === 'reset' && recovery.status !== 'none'
  if (loggedIn && !stayForReset) return <Navigate to={next} replace />

  return (
    <div data-tq="landing" className="pb-bottom-nav relative isolate flex min-h-dvh flex-col overflow-x-clip bg-bg">
      <PageArtHost>
      <div
        aria-hidden
        className="absolute inset-0 -z-20 bg-[radial-gradient(60%_50%_at_0%_100%,color-mix(in_srgb,var(--color-gold)_12%,transparent),transparent_70%),radial-gradient(40%_40%_at_100%_100%,color-mix(in_srgb,var(--color-gold)_6%,transparent),transparent_70%)]"
      />

      <SkipLink />
      <TopNav />

      <main id="main" ref={mainRef} tabIndex={-1} className="tq-viewport flex-1 outline-none">
        <Container>
          <PageHeader art="landing" title={<>{ui.title}{ui.gold && <> <span className="text-gold-gradient">{ui.gold}</span></>}</>}
            description={ui.desc}
            actions={<>
              {settings.quick ? <ButtonLink to="/quick-team" rightIcon={<ArrowRight size={20} aria-hidden />}>{ui.cta}</ButtonLink>
                : <ButtonLink to="/tournaments" rightIcon={<ArrowRight size={20} aria-hidden />}>Xem giải đấu</ButtonLink>}
              {blocks.includes('how') && <ButtonLink to="/#how-it-works" variant="outline">Tìm hiểu thêm</ButtonLink>}
            </>}
          />

          {blocks.map(id => <Fragment key={id}>{{ feat: <Features quick={settings.quick} preview={roomsAdapter.isSampleData && blocks.includes('rooms')} />, how: <HowItWorks />, rooms: <RoomSections />, comm: <CommunitySection /> }[id]}</Fragment>)}

          {/* CTA cuối trang — vàng đặc (trang dài: được có CTA vàng ở hero và cuối trang, xem UI_REFACTOR_RULES) */}
          <section
            aria-labelledby="cta-title"
            className="mt-16 overflow-hidden rounded-card border border-gold/30 bg-[radial-gradient(80%_120%_at_100%_0%,color-mix(in_srgb,var(--color-gold)_18%,transparent),transparent_60%)] bg-surface p-8 md:p-12"
          >
            <h2 id="cta-title" className="font-display text-2xl font-bold">
              Sẵn sàng cho kèo custom đầu tiên?
            </h2>
            <p className="mt-2 max-w-[56ch] text-base text-fg-muted">
              {settings.reg ? 'Tạo tài khoản miễn phí, vào phòng và rủ bạn bè. Chia đội công bằng chỉ mất vài giây.'
                : 'Đang tạm dừng nhận tài khoản mới. Bạn đã có tài khoản thì vẫn đăng nhập được.'}
            </p>
            {settings.reg && <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-fg/90">
              {['Miễn phí', 'Không cần cài đặt', ...(roomsAdapter.isSampleData ? ['Đăng nhập bằng tài khoản mẫu để thử'] : [])].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check size={16} aria-hidden className="text-gold" />
                  {t}
                </li>
              ))}
            </ul>}
            <div className="mt-6 flex flex-wrap gap-3">
              {settings.reg && <ButtonLink
                to={loginHref('register')}
                size="lg"
                variant="primary"
                rightIcon={<ArrowRight size={18} aria-hidden />}
              >
                Tạo tài khoản
              </ButtonLink>}
              <ButtonLink to={loginHref('login')} size="lg" variant={settings.reg ? 'ghost' : 'primary'}>
                {settings.reg ? 'Đã có tài khoản? Đăng nhập' : 'Đăng nhập'}
              </ButtonLink>
            </div>
          </section>
        </Container>
      </main>

      <Footer />
      <BottomNav />
      <LoginModal intent={intent} redirectTo={next} onClose={closeModal} />
      </PageArtHost>
    </div>
  )
}

function Features({ quick, preview }: { quick: boolean; preview: boolean }) {
  return (
          <section id="features" aria-label="Tính năng nổi bật" className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2">
            <FeatureCard
              icon={<UsersRound strokeWidth={1.6} />}
              title="Tham gia kèo"
              description="Vào cộng đồng và đăng ký kèo có sẵn."
              to="/communities"
            />
            {quick && <FeatureCard
              icon={<Scale strokeWidth={1.6} />}
              title="Chia đội công bằng"
              description="Cân bằng trình độ, xếp đội hợp lý cho trận đấu hấp dẫn."
              to="/quick-team"
            />}
            {(quick || preview) && <FeatureCard
              icon={<Box strokeWidth={1.6} />}
              title="Random lane / tướng"
              description="Phân vị trí hoặc tướng ngẫu nhiên, đa dạng và công bằng."
              to={preview ? '/#preview' : '/quick-team'}
            />}
            <FeatureCard
              icon={<Trophy strokeWidth={1.6} />}
              title="Giải đấu cộng đồng"
              description="Tham gia các giải đấu custom được tổ chức thường xuyên."
              to="/tournaments"
            />
          </section>
  )
}

function HowItWorks() {
  return (
          <Section
            id="how-it-works"
            eyebrow="Cách hoạt động"
            title="Chơi custom trong 3 bước"
            description="Không cần bảng tính hay chia đội bằng tay — mọi thứ nằm trong một phòng."
          >
            <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative flex min-w-0 flex-col gap-3 rounded-card border border-line bg-surface/85 p-6">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-tint font-display text-base font-bold text-gold ring-1 ring-gold/40"
                    >
                      {i + 1}
                    </span>
                    <s.icon size={24} aria-hidden className="text-gold" />
                  </div>
                  <h3 className="text-lg font-semibold">
                    <span className="sr-only">Bước {i + 1}: </span>
                    {s.title}
                  </h3>
                  <p className="text-sm text-fg-muted">{s.description}</p>
                </li>
              ))}
            </ol>
          </Section>
  )
}

function RoomSections() {
  if (roomsAdapter.isSampleData) return <SampleRoomSections />
  return (
            <Section id="rooms" eyebrow="Phòng" title="Chơi cùng đồng đội"
              description="Đăng nhập để xem phòng đang mở hoặc tham gia bằng liên kết mời.">
              <ButtonLink to="/rooms" variant="outline">Tìm phòng</ButtonLink>
            </Section>
  )
}

function CommunitySection() {
  return (
          <Section id="community" eyebrow="Cộng đồng" title="Cộng đồng Custom Liên Quân" action={<SampleDataBadge show={tournamentsAdapter.showsSampleBadge} />}>
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
              <Card className="flex min-w-0 flex-col justify-between gap-6 p-6">
                <div className="flex min-w-0 flex-col gap-4">
                  <p className="flex items-center gap-2 text-lg font-semibold">
                    <UsersRound size={20} aria-hidden className="text-gold" />
                    Tham gia cộng đồng &amp; giải đấu
                  </p>
                  <p className="max-w-[60ch] text-sm leading-relaxed text-fg-muted">
                    Tìm nhóm chơi hợp lịch, đăng ký kèo trước và theo dõi các giải đấu do cộng đồng tổ chức.
                  </p>
                  <ul className="flex flex-col gap-3 text-sm text-fg/90">
                    {COMMUNITY_HIGHLIGHTS.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check size={16} aria-hidden className="mt-1 shrink-0 text-gold" />
                        <span className="min-w-0">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-wrap items-center gap-4 border-t border-line pt-4">
                  <ButtonLink to="/communities" variant="outline">Khám phá cộng đồng</ButtonLink>
                  <SeeAllLink to="/tournaments">Xem các giải đấu</SeeAllLink>
                </div>
              </Card>
              <div className="min-w-0">
                <Tournaments featured />
              </div>
            </div>
          </Section>
  )
}

/** Bản xem trước màn chia đội (tĩnh, chỉ để minh hoạ) */
function TeamSplitPreview({ blue, red }: { blue: RoomMember[]; red: RoomMember[] }) {
  return (
    <Card className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-base font-semibold">
          <Gamepad2 size={20} aria-hidden className="text-gold" />
          Kèo giao hữu – Team A vs B
        </p>
        <p className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          <span className="flex items-center gap-2">
            <Scale size={16} aria-hidden className="text-success" />
            Chênh lệch trình độ: <span className="font-semibold text-success">thấp</span>
          </span>
          <span className="flex items-center gap-2">
            <Shuffle size={16} aria-hidden />
            Lane: ngẫu nhiên
          </span>
        </p>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <PreviewTeam name="Team Xanh" tone="blue" members={blue} />
        <PreviewTeam name="Team Đỏ" tone="red" members={red} />
      </div>
      <div className="mt-4 flex justify-end">
        <Link
          to={loginHref('start', '/rooms/AOV-1024')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-gold hover:text-gold-300"
        >
          Thử chia đội <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </Card>
  )
}

function PreviewTeam({ name, tone, members }: { name: string; tone: 'blue' | 'red'; members: RoomMember[] }) {
  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-btn border',
        tone === 'blue' ? 'border-team-blue/40 bg-team-blue-body' : 'border-team-red/40 bg-team-red-body',
      )}
    >
      <p
        className={cn(
          'px-4 py-2 text-sm font-semibold',
          tone === 'blue' ? 'bg-team-blue-bg text-team-blue-fg' : 'bg-team-red-bg text-team-red-fg',
        )}
      >
        {name}
      </p>
      <ul className="flex flex-col">
        {members.map((m, i) => (
          <li key={m.player.id} className={cn('flex items-center gap-3 px-4 py-2', i > 0 && 'border-t border-line')}>
            <Avatar src={m.player.avatar} seed={m.player.id} name={m.player.name} alt="" size={32} />
            <span className="min-w-0 flex-1 text-sm font-medium">{m.player.name}</span>
            <span className="rounded-chip bg-lane-chip px-2 py-1 text-xs font-semibold text-fg-muted">{m.lane}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
