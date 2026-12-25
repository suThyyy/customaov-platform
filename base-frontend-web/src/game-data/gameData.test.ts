// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import catalog from '../../game-data/hero-catalog.json'
import imageSources from '../../game-data/images.json'
import { ROOM_DEMO_HEROES } from '../mocks/roomModes'
import { HEROES, heroByCatalogName, loadBadges, loadHero, loadItems, loadRunes, loadSpells } from './index'

async function loadAll() {
  const [items, runes, spells, badges] = await Promise.all([loadItems(), loadRunes(), loadSpells(), loadBadges()])
  const heroes = await Promise.all(HEROES.map(async hero => (await loadHero(hero.id))!))
  return { heroes, items, runes, spells, badges }
}

describe('dữ liệu game', () => {
  let data: Awaited<ReturnType<typeof loadAll>>
  beforeAll(async () => { data = await loadAll() })

  it('file xuất ra khớp với file thô và overrides.json', () => {
    expect(() => execFileSync(process.execPath, [fileURLToPath(new URL('../../scripts/game-data/build.mjs', import.meta.url)), '--check'], { stdio: 'pipe' })).not.toThrow()
  })

  it('đủ số lượng, id không trùng và dùng được trên URL', () => {
    expect(Object.fromEntries(Object.entries(data).map(([kind, rows]) => [kind, rows.length])))
      .toEqual({ heroes: 130, items: 114, runes: 90, spells: 11, badges: 33 })
    for (const rows of [...Object.values(data), data.heroes.flatMap(hero => hero.skills)]) {
      const ids = rows.map(row => row.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })

  it('mọi mục có ảnh trong web và biết ảnh gốc ở đâu', () => {
    const images = [...Object.values(data).flat(), ...data.heroes.flatMap(hero => hero.skills)].map(row => row.image)
    expect(images).toHaveLength(898)
    const known = new Set(Object.keys(imageSources).map(path => `/game-data/${path}`))
    expect(images.filter(image => !known.has(image))).toEqual([])
    expect(new Set(images)).toEqual(known)
  })

  it('ảnh chiêu, trang bị, ngọc, phù hiệu và phép có sẵn trong public', () => {
    const files = Object.keys(imageSources).filter(path => !path.startsWith('heroes/'))
    expect(files).toHaveLength(754)
    expect(files.filter(path => !existsSync(fileURLToPath(new URL(`../../public/game-data/${path}`, import.meta.url))))).toEqual([])
  })

  it('mọi tên trong series_hero_catalog khớp đúng một tướng', () => {
    expect(catalog.heroes).toHaveLength(129)
    for (const name of catalog.heroes) {
      expect(HEROES.filter(hero => hero.catalogName === name), name).toHaveLength(1)
      expect(heroByCatalogName(name)?.name).toBe(name)
    }
    for (const name of ROOM_DEMO_HEROES) expect(heroByCatalogName(name), name).toBeDefined()
    expect(HEROES.filter(hero => !hero.catalogName).map(hero => hero.name)).toEqual(['Evita'])
    expect(heroByCatalogName('Không có tướng này')).toBeUndefined()
  })

  it('tách hai tướng Flowborn, tướng nào cũng có vai trò và đủ bốn chiêu', () => {
    expect(heroByCatalogName('Flowborn')).toMatchObject({ id: 'flowborn', role: 'Xạ thủ' })
    expect(heroByCatalogName('Flowborn Pháp Sư')).toMatchObject({ id: 'flowborn-2', role: 'Pháp sư' })
    expect(new Set(HEROES.map(hero => hero.role))).toEqual(new Set(['Đỡ đòn', 'Đấu sĩ', 'Sát thủ', 'Pháp sư', 'Xạ thủ', 'Trợ thủ']))
    for (const hero of data.heroes) expect(hero.skills.map(skill => skill.type), hero.name).toEqual(['Nội tại', 'Chiêu 1', 'Chiêu 2', 'Chiêu cuối'])
  })

  it('mọi mục có tên và mô tả viết theo chuẩn', () => {
    const { items, runes, spells, badges } = data
    for (const { name, description } of [...data.heroes.flatMap(hero => hero.skills), ...items, ...runes, ...spells, ...badges]) {
      expect(name).not.toBe(name.toUpperCase())
      expect(description, name).toBeTruthy()
      expect(description, name).toBe(description!.trim())
      expect(description, name).not.toMatch(/["’]|\s\s|[^\S \n]|\d ?s(?![\p{L}])(?<!\/5s)|\bEXP\b|->/u)
    }
    for (const { description, name } of [...spells, ...badges]) expect(description, name).toMatch(/[.)]$/)
  })

  it('trang bị: mỗi dòng là một chỉ số hoặc một hiệu ứng', () => {
    for (const item of data.items) for (const line of item.description.split('\n'))
      expect(line, item.name).toMatch(/^\+[\d.]+%? [\p{L}/5]+[^,]*$|^(Nội tại|Kích hoạt)( duy nhất)?( – [^:]+)?: .+[.)]$|^(Nhận hiệu ứng tê tái|Hoán đổi miễn phí|Khi trang bị đi rừng).*\.$/u)
    expect(data.items.filter(item => item.tier < 3 && item.price >= 1800)).toEqual([])
  })

  it('ngọc: đủ 10 loại mỗi màu mỗi cấp, chỉ số các cấp đúng tỷ lệ', () => {
    const stats = (description: string) => Object.fromEntries(description.split('\n').map(line => [line.replace(/ \+.*/, ''), parseFloat(line.replace(/.*\+/, ''))]))
    for (const color of ['do', 'tim', 'xanh']) for (const tier of [1, 2, 3])
      expect(data.runes.filter(rune => rune.color === color && rune.tier === tier), `${color} ${tier}`).toHaveLength(10)
    for (const top of data.runes.filter(rune => rune.tier === 3)) for (const [tier, ratio] of [[1, 0.3], [2, 0.625]]) {
      const lower = data.runes.find(rune => rune.id === top.id.replace('-iii-', tier === 1 ? '-i-' : '-ii-'))!
      for (const [stat, value] of Object.entries(stats(top.description)))
        expect(Math.abs(stats(lower.description)[stat] - value * ratio), `${lower.name}: ${stat}`).toBeLessThanOrEqual(0.08)
    }
  })
})
