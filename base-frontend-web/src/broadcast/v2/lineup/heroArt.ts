import { normalizeHeroKey } from './heroSearch'

export interface HeroArt {
  portrait: string | null
  splash: string | null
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

const portraitGlob = import.meta.glob<string>(
  [
    '../../../../asset/reference/*.{jpg,png}',
    '!../../../../asset/reference/*-splash.*',
    '!../../../../asset/reference/gear*.png',
  ],
  { eager: true, query: '?url', import: 'default' },
)

const splashGlob = import.meta.glob<string>(
  ['../../../../asset/reference/*-splash.{jpg,png}'],
  { eager: true, query: '?url', import: 'default' },
)

function indexAssets(glob: Record<string, string>, stripSplash: boolean): Map<string, string> {
  const map = new Map<string, string>()
  for (const [filePath, url] of Object.entries(glob)) {
    const fileName = filePath.split('/').pop() ?? ''
    const baseName = fileName.replace(/\.[^.]+$/, '')
    const rawKey = stripSplash ? baseName.replace(/-splash$/i, '') : baseName
    const key = normalizeHeroKey(rawKey)
    if (key) map.set(key, url)
  }
  return map
}

const portraitsByKey = indexAssets(portraitGlob, false)
const splashesByKey = indexAssets(splashGlob, true)

export function getHeroPortrait(heroName: string | null | undefined): string | null {
  if (!heroName) return null
  return portraitsByKey.get(normalizeHeroKey(heroName)) ?? null
}

export function getHeroSplash(heroName: string | null | undefined): string | null {
  if (!heroName) return null
  return splashesByKey.get(normalizeHeroKey(heroName)) ?? null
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
