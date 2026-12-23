// Browser check of Super Admin and what players see from it, on a local Mock server.
// Usage: node scripts/e2e-super-admin.mjs [baseUrl] [screenshotDir]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = (process.argv[2] || 'http://localhost:5175').replace(/\/$/, ''), shots = process.argv[3]
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Loopback Mock server required')
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const SCREENS = ['', '/tai-khoan', '/kiem-duyet', '/kiem-duyet?tab=community', '/kiem-duyet?tab=room', '/kiem-duyet?tab=tournament', '/thong-bao', '/danh-muc', '/danh-muc?tab=ranks', '/danh-muc?tab=tiers', '/danh-muc?tab=files',
  '/giao-dien', '/giao-dien?tab=art', '/giao-dien?tab=home', '/giao-dien?tab=footer', '/cai-dat', '/cai-dat?tab=limits', '/cai-dat?tab=maintenance', '/nhat-ky']
const problems = []

async function open(width, role) {
  const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, reducedMotion: 'reduce' }), page = await context.newPage()
  page.on('console', m => { if (m.type() === 'error') problems.push(`${width} ${page.url()}: ${m.text()}`) })
  page.on('pageerror', e => problems.push(`${width} ${page.url()}: ${e.message}`))
  page.on('request', r => { if (!r.url().startsWith(base) && !/^(data|blob):|fonts\.g/.test(r.url())) problems.push(`${width} outside request ${r.url()}`) })
  await context.addInitScript(r => { if (r && !localStorage.getItem('e2e')) { localStorage.setItem('e2e', '1'); localStorage.setItem('customaov.mockLoggedIn', '1') } if (r && !sessionStorage.getItem('customaov.mockRole')) sessionStorage.setItem('customaov.mockRole', r) }, role)
  return page
}
async function check(page, name) {
  const width = page.viewportSize().width
  const found = await page.evaluate(() => {
    const visible = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' }
    const main = document.querySelector('main') ?? document.body
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      h1: [...document.querySelectorAll('h1')].filter(visible).length,
      small: [...main.querySelectorAll('button,select,input:not([type=checkbox]):not([type=radio]):not([type=file])')].filter(visible).filter(e => e.getBoundingClientRect().height < 32).map(e => e.outerHTML.slice(0, 90)),
      unnamed: [...document.querySelectorAll('button,a[href]')].filter(visible).filter(e => !(e.textContent.trim() || e.getAttribute('aria-label') || e.querySelector('img[alt]:not([alt=""])'))).map(e => e.outerHTML.slice(0, 90)),
      cut: [...main.querySelectorAll('h1,h2,strong,button,dd')].filter(visible).filter(e => !e.closest('.sr-only') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.slice(0, 40)),
    }
  })
  if (found.overflow > 0) problems.push(`${width} ${name}: page is ${found.overflow}px too wide`)
  if (found.h1 !== 1) problems.push(`${width} ${name}: ${found.h1} h1`)
  // The size rule covers the admin screens only; older pages keep a few compact controls.
  for (const key of [...(page.url().includes('platform-admin') ? ['small'] : []), 'unnamed', 'cut']) if (found[key].length) problems.push(`${width} ${name}: ${key} ${found[key].slice(0, 3).join(' | ')}`)
}
const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shots, `${name}-${page.viewportSize().width}.png`) }) }
const settle = page => page.waitForFunction(() => !/Đang tải…/.test(document.querySelector('main')?.textContent ?? 'Đang tải…'))

async function screens(width) {
  const page = await open(width, 'super_admin')
  for (const path of SCREENS) {
    await page.goto(`${base}/platform-admin${path}`); await page.locator('h1').first().waitFor(); await settle(page)
    const name = path.replace(/[/?=]/g, '-').slice(1) || 'tong-quan'
    await check(page, name); await shot(page, name)
  }
  await page.goto(`${base}/platform-admin/tai-khoan`)
  await page.getByRole('button', { name: /Chi Trần/ }).click()
  await page.getByRole('button', { name: 'Khóa tài khoản', exact: true }).click()
  await check(page, 'khoa'); await shot(page, 'khoa')
  await page.keyboard.press('Escape')
  await page.goto(`${base}/platform-admin/thong-bao`)
  await page.getByRole('button', { name: 'Soạn thông báo' }).click()
  await check(page, 'soan'); await shot(page, 'soan')
  await page.context().close()
}

