import heroes from '../game-data/heroes.json'

/** Names as the server catalogue stores them, with the role shown next to each. */
export const HEROES = (heroes as { catalogName: string | null; role: string; image: string }[]).flatMap(h => (h.catalogName ? [{ name: h.catalogName, role: h.role, image: h.image }] : []))
export const HERO_ROLE = new Map(HEROES.map(h => [h.name, h.role]))
