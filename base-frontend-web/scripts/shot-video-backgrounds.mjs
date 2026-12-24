// Mock-only: checks each page banner plays its clip and captures it. Usage: node scripts/shot-video-backgrounds.mjs <base> <outDir>
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const base = process.argv[2] ?? 'http://127.0.0.1:5190', out = process.argv[3] ?? 'screenshots/video-bg'
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Local Mock server required')
mkdirSync(out, { recursive: true })
const routes = ['/', '/quick-team', '/rooms', '/tournaments', '/communities', '/activities', '/profile', '/gioi-thieu', '/rooms/new', '/tournaments/new', '/communities/new', '/khong-co', '/communities/arena', '/communities/arena?tab=teams', '/rooms/AOV-1024']
const browser = await chromium.launch({ channel: 'chrome' })
let bad = 0
await Promise.all([390, 768, 1280, 1440].map(async width => {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await context.route(/supabase\.(co|in)/, route => route.abort())
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base)
  await page.getByRole('combobox', { name: /Vai trò kiểm thử/ }).selectOption('super_admin')
  await page.waitForURL('**/dashboard')
  for (const route of routes) {
    await page.goto(base + route)
    const ok = await page.waitForSelector('video[data-motion=playing]', { state: 'attached', timeout: 8000 }).then(() => true, () => false)
    const info = await page.evaluate(() => ({ url: location.pathname, videos: document.querySelectorAll('video').length, art: document.querySelector('.page-art .tq-art')?.dataset.art, full: (box => box?.top === 0 && box.left === 0 && box.width >= document.documentElement.clientWidth && box.height === innerHeight)(document.querySelector('.page-art video')?.getBoundingClientRect()), bars: [...document.querySelectorAll('#root > :not([data-tq])')].every(e => !e.offsetHeight || getComputedStyle(e).position === 'fixed' || Number(getComputedStyle(e).zIndex) >= 1), overflow: document.documentElement.scrollWidth > innerWidth }))
    if (!ok || info.videos !== 1 || !info.full || !info.bars || info.overflow) { bad++; console.log('BAD', width, route, JSON.stringify(info)) }
    await page.screenshot({ path: `${out}/${width}${route.replace(/\W/g, '_')}.png` })
  }
  if (errors.length) { bad++; console.log('ERR', width, errors) }
  await context.close()
}))
const still = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } }), page = await still.newPage(), clips = []
page.on('request', r => { if (r.url().includes('.mp4')) clips.push(r.url()) })
await page.goto(base, { waitUntil: 'networkidle' })
if (clips.length || await page.locator('video').count()) { bad++; console.log('BAD reduced motion loads video') }
await browser.close()
console.log(bad ? `${bad} FAIL` : `PASS ${routes.length * 4} pages + reduced motion`)
process.exitCode = bad ? 1 : 0
