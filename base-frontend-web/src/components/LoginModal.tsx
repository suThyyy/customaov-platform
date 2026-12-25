import { startTransition, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { KeyRound, LogIn, Mail, UserPlus } from 'lucide-react'
import { cn } from '../lib/cn'
import { useAuth, useToast } from '../context/AppContext'
import { authAdapter, currentUser } from '../api'
import { idleRecovery, readAuthUrl, safeNextPath } from '../api/supabase/auth'
import { isRateLimitAuthError } from '../api/supabase/errors'
import { useAppConfig } from '../platform/store'
import { loginHref } from './layout/nav'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'
import { Tabs } from './ui/Tabs'
import { Avatar, LevelPill } from './ui/primitives'

export type LoginIntent = 'login' | 'register' | 'start' | 'reset'
type AuthTab = 'login' | 'register'
type AuthView = 'auth' | 'forgot' | 'reset'
const TITLES: Record<LoginIntent, string> = {
  login: 'Đăng nhập',
  register: 'Đăng ký tài khoản',
  start: 'Bắt đầu với customAOV',
  reset: 'Đặt mật khẩu mới',
}
const REGISTRATION_OFF = 'Đang tạm dừng nhận tài khoản mới. Bạn đã có tài khoản thì vẫn đăng nhập được.'
const RESET_REQUEST_SENT = 'Nếu email này có tài khoản, bạn sẽ nhận được thư đặt lại mật khẩu.'
const GOOGLE_FAILED = 'Chưa đăng nhập được bằng Google. Hãy thử lại.'
const USER_NOT_FOUND_RE = /user not found|email not found|user_not_found/i

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.96 10.71A5.41 5.41 0 0 1 3.68 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.59A8.96 8.96 0 0 0 9 0 9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  )
}

function inputWrapCls(hasError: boolean): string {
  return cn(
    'flex h-10 items-center rounded-btn border bg-black/25 px-3 transition-colors focus-within:border-gold/70',
    hasError ? 'border-danger' : 'border-line-strong',
  )
}

/**
 * Hộp đăng nhập / đăng ký:
 * - Chế độ mock: đăng nhập nhanh bằng tài khoản mẫu.
 * - Chế độ supabase: email/password, OTP, quên mật khẩu và Google OAuth qua Supabase Auth.
 */
export function LoginModal({
  intent,
  onClose,
  redirectTo = '/dashboard',
}: {
  intent: LoginIntent | null
  onClose: () => void
  redirectTo?: string
}) {
  if (authAdapter.authFlow === 'supabase') {
    if (!authAdapter.emailAuth) return <Modal open={intent !== null} onClose={onClose} title="Đăng nhập"><p role="alert">Chưa cấu hình xác thực Supabase. Không thể dùng tài khoản mẫu thay thế.</p></Modal>
    return <SupabaseLoginModal intent={intent} onClose={onClose} redirectTo={redirectTo} />
  }
  return <MockLoginModal intent={intent} onClose={onClose} redirectTo={redirectTo} />
}

