import { describe, expect, it } from 'vitest'
import { buildHeroRoleMap, normalizeHeroKey, searchHeroes } from './heroSearch'

const SAMPLE_CATALOG = [
  'Điêu Thuyền',
  "D'Arcy",
  'Florentino',
  'Ngộ Không',
  'Nakroth',
  'Krixi',
  'Heino',
  'Tướng Mới Không Có Trong JSON',
  'Anh Hùng Thuyền Trưởng',
]

describe('heroSearch', () => {
  it('chuẩn hóa không phân biệt dấu, hoa thường, khoảng trắng và ký tự đặc biệt', () => {
    expect(normalizeHeroKey('Điêu Thuyền')).toBe('dieuthuyen')
    expect(normalizeHeroKey('dieu thuyen')).toBe('dieuthuyen')
    expect(normalizeHeroKey("D'Arcy")).toBe('darcy')
    expect(normalizeHeroKey("d'arcy")).toBe('darcy')
  })

  it('tìm được "dieu thuyen", "Điêu Thuyền", "d\'arcy"', () => {
    expect(searchHeroes(SAMPLE_CATALOG, 'dieu thuyen').map(r => r.name)).toEqual(['Điêu Thuyền'])
    expect(searchHeroes(SAMPLE_CATALOG, 'Điêu Thuyền').map(r => r.name)).toEqual(['Điêu Thuyền'])
    expect(searchHeroes(SAMPLE_CATALOG, "d'arcy").map(r => r.name)).toEqual(["D'Arcy"])
    expect(searchHeroes(SAMPLE_CATALOG, 'darcy').map(r => r.name)).toEqual(["D'Arcy"])
  })

  it('trả về toàn bộ danh mục khi chuỗi rỗng và mảng rỗng khi không có kết quả', () => {
    const all = searchHeroes(SAMPLE_CATALOG, '   ')
    expect(all.map(r => r.name)).toEqual(SAMPLE_CATALOG)
    expect(searchHeroes(SAMPLE_CATALOG, 'khongtontai999')).toEqual([])
  })

  it('xếp khớp đầu từ trước khớp giữa từ', () => {
    const results = searchHeroes(['Mỹ Nhân Thuyền', 'Thuyền Trưởng', 'Điêu Thuyền', 'Không Khớp'], 'thuyen')
    expect(results[0].name).toBe('Thuyền Trưởng')
    expect(results.map(r => r.name)).toEqual(['Thuyền Trưởng', 'Mỹ Nhân Thuyền', 'Điêu Thuyền'])
  })

  it('hỗ trợ bí danh quen dùng và tướng không có trong heroes.json', () => {
    expect(searchHeroes(SAMPLE_CATALOG, 'flo').map(r => r.name)).toEqual(['Florentino'])
    expect(searchHeroes(SAMPLE_CATALOG, 'wukong').map(r => r.name)).toEqual(['Ngộ Không'])
    expect(searchHeroes(SAMPLE_CATALOG, 'tuong moi').map(r => r.name)).toEqual(['Tướng Mới Không Có Trong JSON'])
  })

  it('lọc theo vai chỉ là gợi ý: ưu tiên đúng vai nhưng không ẩn tướng khác hoặc tướng chưa rõ vai', () => {
    const roles = buildHeroRoleMap([
      { name: 'Điêu Thuyền', catalogName: 'Điêu Thuyền', role: 'Pháp sư' },
      { name: 'Krixi', catalogName: 'Krixi', role: 'Pháp sư' },
      { name: 'Florentino', catalogName: 'Florentino', role: 'Đấu sĩ' },
    ])
    const results = searchHeroes(['Florentino', 'Tướng Mới Không Có Trong JSON', 'Krixi', 'Điêu Thuyền'], '', {
      role: 'Pháp sư',
      roles,
    })
    expect(results.map(r => r.name)).toEqual([
      'Krixi',
      'Điêu Thuyền',
      'Florentino',
      'Tướng Mới Không Có Trong JSON',
    ])
    expect(results[0].roleSuggested).toBe(true)
    expect(results[2].roleSuggested).toBe(false)
    expect(results[3].role).toBeNull()
  })

  it('vẫn tìm ra tướng khi bộ gõ Telex biến phím dấu thành dấu', () => {
    const catalog = ['Krixi', 'Murad', 'Airi', 'Tulen']
    const names = (query: string) => searchHeroes(catalog, query).map(r => r.name)
    expect(names('krĩi')).toEqual(['Krixi'])
    expect(names('mủad')).toEqual(['Murad'])
    expect(names('ải')).toEqual(['Airi'])
    expect(names('xyz')).toEqual([])
  })
})
