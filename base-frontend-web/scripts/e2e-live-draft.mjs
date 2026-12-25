// Turn-based ban and pick in Mock mode: host room and tournament room, each with the presentation window open.
// The `remote` flow drives that window from the room page: scenes, lane intro length and the break screen.
// Usage: node scripts/e2e-live-draft.mjs [room|cup|remote]   (starts its own Vite on 5189, or set E2E_URL)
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
const flow = process.argv[2] ?? 'all'
const DESKTOP = { width: 1440, height: 950 }
mkdirSync(SHOTS_DIR, { recursive: true })

const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const grid = (page) => page.getByRole('group', { name: 'Danh sách tướng' })
const turn = (page, text) => page.locator('.ld-turn-text').getByText(text, { exact: true }).waitFor()

async function createSession(browser, persona, reducedMotion = 'reduce') {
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
async function artPair(stage) {
  await stage.locator('.op-scene').waitFor()
  return Promise.all([
    stage.locator('.op-scene .op-half[data-side="a"] img').getAttribute('src'),
    stage.locator('.op-scene .op-half[data-side="b"] img').getAttribute('src'),
  ])
}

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

/** The host picks who plays the hero in one press; the menu fits every width. */
async function giveToSecond(page, team, hero, shot) {
  const menu = page.getByRole('group', { name: `Chọn người cầm ${hero}`, exact: true })
  const mates = menu.getByRole('button', { name: /^Đưa / })
  assert.equal(await mates.count(), 4)
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    const box = await menu.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width, `The give menu fits ${width}`)
    await page.screenshot({ path: resolve(SHOTS_DIR, `give-${flow}-${shot}-${width}.png`) })
  }
  await page.setViewportSize(DESKTOP)
  await mates.first().click()
  await menu.waitFor({ state: 'hidden' })
}

