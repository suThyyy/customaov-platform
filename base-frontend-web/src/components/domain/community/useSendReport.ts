import { useState } from 'react'
import { reportContent } from '../../../api/platformPublic'
import { useToast } from '../../../context/AppContext'
import { platformMessage } from '../../../platform/errors'

const REPORT_ERRORS: Record<string, string> = {
  not_ready: 'Máy chủ chưa nhận báo cáo loại này.', cannot_report_self: 'Bạn không báo cáo được nội dung của chính mình.', not_member: 'Bạn cần là thành viên cộng đồng.',
  report_limit: 'Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai.', not_found: 'Nội dung này không còn nữa.', not_authenticated: 'Hãy đăng nhập lại.',
}
const reportErrorText = (e: unknown) => platformMessage(e) ?? REPORT_ERRORS[(e as Error | null)?.message ?? ''] ?? 'Hãy thử lại.'

/** Reports that go straight to Super Admin instead of the community's own managers. */
export function useSendReport() {
  const { notify } = useToast(), [busy, setBusy] = useState(false)
  const send = async (kind: 'comment' | 'community', id: string, reason: string): Promise<boolean> => {
    setBusy(true)
    try { await reportContent(kind, id, reason); notify('Đã gửi báo cáo.'); return true }
    catch (e) { notify('Chưa gửi được', reportErrorText(e)); return false } finally { setBusy(false) }
  }
  return { send, busy }
}
