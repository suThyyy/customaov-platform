import { platformMessage } from '../../platform/errors'

export class SupabaseAdapterError extends Error {
  readonly code?: string
  readonly status?: number

  constructor(message: string, code?: string, status?: number) {
    super(message)
    this.name = 'SupabaseAdapterError'
    this.code = code
    this.status = status
  }
}

const RATE_LIMIT_RE = /rate limit|too many|over_email_send_rate_limit/i

const authMessages: Array<[RegExp, string]> = [
  [/insufficient_aal|aal2/i, 'Tài khoản đang bật xác thực hai lớp. Nhập mã 6 số từ ứng dụng xác thực.'],
  [/mfa_verification_failed|invalid totp/i, 'Mã chưa đúng hoặc đã hết hạn. Nhập mã mới nhất.'],
  [/invalid login|invalid credentials/i, 'Email hoặc mật khẩu không đúng.'],
  [/email not confirmed|not confirmed/i, 'Email chưa được xác minh. Hãy nhập mã OTP đã gửi.'],
  [RATE_LIMIT_RE, 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.'],
  [/same_password|same password|different from the old password/i, 'Mật khẩu mới phải khác mật khẩu hiện tại.'],
  [/at least (\d+) characters/i, 'Mật khẩu phải có ít nhất $1 ký tự.'],
  [/known to be weak/i, 'Mật khẩu này quá dễ đoán. Hãy chọn mật khẩu khác.'],
  [/weak_password|password.*at least/i, 'Mật khẩu chưa đủ mạnh. Hãy thêm chữ hoa, số hoặc ký tự đặc biệt.'],
  [/session missing|auth session missing/i, 'Liên kết đặt lại mật khẩu đã hết hạn. Hãy yêu cầu gửi lại thư mới.'],
  [/expired|token.*invalid|otp.*invalid/i, 'Mã OTP không đúng hoặc đã hết hạn.'],
  [/already registered|user already/i, 'Email này đã được đăng ký.'],
  [/password/i, 'Mật khẩu không hợp lệ.'],
]

export function isRateLimitAuthError(error: unknown): boolean {
  const candidate = error as { message?: string; code?: string; status?: number } | null | undefined
  if (candidate?.status === 429) return true
  const raw = error instanceof Error ? error.message : String(candidate?.message ?? error ?? '')
  return RATE_LIMIT_RE.test(`${raw} ${candidate?.code ?? ''}`)
}

export function mapSupabaseAuthError(error: unknown): SupabaseAdapterError {
  const candidate = error as { message?: string; code?: string; status?: number } | null | undefined
  const raw = error instanceof Error ? error.message : String(candidate?.message ?? error ?? '')
  const haystack = `${raw} ${candidate?.code ?? ''}`
  const known = authMessages.find(([pattern]) => pattern.test(haystack))
  const message = candidate?.status === 429
    ? 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.'
    : known?.[1].replace('$1', haystack.match(known[0])?.[1] ?? '')
      ?? 'Không thể xác thực lúc này. Vui lòng thử lại.'
  return new SupabaseAdapterError(message, candidate?.code, candidate?.status)
}

export function throwSupabase(error: unknown): never {
  const candidate = error as { message?: string; code?: string; status?: number }
  throw new SupabaseAdapterError(platformMessage(candidate) || candidate?.message ||'Supabase request failed', candidate?.code, candidate?.status)
}
