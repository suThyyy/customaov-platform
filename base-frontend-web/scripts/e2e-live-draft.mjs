// Turn-based ban and pick in Mock mode: host room and tournament room, each with the presentation window open.
// Usage: node scripts/e2e-live-draft.mjs [room|cup]   (starts its own Vite on 5189, or set E2E_URL)
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const WEB_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SHOTS_DIR = resolve(WEB_DIR, '.shots-obs/e2e-live-draft')
const PORT = Number(process.env.E2E_PORT || 5189)
const URL = process.env.E2E_URL || `http://127.0.0.1:${PORT}`
const VITE_SERVER = `
import { createServer } from 'vite'
const server = await createServer({ mode: 'mock', server: { host: '127.0.0.1', port: ${PORT}, strictPort: true, hmr: false, watch: null } })
await server.listen()
`
const EVENT = 'Đại chiến hai miền'
const WIDTHS = [390, 768, 1280, 1440]
const DESKTOP = { width: 1440, height: 950 }
mkdirSync(SHOTS_DIR, { recursive: true })

const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const grid = (page) => page.getByRole('group', { name: 'Danh sách tướng' })
const turn = (page, text) => page.locator('.ld-turn-text').getByText(text, { exact: true }).waitFor()

async function createSession(browser, persona) {
  const context = await browser.newContext({ viewport: DESKTOP, reducedMotion: 'reduce' })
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
      // The presentation popup is a blank document, so the browser asks for a default icon.
      if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) problems.push(`${m.text()} ${m.location().url}`)
    })
    page.on('dialog', (d) => void d.accept())
  })
  return { context, problems }
}

async function present(page) {
  const [stage] = await Promise.all([page.waitForEvent('popup'), button(page, 'Trình chiếu').click()])
  await stage.locator('main').waitFor()
  return stage
}
const scene = (stage, id) => stage.locator(`main[data-scene="${id}"]`).waitFor()

/** Picks the first open hero of the list and returns its name. */
async function take(page) {
  const hero = grid(page).locator('button:enabled').first()
  const name = await hero.getAttribute('aria-label')
  await hero.click()
  await grid(page).locator('button:disabled').filter({ hasText: name }).waitFor()
  return name
}
async function finishTurns(page, { keyboard = false } = {}) {
  for (let left = 20; left && (await page.locator('.ld-banner').count()); left--) {
    const hero = grid(page).locator('button:enabled').first()
    if (keyboard) {
      await hero.press('Enter')
      if (await page.locator('.ld-banner').count()) assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'INPUT', 'Focus returns to the search box')
    } else await hero.click()
  }
  await page.getByText('10/10 đã xếp', { exact: true }).waitFor()
}
const cardOf = (page, team, index) => page.getByRole('region', { name: team, exact: true }).getByRole('listitem').nth(index).locator('button').first()
const heroOf = async (page, team, index) => (await cardOf(page, team, index).getAttribute('aria-label')).split(', ').at(-1)

/** Wrong picks: fix one hero, trade two teammates, take it back; the presentation follows each step. */
async function fixPicks(page, stage, team, tone, { finished = false } = {}) {
  const before = [await heroOf(page, team, 0), await heroOf(page, team, 1)]
  const shown = (hero) => stage.locator(`.ds-col[data-tone="${tone}"]`).getByText(hero, { exact: true })
  await page.getByRole('region', { name: team, exact: true }).getByRole('button', { name: /^Đổi tướng của / }).first().click()
  await cardOf(page, team, 1).click()
  assert.deepEqual([await heroOf(page, team, 0), await heroOf(page, team, 1)], before.toReversed(), 'Teammates trade heroes')
  await button(page, 'Hoàn tác').click()
  assert.deepEqual([await heroOf(page, team, 0), await heroOf(page, team, 1)], before, 'Undo reverts the trade')

  await page.getByRole('region', { name: team, exact: true }).getByRole('button', { name: /^Xóa tướng của / }).first().click()
  await shown(before[0]).waitFor({ state: 'hidden' })
  const replacement = grid(page).locator('button:enabled').last()
  const name = (await replacement.getAttribute('aria-label')).split(',')[0]
  await replacement.click()
  assert.deepEqual([await heroOf(page, team, 0), await heroOf(page, team, 1)], [name, before[1]], 'Only the wrong pick changes')
  await shown(name).waitFor()
  if (!finished) assert.equal(await page.locator('.ld-banner').count(), 1)
}
async function assertNoOverflow(page, name) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(over <= 0, `${name} overflows by ${over}px at ${width}`)
    await page.screenshot({ path: resolve(SHOTS_DIR, `${name}-${width}.png`), fullPage: true })
  }
  await page.setViewportSize(DESKTOP)
}

