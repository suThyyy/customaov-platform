// Captures 1920x1080 screenshots of every presentation stage scene in Mock mode.
// Usage: node scripts/shot-stage.mjs   (starts its own Vite on E2E_PORT || 5189, or set loopback E2E_URL)
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const WEB_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SHOTS_DIR = resolve(WEB_DIR, '.shots-obs/stage')
const PORT = Number(process.env.E2E_PORT || 5189)
const BASE_URL = process.env.E2E_URL || `http://127.0.0.1:${PORT}`
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])
const parsedUrl = new URL(BASE_URL)
assert.ok(LOOPBACK.has(parsedUrl.hostname), `shot-stage.mjs refuses non-loopback URL: ${BASE_URL}`)

const VITE_SERVER = `
import { createServer } from 'vite'
const server = await createServer({ mode: 'mock', server: { host: '127.0.0.1', port: ${PORT}, strictPort: true, hmr: false, watch: null } })
await server.listen()
`
const DESKTOP = { width: 1440, height: 950 }
const STAGE_VIEWPORT = { width: 1920, height: 1080 }
const CUP_EVENT = 'Arena • Cúp mùa đông'
const LONG_PLAYERS = [
  'Nguyễn Hoàng Minh Nhật Trường Giang',
  'HoangTuBongDemKhongNguDuoc1999',
  'Trần Lê Phương Thảo Đường Giữa Pro',
  'Võ Quốc Khánh Xạ Thủ Không Trượt',
  'Phạm Gia Huy Trợ Thủ Bách Khoa HN',
  'Lê Đình Bảo Anh Chiến Thần Tà Thần',
  'SieuNhanGaoDoKhongBaoGioBoCuoc99',
  'Đặng Ngọc Linh Pháp Sư Đường Giữa',
  'Bùi Thanh Tùng Đi Rừng Cướp Tà Thần',
]

mkdirSync(SHOTS_DIR, { recursive: true })

const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const grid = (page) => page.getByRole('group', { name: 'Danh sách tướng' })

async function createSession(browser, persona, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport: DESKTOP, reducedMotion })
  context.setDefaultTimeout(15_000)
  await context.addInitScript((id) => {
    if (location.origin === 'null') return
    localStorage.setItem('customaov.mockLoggedIn', '1')
    sessionStorage.setItem('customaov.mockRole', 'admin')
    if (id && !localStorage.getItem('customaov.community-persona')) localStorage.setItem('customaov.community-persona', id)
  }, persona)
  const problems = []
  context.on('page', (page) => {
    page.on('pageerror', (e) => problems.push(e.stack ?? e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) problems.push(`${m.text()} ${m.location().url}`)
    })
    page.on('dialog', (d) => void d.accept())
  })
  return { context, problems }
}

async function openStage(page) {
  const [stage] = await Promise.all([page.waitForEvent('popup'), button(page, 'Trình chiếu').click()])
  await stage.setViewportSize(STAGE_VIEWPORT)
  await stage.locator('main').waitFor()
  await stage.keyboard.press('h')
  await stage.locator('main > nav').waitFor({ state: 'detached' })
  return stage
}

