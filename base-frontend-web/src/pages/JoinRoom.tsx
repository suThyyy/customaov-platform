import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { currentUser, joinOpenRoom } from '../api'
import { demoRoomForInvite, invitePreviewRoomV2, participateRoomV2 } from '../api/roomModes'
import type { RoomV2InvitePreview } from '../api/roomModesTypes'
import { loginHref } from '../components/layout/nav'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, ButtonLink } from '../components/ui/Button'
import { Skeleton } from '../components/ui/ListStatus'
import { Card } from '../components/ui/primitives'
import { useAuth, useToast } from '../context/AppContext'

const DISPLAY_NAME_MAX = 40

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: RoomV2InvitePreview }
  | { status: 'not_found' }
  | { status: 'unavailable' }

function previewErrorCode(reason: unknown): string | undefined {
  if (typeof reason === 'object' && reason !== null && 'code' in reason) {
    const code = (reason as { code?: unknown }).code
    return typeof code === 'string' ? code : undefined
  }
  return undefined
}

function PreviewSkeleton() {
  return (
    <div role="status" aria-busy="true" className="min-w-0">
      <span className="sr-only">Đang tải thông tin phòng…</span>
      <div className="mb-6 grid gap-3 border-b border-line pb-6">
        <Skeleton className="h-8 w-2/3" />
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2">
          <Skeleton className="h-5 w-20" /><Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-16" /><Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-16" /><Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-20" /><Skeleton className="h-5 w-1/4" />
          <Skeleton className="h-5 w-20" /><Skeleton className="h-5 w-3/5" />
        </div>
      </div>
      <div className="space-y-4">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-10 w-52" />
      </div>
    </div>
  )
}

function PreviewSummary({ preview }: { preview: RoomV2InvitePreview }) {
  const statusText = preview.status === 'closed'
    ? 'Phòng đã đóng'
    : preview.phase === 'IN_GAME'
      ? 'Đang đấu — bạn vẫn vào hàng chờ cho ván sau được'
      : 'Đang chờ người'
  return (
    <section aria-label="Thông tin phòng" className="mb-6 grid gap-3 border-b border-line pb-6">
      <h2 className="font-display text-2xl font-bold break-words">{preview.room_name}</h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        <dt className="text-fg-muted">Chủ phòng</dt>
        <dd className="min-w-0 break-words">{preview.host_name ?? 'Chủ phòng'}</dd>
        <dt className="text-fg-muted">Thể thức</dt>
        <dd>{preview.room_mode === 'NORMAL' ? 'Từng ván' : `BO${preview.best_of ?? 1}`}</dd>
        <dt className="text-fg-muted">Mức độ</dt>
        <dd>{preview.play_style === 'tryhard' ? 'Nghiêm túc' : 'Vui vẻ'}</dd>
        <dt className="text-fg-muted">Số người</dt>
        <dd>{preview.active_members} người</dd>
        <dt className="text-fg-muted">Trạng thái</dt>
        <dd className="min-w-0 break-words">{statusText}</dd>
      </dl>
    </section>
  )
}

