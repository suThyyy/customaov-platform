import { RANK_CATALOG } from '../features/quick-team/ranks'
import { ART_PAGES, FEATURES, HOME_BLOCKS, LIMITS, type Change, type HeroEntry, type HomeBlock } from './config'
import { skinName } from './skins'
import { PRESETS, type Preset } from './theme'

export type Row = [label: string, from: string, to: string]
const UI_TEXT: Record<string, string> = {
  title: 'Tiêu đề trang chủ', gold: 'Phần chữ nhấn', desc: 'Mô tả trang chủ', cta: 'Nút chính', foot: 'Giới thiệu chân trang',
  discord: 'Link Discord', facebook: 'Link Facebook', youtube: 'Link YouTube', accent: 'Màu nhấn',
}
const list = <T,>(v: unknown) => (Array.isArray(v) ? v as T[] : [])
const day = (v: unknown) => String(v).split('-').reverse().join('/')
const membership = (from: string[], to: string[], name: (v: string) => string, off: string, on: string): Row[] =>
  [...new Set([...from, ...to])].filter(v => from.includes(v) !== to.includes(v)).map(v => [name(v), from.includes(v) ? off : on, to.includes(v) ? off : on])

/** Turns stored changes into what a person reads. Shared by the review dialog and the audit log. */
export function describeChange({ path, from, to }: Change): Row[] {
  const [head, key] = path.split('.')
  const feature = FEATURES.find(f => f[0] === path), limit = LIMITS.find(l => l[0] === path)
  const show = (v: unknown) => (v === null || v === undefined || v === '' ? 'Trống' : String(v))
  if (feature) return [[feature[1], from ? 'Bật' : 'Tắt', to ? 'Bật' : 'Tắt']]
  if (limit) return [[limit[1], `${show(from)} ${limit[2]}`, `${show(to)} ${limit[2]}`]]
  if (head === 'ranks') return [[`Điểm ${RANK_CATALOG.find(r => r[0] === key)?.[1] ?? key}`, show(from), show(to)]]
  if (head === 'tiers') return [[`Điểm Tier ${key}`, show(from), show(to)]]
  if (path === 'off') return membership(list(from), list(to), h => `Tướng ${h}`, 'Tạm ẩn', 'Đang dùng')
  if (path === 'add') {
    const a = list<HeroEntry>(from), b = list<HeroEntry>(to)
    return [...new Set([...a, ...b].map(h => h.name))].flatMap((name): Row[] => {
      const x = a.find(h => h.name === name)?.role, y = b.find(h => h.name === name)?.role
      return x === y ? [] : [[`Tướng ${name}`, x ?? 'Chưa có', y ?? 'Gỡ khỏi danh mục']]
    })
  }
  if (path === 'preset') return [['Bộ giao diện', PRESETS[from as Preset]?.name ?? show(from), PRESETS[to as Preset]?.name ?? show(to)]]
  if (path === 'logo') return [['Logo', from ? 'Ảnh đang dùng' : 'Logo mặc định', to ? 'Ảnh mới tải lên' : 'Logo mặc định']]
  if (path === 'blocks') { const names = (v: unknown) => list<HomeBlock>(v).map(b => HOME_BLOCKS[b]).join(', '); return [['Thứ tự khối trang chủ', names(from), names(to)]] }
  if (path === 'hide') return membership(list(from), list(to), b => HOME_BLOCKS[b as HomeBlock] ?? b, 'Ẩn', 'Hiện')
  if (head === 'art' && key) return [[`Ảnh ${ART_PAGES.find(p => p[0] === key)?.[1] ?? key}`, skinName(from), skinName(to)]]
  if (path === 'evOn') return [['Giao diện sự kiện Tết', from ? 'Bật' : 'Tắt', to ? 'Bật' : 'Tắt']]
  if (path === 'evFrom' || path === 'evTo') return [[path === 'evFrom' ? 'Sự kiện từ ngày' : 'Sự kiện đến hết ngày', day(from), day(to)]]
  return [[UI_TEXT[path] ?? path, show(from), show(to)]]
}
export const describeChanges = (changes: Change[]) => changes.flatMap(describeChange)
