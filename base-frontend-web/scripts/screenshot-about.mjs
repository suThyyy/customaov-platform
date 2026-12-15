// Captures real feature screenshots from local Mock server for the /gioi-thieu about page.
// Usage: node scripts/screenshot-about.mjs [baseUrl]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const base = process.argv[2] || 'http://localhost:5175'
const target = new URL(base)
if (!['127.0.0.1', 'localhost'].includes(target.hostname) || target.protocol !== 'http:') {
  throw new Error('Loopback Mock server required')
}

const outDir = resolve('public/about')
mkdirSync(outDir, { recursive: true })
const tmpDir = mkdtempSync(join(tmpdir(), 'customaov-about-'))

const errors = []
const forbidden = []

async function hideDemoChrome(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[role="status"]')) {
      if (el.textContent?.includes('Chế độ demo')) el.style.display = 'none'
    }
  })
}

async function clearToasts(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[role="status"]')) {
      const parent = el.closest('.fixed')
      if (parent) parent.style.display = 'none'
    }
  })
}

async function captureLocator(page, locator, outName, { maxHeight = 900, pad = 16 } = {}) {
  await locator.waitFor({ state: 'visible' })
  await clearToasts(page)
  const headerBottom = await page.evaluate(() => {
    const h = document.querySelector('header')
    return h ? Math.ceil(h.getBoundingClientRect().bottom) : 0
  })
  const initialBox = await locator.boundingBox()
  assert.ok(initialBox && initialBox.width > 0 && initialBox.height > 0, `Missing bounding box for ${outName}`)
  await page.evaluate(
    ({ top, offset }) => window.scrollTo(0, Math.max(0, window.scrollY + top - offset)),
    { top: initialBox.y, offset: headerBottom + pad },
  )
  await page.waitForTimeout(150)

  const box = await locator.boundingBox()
  const vp = page.viewportSize()
  const x = Math.max(0, Math.floor(box.x - pad))
  const y = Math.max(headerBottom, Math.floor(box.y - pad))
  const width = Math.min(vp.width - x, Math.ceil(box.width + pad * 2))
  const height = Math.min(maxHeight, vp.height - y, Math.ceil(box.height + pad * 2))

  const pngPath = join(tmpDir, `${outName}.png`)
  const webpPath = join(outDir, `${outName}.webp`)
  await page.screenshot({ path: pngPath, clip: { x, y, width, height } })
  execFileSync('ffmpeg', ['-y', '-i', pngPath, '-c:v', 'libwebp', '-quality', '82', webpPath], {
    stdio: 'ignore',
  })
  const sizeKb = +(statSync(webpPath).size / 1024).toFixed(1)
  console.log(`SAVED ${outName}.webp | clip=${width}x${height} (@2x=${width * 2}x${height * 2}) | ${sizeKb} KB`)
}

