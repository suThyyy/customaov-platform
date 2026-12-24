import type { HeroRole, HeroSummary } from '../../../game-data'

export interface HeroSearchOptions {
  role?: HeroRole | null
  roles?: ReadonlyMap<string, HeroRole> | Readonly<Record<string, HeroRole>>
}

export interface HeroSearchResult {
  name: string
  role: HeroRole | null
  roleSuggested: boolean
}

// Chỉ giữ bí danh thật sự quen dùng trong cộng đồng Liên Quân.
const HERO_ALIASES: Readonly<Record<string, readonly string[]>> = {
  florentino: ['flo'],
  nakroth: ['nak'],
  butterfly: ['but', 'bf'],
  telannas: ['tel'],
  dieuthuyen: ['dt'],
  ngokhong: ['wukong'],
  trieuvan: ['zhaoyun'],
  lubo: ['lubu'],
  wonderwoman: ['ww'],
  theflash: ['flash'],
  elandorr: ['elandor'],
  liliana: ['lili'],
  lauriel: ['lau'],
  valhein: ['val'],
  violet: ['vio'],
  capheny: ['cap'],
  hayate: ['haya'],
  murad: ['mu'],
}

export function normalizeHeroKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function normalizeHeroWords(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

export function buildHeroRoleMap(heroes: readonly Pick<HeroSummary, 'name' | 'catalogName' | 'role'>[]): Map<string, HeroRole> {
  const map = new Map<string, HeroRole>()
  for (const hero of heroes) {
    map.set(normalizeHeroKey(hero.name), hero.role)
    if (hero.catalogName) {
      map.set(normalizeHeroKey(hero.catalogName), hero.role)
    }
  }
  return map
}

function resolveRole(name: string, key: string, roles?: HeroSearchOptions['roles']): HeroRole | null {
  if (!roles) return null
  if (roles instanceof Map) {
    return roles.get(name) ?? roles.get(key) ?? null
  }
  const record = roles as Readonly<Record<string, HeroRole | undefined>>
  return record[name] ?? record[key] ?? null
}

// Bộ gõ Telex nuốt phím dấu trong tên tướng: "krixi" thành "krĩi", "murad" thành "mủad".
const withoutTelexTones = (key: string) => key.slice(0, 1) + key.slice(1).replace(/[sfrxjwz]/g, '')
const hasVietnameseMarks = (value: string) => /[\u0300-\u036fđĐ]/.test(value.normalize('NFD'))

function matchRank(name: string, queryKey: string, queryWords: readonly string[]): number {
  const key = normalizeHeroKey(name)
  if (!key) return -1
  const aliases = HERO_ALIASES[key] ?? []

  if (key === queryKey || aliases.includes(queryKey)) return 0
  if (key.startsWith(queryKey)) return 1

  const words = normalizeHeroWords(name)
  if (words.some(word => word.startsWith(queryKey))) return 2
  if (
    queryWords.length > 1 &&
    queryWords.every((qWord, index) => words[index]?.startsWith(qWord))
  ) {
    return 2
  }
  if (aliases.some(alias => alias.startsWith(queryKey))) return 3
  if (key.includes(queryKey) || aliases.some(alias => alias.includes(queryKey))) return 4
  return -1
}

export function searchHeroes(
  catalog: readonly string[],
  query: string,
  options?: HeroSearchOptions,
): HeroSearchResult[] {
  const seen = new Set<string>()
  const uniqueNames: string[] = []
  for (const raw of catalog) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const key = normalizeHeroKey(trimmed)
    if (!key || seen.has(key)) continue
    seen.add(key)
    uniqueNames.push(trimmed)
  }

  const queryKey = normalizeHeroKey(query)
  const queryWords = normalizeHeroWords(query)
  const wantedRole = options?.role ?? null

  const scored: { result: HeroSearchResult; rank: number; index: number }[] = []

  for (let index = 0; index < uniqueNames.length; index++) {
    const name = uniqueNames[index]
    const key = normalizeHeroKey(name)
    const role = resolveRole(name, key, options?.roles)
    const roleSuggested = Boolean(wantedRole && role === wantedRole)

    if (!queryKey) {
      scored.push({ result: { name, role, roleSuggested }, rank: 0, index })
      continue
    }

    const rank = matchRank(name, queryKey, queryWords)
    if (rank >= 0) {
      scored.push({ result: { name, role, roleSuggested }, rank, index })
    }
  }

  if (queryKey && scored.length === 0 && hasVietnameseMarks(query)) {
    const telexKey = withoutTelexTones(queryKey)
    uniqueNames.forEach((name, index) => {
      const key = normalizeHeroKey(name)
      if (!withoutTelexTones(key).startsWith(telexKey)) return
      const role = resolveRole(name, key, options?.roles)
      scored.push({ result: { name, role, roleSuggested: Boolean(wantedRole && role === wantedRole) }, rank: 5, index })
    })
  }

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    if (a.result.roleSuggested !== b.result.roleSuggested) {
      return a.result.roleSuggested ? -1 : 1
    }
    return a.index - b.index
  })

  return scored.map(item => item.result)
}
