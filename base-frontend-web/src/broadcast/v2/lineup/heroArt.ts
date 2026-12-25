import skinNames from '../../../../asset/heroes/names.json'
import { normalizeHeroKey } from './heroSearch'

export interface HeroArt {
  portrait: string | null
  splash: string | null
}

export interface HeroStage {
  src: string
  position: string
}

export interface PreloadResult {
  loaded: string[]
  failed: string[]
  timedOut: string[]
}

export interface PreloadOptions {
  includeSplash?: boolean
  createImage?: () => Pick<HTMLImageElement, 'src' | 'onload' | 'onerror'>
}

const DEFAULT_STAGE_POSITION = '50% 30%'

interface SkinMeta {
  file: string
  skinName: string
  position: string
}

// Điểm căn mặt lấy từ mock data.js / thienQuangArt.json để cảnh lên sóng và bộ chọn khớp cùng một khung hình.
const SKIN_BY_HERO_KEY: Readonly<Record<string, SkinMeta>> = {
  lauriel: { file: '01-Dau-an-Viet/01-Lauriel-Lac-Than.jpg', skinName: 'Lạc Thần', position: '48% 20%' },
  volkath: { file: '01-Dau-an-Viet/02-Volkath-Xung-Thien-Than-Tuong.jpg', skinName: 'Xung Thiên Thần Tướng', position: '50% 24%' },
  ilumia: { file: '01-Dau-an-Viet/03-Ilumia-Thien-Nu-Ao-Dai.jpg', skinName: 'Thiên Nữ Áo Dài', position: '36% 20%' },
  veres: { file: '01-Dau-an-Viet/04-Veres-Men-Lam-Hon-Gom.jpg', skinName: 'Men Lam Hồn Gốm', position: '57% 22%' },
  bright: { file: '01-Dau-an-Viet/05-Bright-Ky-Lan-Soai.jpg', skinName: 'Kỳ Lân Soái', position: '72% 20%' },
  laville: { file: '01-Dau-an-Viet/06-Laville-Kim-Quy-Than-Vuong.jpg', skinName: 'Kim Quy Thần Vương', position: '30% 28%' },
  natalya: { file: '01-Dau-an-Viet/07-Natalya-Mi-Muon-Di-Choi.jpg', skinName: 'Mị Muốn Đi Chơi', position: '42% 28%' },
  grakk: { file: '01-Dau-an-Viet/08-Grakk-Mau-Co-Sac-Ao.jpg', skinName: 'Màu Cờ Sắc Áo', position: '50% 28%' },
  nakroth: { file: '02-Than-long/10-Nakroth-Loi-Quang-Su.jpg', skinName: 'Lôi Quang Sứ', position: '58% 24%' },
  trieuvan: { file: '02-Than-long/11-Trieu-Van-Minh-Chung-Long-De.jpg', skinName: 'Minh Chung Long Đế', position: '52% 28%' },
  airi: { file: '02-Than-long/12-Airi-Bich-Hai-Thanh-Nu.jpg', skinName: 'Bích Hải Thánh Nữ', position: '35% 24%' },
  yena: { file: '02-Than-long/14-Yena-Tran-Yeu-Than-Loc.jpg', skinName: 'Trấn Yêu Thần Lộc', position: '47% 22%' },
  telannas: { file: '02-Than-long/15-Tel-Annas-Thien-Vu-Than-Long.jpg', skinName: 'Thiên Vũ Thần Long', position: '52% 22%' },
  florentino: { file: '02-Than-long/16-Florentino-Hoa-Diem-Than-Long.jpg', skinName: 'Hỏa Diệm Thần Long', position: '40% 24%' },
  violet: { file: '02-Than-long/17-Violet-Than-Long-Ty-Ty.jpg', skinName: 'Thần Long Tỷ Tỷ', position: '53% 24%' },
  liliana: { file: '02-Than-long/18-Liliana-Luu-Thuy-Than-Long.jpg', skinName: 'Lưu Thủy Thần Long', position: '55% 28%' },
  butterfly: { file: '03-Anh-trang/20-Butterfly-Ninh-Tan.jpg', skinName: 'Ninh Tân', position: '58% 22%' },
  aoi: { file: '03-Anh-trang/22-Aoi-Lam-Hai-Quan-Chua.jpg', skinName: 'Lam Hải Quận Chúa', position: '50% 24%' },
  tulen: { file: '03-Anh-trang/23-Tulen-Chi-Ton-Kiem-Tien.jpg', skinName: 'Chí Tôn Kiếm Tiên', position: '55% 20%' },
  krixi: { file: '03-Anh-trang/24-Krixi-Uyen-Uong-Mong-Diep.jpg', skinName: 'Uyên Ương Mộng Điệp', position: '45% 20%' },
  zata: { file: '03-Anh-trang/25-Zata-Chi-Ton-Ta-Phuong.jpg', skinName: 'Chí Tôn Tà Phượng', position: '50% 22%' },
  murad: { file: '03-Anh-trang/27-Murad-Thien-Luan-Kiem-Thanh.jpg', skinName: 'Thiên Luân Kiếm Thánh', position: '55% 16%' },
  allain: { file: '04-Dau-truong/30-Allain-Lan-Su-Vu-Than.jpg', skinName: 'Lân Sư Vũ Thần', position: '45% 12%' },
  alice: { file: '04-Dau-truong/31-Alice-Be-Du-Xuan.webp', skinName: 'Bé Du Xuân', position: '55% 32%' },
  yan: { file: '04-Dau-truong/32-Yan-Nghe-Nhan-Trung-Thu.jpg', skinName: 'Nghệ Nhân Trung Thu', position: '45% 26%' },
  zip: { file: '04-Dau-truong/33-Zip-Day-To-Hong.jpg', skinName: 'Dây Tơ Hồng', position: '45% 40%' },
  thane: { file: '04-Dau-truong/34-Thane-Dung-Si-Diet-Yeu.jpg', skinName: 'Dũng Sĩ Diệt Yêu', position: '55% 30%' },
  hayate: { file: '04-Dau-truong/35-Hayate-Tu-Di-Thanh-De.jpg', skinName: 'Tu Di Thánh Đế', position: '62% 30%' },
  ignis: { file: '04-Dau-truong/36-Ignis-Vi-Sao-Con-Khoc.jpg', skinName: 'Vì Sao Còn Khóc', position: '40% 22%' },
}

