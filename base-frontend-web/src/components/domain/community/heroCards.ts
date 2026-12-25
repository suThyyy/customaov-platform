import type { CommunitySnapshot } from '../../../api/communityTypes'

const files = import.meta.glob<string>('../../../../asset/heroes/cards/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })

/**
 * Hero art standing in for a player until profiles have a signature hero, grouped by lane.
 * Files are `asset/heroes/splashes` cut to 408×560 with the face at the horizontal centre; the number is the face height in %.
 */
const POOLS: Record<string, [hero: string, faceY: number][]> = {
  top: [['lu-bo', 15], ['ngo-khong', 24], ['omen', 22], ['charlotte', 32], ['tachi', 27], ['roxie', 32], ['max', 27], ['qi', 28]],
  jungle: [['zephys', 28], ['ryoma', 23], ['paine', 30], ['zuka', 30], ['enzo', 41], ['ata', 20]],
  mid: [['darcy', 29], ['raz', 25], ['dirak', 28], ['kahlii', 30], ['aleister', 21], ['azzenka', 29], ['iggy', 32], ['yue', 27]],
  adc: [['valhein', 27], ['moren', 27], ['stuart', 28], ['elsu', 20], ['capheny', 24], ['yorn', 29], ['celica', 33], ['teeri', 29]],
  support: [['annette', 28], ['teemee', 32], ['helen', 28], ['rouie', 29], ['dyadia', 30], ['sephera', 20], ['ishar', 27], ['aya', 26]],
}
const ALL = Object.values(POOLS).flat()

export interface HeroCard { hero: string; src: string; faceY: number }

const hash = (s: string) => Array.from(s).reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7)

/** Earlier people keep their hero when someone joins later; a hero repeats only once the lane has run out. */
export function assignHeroes(people: { user_id: string; lane: string | null }[]): Map<string, HeroCard> {
  const used = new Map<string, number>(), cards = new Map<string, HeroCard>()
  for (const p of people) {
    if (cards.has(p.user_id)) continue
    const pool = (p.lane && POOLS[p.lane]) || ALL, start = hash(p.user_id) % pool.length
    let pick = pool[start]
    for (let i = 1; i < pool.length; i++) {
      const other = pool[(start + i) % pool.length]
      if ((used.get(other[0]) ?? 0) < (used.get(pick[0]) ?? 0)) pick = other
    }
    used.set(pick[0], (used.get(pick[0]) ?? 0) + 1)
    cards.set(p.user_id, { hero: pick[0], src: files[`../../../../asset/heroes/cards/${pick[0]}.webp`], faceY: pick[1] })
  }
  return cards
}

const cache = new WeakMap<CommunitySnapshot, Map<string, HeroCard>>()
export function heroesOf(snap: CommunitySnapshot): Map<string, HeroCard> {
  let cards = cache.get(snap)
  if (!cards) {
    const members = [...snap.members].sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.user_id.localeCompare(b.user_id))
    const others = [...snap.people].sort((a, b) => a.user_id.localeCompare(b.user_id))
    cards = assignHeroes([...members, ...others])
    cache.set(snap, cards)
  }
  return cards
}
