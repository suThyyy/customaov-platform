// Trang và component phải nạp module này qua import() hoặc React.lazy: App.tsx không tách gói,
// import tĩnh sẽ kéo danh sách tướng vào gói của trang chủ.
import heroList from './heroes.json'

type Tier = 1 | 2 | 3
export type HeroRole = 'Đỡ đòn' | 'Đấu sĩ' | 'Sát thủ' | 'Pháp sư' | 'Xạ thủ' | 'Trợ thủ'
export type ItemGroup = 'Công' | 'Phép' | 'Thủ' | 'Tốc độ' | 'Đi rừng' | 'Trợ thủ'
export type RuneColor = 'do' | 'tim' | 'xanh'

export interface HeroSummary { id: string; name: string; catalogName: string | null; role: HeroRole; image: string }
export interface HeroSkill { id: string; type: 'Nội tại' | 'Chiêu 1' | 'Chiêu 2' | 'Chiêu cuối'; name: string; image: string; description: string | null }
export interface HeroDetail extends HeroSummary { skills: HeroSkill[] }
/** Mỗi dòng của `description` là một chỉ số ("+60 Công vật lý") hoặc một hiệu ứng ("Nội tại duy nhất – Tên: mô tả."). */
export interface Item { id: string; name: string; group: ItemGroup; tier: Tier; price: number; image: string; description: string }
export interface Rune { id: string; name: string; color: RuneColor; tier: Tier; image: string; description: string }
/** `cooldown` tính bằng giây. */
export interface Spell { id: string; name: string; cooldown: number | null; image: string; description: string | null }
/** `name` là tên phù hiệu (Tương phản), `effect` là công dụng ngắn (Tăng sát thương). */
export interface Badge { id: string; name: string; effect: string; branch: string; tier: Tier; image: string; description: string | null }

export const HEROES = heroList as HeroSummary[]

const byCatalogName = new Map(HEROES.flatMap(hero => hero.catalogName ? [[hero.catalogName, hero] as const] : []))
export const heroByCatalogName = (name: string): HeroSummary | undefined => byCatalogName.get(name)

export async function loadHero(id: string): Promise<HeroDetail | undefined> {
  const hero = HEROES.find(h => h.id === id)
  if (!hero) return undefined
  const skills = (await import('./hero-skills.json')).default as Record<string, HeroSkill[]>
  return { ...hero, skills: skills[id] }
}
export const loadItems = async () => (await import('./items.json')).default as Item[]
export const loadRunes = async () => (await import('./runes.json')).default as Rune[]
export const loadSpells = async () => (await import('./spells.json')).default as Spell[]
export const loadBadges = async () => (await import('./badges.json')).default as Badge[]