function SupabaseLoginModal({
  intent,
  onClose,
  redirectTo,
}: {
  intent: LoginIntent | null
  onClose: () => void
  redirectTo: string
}) {
  const { login, loggedIn, loading: authLoading } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const uid = useId()
  const { reg } = useAppConfig().settings
  const open = intent !== null
  const [view, setView] = useState<AuthView>(intent === 'reset' ? 'reset' : 'auth')
  const [chosenTab, setTab] = useState<AuthTab>(intent === 'register' ? 'register' : 'login')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [needsOtp, setNeedsOtp] = useState(false)
  const [forgotSent, setForgotSent] = useState(false)
  const [googleOn, setGoogleOn] = useState(false)
  const [askCode, setAskCode] = useState(false)
  const [mfaCode, setMfaCode] = useState('')
  const recoverySource = authAdapter.emailAuth?.recovery ?? idleRecovery
  const recovery = useSyncExternalStore(recoverySource.subscribe, recoverySource.get)
  const contentRef = useRef<HTMLDivElement>(null)
  const saving = useRef(false)
  // An account already waiting for its code may still finish after registration is turned off.
  const tab: AuthTab = reg || needsOtp ? chosenTab : 'login'
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [urlErrorSeen, setUrlErrorSeen] = useState(false)
  const urlError = intent === 'reset' || urlErrorSeen ? '' : readAuthUrl(location.search, location.hash).error
  // Supabase chỉ trả "Database error saving new user" khi trigger chặn đăng ký.
  const registrationBlocked = /registration_closed/.test(urlError) || (!reg && /saving new user/i.test(urlError))
  const authError = error || (urlError && (registrationBlocked ? REGISTRATION_OFF : GOOGLE_FAILED))
  const resetReady = view === 'reset' && recovery.status === 'ready'
  const checking = authLoading || recovery.status === 'checking'

  useEffect(() => {
    if (!intent) return
    setView(intent === 'reset' ? 'reset' : 'auth')
    setTab(intent === 'register' ? 'register' : 'login')
    setNeedsOtp(false)
    setForgotSent(false)
    setOtp('')
    setNewPassword('')
    setConfirmPassword('')
    setAskCode(false)
    setMfaCode('')
    setError('')
  }, [intent])

  const screenKey = [view, forgotSent, needsOtp, askCode, checking, recovery.status].join()
  useEffect(() => {
    if (!intent) return
    const timer = window.setTimeout(() => contentRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [intent, screenKey])

  // Bấm nhầm ra nền không được làm mất form: link trong thư chỉ dùng một lần.
  useEffect(() => {
    if (!resetReady) return
    const keepOpen = (event: MouseEvent) => {
      const backdrop = contentRef.current?.closest('[role="dialog"]')?.previousElementSibling
      if (backdrop && event.target === backdrop) event.stopPropagation()
    }
    document.addEventListener('click', keepOpen, true)
    return () => document.removeEventListener('click', keepOpen, true)
  }, [resetReady])

  const abandoning = view === 'reset' && (recovery.status === 'ready' || recovery.status === 'checking')
  const close = useCallback(() => {
    if (saving.current) return
    if (abandoning) notify('Chưa đổi mật khẩu', 'Muốn thử lại, hãy đăng xuất rồi chọn "Quên mật khẩu".')
    recoverySource.clear()
    onClose()
  }, [abandoning, notify, onClose, recoverySource])

  useEffect(() => {
    if (!open || view !== 'auth' || !authAdapter.emailAuth?.googleEnabled) return
    let active = true
    void authAdapter.emailAuth.googleEnabled().then(
      (enabled) => { if (active) setGoogleOn(enabled === true) },
      () => { if (active) setGoogleOn(false) },
    )
    return () => { active = false }
  }, [open, view])

  const targetRoute = safeNextPath(redirectTo)

  const finish = (user: Awaited<ReturnType<NonNullable<typeof authAdapter.emailAuth>['login']>>['user']) => {
    notify(needsOtp ? 'Xác minh thành công' : tab === 'register' ? 'Đăng ký thành công' : 'Đã đăng nhập', `Xin chào ${user.displayName}!`)
    navigate(targetRoute, { replace: true })
    startTransition(() => login(user))
  }

  const clearError = () => {
    setError('')
    setUrlErrorSeen(true)
  }

  const goToLogin = () => {
    if (intent === 'reset') {
      recoverySource.clear()
      navigate(loginHref('login', targetRoute), { replace: true })
    }
    setView('auth')
    setTab('login')
    setForgotSent(false)
    clearError()
  }

  const goToForgot = () => {
    setView('forgot')
    setForgotSent(false)
    clearError()
  }

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting || !authAdapter.emailAuth) return
    clearError()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Hãy nhập địa chỉ email hợp lệ.')
    // Đăng nhập: tài khoản CustomAOV cũ có thể dùng mật khẩu 6–7 ký tự, để Supabase tự kiểm.
    // Đăng ký: tối thiểu 6 ký tự, khớp app cũ (minlength="6") và mặc định của Supabase Auth.
    if (!needsOtp && tab === 'login' && !password) return setError('Hãy nhập mật khẩu.')
    if (!needsOtp && tab === 'register' && password.length < 6) return setError('Mật khẩu phải có ít nhất 6 ký tự.')
    if (tab === 'register' && !needsOtp && !displayName.trim()) return setError('Tên hiển thị không được để trống.')
    setSubmitting(true)
    try {
      if (needsOtp) {
        if (!otp.trim()) throw new Error('Hãy nhập mã OTP đã gửi tới email.')
        finish((await authAdapter.emailAuth.verifyOtp(email, otp)).user)
      } else if (tab === 'login') {
        finish((await authAdapter.emailAuth.login(email, password)).user)
      } else {
        const result = await authAdapter.emailAuth.signUp(email, password, displayName)
        if (result.needsOtp) {
          setNeedsOtp(true)
          notify('Đã gửi mã OTP', 'Kiểm tra hộp thư và nhập mã xác minh.')
        } else if (result.user) finish(result.user)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể xác thực lúc này. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const submitForgot = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting || !authAdapter.emailAuth) return
    clearError()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Hãy nhập địa chỉ email hợp lệ.')
    setSubmitting(true)
    try {
      await authAdapter.emailAuth.requestPasswordReset(email, targetRoute)
      setForgotSent(true)
    } catch (reason) {
      if (isRateLimitAuthError(reason)) {
        setError(reason instanceof Error ? reason.message : 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.')
      } else if (reason instanceof Error && USER_NOT_FOUND_RE.test(reason.message)) {
        setForgotSent(true)
      } else {
        setError(reason instanceof Error ? reason.message : 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const submitReset = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting || !authAdapter.emailAuth || !resetReady) return
    setError('')
    if (newPassword.length < 6) return setError('Mật khẩu phải có ít nhất 6 ký tự.')
    if (newPassword !== confirmPassword) return setError('Mật khẩu nhập lại không khớp.')
    if (askCode && !/^\d{6}$/.test(mfaCode)) return setError('Nhập đủ 6 số từ ứng dụng xác thực.')
    setSubmitting(true)
    saving.current = true
    try {
      await authAdapter.emailAuth.updatePassword(newPassword, askCode ? mfaCode : undefined)
      notify('Đã cập nhật mật khẩu', 'Mật khẩu mới đã sẵn sàng sử dụng.')
      navigate(targetRoute, { replace: true })
    } catch (reason) {
      setAskCode(['insufficient_aal', 'mfa_verification_failed'].includes((reason as { code?: string } | null)?.code ?? ''))
      setMfaCode('')
      setError(reason instanceof Error ? reason.message : 'Không thể cập nhật mật khẩu lúc này. Vui lòng thử lại.')
    } finally {
      saving.current = false
      setSubmitting(false)
    }
  }

  const handleGoogle = async () => {
    if (submitting || !authAdapter.emailAuth) return
    clearError()
    setSubmitting(true)
    try {
      await authAdapter.emailAuth.signInWithGoogle(targetRoute)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể đăng nhập bằng Google lúc này. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const showGoogle =
    googleOn &&
    view === 'auth' &&
    !needsOtp &&
    (tab === 'login' ? !(intent === 'register' && !reg) : reg)

  const title =
    view === 'forgot'
      ? 'Quên mật khẩu'
      : view === 'reset'
        ? TITLES.reset
        : needsOtp
          ? 'Xác minh email'
          : tab === 'register'
            ? TITLES.register
            : TITLES.login

  return (
    <Modal open={open} onClose={close} title={title}>
      <div ref={contentRef}>
      {view === 'forgot' ? (
        forgotSent ? (
          <div className="mt-2 flex flex-col gap-4">
            <p role="status" tabIndex={-1} data-autofocus className="rounded-btn border border-line-strong bg-surface-2 px-3 py-3 text-sm text-fg">
              {RESET_REQUEST_SENT}
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={close}>Đóng</Button>
              <Button onClick={goToLogin}>Quay lại đăng nhập</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submitForgot} className="mt-2 flex flex-col gap-4" noValidate>
            <p className="text-sm text-fg-muted">Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.</p>
            {error && <p role="alert" className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
            <label className="text-sm font-medium">
              Email
              <span className={inputWrapCls(false)}>
                <input data-autofocus type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
              </span>
            </label>
            <div className="mt-2 flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={goToLogin} disabled={submitting}>Quay lại đăng nhập</Button>
              <Button type="submit" disabled={submitting} leftIcon={<Mail size={17} aria-hidden />}>
                {submitting ? 'Đang gửi…' : 'Gửi thư đặt lại'}
              </Button>
            </div>
          </form>
        )
      ) : view === 'reset' ? (
        checking ? (
          <p role="status" tabIndex={-1} data-autofocus className="mt-2 text-sm text-fg-muted">Đang kiểm tra liên kết đặt lại mật khẩu…</p>
        ) : resetReady ? (
          <form onSubmit={submitReset} className="mt-2 flex flex-col gap-4" noValidate>
            {error && <p role="alert" className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
            {recovery.email && <p className="text-sm text-fg-muted">Tài khoản: <strong className="break-all text-fg">{recovery.email}</strong></p>}
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium">
                Mật khẩu mới
                <span className={inputWrapCls(false)}>
                  <input data-autofocus={!askCode || undefined} type="password" autoComplete="new-password" minLength={6} aria-describedby={`${uid}-new-pw-hint`} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
                </span>
              </label>
              <p id={`${uid}-new-pw-hint`} className="text-xs text-fg-muted">Tối thiểu 6 ký tự.</p>
            </div>
            <label className="text-sm font-medium">
              Nhập lại mật khẩu mới
              <span className={inputWrapCls(false)}>
                <input type="password" autoComplete="new-password" minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
              </span>
            </label>
            {askCode && (
              <label className="text-sm font-medium">
                Mã xác thực 6 số
                <span className={inputWrapCls(false)}>
                  <input data-autofocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ''))} className="h-full min-w-0 flex-1 bg-transparent text-base tracking-widest outline-none" />
                </span>
              </label>
            )}
            <div className="mt-2 flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={close} disabled={submitting}>Để sau</Button>
              <Button type="submit" disabled={submitting} leftIcon={<KeyRound size={17} aria-hidden />}>
                {submitting ? 'Đang lưu…' : 'Cập nhật mật khẩu'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-2 flex flex-col gap-4">
            <p role="alert" tabIndex={-1} data-autofocus className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">
              {recovery.status === 'failed' || !loggedIn
                ? 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.'
                : 'Chưa có xác nhận đặt lại mật khẩu từ email. Hãy mở đúng liên kết khôi phục hoặc gửi yêu cầu mới.'}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              {loggedIn ? (
                <Button variant="secondary" onClick={close}>Về trang chính</Button>
              ) : (
                <Button variant="secondary" onClick={goToLogin}>Quay lại đăng nhập</Button>
              )}
              <Button onClick={goToForgot} leftIcon={<Mail size={17} aria-hidden />}>
                Gửi lại thư đặt lại mật khẩu
              </Button>
            </div>
          </div>
        )
      ) : authLoading ? (
        <p role="status" tabIndex={-1} data-autofocus className="mt-2 text-sm text-fg-muted">Đang kiểm tra phiên đăng nhập…</p>
      ) : (
        <>
          {!reg && !needsOtp && authError !== REGISTRATION_OFF && <p className="text-sm text-fg-muted">{REGISTRATION_OFF}</p>}
          {reg && !needsOtp && (
            <Tabs
              items={[{ id: 'login', label: 'Đăng nhập' }, { id: 'register', label: 'Đăng ký' }]}
              value={tab}
              onChange={(next) => { setTab(next); clearError() }}
              label="Chế độ tài khoản"
              idPrefix={`${uid}-supabase-auth`}
              itemClassName="h-10"
              stretch
            />
          )}
          <form onSubmit={submitAuth} className="mt-4 flex flex-col gap-4" noValidate>
            {authError && <p role="alert" className="rounded-btn border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger">{authError}</p>}
            <label className="text-sm font-medium">
              Email
              <span className={inputWrapCls(false)}>
                <input data-autofocus={!needsOtp || undefined} type="email" autoComplete="email" value={email} disabled={needsOtp} onChange={(event) => setEmail(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none disabled:opacity-60" />
              </span>
            </label>
            {tab === 'register' && !needsOtp && (
              <label className="text-sm font-medium">
                Tên hiển thị
                <span className={inputWrapCls(false)}><input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" /></span>
              </label>
            )}
            {needsOtp ? (
              <label className="text-sm font-medium">
                Mã OTP
                <span className={inputWrapCls(false)}><input data-autofocus inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base tracking-widest outline-none" /></span>
              </label>
            ) : (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">
                  Mật khẩu
                  <span className={inputWrapCls(false)}><input type="password" autoComplete={tab === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" /></span>
                </label>
                {tab === 'login' && (
                  <button
                    type="button"
                    onClick={goToForgot}
                    className="self-end text-sm font-medium text-gold transition-colors hover:text-gold-300"
                  >
                    Quên mật khẩu?
                  </button>
                )}
              </div>
            )}
            {showGoogle && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3 text-xs text-fg-subtle">
                  <span className="h-px flex-1 bg-line" aria-hidden />
                  hoặc
                  <span className="h-px flex-1 bg-line" aria-hidden />
                </div>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={submitting}
                  leftIcon={<GoogleMark />}
                  onClick={handleGoogle}
                >
                  Tiếp tục với Google
                </Button>
              </div>
            )}
            <div className="mt-2 flex justify-end gap-3">
              <Button variant="secondary" onClick={close} disabled={submitting}>Để sau</Button>
              <Button type="submit" disabled={submitting} leftIcon={tab === 'register' ? <UserPlus size={17} aria-hidden /> : <LogIn size={17} aria-hidden />}>
                {submitting ? 'Đang xử lý…' : needsOtp ? 'Xác minh' : tab === 'register' ? 'Đăng ký' : 'Đăng nhập'}
              </Button>
            </div>
          </form>
        </>
      )}
      </div>
    </Modal>
  )
}

function MockLoginModal({
  intent,
  onClose,
  redirectTo,
}: {
  intent: LoginIntent | null
  onClose: () => void
  redirectTo: string
}) {
  const { login } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const { reg } = useAppConfig().settings
  const registering = intent === 'register' && reg
  const titleKey: LoginIntent = intent === 'register' && !reg ? 'login' : intent === 'reset' ? 'login' : (intent ?? 'login')

  return (
    <Modal open={intent !== null} onClose={onClose} title={intent ? TITLES[titleKey] : ''}>
      {!reg && <p className="mb-2 text-sm text-fg-muted">{REGISTRATION_OFF}</p>}
      <p className="text-sm leading-relaxed text-fg-muted">
        Tính năng {registering ? 'đăng ký' : 'đăng nhập'} thật đang phát triển. Bạn có thể vào bằng tài
        khoản mẫu để xem giao diện người dùng.
      </p>
      <div className="mt-5 flex items-center gap-3 rounded-btn border border-line bg-surface-2 p-3">
        <Avatar src={currentUser.avatar} seed={currentUser.id} alt="" size={44} rounded="lg" />
        <div className="flex flex-col gap-1">
          <span className="text-base font-semibold">{currentUser.name}</span>
          <LevelPill level={currentUser.level ?? 1} className="self-start" />
        </div>
        <span className="ml-auto text-xs text-fg-subtle">Tài khoản mẫu</span>
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Để sau
        </Button>
        <Button
          data-autofocus
          leftIcon={<LogIn size={17} aria-hidden />}
          onClick={() => {
            notify('Đã đăng nhập (giả lập)', `Xin chào ${currentUser.name}!`)
            // Không gọi onClose trước: onClose xoá query ?next= ở landing và làm mất trang cần quay lại.
            // Điều hướng đi sẽ tự gỡ modal.
            navigate(redirectTo, { replace: true })
            // login phải nằm cùng transition với điều hướng (React Router v7 dùng startTransition).
            // Nếu gọi login() đồng bộ, landing render <Navigate> (= null) trong lúc chờ → trang trắng.
            startTransition(login)
          }}
        >
          Vào bằng tài khoản mẫu
        </Button>
      </div>
    </Modal>
  )
}