async function settleMedia(stage) {
  await stage.evaluate(async () => {
    await document.fonts?.ready
    const imgs = [...document.querySelectorAll('.st-stage img')]
    await Promise.all(imgs.map((img) => (
      img.complete
        ? Promise.resolve()
        : new Promise((done) => {
          const timer = setTimeout(done, 2500)
          img.addEventListener('load', () => { clearTimeout(timer); done() }, { once: true })
          img.addEventListener('error', () => { clearTimeout(timer); done() }, { once: true })
        })
    )))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
}

async function snap(stage, filename) {
  await settleMedia(stage)
  const target = resolve(SHOTS_DIR, filename)
  await stage.screenshot({ path: target })
  console.log(`SHOT ${filename}`)
}

async function createRoom(session, roomName, names) {
  const page = await session.context.newPage()
  await page.goto(`${BASE_URL}/rooms/new`)
  await page.getByLabel('Tên phòng').fill(roomName)
  await page.getByText(/^Luật chơi ·/).click()
  await page.getByRole('radio', { name: /^BO3/ }).click()
  await button(page, 'Tạo phòng').click()
  await page.getByText('Danh sách ván này (1/10)').waitFor()
  const info = page.getByRole('complementary', { name: 'Thông tin phòng và hàng chờ' })
  const nameBox = page.getByPlaceholder('Nhập tên người chơi')
  if (!(await nameBox.isVisible())) await info.getByText('+ Thêm', { exact: true }).click()
  for (const name of names) {
    await nameBox.fill(name)
    await button(info, 'Thêm').click()
    await page.getByText(`Đã thêm ${name} vào phòng.`).first().waitFor()
  }
  await button(page, 'Chia đội').click()
  const start = async () => {
    await button(page, 'Bắt đầu trận').click()
    await button(page.getByRole('dialog'), 'Bắt đầu trận').click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  return { page, start }
}

async function pickAllHeroes(page) {
  for (let i = 1; i <= 10; i++) {
    // Pick distinct heroes for blue (first 5) and red (next 5) so duels and lineups do not mirror.
    await grid(page).locator('button:enabled').nth(i > 5 ? 5 : 0).click()
    await page.getByText(`${i}/10 đã xếp`, { exact: true }).waitFor()
  }
}

async function confirmWin(page, label) {
  await button(page, 'Nhập kết quả').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: label }).click()
  await dialog.getByRole('checkbox').check()
  await button(dialog, 'Xác nhận kết quả').click()
  await dialog.waitFor({ state: 'hidden' })
}

async function captureMainScenes(browser) {
  const session = await createSession(browser, undefined, 'no-preference')
  try {
    const names = Array.from({ length: 9 }, (_, i) => `Tuyển thủ ${i + 1}`)
    const { page, start } = await createRoom(session, 'Trình diễn sân khấu', names)
    const panel = page.getByRole('region', { name: 'Điều khiển trình chiếu' })
    const stage = await openStage(page)
    await panel.waitFor()

    await stage.locator('.op-scene[data-mode="wait"]').waitFor()
    await stage.waitForTimeout(1_100)
    await snap(stage, 'waiting.png')

    await start()
    await pickAllHeroes(page)
    await panel.getByRole('radio', { name: 'Đầy đủ' }).click()
    await button(page, 'Chốt đội hình').click()
    await stage.locator('.op-scene[data-mode="open"]').waitFor()
    await stage.waitForTimeout(3_000)
    await snap(stage, 'opening-3s.png')

    await stage.locator('.dl-scene').waitFor()
    await stage.waitForTimeout(700)
    await snap(stage, 'duel.png')

    await button(panel, 'Bỏ qua giới thiệu').click()
    await stage.locator('.lb-scene').waitFor()
    await stage.waitForTimeout(2_300)
    await snap(stage, 'lineup.png')

    await confirmWin(page, 'Đội Xanh thắng')
    await stage.locator('.rs-scene[data-win="a"]').waitFor()
    await stage.waitForTimeout(2_400)
    await snap(stage, 'result-blue.png')

    await button(page, 'Ván tiếp theo').click()
    await button(page, 'Bắt đầu trận').waitFor()
    await start()
    await pickAllHeroes(page)
    await confirmWin(page, 'Đội Đỏ thắng')
    await stage.locator('.rs-scene[data-win="b"]').waitFor()
    await stage.waitForTimeout(2_400)
    await snap(stage, 'result-red.png')

    assert.deepEqual(session.problems, [], 'Browser problems in main scenes')
  } finally {
    await session.context.close()
  }
}

async function startCupGame(page) {
  for (const side of ['a', 'b']) {
    await page.getByLabel(`Đội ${side} vị trí 1`).waitFor()
    for (let slot = 1; slot <= 5; slot++) {
      const select = page.getByLabel(`Đội ${side} vị trí ${slot}`)
      if (await select.inputValue()) continue
      const taken = await Promise.all([1, 2, 3, 4, 5].map((s) => page.getByLabel(`Đội ${side} vị trí ${s}`).inputValue()))
      const ids = await select.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean))
      await select.selectOption(ids.find((id) => !taken.includes(id)))
    }
  }
  const begin = button(page, 'Bắt đầu ván')
  if (await begin.isDisabled()) await button(page, 'Lưu đội hình').click()
  await begin.click()
  await page.getByText('0/10 đã xếp', { exact: true }).waitFor()
}

