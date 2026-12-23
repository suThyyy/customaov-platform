import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { adminErrorText, errorCode, platformAdmin } from '../api/platformAdmin'
import { loginHref } from '../components/layout/nav'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, ButtonLink } from '../components/ui/Button'
import { useAuth, useToast } from '../context/AppContext'
import { useAppConfig } from '../platform/store'

const KEY = 'customaov.role-invite'
const stored = () => { try { return sessionStorage.getItem(KEY) ?? '' } catch { return '' } }
const FINAL = ['invite_invalid', 'invite_expired', 'already_admin']

/** The token arrives after `#`, so it never reaches a server log, and leaves the address bar at once. */
export default function AcceptInvite() {
  const { hash } = useLocation(), navigate = useNavigate(), { notify } = useToast(), { settings } = useAppConfig()
  const { loggedIn, loading, role, refreshRole, setMockRole } = useAuth()
  const [token, setToken] = useState(() => (/^#[0-9a-f]{64}$/.test(hash) ? hash.slice(1) : stored()))
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), sending = useRef(false)
  useEffect(() => {
    if (!/^#[0-9a-f]{64}$/.test(hash)) return
    setToken(hash.slice(1))
    try { sessionStorage.setItem(KEY, hash.slice(1)) } catch { /* Works until this page is closed. */ }
    navigate('/nhan-quyen', { replace: true })
  }, [hash, navigate])

  const forget = () => { try { sessionStorage.removeItem(KEY) } catch { /* Nothing stored. */ } }
  const accept = async () => {
    if (sending.current) return
    sending.current = true; setBusy(true); setError('')
    try {
      await platformAdmin.acceptInvite(token)
      forget()
      setMockRole('admin')
      await refreshRole()
      notify('Bạn đã có quyền Admin.', 'Bạn tạo được phòng, cộng đồng và giải đấu.')
      navigate('/dashboard', { replace: true })
    } catch (e) {
      if (FINAL.includes(errorCode(e))) { forget(); setToken('') }
      setError(adminErrorText(e))
      sending.current = false; setBusy(false)
    }
  }
  const organizer = role === 'admin' || role === 'super_admin'
  return <div className="min-w-0 space-y-6 pb-8">
    <PageHeader art="admin" variant="discover" title="Nhận quyền Admin" description="Admin tạo và điều hành được phòng, cộng đồng và giải đấu trên CustomAOV." />
    <section className="space-y-4 rounded-card border border-line bg-surface p-4 md:p-6">
      {error && <p role="alert" className="text-danger">{error}</p>}
      {!token ? !error && <p>Mở lại đúng link bạn được gửi. Link chỉ dùng được một lần.</p>
        : loading ? <p role="status">Đang kiểm tra tài khoản…</p>
        : !loggedIn ? <><p>Đăng nhập hoặc đăng ký bằng đúng email được mời, sau đó quay lại đây trong tab này.</p>
          <div className="flex flex-wrap gap-2"><ButtonLink size="lg" to={loginHref('login', '/nhan-quyen')}>Đăng nhập</ButtonLink>{settings.reg && <ButtonLink size="lg" variant="outline" to={loginHref('register', '/nhan-quyen')}>Đăng ký</ButtonLink>}</div></>
        : organizer ? <p>Tài khoản này đã có quyền Admin nên không cần dùng link.</p>
        : <Button size="lg" disabled={busy} onClick={() => void accept()}>{busy ? 'Đang xử lý…' : 'Nhận quyền Admin'}</Button>}
    </section>
  </div>
}
