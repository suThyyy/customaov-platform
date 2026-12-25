import { getHeroPortrait } from '../../broadcast/v2/lineup/heroArt'
import { searchHeroes } from '../../broadcast/v2/lineup/heroSearch'
import { HEROES, loadItems } from '../../game-data'
import { normalizeVi } from '../../lib/text'
import { HERO_ROLES } from './shared'

export interface Entry { id: string; name: string; image: string | null; group: string; level?: number }
export interface TierKind {
  /** Lower case, for the middle of a sentence. */
  noun: string
  title: string
  boardTitle?: string
  path: string
  storageKey: string
  file: string
  groupLabel: string
  groups: readonly string[]
  load: () => Promise<Entry[]>
  search: (entries: Entry[], query: string) => Entry[]
}

export const TIER_KINDS = {
  heroes: {
    noun: 'tướng', title: 'Tier List tướng', path: '/wiki/tier-list', storageKey: 'customaov.tier-list.v1', file: 'tier-list-tuong.png',
    groupLabel: 'Lọc vai trò', groups: HERO_ROLES,
    load: async () => HEROES.map(({ id, name, role }) => ({ id, name, image: getHeroPortrait(name), group: role })),
    search: (entries, query) => {
      const byName = new Map(entries.map(entry => [entry.name, entry]))
      return searchHeroes([...byName.keys()], query).map(found => byName.get(found.name)!)
    },
  },
  items: {
    noun: 'trang bị', title: 'Tier List trang bị', boardTitle: 'Tier List trang bị', path: '/wiki/tier-list/items', storageKey: 'customaov.tier-list.items.v1', file: 'tier-list-trang-bi.png',
    groupLabel: 'Lọc loại trang bị', groups: ['Công', 'Phép', 'Thủ', 'Tốc độ', 'Đi rừng', 'Trợ thủ'],
    load: async () => (await loadItems()).sort((a, b) => b.price - a.price).map(({ id, name, image, group, tier }) => ({ id, name, image, group, level: tier })),
    search: (entries, query) => entries.filter(entry => normalizeVi(entry.name).includes(normalizeVi(query.trim()))),
  },
} satisfies Record<string, TierKind>