async function room(browser) {
  const session = await createSession(browser)
  const page = await session.context.newPage()
  await page.goto(`${URL}/rooms/new`)
  await page.getByLabel('Tên phòng').fill('Cấm chọn theo lượt')
  await page.getByText(/^Luật chơi ·/).click()
  await page.getByRole('radio', { name: /^BO3/ }).click()
  await button(page, 'Tạo phòng').click()
  await page.getByText('Danh sách ván này (1/10)').waitFor()
  const info = page.getByRole('complementary', { name: 'Thông tin phòng và hàng chờ' })
  const nameBox = page.getByPlaceholder('Nhập tên người chơi')
  if (!(await nameBox.isVisible())) await info.getByText('+ Thêm', { exact: true }).click()
  for (let i = 1; i < 10; i++) {
    await nameBox.fill(`Người ${i}`)
    await button(info, 'Thêm').click()
    await page.getByText(`Đã thêm Người ${i} vào phòng.`).first().waitFor()
  }
  await button(page, 'Chia đội').click()
  const start = async () => {
    await button(page, 'Bắt đầu trận').click()
    await button(page.getByRole('dialog'), 'Bắt đầu trận').click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  const stage = await present(page)
  await start()
  await scene(stage, 1)
  assert.equal(await page.getByRole('radio', { name: 'Nhanh' }).getAttribute('aria-checked'), 'true', 'Quick mode is the default')
  assert.equal(await button(stage, 'Cấm chọn · B').count(), 0, 'No draft scene before the draft starts')

  await page.getByRole('radio', { name: 'Chuẩn giải' }).click()
  await page.getByRole('switch', { name: 'Cấm chọn quốc tế' }).click()
  await button(page, 'Bắt đầu cấm chọn').click()
  await scene(stage, 'b')
  await turn(page, 'Đội Xanh cấm')
  const banned = await take(page)
  await button(page, 'Bỏ lượt cấm').click()
  await turn(page, 'Đội Xanh cấm')
  await take(page)
  await take(page)
  await turn(page, 'Đội Xanh chọn')
  assert.equal(await stage.locator('[data-ban-state="skip"]').count(), 1, 'The skipped ban is shown')
  const picked = await take(page)
  await turn(page, 'Đội Đỏ chọn 2 tướng')
  assert.equal(await stage.locator('.ds-slot[data-active]').count(), 2, 'Both red slots light up')
  await stage.locator('.ds-last-name').getByText(picked, { exact: true }).waitFor()
  await assertNoOverflow(page, 'room-draft')

  await button(page, 'Hoàn tác').click()
  await turn(page, 'Đội Xanh chọn')
  await take(page)
  await page.reload()
  await turn(page, 'Đội Đỏ chọn 2 tướng')
  const stageB = await present(page).catch(() => stage)
  await scene(stageB, 'b')

  await take(page)
  await take(page)
  const turnBefore = await page.locator('.ld-turn-text').innerText()
  await fixPicks(page, stageB, 'Đội Đỏ', 'red')
  assert.equal(await page.locator('.ld-turn-text').innerText(), turnBefore, 'The draft goes on from the same turn')
  await page.getByRole('button', { name: /^Cấm lại ô 1 của Đội Đỏ/ }).click()
  await turn(page, 'Đội Đỏ cấm')
  await take(page)
  assert.equal(await page.locator('.ld-turn-text').innerText(), turnBefore)

  await finishTurns(page)
  await scene(stageB, 'b')
  assert.equal(await grid(page).getByRole('button', { name: `${banned}, Đã bị cấm`, exact: true }).isDisabled(), true, 'A banned hero stays closed in Quick Pick')
  await fixPicks(page, stageB, 'Đội Xanh', 'blue', { finished: true })
  await assertNoOverflow(page, 'room-finished')
  const kept = await heroOf(page, 'Đội Xanh', 0)
  await page.getByRole('button', { name: /^Cấm lại ô 1 của Đội Xanh/ }).click()
  await turn(page, 'Đội Xanh cấm')
  await take(page)
  await page.getByText('10/10 đã xếp', { exact: true }).waitFor()
  assert.equal(await heroOf(page, 'Đội Xanh', 0), kept, 'Changing a ban keeps later edits')
  await button(page, 'Chốt đội hình').click()
  await scene(stageB, 2)

  await button(page, 'Nhập kết quả').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Đội Xanh thắng' }).click()
  await dialog.getByRole('checkbox').check()
  await button(dialog, 'Xác nhận kết quả').click()
  await dialog.waitFor({ state: 'hidden' })
  await scene(stageB, 3)
  await button(page, 'Ván tiếp theo').click()
  await button(page, 'Bắt đầu trận').waitFor()
  await start()
  await scene(stageB, 1)
  await page.getByRole('radio', { name: 'Chuẩn giải' }).press('ArrowLeft')
  assert.equal(await page.getByRole('radio', { name: 'Lần lượt' }).getAttribute('aria-checked'), 'true', 'Arrow keys change the mode')
  await button(page, 'Bắt đầu cấm chọn').press('Enter')
  await scene(stageB, 'b')
  await stageB.getByText('TƯỚNG ĐÃ DÙNG', { exact: true }).waitFor()
  await stageB.keyboard.press('a')
  await finishTurns(page, { keyboard: true })
  await button(page, 'Chốt đội hình').click()
  await page.waitForTimeout(500)
  await scene(stageB, 'b')
  return session.problems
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

async function cup(browser) {
  const session = await createSession(browser, 'a-linh')
  const page = await session.context.newPage()
  await page.goto(`${URL}/tournaments`)
  await page.getByRole('link', { name: new RegExp(EVENT) }).first().click()
  await page.getByRole('heading', { level: 1, name: EVENT }).waitFor()
  await page.goto(`${page.url().split('?')[0]}?view=bracket`)
  await page.getByRole('button', { name: /· W1-1 · BO/ }).first().click()
  await button(page.getByRole('dialog'), 'Vào phòng đấu').click()
  await startCupGame(page)
  const stage = await present(page)
  const order = () => page.locator('.qp-team').evaluateAll((n) => n.map((x) => x.getAttribute('aria-label')))
  const [first, second] = await order()
  await button(page, 'Đổi bên').click()
  await page.getByText(`Ván 1 · ${second} chọn trước`, { exact: true }).waitFor()

  await page.getByRole('radio', { name: 'Lần lượt' }).click()
  await button(page, 'Bắt đầu cấm chọn').click()
  await scene(stage, 'b')
  await turn(page, `${second} chọn`)
  assert.equal(await stage.locator('.ds-ban').count(), 0, 'No ban slots without bans')
  assert.equal((await stage.locator('.ds-team--blue .ds-team-name').innerText()).toLowerCase(), second.toLowerCase(), 'The team on the blue side is on the left')
  const hero = await take(page)
  await turn(page, `${first} chọn 2 tướng`)
  await stage.locator('.ds-col[data-tone="blue"]').getByText(hero, { exact: true }).waitFor()
  await assertNoOverflow(page, 'cup-draft')
  await take(page)
  await take(page)
  await fixPicks(page, stage, first, 'red')
  await finishTurns(page)
  await fixPicks(page, stage, second, 'blue', { finished: true })
  await button(page, 'Chốt đội hình').click()
  await scene(stage, 2)
  await page.getByRole('region', { name: second, exact: true }).getByRole('button', { name: /^Đổi tướng của / }).first().click()
  await cardOf(page, second, 1).click()
  await button(page, 'Sửa đội hình').waitFor()
  await page.getByLabel('Đội thắng').selectOption({ label: second })
  await button(page, 'Xác nhận kết quả').click()
  await scene(stage, 3)
  await page.getByText(`Ván 1 · ${second} thắng`, { exact: true }).waitFor()

  const next = button(page, 'Ván tiếp theo')
  if (await next.count()) await next.click()
  await startCupGame(page)
  await scene(stage, 1)
  await page.getByRole('radio', { name: 'Chuẩn giải' }).click()
  await button(page, 'Bắt đầu cấm chọn').click()
  await scene(stage, 'b')
  assert.equal(await stage.locator('.ds-ban').count(), 8, 'Four ban slots for each team')
  await stage.keyboard.press('1')
  await take(page)
  await scene(stage, 1)
  await finishTurns(page)
  await button(page, 'Chốt đội hình').click()
  await scene(stage, 2)

  await page.getByLabel('Xem với tư cách').selectOption('a-minz')
  await button(page, 'Trình chiếu').waitFor({ state: 'hidden' })
  assert.equal(await page.getByRole('radio', { name: 'Chuẩn giải' }).count(), 0, 'Players do not see the draft controls')
  return session.problems
}

let server, browser, failed = 0
try {
  if (!process.env.E2E_URL) {
    server = spawn(process.execPath, ['--input-type=module', '-e', VITE_SERVER], {
      cwd: WEB_DIR, env: { ...process.env, VITE_DATA_SOURCE: 'mock' }, stdio: 'ignore' })
    const until = Date.now() + 30_000
    while (!(await fetch(URL).then((r) => r.ok, () => false))) {
      if (server.exitCode !== null || Date.now() > until) throw new Error(`Vite did not start on ${URL}`)
      await new Promise((r) => setTimeout(r, 250))
    }
  }
  browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'msedge' })
  for (const [name, flow] of Object.entries({ room, cup })) {
    if (process.argv[2] && process.argv[2] !== name) continue
    try {
      assert.deepEqual(await flow(browser), [], 'Browser problems')
      console.log(`PASS ${name}`)
    } catch (error) {
      failed++
      console.error(`FAIL ${name}\n${error.stack}`)
      const pages = browser.contexts().at(-1)?.pages() ?? []
      await Promise.all(pages.map((page, i) => page.screenshot({ path: resolve(SHOTS_DIR, `FAIL-${name}-${i}.png`) }).catch(() => {})))
    }
  }
} finally {
  await browser?.close()
  if (server?.pid && process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server?.kill()
}
process.exitCode = failed ? 1 : 0
