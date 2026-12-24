// The configuration the running page uses. Order: last published copy from the server, else the copy saved in
// this browser, else the defaults in code. A failed read never blanks the site.
import { useSyncExternalStore } from 'react'
import { readPublicAsset, readPublicConfig } from '../api/platformPublic'
import { activeLook, checkConfig, DEFAULTS, type ConfigValues, type Feature, type Limit } from './config'
import { themeTokens } from './theme'

export type PublicConfig = Pick<ConfigValues, 'settings' | 'catalog' | 'ui'> & { logoUrl: string | null }
const KEY = 'customaov.app-config.v1', LOGO_KEY = 'customaov.app-logo.v1'
const keys = ['settings', 'catalog', 'ui'] as const

/** Each part falls back alone, so one unreadable part does not discard the others. */
function accept(raw: unknown, current: PublicConfig): PublicConfig {
  const next = { ...current }, source = (raw ?? {}) as Record<string, unknown>
  for (const key of keys) if (source[key] !== undefined && !checkConfig(key, source[key]).length) Object.assign(next, { [key]: source[key] })
  return next
}
function saved(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
function initial(): PublicConfig {
  const config = accept(saved(KEY), { settings: DEFAULTS.settings, catalog: DEFAULTS.catalog, ui: DEFAULTS.ui, logoUrl: null })
  const logo = saved(LOGO_KEY) as { id?: string; url?: string } | null
  return { ...config, logoUrl: config.ui.logo && logo?.id === config.ui.logo && /^data:image\/(png|webp);base64,/.test(logo.url ?? '') ? logo.url! : null }
}
let state = initial()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const getAppConfig = () => state
export const useAppConfig = () => useSyncExternalStore(subscribe, getAppConfig, getAppConfig)
export const featureOn = (key: Feature) => state.settings[key]
export const limitOf = (key: Limit) => state.settings[key]
export const rankScore = (id: string): number | null => (Object.prototype.hasOwnProperty.call(state.catalog.ranks, id) ? state.catalog.ranks[id] : null)
export const tierScore = (tier: string): number | null => (Object.prototype.hasOwnProperty.call(state.catalog.tiers, tier) ? state.catalog.tiers[tier] : null)
/** The server applies the catalogue to its own hero table; this does the same for lists that live in code. */
export const visibleHeroes = (base: readonly string[]): string[] => {
  const { off, add } = state.catalog
  return off.length || add.length ? [...base, ...add.map(h => h.name)].filter(h => !off.includes(h)) : [...base]
}

let sheet: CSSStyleSheet | undefined
function paint() {
  if (typeof document === 'undefined' || typeof CSSStyleSheet === 'undefined' || !('adoptedStyleSheets' in document)) return
  const tokens = themeTokens(activeLook(state.ui))
  if (!tokens && !sheet) return
  if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet] }
  sheet.replaceSync(tokens ? `body:has([data-tq]),.obs-source{${Object.entries(tokens).map(([k, v]) => `${k}:${v}`).join(';')}}` : '')
}
function commit(next: PublicConfig) {
  state = next
  paint()
  listeners.forEach(listener => listener())
}
async function loadLogo() {
  const id = state.ui.logo
  if (!id || state.logoUrl) return
  try {
    const url = await readPublicAsset(id)
    if (!url || state.ui.logo !== id) return
    try { localStorage.setItem(LOGO_KEY, JSON.stringify({ id, url })) } catch { /* Too large for this browser: fetched again next time. */ }
    commit({ ...state, logoUrl: url })
  } catch { /* The default logo stays. */ }
}
/** Applies a published configuration to the running page. */
export function adoptConfig(raw: unknown) {
  const next = accept(raw, state)
  if (next.ui.logo !== state.ui.logo) next.logoUrl = null
  try { localStorage.setItem(KEY, JSON.stringify({ settings: next.settings, catalog: next.catalog, ui: next.ui })) } catch { /* This page only. */ }
  commit(next)
  void loadLogo()
}
export async function refreshAppConfig() {
  try { const raw = await readPublicConfig(); if (raw) adoptConfig(raw) } catch { /* Keep the current copy. */ }
}
export function startAppConfig() {
  paint()
  void loadLogo()
  void refreshAppConfig()
  // An event look starts and ends at midnight in Vietnam even on a page left open.
  window.setInterval(paint, 60_000)
  const round = () => { if (document.visibilityState === 'visible') void refreshAppConfig() }
  window.setInterval(round, 5 * 60_000)
  document.addEventListener('visibilitychange', round)
}