const skinGlob = import.meta.glob<string>(
  ['../../../../asset/skins/*/*.jpg', '../../../../asset/skins/04-Dau-truong/*.webp'],
  { eager: true, query: '?url', import: 'default' },
)

const portraitGlob = import.meta.glob<string>(
  '../../../../asset/heroes/portraits/*.webp',
  { eager: true, query: '?url&no-inline', import: 'default' },
)

const splashGlob = import.meta.glob<string>(
  '../../../../asset/heroes/splashes/*.webp',
  { eager: true, query: '?url&no-inline', import: 'default' },
)

function indexAssets(glob: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>()
  for (const [path, url] of Object.entries(glob)) {
    const id = path.slice(path.lastIndexOf('/') + 1, -'.webp'.length)
    map.set(normalizeHeroKey(id), url)
  }
  return map
}

function indexSkins(glob: Record<string, string>): Map<string, { src: string; skinName: string; position: string }> {
  const byRelative = new Map<string, string>()
  for (const [filePath, url] of Object.entries(glob)) {
    const marker = '/asset/skins/'
    const idx = filePath.indexOf(marker)
    const rel = idx >= 0 ? filePath.slice(idx + marker.length) : filePath
    byRelative.set(rel, url)
  }
  const map = new Map<string, { src: string; skinName: string; position: string }>()
  for (const [key, meta] of Object.entries(SKIN_BY_HERO_KEY)) {
    const url = byRelative.get(meta.file)
    if (url) {
      map.set(key, { src: url, skinName: meta.skinName, position: meta.position })
    }
  }
  return map
}