/** Wrong picks: fix one hero, trade two teammates, take it back; the presentation follows each step. */
async function fixPicks(page, stage, team, tone, { finished = false } = {}) {
  const before = [await heroOf(page, team, 0), await heroOf(page, team, 1)]
  const shown = (hero) => stage.locator(`.ds-col[data-tone="${tone}"]`).getByText(hero, { exact: true })
  await page.getByRole('region', { name: team, exact: true }).getByRole('button', { name: /^Đổi tướng của / }).first().click()
  await giveToSecond(page, team, before[0], finished ? 'finished' : `draft-${tone}`)
  assert.deepEqual([await heroOf(page, team, 0), await heroOf(page, team, 1)], before.toReversed(), 'Teammates trade heroes')
  await cardOf(page, team, 0).dragTo(cardOf(page, team, 1))
  assert.deepEqual([await heroOf(page, team, 0), await heroOf(page, team, 1)], before, 'Dragging a card trades heroes too')
  await button(page, 'Hoàn tác').click()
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

async function openRoom(session, roomName) {
  const page = await session.context.newPage()
  await page.goto(`${URL}/rooms/new`)
  await page.getByLabel('Tên phòng').fill(roomName)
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
  return { page, start }
}

async function confirmBlueWin(page) {
  await button(page, 'Nhập kết quả').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Đội Xanh thắng' }).click()
  await dialog.getByRole('checkbox').check()
  await button(dialog, 'Xác nhận kết quả').click()
  await dialog.waitFor({ state: 'hidden' })
}

async function remote(browser) {
  const session = await createSession(browser, undefined, 'no-preference')
  const { page, start } = await openRoom(session, 'Điều khiển trình chiếu')
  const panel = page.getByRole('region', { name: 'Điều khiển trình chiếu' })
  assert.equal(await panel.count(), 0, 'The remote needs an open presentation window')
  let stage = await present(page)
  await panel.waitFor()
  await scene(stage, 1)
  await stage.locator('.op-scene[data-mode="wait"]').waitFor()
  const pair1 = await artPair(stage)
  assert.ok(pair1[0] && pair1[1], 'Both sides show background art')

  await button(panel, 'Tắt âm').click()
  await button(panel, 'Bật âm').waitFor()
  await button(stage, 'Bật âm · M').waitFor()
  await stage.close()
  await panel.waitFor({ state: 'detached' })
  stage = await present(page)
  await panel.waitFor()
  await scene(stage, 1)
  await stage.locator('.op-scene[data-mode="wait"]').waitFor()
  await button(panel, 'Bật âm').waitFor()
  await button(stage, 'Bật âm · M').waitFor()
  assert.deepEqual(await artPair(stage), pair1, 'The background pair stays the same after reopening')

  await start()
  for (let left = 10; left; left--) {
    await grid(page).locator('button:enabled').first().click()
    await page.getByText(`${11 - left}/10 đã xếp`, { exact: true }).waitFor()
  }
  const skip = button(panel, 'Bỏ qua giới thiệu')

  await panel.getByRole('radio', { name: 'Nhanh' }).click()
  await button(page, 'Chốt đội hình').click()
  await scene(stage, 2)
  await stage.locator('.dl-scene').waitFor()
  const since = Date.now()
  await stage.locator('.lb-scene').waitFor()
  assert.ok(Date.now() - since < 7_000, 'The fast intro takes about five seconds')

  await panel.getByRole('radio', { name: 'Đầy đủ' }).click()
  await button(panel, 'Phát lại').click()
  await stage.locator('.op-scene[data-mode="open"]').waitFor()
  await button(panel, 'Tạm nghỉ').click()
  await assertNoOverflow(page, 'remote-panel')
  await panel.getByLabel('Câu của bạn, mỗi dòng một câu').fill('Chờ xíu, đi lấy nước.')
  await button(panel, 'Chiếu màn nghỉ').click()
  await stage.locator('.bk-line').getByText('Chờ xíu, đi lấy nước.', { exact: true }).waitFor()
  await page.waitForTimeout(1_300)
  await stage.screenshot({ path: resolve(SHOTS_DIR, 'break-fun.png') })
  await button(panel, 'Tiếp tục').click()
  await stage.locator('.bk-stage').waitFor({ state: 'detached' })
  await skip.click()
  await stage.locator('.lb-scene').waitFor()

  await button(panel, 'Tạm nghỉ').click()
  await panel.getByRole('radio', { name: 'Nghỉ giữa ván' }).click()
  await panel.getByRole('radio', { name: '1 phút' }).click()
  await button(panel, 'Chiếu màn nghỉ').click()
  await stage.locator('.bk-clock').getByText(/^(01:00|00:5\d)$/).waitFor()
  await button(panel, '+1 phút').click()
  await stage.locator('.bk-clock').getByText(/^(02:00|01:\d\d)$/).waitFor()
  await stage.screenshot({ path: resolve(SHOTS_DIR, 'break-rest.png') })
  await assertNoOverflow(page, 'remote-paused')
  await confirmBlueWin(page)
  await stage.locator('.bk-stage').waitFor()
  await button(panel, 'Tiếp tục').click()
  await stage.locator('.bk-stage').waitFor({ state: 'detached' })
  await scene(stage, 3)
  await stage.locator('.rs-scene').waitFor()

  await panel.getByRole('radio', { name: 'Tắt' }).click()
  await button(panel, 'Mở trận').click()
  await scene(stage, 2)
  await stage.locator('.lb-scene').waitFor()
  assert.equal(await skip.count(), 0, 'No intro to skip when it is off')

  await button(page, 'Ván tiếp theo').click()
  await button(page, 'Bắt đầu trận').waitFor()
  assert.equal(await button(panel, 'Mở trận').isDisabled(), true, 'Opening is disabled before the next game starts')
  assert.equal(await button(stage, 'Mở trận · 2').isDisabled(), true, 'Window opening button is disabled before the next game starts')
  await button(panel, 'Chờ').click()
  await scene(stage, 1)
  await stage.locator('.op-scene[data-mode="wait"]').waitFor()
  const pair2 = await artPair(stage)
  assert.notEqual(pair2[0], pair1[0], 'Side a background changes in the next game')
  assert.notEqual(pair2[1], pair1[1], 'Side b background changes in the next game')
  return session.problems
}

async function room(browser) {
  const session = await createSession(browser)
  const { page, start } = await openRoom(session, 'Cấm chọn theo lượt')
  const squads = () => page.locator('.rv-teams').innerText().then((text) => text.split('\n').filter((line) => /^(suthy|Người \d)$/.test(line)))
  const before = await squads()
  assert.equal(before.length, 10)
  await button(page, 'Đổi bên').click()
  await page.getByText('Đã đổi bên hai đội.').first().waitFor()
  const flipped = [...before.slice(5), ...before.slice(0, 5)]
  assert.deepEqual(await squads(), flipped, 'The two squads trade sides')
  await page.reload()
  await button(page, 'Đổi bên').waitFor()
  assert.deepEqual(await squads(), flipped, 'The swap is saved')
  await assertNoOverflow(page, 'room-split')
  const stage = await present(page)
  await start()
  await scene(stage, 1)
  await stage.locator('.op-scene[data-mode="wait"]').waitFor()
  await button(stage, 'Chờ · 1').waitFor()
  await button(stage, 'Mở trận · 2').waitFor()
  await button(stage, 'Kết quả · 3').waitFor()
  assert.equal(await page.locator('.ld-mode-btn', { hasText: 'Nhanh' }).getAttribute('aria-checked'), 'true', 'Quick mode is the default')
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
  await stageB.locator('.lb-scene').waitFor()

  await confirmBlueWin(page)
  await scene(stageB, 3)
  await stageB.locator('.rs-scene').waitFor()
  await button(page, 'Ván tiếp theo').click()
  await button(page, 'Bắt đầu trận').waitFor()
  assert.equal(await button(page, 'Đổi bên').count(), 0, 'Squads stay put once the series has a score')
  await start()
  await scene(stageB, 1)
  await stageB.locator('.op-scene[data-mode="wait"]').waitFor()
  await page.getByRole('radio', { name: 'Chuẩn giải' }).press('ArrowLeft')
  assert.equal(await page.getByRole('radio', { name: 'Lần lượt' }).getAttribute('aria-checked'), 'true', 'Arrow keys change the mode')
  await button(page, 'Bắt đầu cấm chọn').press('Enter')
  await scene(stageB, 'b')
  await turn(page, 'Đội Xanh chọn')
  await button(page, 'Đội Đỏ').click()
  await turn(page, 'Đội Đỏ chọn')
  await assertNoOverflow(page, 'room-red-first')
  await take(page)
  await turn(page, 'Đội Xanh chọn 2 tướng')
  assert.equal(await stageB.locator('.ds-slot[data-active]').count(), 2, 'The presentation follows the reversed order')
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
  await button(page.getByRole('dialog'), 'Mở phòng đấu').click()
  await button(page, 'Mở phòng và khóa').click()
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
  await stage.locator('.lb-scene').waitFor()
  await page.getByRole('region', { name: second, exact: true }).getByRole('button', { name: /^Đổi tướng của / }).first().click()
  await giveToSecond(page, second, await heroOf(page, second, 0), 'locked')
  await button(page, 'Sửa đội hình').waitFor()
  await page.getByLabel('Đội thắng').selectOption({ label: second })
  await button(page, 'Xác nhận kết quả').click()
  await button(page, 'Xác nhận đội thắng').click()
  await scene(stage, 3)
  await stage.locator('.rs-scene').waitFor()
  await page.getByText(`Ván 1 · ${second} thắng`, { exact: true }).waitFor()

  const next = button(page, 'Ván tiếp theo')
  if (await next.count()) await next.click()
  await startCupGame(page)
  await scene(stage, 1)
  await stage.locator('.op-scene[data-mode="wait"]').waitFor()
  await page.getByRole('radio', { name: 'Chuẩn giải' }).click()
  await button(page, 'Bắt đầu cấm chọn').click()
  await scene(stage, 'b')
  assert.equal(await stage.locator('.ds-ban').count(), 8, 'Four ban slots for each team')
  await stage.keyboard.press('1')
  await take(page)
  await scene(stage, 1)
  await stage.locator('.op-scene[data-mode="wait"]').waitFor()
  await finishTurns(page)
  await button(page, 'Chốt đội hình').click()
  await scene(stage, 2)
  await stage.locator('.lb-scene').waitFor()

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
  for (const [name, flow] of Object.entries({ room, cup, remote })) {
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