const browser = await chromium.launch({ headless: true })
try {
  // 1. Quick Team (desktop + mobile)
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    })
    await context.route('**/*', route => {
      if (/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)) {
        forbidden.push(route.request().url())
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.on('console', m => { if (m.type() === 'error') errors.push(`quick-team: ${m.text()}`) })
    page.on('pageerror', e => errors.push(`quick-team: ${e.message}`))

    await page.goto(`${base}/quick-team`, { waitUntil: 'networkidle' })
    await hideDemoChrome(page)
    await page.getByRole('heading', { name: 'Chia đội nhanh', exact: true }).waitFor()

    const names = [
      'Minh Tuấn', 'Hoàng Anh', 'Đức Huy', 'Gia Bảo', 'Quốc Việt',
      'Thế Vinh', 'Khánh Linh', 'Ngọc Mai', 'Hải Đăng', 'Thanh Tùng',
    ]
    await page.getByRole('button', { name: 'Dán danh sách' }).click()
    await page.getByRole('dialog').locator('textarea').fill(names.map((n, i) => `${i + 1}. ${n}`).join('\n'))
    await page.getByRole('button', { name: 'Điền vào danh sách' }).click()

    const tiers = [1, 2, 3, 4, 5, 1, 2, 3, 4, 5]
    for (let i = 0; i < 10; i++) {
      await page
        .getByRole('radiogroup', { name: `Mâm cho người chơi ${i + 1}`, exact: true })
        .getByRole('radio', { name: `Mâm ${tiers[i]}` })
        .click()
    }
    await page.getByRole('button', { name: 'Chia đội', exact: true }).click()
    const region = page.getByRole('region', { name: 'Kết quả chia đội' })
    await region.getByText('Cân bằng', { exact: true }).waitFor()
    await captureLocator(page, region, 'quick-team', { maxHeight: 760, pad: 16 })

    // Mobile Quick Team
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(150)
    await captureLocator(page, region, 'quick-team-mobile', { maxHeight: 780, pad: 12 })

    await context.close()
  }

  // 2. Room flow: split, ingame, result (BO3) + ingame mobile
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    })
    await context.addInitScript(() => {
      localStorage.setItem('customaov.mockLoggedIn', '1')
      sessionStorage.setItem('customaov.mockRole', 'admin')
    })
    await context.route('**/*', route => {
      if (/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)) {
        forbidden.push(route.request().url())
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.on('console', m => { if (m.type() === 'error') errors.push(`room: ${m.text()}`) })
    page.on('pageerror', e => errors.push(`room: ${e.message}`))

    const btn = name => page.getByRole('button', { name, exact: true })
    const dialog = () => page.getByRole('dialog')

    await page.goto(`${base}/rooms/new`, { waitUntil: 'networkidle' })
    await hideDemoChrome(page)
    await page.getByLabel('Tên phòng').fill('Kèo BO3 Tối Thứ 6')
    await btn('Tạo phòng').click()
    await page.getByRole('heading', { name: 'Cấu hình trận' }).waitFor()
    await page.getByRole('radio', { name: /^BO3/ }).click()
    await page.getByRole('radio', { name: /^Vui vẻ/ }).click()
    await btn('Xác nhận cấu hình').click()
    await page.getByText('Danh sách ván này (1/10)').waitFor()

    const guests = [
      'Hoàng Anh', 'Minh Tuấn', 'Đức Huy', 'Gia Bảo', 'Quốc Việt',
      'Thế Vinh', 'Khánh Linh', 'Ngọc Mai', 'Hải Đăng', 'Thanh Tùng',
      'Phương Nam', 'Bảo Ngọc',
    ]
    for (const g of guests) {
      await page.getByPlaceholder('Nhập tên người chơi').fill(g)
      await page.getByRole('complementary', { name: 'Thông tin phòng và hàng chờ' }).getByRole('button', { name: 'Thêm', exact: true }).click()
      await page.getByText(`Đã thêm ${g} vào phòng.`).first().waitFor()
    }

    // Room split (teams + queue in sidebar)
    await btn('Chia đội').click()
    const splitSection = page.locator('section[aria-label="Đội hình đã chia"]')
    await splitSection.waitFor()
    await hideDemoChrome(page)
    await captureLocator(page, page.locator('main'), 'room-split', { maxHeight: 760, pad: 12 })

    // Room in-game (auto lanes/heroes + lobby ID)
    await btn('Bắt đầu trận').click()
    await dialog().getByRole('button', { name: 'Bắt đầu trận' }).click()
    const ingameSection = page.locator('section[aria-label="Đang đấu"]')
    await ingameSection.waitFor()
    await btn('Xếp tự động').click()
    await page.waitForTimeout(200)
    await page.getByPlaceholder('Ví dụ: 482913').fill('482913')
    await btn('Gửi ID').click()
    await page.getByText('482913', { exact: true }).waitFor()
    await hideDemoChrome(page)
    await captureLocator(page, ingameSection, 'room-ingame', { maxHeight: 760, pad: 16 })

    // Mobile Room in-game
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(150)
    await captureLocator(page, ingameSection, 'room-ingame-mobile', { maxHeight: 800, pad: 12 })
    await page.setViewportSize({ width: 1280, height: 800 })

    // Room result (BO3 score + match history)
    await btn('Nhập kết quả').click()
    await dialog().getByRole('radio', { name: 'Đội Xanh thắng' }).click()
    await dialog().getByPlaceholder('VD: 7731 0458 2210').fill('7731 0458 2210')
    await dialog().getByRole('checkbox').check()
    await dialog().getByRole('button', { name: 'Xác nhận kết quả' }).click()
    const resultSection = page.locator('section[aria-label="Kết quả ván đấu"]')
    await resultSection.waitFor()
    await hideDemoChrome(page)
    await captureLocator(page, page.locator('main'), 'room-result', { maxHeight: 760, pad: 12 })

    await context.close()
  }

  // 3. Community: schedule & feed
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    })
    await context.addInitScript(() => {
      localStorage.setItem('customaov.mockLoggedIn', '1')
      sessionStorage.setItem('customaov.mockRole', 'user')
    })
    await context.route('**/*', route => {
      if (/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)) {
        forbidden.push(route.request().url())
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.on('console', m => { if (m.type() === 'error') errors.push(`community: ${m.text()}`) })
    page.on('pageerror', e => errors.push(`community: ${e.message}`))

    await page.goto(`${base}/communities/arena`, { waitUntil: 'networkidle' })
    await hideDemoChrome(page)
    const tonight = page.locator('#event-ev-tonight')
    await tonight.waitFor()
    await page.getByRole('button', { name: 'Đăng ký', exact: true }).first().click()
    await tonight.getByText(/Đã đăng ký/).waitFor()
    await tonight.getByRole('button', { name: 'Xem danh sách', exact: true }).click()
    await captureLocator(page, tonight, 'community-schedule', { maxHeight: 760, pad: 16 })

    await page.getByRole('tab', { name: 'Bảng tin', exact: true }).click()
    await page.waitForTimeout(200)
    await captureLocator(page, page.locator('main'), 'community-feed', { maxHeight: 760, pad: 12 })

    await context.close()
  }

  // 4. Tournaments list
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    })
    await context.route('**/*', route => {
      if (/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)) {
        forbidden.push(route.request().url())
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.on('console', m => { if (m.type() === 'error') errors.push(`tournaments: ${m.text()}`) })
    page.on('pageerror', e => errors.push(`tournaments: ${e.message}`))

    await page.goto(`${base}/tournaments`, { waitUntil: 'networkidle' })
    await hideDemoChrome(page)
    await page.getByRole('heading', { level: 1 }).waitFor()
    await page.waitForTimeout(200)
    await captureLocator(page, page.locator('main'), 'tournaments', { maxHeight: 760, pad: 12 })

    await context.close()
  }

  assert.equal(forbidden.length, 0, `Forbidden Supabase calls: ${forbidden.join(', ')}`)
  if (errors.length > 0) {
    console.warn('CONSOLE/PAGE ERRORS:', errors)
  } else {
    console.log('ZERO console/page errors.')
  }
} finally {
  await browser.close()
  rmSync(tmpDir, { recursive: true, force: true })
}