async function captureChampionScene(browser) {
  const session = await createSession(browser, 'a-linh', 'no-preference')
  try {
    const page = await session.context.newPage()
    await page.goto(`${BASE_URL}/tournaments`)
    await page.getByRole('link', { name: new RegExp(CUP_EVENT) }).first().click()
    await page.getByRole('heading', { level: 1, name: CUP_EVENT }).waitFor()
    const bracketUrl = `${page.url().split('?')[0]}?view=bracket`
    await page.goto(bracketUrl)

    await page.getByRole('button', { name: /· W1-1 · BO/ }).first().click()
    const semiModal = page.getByRole('dialog')
    await semiModal.locator('select[name="bo"]').selectOption('1')
    await button(semiModal, 'Lưu lịch và thể thức').click()
    await semiModal.waitFor({ state: 'hidden' })

    await page.getByRole('button', { name: /· W1-1 · BO1/ }).first().click()
    await button(page.getByRole('dialog'), 'Vào phòng đấu').click()
    await startCupGame(page)
    await page.getByLabel('Đội thắng').selectOption({ index: 1 })
    await button(page, 'Xác nhận kết quả').click()
    await page.getByText(/Ván 1 · .+ thắng/).waitFor()

    await page.goto(bracketUrl)
    await page.getByRole('button', { name: /· W2-1 · BO/ }).first().click()
    await button(page.getByRole('dialog'), 'Vào phòng đấu').click()
    await startCupGame(page)
    await pickAllHeroes(page)
    const stage = await openStage(page)
    await page.getByLabel('Đội thắng').selectOption({ index: 1 })
    await button(page, 'Xác nhận kết quả').click()
    await stage.locator('.ch-scene').waitFor()
    await stage.waitForTimeout(2_600)
    await snap(stage, 'champion.png')

    assert.deepEqual(session.problems, [], 'Browser problems in champion scene')
  } finally {
    await session.context.close()
  }
}

async function captureLongNames(browser) {
  const session = await createSession(browser, undefined, 'reduce')
  try {
    const { page, start } = await createRoom(session, 'Phòng Thử Tên Dài Liên Quân Đại Học Bách Khoa', LONG_PLAYERS)
    const stage = await openStage(page)
    await start()
    await pickAllHeroes(page)
    await button(page, 'Chốt đội hình').click()
    await stage.locator('.lb-scene').waitFor()
    await stage.locator('.lb-scene').getByText('Chưa chọn tướng').first().waitFor({ state: 'hidden' })
    await snap(stage, 'long-names-lineup.png')

    await confirmWin(page, 'Đội Xanh thắng')
    await stage.locator('.rs-scene[data-win="a"]').waitFor()
    await snap(stage, 'long-names-result.png')

    assert.deepEqual(session.problems, [], 'Browser problems in long names room')
  } finally {
    await session.context.close()
  }
}

let server, browser
const startedAt = Date.now()
try {
  if (!process.env.E2E_URL) {
    server = spawn(process.execPath, ['--input-type=module', '-e', VITE_SERVER], {
      cwd: WEB_DIR, env: { ...process.env, VITE_DATA_SOURCE: 'mock' }, stdio: 'ignore' })
    const until = Date.now() + 30_000
    while (!(await fetch(BASE_URL).then((r) => r.ok, () => false))) {
      if (server.exitCode !== null || Date.now() > until) throw new Error(`Vite did not start on ${BASE_URL}`)
      await new Promise((r) => setTimeout(r, 250))
    }
  }
  browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'msedge' })
  await captureMainScenes(browser)
  await captureChampionScene(browser)
  await captureLongNames(browser)
  console.log(`DONE in ${((Date.now() - startedAt) / 1000).toFixed(1)}s -> ${SHOTS_DIR}`)
} finally {
  await browser?.close()
  if (server?.pid && process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server?.kill()
}
