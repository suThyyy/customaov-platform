import { describe, expect, it } from 'vitest'
import { RANK_CATALOG } from '../features/quick-team/ranks'
import { activeLook, checkConfig, checkEntries, DEFAULTS, diffConfig, rebaseConfig, type ConfigValues, type UiConfig } from './config'
import { describeChange, describeChanges } from './describe'
import { platformMessage } from './errors'
import { HEROES } from './heroes'
import { maintenanceText, restrictionText } from './notices'
import { artOf, SKINS, skinName } from './skins'
import { contrast, contrastChecks, inkOf, PRESETS, themeTokens, type Preset } from './theme'

const copy = <K extends keyof ConfigValues>(key: K): ConfigValues[K] => structuredClone(DEFAULTS[key])
const names = HEROES.map(h => h.name)
const ui = (change: Partial<UiConfig>): UiConfig => ({ ...copy('ui'), ...change })

describe('configuration checks', () => {
  it('accepts every default', () => {
    for (const key of ['settings', 'catalog', 'ui', 'gamedata'] as const) expect(checkConfig(key, DEFAULTS[key], names)).toEqual([])
  })
  it.each([['open', 0], ['open', 21], ['open', 1.5], ['early', 4], ['uid', 91], ['post', 199], ['post', 2001], ['post', '' as unknown as number], ['post', NaN]] as const)('rejects %s = %s', (key, value) => {
    expect(checkConfig('settings', { ...DEFAULTS.settings, [key]: value })).toHaveLength(1)
  })
  it.each([null, [], 'x', {}, { ...DEFAULTS.settings, extra: true }, { ...DEFAULTS.settings, reg: 1 }])('rejects a broken settings shape', value => {
    expect(checkConfig('settings', value)).toEqual(['Dữ liệu cấu hình không đúng cấu trúc.'])
  })
  it('keeps rank scores rising and tier scores falling', () => {
    const ranks = copy('catalog'), tiers = copy('catalog'), [low, high] = RANK_CATALOG
    ranks.ranks[low[0]] = ranks.ranks[high[0]] + 1
    expect(checkConfig('catalog', ranks)[0]).toContain(high[1])
    tiers.tiers[2] = tiers.tiers[1] + 1
    expect(checkConfig('catalog', tiers)).toEqual(['Tier 2 đang cao điểm hơn Tier 1.'])
    ranks.ranks[low[0]] = 0.7
    expect(checkConfig('catalog', ranks)[0]).toContain('bước 0,5')
  })
  it('refuses duplicate, unknown and too few heroes', () => {
    const c = copy('catalog'), role = 'Sát thủ'
    expect(checkConfig('catalog', { ...c, add: [{ name: names[0].toUpperCase(), role }] }, names)).toEqual(['Có tướng bị trùng tên.'])
    expect(checkConfig('catalog', { ...c, off: ['Không Có'] }, names)).toEqual(['Danh sách tạm ẩn có tướng không tồn tại.'])
    expect(checkConfig('catalog', { ...c, off: names.slice(9) }, names)).toEqual(['Cần giữ ít nhất 10 tướng đang dùng.'])
    expect(checkConfig('catalog', { ...c, off: names.slice(10) }, names)).toEqual([])
    expect(checkConfig('catalog', { ...c, add: [{ name: ' Mới', role }] }, names)).toEqual(['Tướng thêm mới chưa hợp lệ.'])
    expect(checkConfig('catalog', { ...c, add: [{ name: 'Mới', role: 'Thú cưng' }] }, names)).toEqual(['Tướng thêm mới chưa hợp lệ.'])
  })
  it('refuses unreadable colours, unsafe links and impossible dates', () => {
    expect(checkConfig('ui', ui({ accent: '#223344' })).join()).toContain('khó đọc')
    for (const link of ['http://discord.gg/x', 'javascript:alert(1)', 'https://', 'https://localhost']) expect(checkConfig('ui', ui({ discord: link })), link).toHaveLength(1)
    expect(checkConfig('ui', ui({ discord: 'https://discord.gg/x' }))).toEqual([])
    expect(checkConfig('ui', ui({ evFrom: '2027-02-30' }))).toHaveLength(1)
    expect(checkConfig('ui', ui({ evFrom: '2027-02-15' }))).toHaveLength(1)
    expect(checkConfig('ui', ui({ title: '  ' }))).toHaveLength(1)
    expect(checkConfig('ui', ui({ blocks: ['feat'] }))).toHaveLength(1)
    expect(checkConfig('ui', ui({ preset: 'toString' as Preset }))).toHaveLength(1)
    expect(checkConfig('ui', ui({ art: { landing: '../../etc/passwd' } }))).toHaveLength(1)
  })
  it('names the row of a bad import', () => {
    expect(checkEntries('items', {})).toEqual(['Trang bị: file phải là một danh sách JSON.'])
    expect(checkEntries('items', [{ id: 'kiem', name: 'Kiếm' }, { id: 'kiem', name: 'Khác' }, { id: 'Kiếm', name: '' }, 3])).toEqual([
      'Trang bị, mục 2: id kiem bị trùng.', 'Trang bị, mục 3: id chỉ gồm chữ thường không dấu, số và dấu gạch ngang.', 'Trang bị, mục 3: thiếu tên hoặc tên dài quá 80 ký tự.', 'Trang bị, mục 4: không phải một mục hợp lệ.'])
    expect(checkEntries('items', Array.from({ length: 501 }, (_, i) => ({ id: `m${i}`, name: 'M' })))).toEqual(['Trang bị: tối đa 500 mục mỗi danh mục.'])
  })
})

