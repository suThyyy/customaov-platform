import { AVATAR_UPLOAD_PATTERN } from '@customaov/contracts'
import { HEROES } from '../game-data'
import { hashOf } from './monogram'

const CHIBI = ['Airi', 'Aleister', 'Alice', 'Arthur', 'Astrid', 'Batman', 'Butterfly', 'Fennik', 'Kil’Groth', 'Krixi', 'Lauriel', 'Liliana', 'Lindis',
  'Lữ Bố', 'Lumburr', 'Maloch', 'Max', 'Mina', 'Murad', 'Murad 2', 'Nakroth', 'Ormarr', 'Omen', 'Raz', 'Ryoma', 'Superman', 'Taara', 'TeeMee', 'Tel’Annas',
  'The Flash', 'Joker', 'Tulen', 'Violet', 'Wisp', 'Wonder Woman', 'Ngộ Không', 'Xeniel', 'Yorn', 'Zill', 'Zuka']

export interface BrandAvatar { code: string; kind: 'chibi' | 'pixel'; name: string; url: string }

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'))
/** Mã đã lưu trong hồ sơ người dùng: không đổi tên file ảnh. */
export const BRAND_AVATARS: BrandAvatar[] = [
  ...Object.entries(import.meta.glob<string>('./avatars/tuong-*.png', { eager: true, import: 'default', query: '?url&no-inline' }))
    .map(([path, url]) => ({ code: 'avatar:' + fileName(path), kind: 'pixel' as const, url,
      name: HEROES.find((hero) => 'tuong-' + hero.id === fileName(path))?.name ?? fileName(path) })),
  ...Object.entries(import.meta.glob<string>('../../asset/avatar/chi-*.jpg', { eager: true, import: 'default', query: '?url&no-inline' }))
    .map(([path, url]) => ({ code: 'avatar:' + fileName(path), kind: 'chibi' as const, url, name: CHIBI[Number(fileName(path).slice(4)) - 2] })),
]
/** Bản mock giữ ảnh tải lên trong bộ nhớ của trang. */
export const sampleUploads = new Map<string, string>()

/** Đổi mã trong hồ sơ thành link; mã lạ thì coi như chưa đặt ảnh. Link cũ (tài khoản Google) giữ nguyên. */
export function resolveAvatar(value?: string | null): string | undefined {
  if (!value) return undefined
  if (value.startsWith('avatar:')) return BRAND_AVATARS.find((item) => item.code === value)?.url
  if (!value.startsWith('upload:')) return value
  const path = AVATAR_UPLOAD_PATTERN.exec(value)?.[1]
  const project = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '')
  return sampleUploads.get(value) ?? (path && project ? `${project}/storage/v1/object/public/avatars/${path}` : undefined)
}

const avatars = BRAND_AVATARS.map((item) => item.url)
const cups = Object.values(import.meta.glob<string>('./cups/*.png', { eager: true, import: 'default', query: '?url&no-inline' }))

/** Cùng một id luôn ra cùng một ảnh, nên truyền id tài khoản hoặc giải, không truyền tên. */
export const defaultAvatar = (id: string) => avatars[hashOf(id) % avatars.length]
export const defaultCup = (id: string) => cups[hashOf(id) % cups.length]
/**
 * Ảnh cho mọi người trong một phòng. Người có tài khoản giữ đúng ảnh ở hồ sơ;
 * khách nhận ảnh chưa ai dùng, hết ảnh trống mới lặp lại.
 */
export function roomAvatars(members: readonly { id: string; user_id?: string | null }[]) {
  const result = new Map<string, string>()
  for (const { id, user_id } of members) if (user_id) result.set(id, defaultAvatar(user_id))
  let free = new Set(avatars.filter((url) => ![...result.values()].includes(url)))
  for (const { id, user_id } of members) {
    if (user_id) continue
    if (!free.size) free = new Set(avatars)
    const start = hashOf(id) % avatars.length
    const url = [...avatars.slice(start), ...avatars.slice(0, start)].find((item) => free.has(item))!
    free.delete(url)
    result.set(id, url)
  }
  return result
}
/** Danh sách đánh số: vị trí gần nhau không trùng ảnh, và lẫn cả hai bộ. */
export const avatarAt = (index: number) => avatars[(index * 7) % avatars.length]
