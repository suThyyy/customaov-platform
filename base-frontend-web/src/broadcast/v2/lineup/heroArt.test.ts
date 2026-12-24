import { describe, expect, it, vi } from 'vitest'
import {
  getHeroArt,
  getHeroPortrait,
  getHeroSkinName,
  getHeroSplash,
  getHeroStage,
  preloadHeroes,
} from './heroArt'

interface FakeImage {
  src: string
  onload: ((ev: Event) => unknown) | null
  onerror: ((ev: Event | string) => unknown) | null
}

describe('heroArt', () => {
  it('ưu tiên tranh trong asset/skins kèm điểm căn mặt, không có skin thì dùng asset/heroes', () => {
    const flo = getHeroStage('Florentino')
    expect(flo).not.toBeNull()
    expect(flo?.src).toContain('16-Florentino-Hoa-Diem-Than-Long')
    expect(flo?.position).toBe('40% 24%')
    expect(getHeroSkinName('Florentino')).toBe('Hỏa Diệm Thần Long')

    const volkath = getHeroStage('Volkath')
    expect(volkath).not.toBeNull()
    expect(volkath?.src).toContain('02-Volkath-Xung-Thien-Than-Tuong')
    expect(volkath?.position).toBe('50% 24%')

    const dieuThuyen = getHeroStage('Điêu Thuyền')
    expect(dieuThuyen).not.toBeNull()
    expect(dieuThuyen?.src).toContain('dieu-thuyen')
    expect(dieuThuyen?.position).toBe('50% 30%')
    expect(getHeroArt('Điêu Thuyền').splash).toBe(dieuThuyen?.src)
    expect(getHeroSkinName('Điêu Thuyền')).toBe('Nhật Nguyệt Thánh Linh')

    const tel = getHeroStage("Tel'Annas")
    expect(tel?.src).toContain('15-Tel-Annas-Thien-Vu-Than-Long')
    expect(tel?.position).toBe('52% 22%')
  })

  it('trả về null khi tướng không có ảnh', () => {
    expect(getHeroPortrait('Unknown')).toBeNull()
    expect(getHeroSplash('Unknown')).toBeNull()
    expect(getHeroStage('Unknown')).toBeNull()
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

      const promise = preloadHeroes(['Alice', 'Điêu Thuyền', 'Grakk', 'Unknown'], 200, {
        includeSplash: false,
        createImage,
      })

      expect(created).toHaveLength(3)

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
    expect(await preloadHeroes(['Unknown', 'Unknown 2'], 100)).toEqual({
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
