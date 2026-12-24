import type { ErrorCode } from './contract'

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  FORBIDDEN: 'Bạn không có quyền điều khiển kênh phát này.',
  NOT_FOUND: 'Không tìm thấy kênh hoặc trận đấu.',
  CHANNEL_ENDED: 'Kênh phát đã kết thúc. Hãy mở lại kênh trước khi thao tác.',
  REVISION_CONFLICT: 'Trạng thái kênh vừa thay đổi. Hệ thống đã tải lại dữ liệu mới nhất.',
  CONTEXT_CHANGED: 'Trận hoặc ván đấu đã thay đổi. Hãy kiểm tra và xem trước lại.',
  ROSTER_CHANGED: 'Đội hình trong phòng vừa thay đổi. Hãy cập nhật nháp và xem trước lại.',
  SOURCE_CHANGED: 'Dữ liệu trận đấu vừa thay đổi. Hãy bấm xem trước lại trước khi phát.',
  INCOMPLETE_LINEUP: 'Đội hình chưa đủ 10 vị trí hoặc còn thiếu đường, tướng.',
  INVALID_LINEUP: 'Đội hình không hợp lệ (trùng người hoặc sai số lượng thành viên).',
  NOTHING_TO_REPLAY: 'Không có cảnh đội hình hợp lệ để phát lại.',
  COMMAND_REUSED: 'Mã lệnh bị trùng với nội dung khác. Hãy thử lại.',
  INVALID_REQUEST: 'Yêu cầu không hợp lệ.',
  ROOM_IN_TOURNAMENT: 'Phòng này thuộc giải đấu, hãy điều khiển từ kênh của giải.',
  RATE_LIMITED: 'Thao tác quá nhanh, vui lòng chờ giây lát.',
  FEATURE_OFF: 'Phát sóng OBS đang tạm tắt trên toàn hệ thống.',
}

export class BroadcastApiError extends Error {
  readonly code: ErrorCode
  readonly detail: unknown

  constructor(code: ErrorCode, detail?: unknown, message?: string) {
    super(message ?? ERROR_MESSAGES[code])
    this.name = 'BroadcastApiError'
    this.code = code
    this.detail = detail
  }
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, value)
}

export function getBroadcastErrorMessage(error: unknown): string {
  if (error instanceof BroadcastApiError) {
    return ERROR_MESSAGES[error.code]
  }
  if (error instanceof Error && isErrorCode(error.message)) {
    return ERROR_MESSAGES[error.message]
  }
  if (typeof error === 'object' && error !== null && 'code' in error && isErrorCode(error.code)) {
    return ERROR_MESSAGES[error.code]
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  return 'Không thể kết nối máy chủ phát sóng. Vui lòng thử lại.'
}

export function parseSupabaseBroadcastError(error: unknown): Error {
  if (error instanceof BroadcastApiError) return error
  if (typeof error !== 'object' || error === null) {
    return new Error('Lỗi không xác định khi gọi máy chủ phát sóng.')
  }

  const record = error as { message?: unknown; details?: unknown; detail?: unknown }
  const rawMessage = typeof record.message === 'string' ? record.message.trim() : ''
  let code: ErrorCode | null = isErrorCode(rawMessage) ? rawMessage : null

  if (!code && rawMessage) {
    for (const candidate of Object.keys(ERROR_MESSAGES) as ErrorCode[]) {
      if (rawMessage.includes(candidate)) {
        code = candidate
        break
      }
    }
  }

  if (!code) {
    return error instanceof Error ? error : new Error(rawMessage || 'Lỗi kết nối máy chủ phát sóng.')
  }

  const rawDetail = record.detail ?? record.details
  let detail: unknown = rawDetail
  if (typeof rawDetail === 'string' && rawDetail.trim()) {
    try {
      detail = JSON.parse(rawDetail)
    } catch {
      detail = rawDetail
    }
  }

  return new BroadcastApiError(code, detail)
}
