/** Codes raised by the platform guards; they can come back from any write on the site. */
const GUARDS: Record<string, string> = {
  account_locked: 'Tài khoản của bạn đang bị khóa. Bạn chỉ xem được, không tạo hay sửa được.',
  account_muted: 'Bạn đang bị cấm đăng bài và bình luận.',
  account_restricted: 'Tài khoản của bạn đang bị hạn chế nên chưa nhận được quyền này.',
  maintenance: 'Web đang bảo trì. Bạn xem được nhưng chưa tạo hay sửa được.',
  feature_off: 'Tính năng này đang tạm tắt.',
  format_off: 'Thể thức này đang tạm tắt. Hãy chọn thể thức khác.',
  room_limit: 'Bạn đã mở đủ số phòng cho phép. Hãy đóng bớt phòng cũ.',
  post_too_long: 'Bài viết dài quá giới hạn hiện tại.',
  registration_closed: 'Đang tạm dừng nhận tài khoản mới.',
  community_locked: 'Cộng đồng này đang bị khóa. Bạn chỉ xem được.',
  platform_hidden: 'Bài này do Super Admin ẩn nên không hiện lại được.',
  TOURNAMENT_CANCELLED: 'Giải này đã bị hủy.',
}
/** Vietnamese message when an error comes from a platform guard, otherwise null. */
export function platformMessage(error: unknown): string | null {
  const raw = typeof error === 'string' ? error : (error as { message?: unknown } | null)?.message
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(GUARDS, raw.trim()) ? GUARDS[raw.trim()] : null
}
