import { describe, expect, it, vi } from 'vitest'
import { getHeroArt, getHeroPortrait, getHeroSplash, preloadHeroes } from './heroArt'

interface FakeImage {
  src: string
  onload: ((ev: Event) => unknown) | null
  onerror: ((ev: Event | string) => unknown) | null
}

describe('heroArt', () => {
  it('tìm đúng ảnh chân dung và splash có sẵn trong asset/reference', () => {
    const flo = getHeroArt('Florentino')
    expect(flo.portrait).toBeTruthy()
    expect(flo.splash).toBeTruthy()

    const dieuThuyen = getHeroArt('Điêu Thuyền')
    expect(dieuThuyen.portrait).toBeTruthy()
    expect(dieuThuyen.splash).toBeNull()

    const tel = getHeroArt("Tel'Annas")
    expect(tel.portrait).toBeTruthy()
    expect(tel.splash).toBeTruthy()
  })

  it('trả về null khi tướng không có ảnh', () => {
    expect(getHeroPortrait('Heino')).toBeNull()
    expect(getHeroSplash('Heino')).toBeNull()
    expect(getHeroArt('Tướng Không Tồn Tại')).toEqual({ portrait: null, splash: null })
    expect(getHeroArt(null)).toEqual({ portrait: null, splash: null })
  })

  it('preloadHeroes chỉ tải ảnh được yêu cầu và vẫn hoàn thành khi ảnh lỗi hoặc quá giờ', async () => {
    vi.useFakeTimers()
    try {
      const created: FakeImage[] = []
      const createImage = () => {
        const img: FakeImage = { src: '', onload: null, onerror: null }
        created.push(img)
        return img
      }

      const promise = preloadHeroes(['Alice', 'Điêu Thuyền', 'Grakk', 'Heino'], 200, {
        includeSplash: false,
        createImage,
      })

      // Heino không có ảnh nên chỉ tạo 3 Image cho Alice, Điêu Thuyền, Grakk.
      expect(created).toHaveLength(3)

      // Ảnh 1 tải xong, ảnh 2 lỗi, ảnh 3 treo tới quá giờ.
      created[0].onload?.(new Event('load'))
      created[1].onerror?.(new Event('error'))

      vi.advanceTimersByTime(200)
      const result = await promise

      expect(result.loaded).toHaveLength(1)
      expect(result.failed).toHaveLength(1)
      expect(result.timedOut).toHaveLength(1)
      expect(created[2].onload).toBeNull()
      expect(created[2].onerror).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('preloadHeroes hoàn thành ngay khi tất cả ảnh đã tải xong hoặc không có ảnh nào', async () => {
    expect(await preloadHeroes(['Heino', 'Yorn'], 100)).toEqual({
      loaded: [],
      failed: [],
      timedOut: [],
    })

    const createImage = () => {
      const img: FakeImage = { src: '', onload: null, onerror: null }
      queueMicrotask(() => img.onload?.(new Event('load')))
      return img
    }

    const res = await preloadHeroes(['Alice', 'Alice'], 500, {
      includeSplash: false,
      createImage,
    })
    expect(res.loaded).toHaveLength(1)
    expect(res.failed).toEqual([])
    expect(res.timedOut).toEqual([])
  })
})
