import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { DATA_SOURCE } from '../../api'
import { getSupabaseClient } from '../../api/supabase/client'
import { Button } from '../../components/ui/Button'
import { Field, input } from './ui'

type Step = { at: 'checking' | 'ok' | 'start' } | { at: 'failed'; text: string } | { at: 'code'; factorId: string; qr?: string; secret?: string }
const NAME = 'CustomAOV Super Admin'

/** The server refuses every admin call below aal2; this screen gets the session there. Mock has no session to raise. */
export function MfaGate({ children }: { children: ReactNode }) {
  const real = DATA_SOURCE === 'supabase'
  const [step, setStep] = useState<Step>({ at: real ? 'checking' : 'ok' })
  const check = useCallback(async () => {
    setStep({ at: 'checking' })
    const { mfa } = getSupabaseClient().auth
    const level = await mfa.getAuthenticatorAssuranceLevel()
    if (level.error) return setStep({ at: 'failed', text: 'Chưa kiểm tra được xác thực hai lớp.' })
    if (level.data.currentLevel === 'aal2') return setStep({ at: 'ok' })
    const factors = await mfa.listFactors()
    if (factors.error) return setStep({ at: 'failed', text: 'Chưa đọc được cách xác thực của tài khoản.' })
    const ready = factors.data.totp[0]
    setStep(ready ? { at: 'code', factorId: ready.id } : { at: 'start' })
  }, [])
  useEffect(() => {
    if (!real) return
    const again = () => void check().catch(() => setStep({ at: 'failed', text: 'Mất kết nối khi kiểm tra xác thực hai lớp.' }))
    again()
    window.addEventListener('customaov:mfa-required', again)
    return () => window.removeEventListener('customaov:mfa-required', again)
  }, [real, check])

  const enroll = async () => {
    const { mfa } = getSupabaseClient().auth
    try {
      const old = await mfa.listFactors()
      // An abandoned setup keeps the name and would block a new one.
      for (const f of old.data?.all ?? []) if (f.status === 'unverified' && f.friendly_name === NAME) await mfa.unenroll({ factorId: f.id })
      const { data, error } = await mfa.enroll({ factorType: 'totp', friendlyName: NAME })
      if (error) throw error
      setStep({ at: 'code', factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    } catch { setStep({ at: 'failed', text: 'Chưa tạo được mã. Kiểm tra xem Supabase đã bật xác thực hai lớp (TOTP) chưa.' }) }
  }

  if (step.at === 'ok') return children
  return <main id="main" className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-4 p-4">
    <h1>Xác thực hai lớp</h1>
    {step.at === 'checking' && <p role="status" className="text-fg-muted">Đang kiểm tra…</p>}
    {step.at === 'failed' && <><p role="alert" className="text-danger">{step.text}</p><Button size="lg" variant="outline" onClick={() => void check().catch(() => setStep({ at: 'failed', text: 'Vẫn chưa kết nối được.' }))}>Thử lại</Button></>}
    {step.at === 'start' && <><p className="text-fg-muted">Trang quản trị cần thêm một mã 6 số từ ứng dụng trên điện thoại, ví dụ Google Authenticator. Chỉ cài một lần.</p><Button size="lg" onClick={() => void enroll()}>Cài đặt</Button></>}
    {step.at === 'code' && <CodeForm step={step} onDone={() => setStep({ at: 'ok' })} />}
    <a href="/dashboard" className="inline-flex min-h-11 items-center justify-center text-sm text-fg-muted hover:text-fg">Về trang chính</a>
  </main>
}

function CodeForm({ step, onDone }: { step: Extract<Step, { at: 'code' }>; onDone: () => void }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!/^\d{6}$/.test(code)) return setError('Nhập đủ 6 số.')
    setBusy(true); setError('')
    try {
      const { error: refused } = await getSupabaseClient().auth.mfa.challengeAndVerify({ factorId: step.factorId, code })
      if (!refused) return onDone()
      setError(refused.status === 429 ? 'Thử quá nhiều lần. Chờ một lúc rồi nhập lại.' : 'Mã chưa đúng hoặc đã hết hạn. Nhập mã mới nhất.')
      setCode('')
    } catch { setError('Mất kết nối. Hãy thử lại.') }
    setBusy(false)
  }
  return <form className="space-y-4" onSubmit={e => void submit(e)} noValidate>
    {step.qr && <div className="space-y-3"><p className="text-fg-muted">Mở ứng dụng xác thực, quét mã này rồi nhập 6 số hiện ra.</p>
      <img src={step.qr} alt="Mã QR để thêm CustomAOV vào ứng dụng xác thực" className="mx-auto size-48 rounded-card bg-white p-2" />
      <p className="text-sm text-fg-muted">Không quét được thì nhập khóa: <code className="break-all text-fg">{step.secret}</code></p></div>}
    <Field label="Mã 6 số"><input className={input} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></Field>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</Button>
  </form>
}
