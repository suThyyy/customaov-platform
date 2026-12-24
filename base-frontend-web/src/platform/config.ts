// Runtime configuration managed by Super Admin. Shapes and limits mirror check_app_config (customAOV
// docs/PLATFORM_ADMIN_CONTRACT.md); the server validates again, these checks only explain problems early.
import { DEFAULT_TIER_SCORES } from '@customaov/team-core'
import { RANK_CATALOG } from '../features/quick-team/ranks'
import { normalizeVi } from '../lib/text'
import { contrastChecks, PRESETS, type Preset } from './theme'

export type Feature = 'reg' | 'quick' | 'room' | 'comm' | 'cup' | 'se' | 'de' | 'gk' | 'obs'
export type Limit = 'open' | 'early' | 'uid' | 'post'
export type SettingsConfig = Record<Feature, boolean> & Record<Limit, number>
export interface HeroEntry { name: string; role: string }
export interface CatalogConfig { ranks: Record<string, number>; tiers: Record<string, number>; off: string[]; add: HeroEntry[] }
export type HomeBlock = 'feat' | 'how' | 'rooms' | 'comm'
export type ArtPage = (typeof ART_PAGES)[number][0]
export interface UiConfig {
  preset: Preset; accent: string; logo: string; title: string; gold: string; desc: string; cta: string
  blocks: HomeBlock[]; hide: HomeBlock[]; art: Partial<Record<ArtPage, string>>
  foot: string; discord: string; facebook: string; youtube: string; evOn: boolean; evFrom: string; evTo: string
}
export interface GameEntry { id: string; name: string; description?: string; [field: string]: unknown }
export type GameDataKind = 'items' | 'runes' | 'badges' | 'spells'
export type GameDataConfig = Record<GameDataKind, GameEntry[]>
export interface ConfigValues { settings: SettingsConfig; catalog: CatalogConfig; ui: UiConfig; gamedata: GameDataConfig }
export type ConfigKey = keyof ConfigValues
export interface Change { path: string; from: unknown; to: unknown }

export const FEATURES: [Feature, string, string][] = [
  ['reg', 'Đăng ký tài khoản mới', 'Tắt thì người đã có tài khoản vẫn đăng nhập được.'],
  ['quick', 'Chia đội nhanh', 'Trang công khai, khách dùng được.'],
  ['room', 'Tạo phòng', 'Phòng đang mở vẫn chơi tới hết. Phòng của kèo và giải không bị ảnh hưởng.'],
  ['comm', 'Tạo cộng đồng', 'Cộng đồng đang có vẫn hoạt động.'],
  ['cup', 'Tạo giải đấu', 'Giải đang diễn ra không bị ảnh hưởng.'],
  ['se', 'Thể thức: Loại trực tiếp', 'Chỉ áp dụng cho giải tạo mới hoặc đổi thể thức.'],
  ['de', 'Thể thức: Nhánh thắng & nhánh thua', 'Chỉ áp dụng cho giải tạo mới hoặc đổi thể thức.'],
  ['gk', 'Thể thức: Vòng bảng & loại trực tiếp', 'Chỉ áp dụng cho giải tạo mới hoặc đổi thể thức.'],
  ['obs', 'Phát sóng OBS', 'Tắt thì link OBS dừng phát ngay. Bật lại thì chủ phòng phải bấm phát lại.'],
]
export const LIMITS: [Limit, string, string, number, number][] = [
  ['open', 'Phòng mở cùng lúc của mỗi Admin', 'phòng', 1, 20],
  ['early', 'Mở phòng trước giờ kèo', 'phút', 5, 60],
  ['uid', 'Chờ giữa hai lần đổi UID game', 'ngày', 7, 90],
  ['post', 'Độ dài tối đa của bài viết', 'ký tự', 200, 2000],
]
export const HERO_ROLES = ['Sát thủ', 'Pháp sư', 'Trợ thủ', 'Đấu sĩ', 'Đỡ đòn', 'Xạ thủ']
export const HOME_BLOCKS: Record<HomeBlock, string> = { feat: 'Tính năng nổi bật', how: 'Chơi custom trong 3 bước', rooms: 'Phòng đang mở', comm: 'Cộng đồng Custom Liên Quân' }
export const ART_PAGES = [
  ['landing', 'Trang chủ khách'], ['rooms', 'Phòng'], ['quick-team', 'Chia đội nhanh'], ['room-create', 'Tạo phòng'], ['tournaments', 'Giải đấu'],
  ['tournament-create', 'Tạo giải đấu'], ['communities', 'Cộng đồng'], ['profile', 'Hồ sơ'], ['about', 'Câu chuyện CustomAOV'], ['obs-wait', 'Màn chờ OBS'],
] as const
export const GAME_DATA: Record<GameDataKind, string> = { items: 'Trang bị', runes: 'Ngọc', badges: 'Phù hiệu', spells: 'Phép bổ trợ' }
export const CONFIG_NAME: Record<ConfigKey, string> = { settings: 'cài đặt', catalog: 'danh mục', ui: 'giao diện', gamedata: 'trang bị, ngọc, phép' }

