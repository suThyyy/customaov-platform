import { Component, Suspense, type ReactNode } from 'react'
import { ErrorState } from '../ui/ListStatus'

const RELOADED_KEY = 'customaov.page-reload'
const missingFile = (error: unknown) =>
  /dynamically imported module|importing a module script failed|unable to preload css/i.test(error instanceof Error ? error.message : '')

/** Sau khi deploy, tab đang mở vẫn trỏ tới file JS cũ. Tự tải lại một lần; còn lỗi thì để người dùng bấm. */
function reloadOnce() {
  try {
    if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(RELOADED_KEY)) < 60_000) return
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
  } catch { return }
  location.reload()
}

class MissingFileBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown }
  static getDerivedStateFromError(error: unknown) { return { error } }
  componentDidCatch(error: unknown) { if (missingFile(error)) reloadOnce() }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (!missingFile(error)) throw error
    return <ErrorState className="mt-6" title="Chưa tải được trang này" onRetry={() => location.reload()} />
  }
}

export function PageBoundary({ children, loading = 'Đang tải trang…' }: { children: ReactNode; loading?: string }) {
  return <MissingFileBoundary>
    <Suspense fallback={<p role="status" className="min-h-dvh p-6 text-center text-fg-muted">{loading}</p>}>{children}</Suspense>
  </MissingFileBoundary>
}
