import { LogIn } from 'lucide-react'
import { PageHeader } from '../../layout/PageHeader'
import { ButtonLink } from '../../ui/Button'
import { Card } from '../../ui/primitives'

export function GuestRoomGate({ loginTo }: { loginTo: string }) {
  return (
    <div className="min-w-0">
      <PageHeader
        art="room"
        variant="discover"
        title="Đăng nhập để vào phòng"
        description="Phòng chỉ hiển thị đội hình và hàng chờ cho tài khoản đã đăng nhập."
      />
      <Card className="my-6 max-w-lg min-w-0 space-y-4 p-6">
        <p className="text-sm text-fg-muted">
          Đăng nhập để tiếp tục vào phòng này, hoặc dùng công cụ chia đội nhanh không cần tài khoản.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink to={loginTo} variant="primary" leftIcon={<LogIn size={18} aria-hidden />}>
            Đăng nhập để vào phòng
          </ButtonLink>
          <ButtonLink to="/quick-team" variant="outline">
            Chia đội nhanh
          </ButtonLink>
        </div>
      </Card>
    </div>
  )
}