export const DEFAULTS: ConfigValues = {
  settings: { reg: true, quick: true, room: true, comm: true, cup: true, se: true, de: true, gk: true, obs: true, open: 5, early: 15, uid: 30, post: 2000 },
  catalog: { ranks: Object.fromEntries(RANK_CATALOG.map(([id, , score]) => [id, score])), tiers: Object.fromEntries(Object.entries(DEFAULT_TIER_SCORES).map(([k, v]) => [k, Number(v)])), off: [], add: [] },
  ui: {
    preset: 'tq', accent: PRESETS.tq.accent, logo: '', title: 'Lập đội chơi', gold: 'Custom Liên Quân',
    desc: 'Chia đội 5v5, tìm phòng và tham gia giải đấu cộng đồng.', cta: 'Chia đội ngay',
    blocks: ['feat', 'how', 'rooms', 'comm'], hide: [], art: {},
    foot: 'Nền tảng hỗ trợ chơi custom Liên Quân: vào phòng, chia đội công bằng và tham gia giải đấu cộng đồng.',
    discord: '', facebook: '', youtube: '', evOn: false, evFrom: '2027-02-03', evTo: '2027-02-14',
  },
  gamedata: { items: [], runes: [], badges: [], spells: [] },
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (!isObject(a) || !isObject(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => k in b && same(a[k], b[k]))
}
/** Changed leaves; arrays compare as a whole. Same result as config_diff in SQL. */
export function diffConfig(from: unknown, to: unknown, path = ''): Change[] {
  if (same(from, to)) return []
  if (!isObject(from) || !isObject(to)) return [{ path, from: from ?? null, to: to ?? null }]
  return [...new Set([...Object.keys(from), ...Object.keys(to)])].sort().flatMap(k => diffConfig(from[k], to[k], path ? `${path}.${k}` : k))
}
/** Re-applies my edits on top of a version someone else published meanwhile. My edit wins on the same field. */
export function rebaseConfig<T>(base: T, draft: T, latest: T): T {
  if (same(draft, base)) return latest
  if (!isObject(base) || !isObject(draft) || !isObject(latest)) return draft
  const out: Record<string, unknown> = {}
  for (const k of new Set([...Object.keys(draft), ...Object.keys(latest)])) {
    const value = rebaseConfig(base[k as keyof T], draft[k as keyof T], latest[k as keyof T])
    if (value !== undefined) out[k] = value
  }
  return out as T
}

const between = (v: unknown, min: number, max: number, step = 1) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && v % step === 0
const exactKeys = (v: unknown, keys: readonly string[]): v is Record<string, unknown> => isObject(v) && same(Object.keys(v).sort(), [...keys].sort())
const text = (v: unknown, min: number, max: number) => typeof v === 'string' && v.length <= max && v.trim().length >= min
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
export const httpsLink = (v: string) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(v)
const BROKEN = ['Dữ liệu cấu hình không đúng cấu trúc.']

function checkSettings(v: unknown): string[] {
  if (!exactKeys(v, Object.keys(DEFAULTS.settings)) || FEATURES.some(([k]) => typeof v[k] !== 'boolean')) return BROKEN
  return LIMITS.filter(([k, , , min, max]) => !between(v[k], min, max)).map(([, name, unit, min, max]) => `${name}: nhập số nguyên từ ${min} đến ${max} ${unit}.`)
}
function checkCatalog(v: unknown, baseHeroes?: readonly string[]): string[] {
  if (!exactKeys(v, ['ranks', 'tiers', 'off', 'add']) || !exactKeys(v.ranks, RANK_CATALOG.map(r => r[0])) || !exactKeys(v.tiers, ['1', '2', '3', '4', '5'])
    || !Array.isArray(v.off) || !Array.isArray(v.add)) return BROKEN
  const errors: string[] = [], { ranks, tiers } = v
  RANK_CATALOG.forEach(([id, name], i) => {
    if (!between(ranks[id], 0.5, 100, 0.5)) errors.push(`${name}: nhập điểm từ 0,5 đến 100, bước 0,5.`)
    else if (i && Number(ranks[id]) < Number(ranks[RANK_CATALOG[i - 1][0]])) errors.push(`${name} đang thấp điểm hơn ${RANK_CATALOG[i - 1][1]}.`)
  })
  for (const k of ['1', '2', '3', '4', '5']) {
    if (!between(tiers[k], 0.5, 100, 0.5)) errors.push(`Tier ${k}: nhập điểm từ 0,5 đến 100, bước 0,5.`)
    else if (k !== '1' && Number(tiers[k]) > Number(tiers[Number(k) - 1])) errors.push(`Tier ${k} đang cao điểm hơn Tier ${Number(k) - 1}.`)
  }
  const add = v.add as HeroEntry[], off = v.off as string[]
  if (add.length > 100 || add.some(h => !exactKeys(h, ['name', 'role']) || !text(h.name, 1, 40) || h.name !== h.name.trim() || !HERO_ROLES.includes(h.role))) errors.push('Tướng thêm mới chưa hợp lệ.')
  if (off.some(h => typeof h !== 'string') || new Set(off).size !== off.length) errors.push('Danh sách tướng tạm ẩn chưa hợp lệ.')
  if (baseHeroes && !errors.length) {
    const all = [...baseHeroes, ...add.map(h => h.name)]
    if (new Set(all.map(normalizeVi)).size !== all.length) errors.push('Có tướng bị trùng tên.')
    if (off.some(h => !all.includes(h))) errors.push('Danh sách tạm ẩn có tướng không tồn tại.')
    if (all.length - off.length < 10) errors.push('Cần giữ ít nhất 10 tướng đang dùng.')
  }
  return errors
}
function checkUi(v: unknown): string[] {
  if (!exactKeys(v, Object.keys(DEFAULTS.ui)) || !Object.prototype.hasOwnProperty.call(PRESETS, String(v.preset)) || typeof v.accent !== 'string' || !/^#[0-9a-f]{6}$/.test(v.accent)
    || typeof v.logo !== 'string' || !/^([0-9a-f-]{36})?$/.test(v.logo) || typeof v.evOn !== 'boolean' || !isObject(v.art)) return BROKEN
  const u = v as unknown as UiConfig, ids = Object.keys(HOME_BLOCKS)
  if ([u.blocks, u.hide].some(l => !Array.isArray(l) || new Set(l).size !== l.length || l.some(b => !ids.includes(b))) || u.blocks.length !== ids.length) return BROKEN
  const pages: string[] = ART_PAGES.map(p => p[0])
  if (Object.entries(u.art).some(([k, path]) => !pages.includes(k) || !/^\d{2}-[A-Za-z-]{1,40}\/\d{2}-[A-Za-z0-9-]{1,80}\.(jpg|png|webp)$/.test(String(path)))) return BROKEN
  const errors = contrastChecks(u).filter(c => c[1] < 4.5).map(([name, ratio]) => `${name} khó đọc: tương phản ${ratio.toFixed(1)}:1, cần ít nhất 4.5:1.`)
  if (!text(u.title, 1, 40)) errors.push('Tiêu đề trang chủ: nhập từ 1 đến 40 ký tự.')
  if (!text(u.cta, 1, 24)) errors.push('Chữ trên nút chính: nhập từ 1 đến 24 ký tự.')
  if (!text(u.gold, 0, 40)) errors.push('Phần chữ nhấn dài tối đa 40 ký tự.')
  if (!text(u.desc, 0, 160)) errors.push('Mô tả dài tối đa 160 ký tự.')
  if (!text(u.foot, 0, 200)) errors.push('Giới thiệu chân trang dài tối đa 200 ký tự.')
  for (const [k, name] of [['discord', 'Discord'], ['facebook', 'Facebook'], ['youtube', 'YouTube']] as const)
    if (typeof u[k] !== 'string' || u[k].length > 200 || u[k] && !httpsLink(u[k])) errors.push(`Link ${name} phải bắt đầu bằng https:// và dài tối đa 200 ký tự.`)
  if (!isDay(u.evFrom) || !isDay(u.evTo)) errors.push('Chọn đủ ngày bắt đầu và kết thúc sự kiện.')
  else if (u.evFrom > u.evTo) errors.push('Ngày kết thúc sự kiện phải từ ngày bắt đầu trở đi.')
  return errors
}
function checkGameData(v: unknown): string[] {
  if (!exactKeys(v, Object.keys(GAME_DATA))) return BROKEN
  return (Object.keys(GAME_DATA) as GameDataKind[]).flatMap(kind => checkEntries(kind, v[kind]))
}
/** Row-level messages for an imported file; `line` counts entries from 1. */
export function checkEntries(kind: GameDataKind, v: unknown): string[] {
  if (!Array.isArray(v)) return [`${GAME_DATA[kind]}: file phải là một danh sách JSON.`]
  if (v.length > 500) return [`${GAME_DATA[kind]}: tối đa 500 mục mỗi danh mục.`]
  const seen = new Set<string>()
  return v.flatMap((entry, i) => {
    const at = `${GAME_DATA[kind]}, mục ${i + 1}`
    if (!isObject(entry)) return [`${at}: không phải một mục hợp lệ.`]
    const errors: string[] = []
    if (typeof entry.id !== 'string' || entry.id.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.id)) errors.push(`${at}: id chỉ gồm chữ thường không dấu, số và dấu gạch ngang.`)
    else if (seen.has(entry.id)) errors.push(`${at}: id ${entry.id} bị trùng.`)
    else seen.add(entry.id)
    if (!text(entry.name, 1, 80)) errors.push(`${at}: thiếu tên hoặc tên dài quá 80 ký tự.`)
    if (entry.description != null && !text(entry.description, 0, 2000)) errors.push(`${at}: mô tả dài tối đa 2000 ký tự.`)
    return errors
  })
}
/** Vietnamese reasons why a value cannot be applied; empty means valid. */
export function checkConfig<K extends ConfigKey>(key: K, value: unknown, baseHeroes?: readonly string[]): string[] {
  return key === 'settings' ? checkSettings(value) : key === 'catalog' ? checkCatalog(value, baseHeroes) : key === 'ui' ? checkUi(value) : checkGameData(value)
}

/** Calendar day in Vietnam, wherever the browser is. */
export const vietnamDay = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
/** Look in use today: the event preset replaces the chosen one between its two dates, inclusive. */
export function activeLook(ui: UiConfig, now = new Date()): Pick<UiConfig, 'preset' | 'accent'> {
  const day = vietnamDay(now)
  return ui.evOn && ui.evFrom <= day && day <= ui.evTo ? { preset: 'tet', accent: PRESETS.tet.accent } : { preset: ui.preset, accent: ui.accent }
}
