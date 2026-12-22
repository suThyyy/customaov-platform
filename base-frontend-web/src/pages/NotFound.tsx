import { ButtonLink } from '../components/ui/Button'
import { PageHeader } from '../components/layout/PageHeader'

export default function NotFound() {
  return (
    <PageHeader
      art="not-found"
      title="Không tìm thấy trang"
      description="Đường dẫn không tồn tại hoặc đã bị thay đổi."
      actions={<ButtonLink to="/">Về trang chủ</ButtonLink>}
    />
  )
}
