import { SCENE_ART } from '../../broadcast/v2/scenes/assets'
import { SKINS } from '../../platform/skins'
import type { SceneArt } from './kit'

export interface ArtEntry {
  readonly path: string
  readonly position: string
}

const FALLBACK: Readonly<{ a: SceneArt; b: SceneArt }> = {
  a: { src: SCENE_ART.ice.src, position: '56% 20%' },
  b: { src: SCENE_ART.fire.src, position: '42% 20%' },
}

export const ART_POOLS: Readonly<{ a: readonly ArtEntry[]; b: readonly ArtEntry[] }> = {
  a: [
    { path: '02-Than-long/11-Trieu-Van-Minh-Chung-Long-De.jpg', position: '56% 20%' },
    { path: '02-Than-long/14-Yena-Tran-Yeu-Than-Loc.jpg', position: '34% 20%' },
    { path: '03-Anh-trang/22-Aoi-Lam-Hai-Quan-Chua.jpg', position: '44% 20%' },
    { path: '03-Anh-trang/23-Tulen-Chi-Ton-Kiem-Tien.jpg', position: '47% 20%' },
    { path: '02-Than-long/17-Violet-Than-Long-Ty-Ty.jpg', position: '58% 20%' },
    { path: '01-Dau-an-Viet/04-Veres-Men-Lam-Hon-Gom.jpg', position: '54% 20%' },
    { path: '01-Dau-an-Viet/05-Bright-Ky-Lan-Soai.jpg', position: '75% 20%' },
    { path: '03-Anh-trang/25-Zata-Chi-Ton-Ta-Phuong.jpg', position: '68% 20%' },
    { path: '05-Tranh-dong/41-Tel-Annas-Lan-Quang-Thanh-Dieu.webp', position: '42% 20%' },
    { path: '05-Tranh-dong/38-Nakroth-Thu-Nguyen-Ve-Than.webp', position: '61% 20%' },
    { path: '05-Tranh-dong/45-Rouie-Linh-Su-Thoi-Khong.webp', position: '56% 20%' },
  ],
  b: [
    { path: '02-Than-long/16-Florentino-Hoa-Diem-Than-Long.jpg', position: '42% 20%' },
    { path: '01-Dau-an-Viet/02-Volkath-Xung-Thien-Than-Tuong.jpg', position: '42% 20%' },
    { path: '04-Dau-truong/34-Thane-Dung-Si-Diet-Yeu.jpg', position: '63% 20%' },
    { path: '01-Dau-an-Viet/09-Natalya-Nghe-Nhan-Lan.jpg', position: '100% 20%' },
    { path: '04-Dau-truong/30-Allain-Lan-Su-Vu-Than.jpg', position: '32% 20%' },
    { path: '04-Dau-truong/33-Zip-Day-To-Hong.jpg', position: '39% 20%' },
    { path: '01-Dau-an-Viet/08-Grakk-Mau-Co-Sac-Ao.jpg', position: '39% 20%' },
    { path: '05-Tranh-dong/42-Lauriel-Thu-Nguyen-Ve-Than.webp', position: '44% 20%' },
    { path: '03-Anh-trang/19-Murad-Chi-Ton-Than-Kiem.jpg', position: '100% 20%' },
    { path: '04-Dau-truong/35-Hayate-Tu-Di-Thanh-De.jpg', position: '46% 20%' },
    { path: '04-Dau-truong/32-Yan-Nghe-Nhan-Trung-Thu.jpg', position: '32% 20%' },
  ],
}

export function resolvePool(entries: readonly ArtEntry[], fallback: SceneArt, skins: Readonly<Record<string, string>> = SKINS): SceneArt[] {
  const ready = entries.flatMap(entry => (skins[entry.path] ? [{ src: skins[entry.path], position: entry.position }] : []))
  return ready.length ? ready : [fallback]
}

const POOL_A = resolvePool(ART_POOLS.a, FALLBACK.a)
const POOL_B = resolvePool(ART_POOLS.b, FALLBACK.b)

function hash(seed: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

function mulberry32(state: number): () => number {
  let a = state >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items]
  const rand = mulberry32(hash(seed))
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const wrap = (turn: number, length: number) => ((turn % length) + length) % length

export function pickIndex(seed: string, length: number): number {
  const count = Number.isFinite(length) ? Math.floor(length) : 0
  if (count <= 1) return 0
  return hash(seed) % count
}

export function pickPair(seed: string, turn: number): { a: SceneArt; b: SceneArt } {
  const step = Number.isFinite(turn) ? Math.floor(turn) : 0
  const listA = shuffle(POOL_A, `${seed}:a`)
  const listB = shuffle(POOL_B, `${seed}:b`)
  return {
    a: listA[wrap(step, listA.length)],
    b: listB[wrap(step, listB.length)],
  }
}