describe('diff and rebase', () => {
  it('lists changed leaves and treats arrays as one value', () => {
    const next = { ...copy('catalog'), off: ['Violet'] }
    next.tiers[1] += 1
    expect(diffConfig(DEFAULTS.catalog, next).map(c => c.path)).toEqual(['off', 'tiers.1'])
    expect(diffConfig(DEFAULTS.ui, ui({ art: { rooms: '01-A/01-B.jpg' } }))).toEqual([{ path: 'art.rooms', from: null, to: '01-A/01-B.jpg' }])
  })
  it('keeps my edits on top of a newer version without undoing the other person', () => {
    const base = DEFAULTS.settings, mine = { ...base, open: 7, reg: false }, theirs = { ...base, open: 9, post: 1000 }
    expect(rebaseConfig(base, mine, theirs)).toEqual({ ...base, open: 7, reg: false, post: 1000 })
    expect(rebaseConfig(base, base, theirs)).toBe(theirs)
  })
  it('keeps removed and added keys', () => {
    const base = ui({ art: { rooms: 'a', about: 'b' } }), mine = ui({ art: { about: 'b', profile: 'c' } }), theirs = ui({ art: { rooms: 'a', about: 'd' }, title: 'Mới' })
    expect(rebaseConfig(base, mine, theirs)).toMatchObject({ title: 'Mới', art: { about: 'd', profile: 'c' } })
    expect(rebaseConfig(base, mine, theirs).art).not.toHaveProperty('rooms')
  })
})

