import { createContext } from 'react'
import type { Scene } from './model'

/** Chỗ đặt bảng điều khiển trình chiếu trong trang phòng, nằm dưới khung hai đội. */
export const StageDock = createContext<HTMLElement | null>(null)

/** Intro đầy đủ dài tối đa 23 giây. */
export type IntroMode = 'full' | 'fast' | 'off'
export type BreakKind = 'fun' | 'rest' | 'issue'

/** Màn tạm nghỉ đang chiếu. endsAt theo Date.now(), null là không đếm ngược. */
export interface BreakState {
  kind: BreakKind
  endsAt: number | null
  /** Câu chạy trên màn Vui nhộn; rỗng thì dùng bộ câu có sẵn. */
  lines: string[]
}

/** Những gì cửa sổ trình chiếu báo về cho bảng điều khiển trong phòng. */
export interface StageStatus {
  scene: Scene
  auto: boolean
  autoCapable: boolean
  /** Đang chạy đoạn giới thiệu lane, bỏ qua được. */
  introRunning: boolean
  hasDraft: boolean
  /** Đang có ván để mở; giữa hai ván thì không, kẻo chiếu lại đội hình ván trước. */
  canLineup: boolean
  canResult: boolean
}

/** Phím mà cửa sổ trình chiếu hiểu; bảng điều khiển gửi đúng các phím này. */
export type StageKey = '1' | 'b' | '2' | '3' | 'r' | 'a' | 'skip' | 'm'

export interface StageRemoteProps {
  muted?: boolean
  status: StageStatus
  onKey: (key: StageKey) => void
  introMode: IntroMode
  onIntroMode: (mode: IntroMode) => void
  pause: BreakState | null
  /** null là hết nghỉ, quay về cảnh trước. */
  onPause: (next: BreakState | null) => void
}

export const DEFAULT_LINES: readonly string[] = [
  'Tạm nghỉ chút, đường giữa đi rửa tay.',
  'Người đi rừng đang tìm đường về nhà.',
  'Trợ thủ đang cắm mắt trong bếp.',
  'Rồng cũng cần nghỉ, đừng ai ăn trộm nhé.',
  'Ai vừa bấm nhầm chiêu thì giơ tay lên nào.',
  'Uống miếng nước rồi mình giao tranh tiếp.',
  'Đang chờ một người hứa vào trong 1 phút.',
  'Mạng ổn, tay ổn, chỉ có đồng đội là chưa ổn.',
]
export const MAX_LINES = 12
export const MAX_LINE_LENGTH = 80
export const REST_MINUTES = [1, 3, 5, 10] as const

const INTRO_KEY = 'customaov.stage.intro'
const MUTED_KEY = 'customaov.stage.muted'
const LINES_KEY = 'customaov.stage.break-lines'

function read(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* bộ nhớ bị chặn thì chỉ mất phần ghi nhớ */ }
}

export function readIntroMode(): IntroMode {
  const raw = read(INTRO_KEY)
  return raw === 'fast' || raw === 'off' ? raw : 'full'
}
export const writeIntroMode = (mode: IntroMode) => write(INTRO_KEY, mode)

export const readMuted = () => read(MUTED_KEY) === 'on'
export const writeMuted = (muted: boolean) => write(MUTED_KEY, muted ? 'on' : 'off')

export function cleanLines(lines: readonly unknown[]): string[] {
  return lines.filter((line): line is string => typeof line === 'string')
    .map(line => line.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE_LENGTH)).filter(Boolean).slice(0, MAX_LINES)
}
/** Câu host tự thêm, nhớ theo trình duyệt. */
export function readBreakLines(): string[] {
  try {
    const raw: unknown = JSON.parse(read(LINES_KEY) ?? '[]')
    return Array.isArray(raw) ? cleanLines(raw) : []
  } catch { return [] }
}
export const writeBreakLines = (lines: readonly string[]) => write(LINES_KEY, JSON.stringify(cleanLines(lines)))