const skinsByKey = indexSkins(skinGlob)
const portraitsByKey = indexAssets(portraitGlob)
const splashesByKey = indexAssets(splashGlob)
const namesByKey = new Map(Object.entries(skinNames).map(([id, name]) => [normalizeHeroKey(id), name]))

// Hai dạng Flowborn có chân dung riêng và cùng một tranh trên Garena.
const mage = portraitsByKey.get('flowborn2')
if (mage) portraitsByKey.set('flowbornphapsu', mage)
const shared = splashesByKey.get('flowborn')
if (shared) {
  splashesByKey.set('flowborn2', shared)
  splashesByKey.set('flowbornphapsu', shared)
}

export function getHeroPortrait(heroName: string | null | undefined): string | null {
  if (!heroName) return null
  return portraitsByKey.get(normalizeHeroKey(heroName)) ?? null
}

export function getHeroSplash(heroName: string | null | undefined): string | null {
  if (!heroName) return null
  const key = normalizeHeroKey(heroName)
  return skinsByKey.get(key)?.src ?? splashesByKey.get(key) ?? null
}

export function getHeroSkinName(heroName: string | null | undefined): string | null {
  if (!heroName) return null
  const key = normalizeHeroKey(heroName)
  return skinsByKey.get(key)?.skinName ?? namesByKey.get(key) ?? null
}

export function getHeroStage(heroName: string | null | undefined): HeroStage | null {
  if (!heroName) return null
  const key = normalizeHeroKey(heroName)
  const skin = skinsByKey.get(key)
  if (skin) return { src: skin.src, position: skin.position }
  const refSplash = splashesByKey.get(key)
  if (refSplash) return { src: refSplash, position: DEFAULT_STAGE_POSITION }
  const portrait = portraitsByKey.get(key)
  if (portrait) return { src: portrait, position: DEFAULT_STAGE_POSITION }
  return null
}

export function getHeroArt(heroName: string | null | undefined): HeroArt {
  return {
    portrait: getHeroPortrait(heroName),
    splash: getHeroSplash(heroName),
  }
}

export function preloadHeroes(
  names: readonly string[],
  timeoutMs = 3000,
  options?: PreloadOptions,
): Promise<PreloadResult> {
  const includeSplash = options?.includeSplash ?? true
  const urls = new Set<string>()
  for (const name of names) {
    const art = getHeroArt(name)
    if (art.portrait) urls.add(art.portrait)
    if (includeSplash && art.splash) urls.add(art.splash)
    if (!art.portrait && !includeSplash) {
      const stage = getHeroStage(name)
      if (stage) urls.add(stage.src)
    }
  }

  const targetUrls = [...urls]
  if (targetUrls.length === 0) {
    return Promise.resolve({ loaded: [], failed: [], timedOut: [] })
  }

  const createImage =
    options?.createImage ??
    (typeof Image !== 'undefined' ? () => new Image() : null)

  if (!createImage) {
    return Promise.resolve({ loaded: [], failed: targetUrls, timedOut: [] })
  }

  return new Promise<PreloadResult>(resolve => {
    const loaded: string[] = []
    const failed: string[] = []
    const pending = new Set<string>(targetUrls)
    const activeImages = new Map<string, Pick<HTMLImageElement, 'src' | 'onload' | 'onerror'>>()
    let settled = false

    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const timedOut = [...pending]
      for (const img of activeImages.values()) {
        img.onload = null
        img.onerror = null
      }
      activeImages.clear()
      resolve({ loaded, failed, timedOut })
    }

    const mark = (url: string, bucket: string[]) => {
      if (settled || !pending.has(url)) return
      pending.delete(url)
      const img = activeImages.get(url)
      if (img) {
        img.onload = null
        img.onerror = null
        activeImages.delete(url)
      }
      bucket.push(url)
      if (pending.size === 0) finish()
    }

    const clampedTimeout = Math.max(0, timeoutMs)
    const timer = setTimeout(finish, clampedTimeout)

    for (const url of targetUrls) {
      const img = createImage()
      activeImages.set(url, img)
      img.onload = () => mark(url, loaded)
      img.onerror = () => mark(url, failed)
      img.src = url
    }
  })
}
