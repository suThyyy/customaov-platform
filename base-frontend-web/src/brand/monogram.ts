/* Bộ chữ riêng cho logo đội: mỗi chữ là các nét gãy trên khung rộng 40, cao 72; nét dày 15. */
const GLYPHS: Record<string, [width: number, path: string]> = {
  A: [44, 'M7 72V20L18 7.5H26L37 20V72M7 46H37'],
  B: [42, 'M7.5 72V0M0 7.5H26L34 15V28L27 35H8M27 35L35 43V57L27 64.5H0'],
  C: [40, 'M40 7.5H16L7.5 16V56L16 64.5H40'],
  D: [43, 'M7.5 72V0M0 7.5H25L35.5 18V54L25 64.5H0'],
  E: [37, 'M37 7.5H7.5V64.5H37M7 36H31'],
  F: [37, 'M37 7.5H7.5V72M7 37H31'],
  G: [42, 'M41 7.5H16L7.5 16V56L16 64.5H34.5V37H22'],
  H: [43, 'M7.5 0V72M35.5 0V72M7 36H36'],
  I: [15, 'M7.5 0V72'],
  J: [36, 'M28.5 0V55L20 64.5H0'],
  K: [44, 'M7.5 0V72M38 -3L12 37L39 75'],
  L: [35, 'M7.5 0V64.5H35'],
  M: [58, 'M7.5 72V6L29 40L50.5 6V72'],
  N: [46, 'M7.5 72V4L38.5 68V0'],
  O: [43, 'M16 7.5H27L35.5 16V56L27 64.5H16L7.5 56V16Z'],
  P: [42, 'M7.5 72V0M0 7.5H26L34.5 16V34L26 42.5H8'],
  Q: [44, 'M16 7.5H27L35.5 16V56L27 64.5H16L7.5 56V16ZM22 46L42 74'],
  R: [44, 'M7.5 72V0M0 7.5H26L34.5 16V31L26 39.5H8M20 39L37 74'],
  S: [40, 'M39 7.5H15L7.5 15V28L15 36H25L32.5 44V57L25 64.5H0'],
  T: [40, 'M0 7.5H40M20 7V72'],
  U: [43, 'M7.5 0V56L16 64.5H27L35.5 56V0'],
  V: [46, 'M6 -3L23 62L40 -3'],
  W: [64, 'M6 -3L18 60L32 16L46 60L58 -3'],
  X: [46, 'M4 -5L42 77M42 -5L4 77'],
  Y: [44, 'M5 -4L22 36L39 -4M22 34V72'],
  Z: [40, 'M0 7.5H31L9 64.5H40'],
  0: [43, 'M16 7.5H27L35.5 16V56L27 64.5H16L7.5 56V16Z'],
  1: [27, 'M0 12L12 7.5H19.5V72'],
  2: [40, 'M0 7.5H24L32.5 16V28L8 52V64.5H40'],
  3: [40, 'M0 7.5H24L32.5 16V28L25 35.5H10M25 35.5L32.5 43V56L24 64.5H0'],
  4: [43, 'M28 72V6L8 47H43'],
  5: [40, 'M38 7.5H7.5V30H25L32.5 38V56L24 64.5H0'],
  6: [41, 'M37 7.5H16L7.5 16V56L16 64.5H25L33.5 56V41L25 33H8'],
  7: [40, 'M0 7.5H31L13 73'],
  8: [42, 'M14 7.5H28L34.5 14V28L28 35.5H14L7.5 28V14ZM14 35.5L7.5 43V57L14 64.5H28L34.5 57V43L28 35.5'],
  9: [41, 'M4 64.5H25L33.5 56V16L25 7.5H16L7.5 16V31L16 39H33'],
}

/** Màu nền, chữ, nhấn. Chữ trên nền đều đạt tương phản từ 4,5:1. */
export const CREST_COLORS = [
  ['#fbc657', '#0b1a31', '#f23847'], ['#d92c3c', '#fff3dc', '#fbc657'], ['#1f63e0', '#fff3dc', '#fbc657'],
  ['#0f7a55', '#fff3dc', '#fbc657'], ['#f6ebd3', '#0b1a31', '#f23847'], ['#6a3fd0', '#fff3dc', '#26d8ff'],
  ['#26c6e6', '#0b1a31', '#fff3dc'], ['#ff8a3d', '#0b1a31', '#fff3dc'], ['#a5d63f', '#0b1a31', '#fff3dc'],
  ['#c22a78', '#fff3dc', '#fbc657'],
] as const

/** "Hỏa Phượng" ra HP, "GAM" ra GAM, "Team 5" ra T5. */
export function crestLetters(name: string) {
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'D').toUpperCase().match(/[A-Z0-9]+/g) ?? []
  if (!words.length) return 'V'
  if (words.length === 1) return words[0].length <= 3 ? words[0] : words[0].slice(0, 1)
  return words.slice(0, 3).map((word) => word[0]).join('')
}

export function layoutLetters(letters: string) {
  let x = 0
  const parts = [...letters].map((char) => {
    const [width, path] = GLYPHS[char]
    const part = { x, path }
    x += width + 6
    return part
  })
  return { parts, width: x - 6 }
}

export function hashOf(seed: string) {
  let hash = 0
  for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  // Trộn kỹ (bước cuối của MurmurHash3) vì id thường chỉ khác nhau vài ký tự cuối.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return (hash ^ (hash >>> 16)) >>> 0
}