/** Super Admin publishes; the player's pages in the same browser follow. */
async function effects(width) {
  const page = await open(width, 'super_admin'), dialog = page.getByRole('dialog')
  const apply = async () => { await page.getByRole('button', { name: 'Xem và áp dụng' }).click(); await dialog.getByLabel('Lý do').fill('Kiểm thử trình duyệt'); await dialog.getByRole('button', { name: 'Áp dụng' }).click(); await dialog.waitFor({ state: 'detached' }) }
  await page.goto(`${base}/platform-admin/giao-dien`)
  await page.getByRole('button', { name: 'Nguyệt Dạ' }).click(); await apply()
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-tq]')).backgroundColor === 'rgb(18, 15, 38)')
  for (const path of ['/dashboard', '/rooms', '/quick-team', '/tournaments', '/communities', '/communities/arena', '/rooms/new', '/profile']) {
    await page.goto(base + path); await page.locator('h1').first().waitFor()
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(18, 15, 38)', null, { timeout: 5000 }).catch(() => problems.push(`${width} ${path} keeps the old background`))
    await check(page, `nguyet-da${path}`); await shot(page, `nguyet-da${path.replace(/\//g, '-')}`)
  }
  await page.goto(`${base}/platform-admin/giao-dien?tab=home`)
  await page.getByLabel('Tiêu đề', { exact: false }).first().fill('Chơi cùng nhau')
  await page.getByRole('switch', { name: 'Hiện Cộng đồng Custom Liên Quân' }).uncheck(); await apply()
  await page.goto(`${base}/platform-admin/cai-dat`)
  await page.getByRole('switch', { name: /^Tạo phòng/ }).uncheck(); await page.getByRole('switch', { name: /^Đăng ký tài khoản mới/ }).uncheck(); await apply()
  await page.goto(`${base}/rooms/new`); await page.getByText('Tính năng này đang tạm tắt.', { exact: false }).waitFor(); await check(page, 'tat-tao-phong')
  await page.goto(`${base}/platform-admin/cai-dat?tab=maintenance`)
  await page.getByRole('button', { name: 'Bật bảo trì' }).click(); await dialog.getByLabel('Bắt đầu').selectOption('0'); await dialog.getByLabel('Lý do').fill('Kiểm thử'); await dialog.getByRole('button', { name: 'Bật bảo trì' }).click(); await dialog.waitFor({ state: 'detached' })
  await page.goto(`${base}/dashboard`); await page.getByText(/Đang bảo trì/).waitFor(); await check(page, 'bao-tri'); await shot(page, 'bao-tri')
  await page.getByRole('button', { name: /^Thông báo/ }).click(); await page.getByRole('region', { name: 'Thông báo' }).waitFor(); await check(page, 'chuong'); await shot(page, 'chuong')
  await page.evaluate(() => { localStorage.removeItem('customaov.mockLoggedIn') })
  const guest = await page.context().newPage()
  await guest.goto(`${base}/`); await guest.getByRole('heading', { level: 1, name: /Chơi cùng nhau/ }).waitFor()
  assert.equal(await guest.getByRole('heading', { name: 'Cộng đồng Custom Liên Quân' }).count(), 0)
  assert.equal(await guest.getByRole('link', { name: 'Đăng ký', exact: true }).count() + await guest.getByRole('button', { name: 'Đăng ký', exact: true }).count(), 0)
  await check(guest, 'trang-chu'); await shot(guest, 'trang-chu')
  await page.context().close()
}
async function refused() {
  for (const role of ['user', 'admin']) { const page = await open(1280, role); await page.goto(`${base}/platform-admin`); await page.locator('h1').first().waitFor(); assert.equal(await page.getByRole('navigation', { name: 'Mục quản trị' }).count(), 0, `${role} sees the admin area`); await page.context().close() }
  const guest = await open(1280, null); await guest.goto(`${base}/platform-admin`); await guest.waitForURL(u => u.pathname !== '/platform-admin'); assert.match(guest.url(), /platform-admin/); await guest.context().close()
}

const results = await Promise.allSettled([screens(390), screens(768), screens(1280), screens(1440), effects(390), effects(1440), refused()])
await browser.close()
for (const r of results) if (r.status === 'rejected') problems.push(String(r.reason?.stack ?? r.reason).slice(0, 900))
for (const p of [...new Set(problems)]) console.error(p)
if (problems.length) process.exit(1)
console.log(`Super Admin browser check passed: ${SCREENS.length + 2} screens at 4 widths, published changes at 2 widths.`)
