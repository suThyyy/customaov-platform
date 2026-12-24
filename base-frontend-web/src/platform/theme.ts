import type { UiConfig } from './config'

export type Preset = 'tq' | 'nd' | 'bt' | 'tet'
/** The page and card colours are mirrored by check_app_config (customAOV migration _25). */
export const PRESETS: Record<Preset, { name: string; bg: string; surface: string; surface2: string; line: string; fg: string; muted: string; accent: string }> = {
  tq: { name: 'Thiên Quang', bg: '#071324', surface: '#102540', surface2: '#193657', line: '#274564', fg: '#f4faff', muted: '#afc8e1', accent: '#f7c974' },
  nd: { name: 'Nguyệt Dạ', bg: '#120f26', surface: '#1d1a3a', surface2: '#2b2752', line: '#3d3870', fg: '#f7f5ff', muted: '#beb8e0', accent: '#cdbcff' },
  bt: { name: 'Băng Tuyết', bg: '#09171f', surface: '#112833', surface2: '#1b3a49', line: '#2b5265', fg: '#f2fbff', muted: '#a9c9d6', accent: '#a5e8f4' },
  tet: { name: 'Tết', bg: '#260a10', surface: '#3b131b', surface2: '#541d28', line: '#74303c', fg: '#fff6ee', muted: '#e6bfba', accent: '#ffd27a' },
}

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
export function mix(from: string, to: string, amount: number): string {
  const a = channels(from), b = channels(to)
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')
}
/** Text colour on accent buttons: the page colour or white, whichever reads better. */
export function inkOf(accent: string, preset: Preset): string {
  const { bg } = PRESETS[preset]
  return contrast(accent, bg) >= contrast(accent, '#ffffff') ? bg : '#ffffff'
}
export function contrastChecks({ accent, preset }: Pick<UiConfig, 'accent' | 'preset'>): [string, number][] {
  const p = PRESETS[preset]
  return [['Chữ nhấn trên nền trang', contrast(accent, p.bg)], ['Chữ nhấn trên thẻ', contrast(accent, p.surface)], ['Chữ trên nút chính', contrast(inkOf(accent, preset), accent)]]
}

/** Null keeps the stylesheet untouched: the default look must not depend on generated values. */
export function themeTokens({ accent, preset }: Pick<UiConfig, 'accent' | 'preset'>): Record<string, string> | null {
  const p = PRESETS[preset]
  if (preset === 'tq' && accent === p.accent) return null
  const accentTokens = {
    '--color-gold': accent, '--color-gold-200': mix(accent, '#ffffff', 0.4), '--color-gold-300': mix(accent, '#ffffff', 0.22), '--color-gold-500': accent,
    '--color-gold-ink': inkOf(accent, preset), '--color-gold-tint': mix(p.bg, accent, 0.14),
    '--shadow-gold': `0 8px 24px -10px color-mix(in srgb, ${accent} 55%, transparent)`,
  }
  if (preset === 'tq') return accentTokens
  return {
    '--color-bg': p.bg, '--color-sidebar': p.surface, '--color-surface': p.surface, '--color-surface-2': p.surface2,
    '--color-surface-3': mix(p.surface2, p.fg, 0.06), '--color-surface-4': mix(p.surface2, p.fg, 0.12),
    '--color-line': p.line, '--color-line-strong': mix(p.line, p.fg, 0.16),
    '--color-fg': p.fg, '--color-fg-muted': p.muted, '--color-fg-subtle': p.muted,
    '--color-team-blue-bg': mix(p.bg, '#57c9ff', 0.2), '--color-team-blue-body': mix(p.bg, '#57c9ff', 0.05),
    '--color-team-red-bg': mix(p.bg, '#ff7286', 0.2), '--color-team-red-body': mix(p.bg, '#ff7286', 0.05),
    ...accentTokens,
  }
}