describe('look', () => {
  it('has readable text in every preset', () => {
    for (const [preset, p] of Object.entries(PRESETS) as [Preset, (typeof PRESETS)[Preset]][]) {
      expect(contrastChecks({ preset, accent: p.accent }).every(c => c[1] >= 4.5), preset).toBe(true)
      for (const bg of [p.bg, p.surface, p.surface2]) for (const fg of [p.fg, p.muted]) expect(contrast(fg, bg), `${preset} ${fg} ${bg}`).toBeGreaterThanOrEqual(4.5)
      const tokens = themeTokens({ preset, accent: p.accent })
      if (!tokens) continue
      for (const bg of ['--color-bg', '--color-surface', '--color-surface-2', '--color-surface-3', '--color-gold-tint']) expect(contrast(tokens['--color-fg-muted'] ?? p.muted, tokens[bg]), `${preset} ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('leaves the default look to the stylesheet and only recolours the accent within it', () => {
    expect(themeTokens(DEFAULTS.ui)).toBeNull()
    expect(themeTokens({ preset: 'tq', accent: '#a5e8f4' })).not.toHaveProperty('--color-bg')
    expect(inkOf('#7a1f2b', 'tq')).toBe('#ffffff')
  })
  it('uses the event preset from midnight to midnight in Vietnam', () => {
    const look = ui({ evOn: true }), at = (iso: string) => activeLook(look, new Date(iso)).preset
    expect(at('2027-02-02T16:59:59Z')).toBe('tq')
    expect(at('2027-02-02T17:00:00Z')).toBe('tet')
    expect(at('2027-02-14T16:59:59Z')).toBe('tet')
    expect(at('2027-02-14T17:00:00Z')).toBe('tq')
    expect(activeLook(ui({}), new Date('2027-02-05T00:00:00Z')).preset).toBe('tq')
  })
  it('falls back to the page picture when the chosen file is missing', () => {
    const [other] = Object.keys(SKINS).filter(p => p !== artOf('rooms').path)
    expect(artOf('rooms', 'gone/file.jpg')).toEqual(artOf('rooms'))
    expect(artOf('rooms', other).path).toBe(other)
    expect(skinName(null)).toBe('Nền mặc định')
  })
  it('keeps looks saved with the old PNG names', () => {
    for (const name of ['02-Than-long/13-Tulen-Hoa-Than-Long-Toc', '04-Dau-truong/31-Alice-Be-Du-Xuan']) {
      expect(artOf('rooms', `${name}.png`).path).toBe(`${name}.webp`)
    }
  })
})

describe('texts', () => {
  it('describes changes for a person', () => {
    expect(describeChange({ path: 'reg', from: true, to: false })).toEqual([['Đăng ký tài khoản mới', 'Bật', 'Tắt']])
    expect(describeChange({ path: 'open', from: 5, to: 7 })).toEqual([['Phòng mở cùng lúc của mỗi Admin', '5 phòng', '7 phòng']])
    expect(describeChange({ path: 'off', from: ['Violet'], to: ['Krixi'] })).toEqual([['Tướng Violet', 'Tạm ẩn', 'Đang dùng'], ['Tướng Krixi', 'Đang dùng', 'Tạm ẩn']])
    expect(describeChange({ path: 'add', from: [], to: [{ name: 'Mới', role: 'Xạ thủ' }] })).toEqual([['Tướng Mới', 'Chưa có', 'Xạ thủ']])
    expect(describeChange({ path: 'evTo', from: '2027-02-14', to: '2027-02-20' })).toEqual([['Sự kiện đến hết ngày', '14/02/2027', '20/02/2027']])
    expect(describeChange({ path: 'discord', from: '', to: 'https://discord.gg/x' })).toEqual([['Link Discord', 'Trống', 'https://discord.gg/x']])
  })
  it('has a label for every field that can change', () => {
    const other: ConfigValues = {
      settings: Object.fromEntries(Object.entries(DEFAULTS.settings).map(([k, v]) => [k, typeof v === 'boolean' ? !v : v + 1])) as ConfigValues['settings'],
      catalog: { ranks: Object.fromEntries(Object.entries(DEFAULTS.catalog.ranks).map(([k, v]) => [k, v + 1])), tiers: Object.fromEntries(Object.entries(DEFAULTS.catalog.tiers).map(([k, v]) => [k, v + 1])), off: ['Violet'], add: [{ name: 'Mới', role: 'Xạ thủ' }] },
      ui: { preset: 'tet', accent: '#ffffff', logo: 'x', title: 'a', gold: 'b', desc: 'c', cta: 'd', blocks: ['how', 'feat', 'rooms', 'comm'], hide: ['feat'], art: { landing: 'a', about: 'b' }, foot: 'e', discord: 'f', facebook: 'g', youtube: 'h', evOn: true, evFrom: '2027-01-01', evTo: '2027-01-02' },
      gamedata: DEFAULTS.gamedata,
    }
    for (const key of ['settings', 'catalog', 'ui'] as const) {
      const changes = diffConfig(DEFAULTS[key], other[key]), rows = describeChanges(changes)
      expect(rows.length).toBeGreaterThanOrEqual(changes.length)
      for (const [label, from, to] of rows) { expect(changes.map(c => c.path)).not.toContain(label); expect(`${from}${to}`).not.toMatch(/undefined|null|\[object/) }
    }
  })
  it('explains platform refusals and leaves other errors alone', () => {
    expect(platformMessage(new Error('account_locked'))).toContain('khóa')
    expect(platformMessage({ message: ' maintenance ' })).toContain('bảo trì')
    for (const other of ['stale_version', 'constructor', '', null, undefined, 5]) expect(platformMessage(other)).toBeNull()
  })
  it('counts down to maintenance and says who is restricted until when', () => {
    const start = Date.parse('2026-12-22T10:00:00Z'), m = { starts_at: new Date(start).toISOString(), minutes: 60 }
    expect(maintenanceText(m, start - 61_000)).toBe('Bảo trì bắt đầu sau 2 phút, dự kiến 1 giờ')
    expect(maintenanceText(m, start)).toBe('Đang bảo trì, dự kiến 1 giờ')
    expect(restrictionText({ kind: 'lock', days: null, until: null, reason: 'Spam', since: m.starts_at })).toBe('Tài khoản của bạn đang bị khóa, chỉ xem được. Lý do: Spam')
  })
})