export default function JoinRoom() {
  const { inviteCode } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, role, loggedIn } = useAuth()
  const { notify } = useToast()
  const inputId = useId()
  const pendingRef = useRef(false)
  const stateInviteCode = (location.state as { inviteCode?: unknown } | null)?.inviteCode
  const effectiveInviteCode = typeof stateInviteCode === 'string'
    ? stateInviteCode.trim()
    : inviteCode === 'discovery'
      ? ''
      : (inviteCode ?? '').trim()
  const inviteFromDiscovery = typeof stateInviteCode === 'string'

  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [previewState, setPreviewState] = useState<PreviewState>(() =>
    effectiveInviteCode ? { status: 'loading' } : { status: 'idle' },
  )

  const actorRole = role ?? (loggedIn || user ? 'user' : 'guest')
  const isGuest = actorRole === 'guest'
  const actorId = isGuest ? '' : (user?.id ?? currentUser.id)
  const returnPath = location.pathname + location.search + location.hash

  useEffect(() => {
    if (!effectiveInviteCode) {
      setPreviewState({ status: 'idle' })
      return
    }
    let active = true
    setPreviewState({ status: 'loading' })
    void invitePreviewRoomV2({ id: actorId, role: actorRole }, effectiveInviteCode).then(
      (data) => {
        if (active) setPreviewState({ status: 'ready', data })
      },
      (reason: unknown) => {
        if (!active) return
        setPreviewState({ status: previewErrorCode(reason) === 'P0002' ? 'not_found' : 'unavailable' })
      },
    )
    return () => { active = false }
  }, [effectiveInviteCode, actorId, actorRole])

  const preview = previewState.status === 'ready' ? previewState.data : null
  // The preview only knows v2 rooms, so a signed-in account keeps the plain form: the code may be a v1 room.
  const invalidLink = previewState.status === 'not_found' && isGuest

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pendingRef.current || pending || isGuest) return
    if (!effectiveInviteCode) {
      setError('Thiếu lời mời. Hãy quay lại danh sách phòng công khai và chọn tham gia lại.')
      return
    }
    const trimmed = displayName.trim()
    if (!trimmed || trimmed.length > DISPLAY_NAME_MAX) {
      setError('Vui lòng nhập tên hiển thị (1–40 ký tự).')
      return
    }
    pendingRef.current = true
    setPending(true)
    setError(null)
    try {
      const demoRoomId = demoRoomForInvite(effectiveInviteCode)
      if (demoRoomId) {
        await participateRoomV2({ id: actorId, role: actorRole }, demoRoomId, 'join', trimmed)
        navigate(`/rooms/${demoRoomId}`, { replace: true, state: null })
        notify('Đã tham gia phòng', 'Đã thêm bạn vào hàng chờ thử nghiệm.')
        return
      }
      const result = await joinOpenRoom(effectiveInviteCode, trimmed)
      if (result.ok) {
        navigate(`/rooms/${result.data.room_id}`, { replace: true, state: null })
        notify('Đã tham gia phòng', 'Đang xác nhận vị trí của bạn từ hàng chờ hiện tại.')
        return
      }
      const message = result.error.message.split(effectiveInviteCode).join('[ẩn]')
      setError(message)
      notify(message)
    } catch (reason) {
      const rawMessage = reason instanceof Error ? reason.message : 'Không thể tham gia phòng lúc này.'
      const message = effectiveInviteCode ? rawMessage.split(effectiveInviteCode).join('[ẩn]') : rawMessage
      setError(message)
      notify(message)
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  const headerDescription = isGuest
    ? 'Xem thông tin phòng và đăng nhập để tham gia.'
    : inviteFromDiscovery
      ? 'Nhập tên hiển thị để gửi yêu cầu tham gia phòng công khai.'
      : inviteCode
        ? `Mã mời: ${inviteCode}`
        : 'Nhập tên hiển thị để vào hàng chờ.'

  return (
    <div className="min-w-0">
      <PageHeader art="room-invite" title="Tham gia phòng mở" description={headerDescription} />
      <Card className="my-6 max-w-lg min-w-0 p-6">
        {!effectiveInviteCode ? (
          <section className="space-y-4">
            <p role="alert">Không tìm thấy lời mời. Vui lòng chọn phòng hoặc mở lại liên kết mời hợp lệ.</p>
            <ButtonLink to="/rooms" variant="outline">Chọn phòng</ButtonLink>
          </section>
        ) : isGuest && previewState.status === 'loading' ? (
          <PreviewSkeleton />
        ) : invalidLink ? (
          <section className="space-y-4">
            <p role="alert" className="text-sm text-danger">Link mời không đúng hoặc đã hết hiệu lực.</p>
            <div className="flex flex-wrap items-center gap-3">
              <ButtonLink to="/rooms" variant="outline">Xem danh sách phòng</ButtonLink>
              <ButtonLink to="/" variant="ghost">Về trang chủ</ButtonLink>
            </div>
          </section>
        ) : (
          <>
            {preview && <PreviewSummary preview={preview} />}
            {preview?.status === 'closed' && preview.my_status !== 'active' ? (
              <section className="space-y-4">
                <p role="alert" className="text-sm text-fg-muted">Phòng đã đóng, không nhận thêm người.</p>
                <ButtonLink to={isGuest ? '/' : '/rooms'} variant="outline">
                  {isGuest ? 'Về trang chủ' : 'Xem danh sách phòng'}
                </ButtonLink>
              </section>
            ) : isGuest ? (
              <section className="space-y-4">
                <p className="text-sm text-fg-muted">
                  {preview
                    ? 'Đăng nhập để vào phòng này và tham gia hàng chờ.'
                    : 'Bạn được mời vào một phòng đấu. Đăng nhập để xem thông tin phòng và tham gia.'}
                </p>
                <ButtonLink to={loginHref('login', returnPath)} variant="primary">
                  Đăng nhập để vào phòng
                </ButtonLink>
              </section>
            ) : preview?.my_status === 'kicked' ? (
              <p role="alert" className="text-sm text-danger">
                Chủ phòng đã xóa bạn khỏi phòng này nên bạn không vào lại được.
              </p>
            ) : preview?.my_status === 'active' ? (
              <section className="space-y-4">
                <p className="text-sm text-fg-muted">Bạn đã ở trong phòng này.</p>
                <ButtonLink to={`/rooms/${preview.room_id}`}>Vào phòng</ButtonLink>
              </section>
            ) : (
              <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
                <div className="flex min-w-0 flex-col gap-2">
                  <label htmlFor={inputId} className="text-sm font-medium text-fg">
                    Tên hiển thị
                  </label>
                  <input
                    id={inputId}
                    type="text"
                    maxLength={DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(event) => {
                      setDisplayName(event.target.value)
                      if (error) setError(null)
                    }}
                    placeholder="Nhập tên hiển thị trong phòng"
                    className="h-10 w-full rounded-btn border border-line-strong bg-surface-2 px-3 text-sm text-fg placeholder:text-fg-subtle focus:border-gold focus:outline-none"
                  />
                  <p className="text-xs text-fg-muted">Tối đa {DISPLAY_NAME_MAX} ký tự.</p>
                </div>
                {error && (
                  <p role="alert" className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary" disabled={pending}>
                    {pending ? 'Đang vào phòng…' : 'Vào phòng'}
                  </Button>
                  <ButtonLink to="/dashboard" variant="ghost">
                    Quay lại
                  </ButtonLink>
                </div>
              </form>
            )}
          </>
        )}
      </Card>
    </div>
  )
}
