// End-to-end Quick Pick verification in Mock mode: normal room (host + viewer) -> /overlay, with Edge.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const WEB_DIR = resolve(SCRIPT_DIR, '..')
const VITE_BIN = resolve(WEB_DIR, '../node_modules/vite/bin/vite.js')
const SHOTS_DIR = resolve(WEB_DIR, '.shots-obs/e2e-quick-pick')

const PORT_V2 = Number(process.env.E2E_PORT_V2 || 5185)
const PORT_OFF = Number(process.env.E2E_PORT_OFF || 5186)
const CHANNEL = process.env.E2E_CHANNEL || 'msedge'
const URL_V2 = `http://127.0.0.1:${PORT_V2}`
const URL_OFF = `http://127.0.0.1:${PORT_OFF}`

const BLUE = 'Đội Xanh'
const RED = 'Đội Đỏ'
const HEROES = ['Heino', 'Krixi', 'Yorn', 'Violet', 'Valhein', 'Tulen', 'Murad', 'Alice', 'Thane', 'Mina']
const LANES = ['Caesar', 'Rừng', 'Giữa', 'Rồng', 'Trợ thủ']
const WIDTHS = [390, 768, 1280, 1440]
const RESULT_HOLD_MS = 6000
const MAX_PARALLEL = 3

mkdirSync(SHOTS_DIR, { recursive: true })

// ---------- Server, browser ----------

function startVite(port, v2Enabled) {
  const child = spawn(
    process.execPath,
    [VITE_BIN, '--mode', 'mock', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: WEB_DIR,
      env: { ...process.env, VITE_DATA_SOURCE: 'mock', VITE_BROADCAST_V2: v2Enabled ? '1' : '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  child.stdout.resume()
  child.stderr.on('data', (chunk) => {
    const text = String(chunk)
    if (/error|EADDRINUSE|already in use/i.test(text)) process.stderr.write(`[vite:${port}] ${text}`)
  })
  return child
}

async function waitForServer(child, url, timeoutMs = 30_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    // Another process may answer on this port, so our own server must still be alive.
    if (child.exitCode !== null) throw new Error(`Vite exited before serving ${url} (port in use?)`)
    try {
      if ((await fetch(url)).ok && child.exitCode === null) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Server did not respond on ${url}`)
}

/** A cold Vite compiles on first load; do that once here, not inside six flows with short timeouts. */
async function warmUp(browser, url) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.addInitScript(() => {
      localStorage.setItem('customaov.mockLoggedIn', '1')
      sessionStorage.setItem('customaov.mockRole', 'admin')
    })
    await page.goto(`${url}/rooms/new`, { waitUntil: 'networkidle', timeout: 60_000 })
    await page.getByLabel('Tên phòng').fill('Khởi động')
    await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click()
    await page.getByText('Danh sách ván này (1/10)').waitFor({ timeout: 60_000 })
    await page.goto(`${url}/overlay`, { waitUntil: 'networkidle', timeout: 60_000 })
  } finally {
    await context.close()
  }
}

async function stopProcess(child) {
  if (!child || child.exitCode !== null) return
  const exited = new Promise((r) => child.once('exit', r))
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    child.kill('SIGTERM')
  }
  await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))])
}

async function runFlow(browser, id, origin, detail, body) {
  const t0 = Date.now()
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  context.setDefaultTimeout(12_000)
  const errors = []
  const forbidden = []
  const pages = []
  let step = 'setup'
  await context.addInitScript(() => {
    localStorage.setItem('customaov.mockLoggedIn', '1')
    sessionStorage.setItem('customaov.streamer', 'off')
    if (!sessionStorage.getItem('customaov.mockRole')) sessionStorage.setItem('customaov.mockRole', 'admin')
  })
  // Tailwind watches scripts/ too, so any file saved in this worktree would reload the pages mid-flow.
  await context.routeWebSocket(/^ws:\/\/127\.0\.0\.1:/, () => {})
  await context.route('**/*', (route) => {
    if (/supabase\.(co|in)$/.test(new URL(route.request().url()).hostname)) {
      forbidden.push(route.request().url())
      return route.abort()
    }
    return route.continue()
  })
  const softFailures = []
  const flow = {
    id,
    /** Records a failed check but keeps going, so one app bug does not hide the steps after it. */
    async soft(check) {
      try {
        await check()
      } catch (err) {
        softFailures.push(`at "${step}": ${err.message.split('\n')[0]}`)
      }
    },
    origin,
    context,
    step(name) {
      step = name
    },
    async newPage(label) {
      const page = await context.newPage()
      pages.push([label, page])
      page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`))
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`${label} console.error: ${msg.text()}`)
      })
      return page
    },
    shot: (page, name, options) => page.screenshot({ path: resolve(SHOTS_DIR, `${id}-${name}.png`), ...options }),
  }
  let failure = null
  try {
    await body(flow)
    step = 'network and console'
    assert.deepEqual(forbidden, [], 'No Supabase requests allowed')
    assert.deepEqual(errors, [], 'No console or page errors allowed')
  } catch (err) {
    failure = `at "${step}": ${err.message}${errors.length ? `\n  console: ${[...new Set(errors)].join('\n  ')}` : ''}`
    for (const [label, page] of pages) {
      if (!page.isClosed()) await flow.shot(page, `fail-${label}`).catch(() => {})
    }
  } finally {
    await context.close()
  }
  const failures = [...softFailures, ...(failure ? [failure] : [])]
  return { id, ok: failures.length === 0, detail: failures.join('\n  ') || detail, seconds: ((Date.now() - t0) / 1000).toFixed(1) }
}

async function until(read, check, message, timeoutMs = 10_000) {
  const start = Date.now()
  let last
  do {
    last = await read()
    if (check(last)) return last
    await new Promise((r) => setTimeout(r, 100))
  } while (Date.now() - start < timeoutMs)
  throw new Error(`${message} (last: ${JSON.stringify(last)})`)
}

// ---------- Room ----------

const btn = (scope, name) => scope.getByRole('button', { name, exact: true })
const pickerOf = (page) => page.getByRole('region', { name: /^Chọn tướng cho / })
const resultRegion = (page) => page.getByRole('region', { name: 'Kết quả ván đấu', exact: true })

async function createRoom(flow, page, name, { bo = null, guests = 9 } = {}) {
  flow.step(`create room ${name}`)
  await page.goto(`${flow.origin}/rooms/new`, { waitUntil: 'networkidle' })
  await page.getByLabel('Tên phòng').fill(name)
  if (bo) {
    await page.getByText(/^Luật chơi ·/).click()
    await page.getByRole('radio', { name: new RegExp(`^BO${bo}`) }).click()
  }
  await btn(page, 'Tạo phòng').click()
  await page.getByText('Danh sách ván này (1/10)').waitFor()
  const aside = page.getByRole('complementary', { name: 'Thông tin phòng và hàng chờ' })
  if (!(await page.getByPlaceholder('Nhập tên người chơi').isVisible())) {
    await aside.getByText('+ Thêm', { exact: true }).click()
  }
  for (let i = 1; i <= guests; i += 1) {
    await page.getByPlaceholder('Nhập tên người chơi').fill(`Người ${i}`)
    await btn(aside, 'Thêm').click()
    await page.getByText(`Đã thêm Người ${i} vào phòng.`).first().waitFor()
  }
}

async function splitTeams(page) {
  await btn(page, 'Chia đội').click()
  await btn(page, 'Bắt đầu trận').waitFor()
}

async function startGame(page) {
  await btn(page, 'Bắt đầu trận').click()
  await btn(page.getByRole('dialog'), 'Bắt đầu trận').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await pickerOf(page).waitFor()
}

/** The host must land on the picker: its top edge on screen and keyboard focus inside the lineup. */
async function assertPickerFocused(flow, page, when) {
  await until(
    () => pickerOf(page).evaluate((el) => ({ top: Math.round(el.getBoundingClientRect().top), height: innerHeight })),
    (v) => v.top >= 0 && v.top < v.height * 0.75,
    `${when}: picker must be in the viewport`,
    4000,
  )
  await flow.soft(async () => {
    // The closing dialog may move focus once more, so look after it has settled.
    await page.waitForTimeout(500)
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.slice(0, 60) ?? '')
    assert.match(focused, /, Đội (Xanh|Đỏ), |^Chọn nhanh /, `${when}: focus must be on a player card, got "${focused}"`)
  })
}

/** Player cards of the match step, read from their accessible names. */
async function readCards(page, role = 'button') {
  const labels = await page
    .getByRole(role, { name: /, Đội (Xanh|Đỏ), / })
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))
  return labels.map((label) => {
    const [name, side, lane, hero] = label.split(', ')
    return { name, side, lane: LANES.includes(lane) ? lane : null, hero: hero === 'chưa chọn tướng' ? null : hero }
  })
}

const byName = (rows) => [...rows].sort((a, b) => a.name.localeCompare(b.name))
const sameRows = (actual, expected, message) => assert.deepEqual(byName(actual), byName(expected), message)

async function clickHero(page, hero) {
  await page.getByRole('searchbox', { name: 'Tìm tướng' }).fill(hero)
  await btn(page.getByRole('group', { name: 'Danh sách tướng' }), hero).click()
}

const activeName = async (page) => ((await pickerOf(page).getAttribute('aria-label')) ?? '').replace('Chọn tướng cho ', '')

/** Declares players in the order the picker offers them and returns what was clicked. */
async function declare(page, count, { lanes = false, heroShift = 0 } = {}) {
  const sides = Object.fromEntries((await readCards(page)).map((c) => [c.name, c.side]))
  const used = { [BLUE]: 0, [RED]: 0 }
  const clicked = []
  for (let i = 0; i < count; i += 1) {
    const name = await activeName(page)
    assert.ok(!clicked.some((c) => c.name === name), `Picker must move on to a player not declared yet, got ${name} again`)
    const side = sides[name]
    const hero = HEROES[(i + heroShift) % HEROES.length]
    let lane = null
    if (lanes) {
      lane = LANES[(used[side] + 2) % LANES.length]
      await btn(page.getByRole('group', { name: `Chọn đường cho ${name}` }), lane).click()
    }
    used[side] += 1
    await clickHero(page, hero)
    clicked.push({ name, side, lane, hero })
    await page.getByText(`${i + 1}/10 đã xếp`, { exact: true }).waitFor()
  }
  return clicked
}

/** Rows of the last game as stored by the Mock room, so a reload cannot race the autosave. */
async function waitSaved(page, count) {
  const roomId = new URL(page.url()).pathname.split('/').at(-1)
  await until(
    () =>
      page.evaluate(
        (id) => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[id].games.at(-1).assignments
          .filter((a) => a.hero && a.lane).length,
        roomId,
      ),
    (n) => n === count,
    `Expected ${count} saved declarations`,
  )
}

async function openResult(page) {
  await btn(page, 'Nhập kết quả').click()
  const dialog = page.getByRole('dialog', { name: /^Nhập kết quả ván/ })
  await dialog.waitFor()
  return dialog
}

async function submitResult(page, dialog, winner, submit = 'Xác nhận kết quả') {
  await dialog.getByRole('radio', { name: `${winner} thắng` }).click()
  await dialog.getByRole('checkbox').check()
  await btn(dialog, submit).click()
  await resultRegion(page).waitFor()
  await dialog.waitFor({ state: 'hidden' })
}

async function readHistory(page, total, index = 0) {
  const toggle = page.getByText('Thông tin và lịch sử phòng', { exact: true })
  const open = btn(page, `Lịch sử ván (${total})`)
  if (!(await open.isVisible())) await toggle.click()
  await open.click()
  const dialog = page.getByRole('dialog', { name: `Lịch sử ván (${total})` })
  await dialog.getByRole('listitem').nth(index).getByRole('button').click()
  await btn(dialog, 'Quay lại danh sách').waitFor()
  const winner = await dialog.getByText(/^Ván \d+ · /).first().textContent()
  const rows = (await dialog.getByRole('listitem').allTextContents()).map((text) => {
    const [name, side, lane, hero] = text.split(' · ')
    return { name, side, lane: lane === 'Chưa xếp' ? null : lane, hero: hero ?? null }
  })
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  return { winner, rows }
}

async function assertLocked(page) {
  assert.equal((await readCards(page)).length, 0, 'Saved game must have no editable player card')
  assert.equal(await pickerOf(page).count(), 0, 'Saved game must have no hero picker')
}

// ---------- Overlay ----------

async function ensureAdvanced(page) {
  const summary = page.getByText('Nâng cao · Quản lý nguồn OBS', { exact: true })
  if ((await summary.count()) === 0) return
  const open = await summary.evaluate((el) => Boolean(el.closest('details')?.open))
  if (!open) await summary.click()
}

async function connectOverlay(flow, page) {
  flow.step('connect OBS output')
  await ensureAdvanced(page)
  const toggle = page.getByRole('button', { name: /Trình chiếu OBS/i }).first()
  const panel = page.getByRole('region', { name: 'Điều khiển trình chiếu OBS' })
  await toggle.or(panel).first().waitFor()
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  await panel.waitFor()
  assert.equal(await panel.getByRole('switch', { name: 'Tự đổi cảnh' }).isChecked(), true, 'Tự đổi cảnh must be on by default')
  await panel.getByRole('tab', { name: 'Cài đặt OBS' }).click()
  await panel.getByRole('button', { name: /^(Tạo link|Cấp link mới)$/ }).first().click()
  const show = btn(panel, 'Hiện link')
  const link = panel.getByText(/\/overlay#[0-9a-f-]{36}/i).first()
  await show.or(link).first().waitFor()
  if (await show.isVisible()) await show.click()
  await link.waitFor()
  const url = ((await link.textContent()) ?? '').match(/http\S+\/overlay#[0-9a-f-]{36}/i)?.[0]
  assert.ok(url?.startsWith(flow.origin), `OBS link must point to this server, got ${url}`)
  await panel.getByRole('tab', { name: 'Điều khiển' }).click()
  // Back to the collapsed bar the room opens with; its live preview is very slow without a GPU.
  await toggle.click()
  await panel.waitFor({ state: 'hidden' })

  const overlay = await flow.newPage('overlay')
  await overlay.setViewportSize({ width: 1920, height: 1080 })
  // Records every scene change, so a blank moment between two checks is not missed.
  await overlay.addInitScript(() => {
    window.__scenes = []
    const record = () => {
      const scene = document.querySelector('[data-scene]')
      const result = document.querySelector('[data-result-status]')
      const now = [scene?.getAttribute('data-scene') ?? 'BLANK', result?.getAttribute('data-result-status'), result?.getAttribute('data-winner')]
        .filter(Boolean).join(':')
      if (window.__scenes.at(-1)?.scene !== now) window.__scenes.push({ scene: now, at: Date.now() })
    }
    // What the host published, to tell a HIDE command apart from an output that lost its signal.
    window.__published = []
    window.addEventListener('storage', (event) => {
      if (!event.key?.startsWith('customaov.broadcast.v2.channel.') || !event.newValue) return
      const { revision, published } = JSON.parse(event.newValue)
      const scene = published?.presentation?.scene ?? 'HIDDEN'
      const last = window.__published.at(-1)
      if (last?.revision !== revision) window.__published.push({ revision, scene, at: Date.now() })
    })
    new MutationObserver(record).observe(document, { childList: true, subtree: true, attributes: true })
  })
  await overlay.goto(url, { waitUntil: 'networkidle' })
  // A tab left in the background gets almost no frames, which makes every click on the host page wait.
  await page.bringToFront()
  return overlay
}

const scenesOf = (overlay) => overlay.evaluate(() => window.__scenes)
const sceneNow = async (overlay) => (await scenesOf(overlay)).at(-1)?.scene ?? 'BLANK'
const waitScene = (overlay, scene, timeoutMs = 10_000) =>
  until(() => sceneNow(overlay), (v) => v === scene, `Overlay must show ${scene}`, timeoutMs)
const overlayText = async (overlay) => ((await overlay.locator('main').textContent()) ?? '').replace(/\s+/g, ' ')

const published = (page) =>
  page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('customaov.broadcast.v2.channel.'))
    return keys.map((k) => JSON.stringify(JSON.parse(localStorage.getItem(k)).published))
  })

async function hideToGame(page, overlay) {
  await ensureAdvanced(page)
  await btn(page, 'Hiện game').click()
  await waitScene(overlay, 'BLANK')
}

// Scenes swap through one empty repaint (10-16 ms measured); anything a viewer could notice is a failure.
const MAX_SWAP_GAP_MS = 100

function blankGaps(rows) {
  return rows.flatMap((r, i) => (r.scene === 'BLANK' ? [(rows[i + 1]?.at ?? Infinity) - r.at] : []))
}

/** Opens the result form, saves it and proves the overlay never goes blank from then on. */
async function saveResultOnAir(flow, page, overlay, { winner, series = false, submit, dialog: opened, score = null }) {
  const dialog = opened ?? (await openResult(page))
  await waitScene(overlay, 'RESULT_FRAME:pending')
  const from = (await scenesOf(overlay)).at(-1).at
  await submitResult(page, dialog, winner, submit)
  const side = winner === BLUE ? 'blue' : 'red'
  await until(() => sceneNow(overlay), (v) => /^RESULT_FRAME:(game|series)_won:/.test(v), 'Overlay must show the saved result')
  // A late command could still clear the scene, so keep watching past the polling interval.
  await overlay.waitForTimeout(RESULT_HOLD_MS)
  const seen = (await scenesOf(overlay)).filter((s) => s.at >= from)
  const sent = (await overlay.evaluate(() => window.__published)).filter((s) => s.at >= from)
  const timeline = (rows) => rows.map((r) => `+${r.at - from}ms ${r.scene}`).join(', ')
  await flow.soft(() => {
    assert.ok(blankGaps(seen).every((ms) => ms < MAX_SWAP_GAP_MS), `Overlay must not go blank around the saved result. Overlay: ${timeline(seen)}. Host published: ${timeline(sent)}`)
  })
  swapGaps.push(...blankGaps(seen))
  const last = seen.at(-1).scene
  assert.ok(last.endsWith(`_won:${side}`), `Result frame must show ${winner}, got ${last}`)
  // OBS_V2_CONTRACT: a single game is game_won, only a finished BO is series_won.
  await flow.soft(() => assert.equal(last, `RESULT_FRAME:${series ? 'series_won' : 'game_won'}:${side}`, `Result kind on air: got ${last}, expected ${series ? 'series_won' : 'game_won'}`))
  const text = await overlayText(overlay)
  assert.ok(text.includes(winner), `Result frame must name ${winner}, got "${text}"`)
  if (score) assert.match(text, new RegExp(score.replace('–', '\\s*–\\s*')), `Result frame must show ${score}`)
  resultChecks += 1
}
let resultChecks = 0
const swapGaps = []

async function readLineup(overlay) {
  return overlay.locator('article').evaluateAll((cards) =>
    cards.map((card) => ({
      name: card.querySelector('.obss-lc-player')?.textContent ?? '',
      side: card.classList.contains('obss-lc--blue') ? 'Đội Xanh' : 'Đội Đỏ',
      lane: card.querySelector('.obss-lc-lane')?.textContent ?? '',
      hero: card.querySelector('.obss-lc-hero')?.textContent ?? '',
    })),
  )
}

async function reloadAll(...pages) {
  await Promise.all(pages.map((p) => p.reload({ waitUntil: 'networkidle' })))
}

// ---------- Flows ----------

async function flowA(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng Quick Pick', { guests: 10 })
  const overlay = await connectOverlay(flow, page)

  flow.step('first output shows Phòng chờ')
  await waitScene(overlay, 'WAITING')
  assert.ok((await overlayText(overlay)).includes('Phòng Quick Pick'), 'WAITING must show the room name')

  flow.step('start airs the draft frame and focuses the picker')
  await splitTeams(page)
  await startGame(page)
  await assertPickerFocused(flow, page, 'After Bắt đầu trận')
  await waitScene(overlay, 'DRAFT_FRAME')
  assert.equal(await overlay.locator('[data-layout="cutout-16x9"]').count(), 1, 'Automatic draft frame must be the cutout layout')
  await flow.shot(page, 'start')
  await flow.shot(overlay, 'overlay-draft')

  flow.step('declare ten players by clicking')
  assert.equal(await btn(page, 'Phát đội hình').isDisabled(), true, 'Phát đội hình must wait for ten players')
  const clicked = await declare(page, 10, { lanes: true })
  sameRows(await readCards(page), clicked, 'Cards must show exactly what was clicked')
  await waitSaved(page, 10)

  flow.step('reload keeps all ten and airs nothing')
  const beforeReload = await published(page)
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByText('10/10 đã xếp', { exact: true }).waitFor()
  sameRows(await readCards(page), clicked, 'All ten declarations must survive a reload')
  assert.deepEqual(await published(page), beforeReload, 'Reloading the host page must air nothing')

  flow.step('Phát đội hình airs the declared lineup')
  await ensureAdvanced(page)
  await btn(page, 'Phát đội hình').click()
  await waitScene(overlay, 'LINEUP')
  sameRows(await readLineup(overlay), clicked, 'LINEUP must show the ten declared names, heroes and lanes on their sides')
  await flow.shot(overlay, 'overlay-lineup')
  await flow.shot(page, 'lineup-on-air')

  flow.step('LINEUP hides by itself after 30 seconds')
  await waitScene(overlay, 'BLANK', 40_000)
  const lineup = (await scenesOf(overlay)).slice(-2)
  const onAirMs = lineup[1].at - lineup[0].at
  assert.equal(lineup[0].scene, 'LINEUP')
  assert.ok(onAirMs > 26_000 && onAirMs < 33_000, `LINEUP must stay about 30 s, was ${onAirMs} ms`)

  flow.step('edit one pick during the game')
  const target = clicked[3]
  await page.getByRole('button', { name: new RegExp(`^${target.name}, ${target.side}, `) }).click()
  assert.equal(await activeName(page), target.name, 'Clicking a card must select that player')
  await clickHero(page, 'Zuka')
  const edited = clicked.map((c) => (c === target ? { ...c, hero: 'Zuka' } : c))
  await until(() => readCards(page), (rows) => rows.find((r) => r.name === target.name)?.hero === 'Zuka', 'Edited pick must show')
  sameRows(await readCards(page), edited, 'Editing one pick must change only that pick')
  assert.equal(await sceneNow(overlay), 'BLANK', 'Editing a pick must not air anything')

  flow.step('result frame and winner')
  const dialog = await openResult(page)
  await waitScene(overlay, 'RESULT_FRAME:pending')
  await flow.shot(page, 'result-form')
  await saveResultOnAir(flow, page, overlay, { winner: RED, dialog })
  await flow.shot(overlay, 'overlay-result')

  flow.step('reload after the result airs nothing and stays non-blank')
  const beforeResultReload = await published(page)
  await reloadAll(page, overlay)
  await until(() => sceneNow(overlay), (v) => /^RESULT_FRAME:.*_won:red$/.test(v), 'Overlay must show the result again after a reload')
  await page.waitForTimeout(3000)
  assert.deepEqual(await published(page), beforeResultReload, 'Reloading after the result must air nothing')
  assert.match(await sceneNow(overlay), /^RESULT_FRAME:.*_won:red$/)

  flow.step('history has the picks and they are locked')
  const history = await readHistory(page, 1)
  assert.ok(history.winner?.includes(`${RED} thắng`), `History must show the winner, got ${history.winner}`)
  sameRows(history.rows, edited, 'History must keep the declared heroes and lanes')
  await assertLocked(page)

  flow.step('Giữ đội, chơi tiếp')
  await btn(page, 'Giữ đội, chơi tiếp').click()
  await btn(page, 'Bắt đầu trận').waitFor()
  await waitScene(overlay, 'WAITING')
  await startGame(page)
  await waitScene(overlay, 'DRAFT_FRAME')
  await assertPickerFocused(flow, page, 'After starting the second game')
  const second = await readCards(page)
  const teams = (rows) => byName(rows).map((r) => `${r.name}/${r.side}`)
  assert.deepEqual(teams(second), teams(clicked), 'Giữ đội must keep both teams')
  assert.ok(second.every((r) => !r.hero), 'A new game must start without heroes')

  flow.step('Đổi người')
  await saveResultOnAir(flow, page, overlay, { winner: BLUE })
  await page.getByRole('button', { name: /^Đổi người/ }).click()
  await btn(page.getByRole('dialog'), 'Đổi người').click()
  await btn(page, 'Bắt đầu trận').waitFor()
  await waitScene(overlay, 'WAITING')
  await startGame(page)
  await waitScene(overlay, 'DRAFT_FRAME')
  const third = (await readCards(page)).map((r) => r.name)
  assert.equal(third.length, 10)
  const waited = [...Array(10)].map((_, i) => `Người ${i + 1}`).filter((n) => !clicked.some((c) => c.name === n))
  assert.ok(waited.length > 0 && waited.every((n) => third.includes(n)), `Waiting player ${waited} must play next, got ${third}`)
}

async function flowBC(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng khai thiếu')
  const overlay = await connectOverlay(flow, page)
  await waitScene(overlay, 'WAITING')
  await splitTeams(page)

  flow.step('B: no declaration saves as before')
  await startGame(page)
  await waitScene(overlay, 'DRAFT_FRAME')
  const plain = await openResult(page)
  assert.equal(await plain.getByText(/chưa khai/).count(), 0, 'No declaration must show no warning')
  assert.equal(await btn(plain, 'Khai tiếp').count(), 0, 'No declaration must not offer Khai tiếp')
  await saveResultOnAir(flow, page, overlay, { winner: BLUE, dialog: plain })
  const first = await readHistory(page, 1)
  assert.ok(first.winner?.includes(`${BLUE} thắng`), `History must show ${BLUE}, got ${first.winner}`)
  assert.equal(first.rows.length, 10)
  assert.ok(first.rows.every((r) => !r.hero && !r.lane), 'Undeclared game must have no hero or lane')

  flow.step('C: partial declaration shows both exits')
  await btn(page, 'Giữ đội, chơi tiếp').click()
  await btn(page, 'Bắt đầu trận').waitFor()
  await startGame(page)
  await waitScene(overlay, 'DRAFT_FRAME')
  const clicked = await declare(page, 4, { lanes: true })
  const partial = await openResult(page)
  await partial.getByText('Còn 6 người chưa khai', { exact: true }).waitFor()
  await btn(partial, 'Bỏ khai báo và lưu kết quả').waitFor()
  await waitScene(overlay, 'RESULT_FRAME:pending')
  await flow.shot(page, 'partial-form')

  flow.step('C: Khai tiếp returns to the picker')
  await btn(partial, 'Khai tiếp').click()
  await partial.waitFor({ state: 'hidden' })
  await assertPickerFocused(flow, page, 'After Khai tiếp')
  await waitScene(overlay, 'BLANK')
  sameRows((await readCards(page)).filter((r) => r.hero), clicked, 'Khai tiếp must keep the four picks')

  flow.step('C: Bỏ khai báo saves the chosen winner')
  await saveResultOnAir(flow, page, overlay, { winner: RED, submit: 'Bỏ khai báo và lưu kết quả' })
  const second = await until(
    async () => {
      const games = [await readHistory(page, 2, 0), await readHistory(page, 2, 1)]
      return games.filter((g) => g.winner?.includes(`${RED} thắng`))
    },
    (games) => games.length === 1,
    'Exactly one of the two games must be won by Đội Đỏ',
  )
  assert.ok(second[0].rows.every((r) => !r.hero && !r.lane), 'Discarded declaration must not reach the history')
}

async function flowD(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng BO3', { bo: 3 })
  const overlay = await connectOverlay(flow, page)
  await waitScene(overlay, 'WAITING')
  await splitTeams(page)

  let lanes = null
  const games = [
    { winner: BLUE, before: [0, 0], after: '1–0' },
    { winner: RED, before: [1, 0], after: '1–1' },
    { winner: BLUE, before: [1, 1], after: '2–1', series: true },
  ]
  for (const [i, game] of games.entries()) {
    const no = i + 1
    flow.step(`game ${no}: draft frame`)
    await startGame(page)
    await waitScene(overlay, 'DRAFT_FRAME')
    await until(() => overlayText(overlay), (t) => t.includes(`VÁN ${no} / BO3`), `Draft frame must be for game ${no}`)
    assert.deepEqual((await overlay.locator('.obss-cx-wins').allTextContents()).map(Number), game.before, `Draft score of game ${no}`)

    flow.step(`game ${no}: declare`)
    const clicked = await declare(page, 10, { lanes: no === 1, heroShift: i })
    const cards = await readCards(page)
    sameRows(cards.map((c) => ({ ...c, lane: null })), clicked.map((c) => ({ ...c, lane: null })), `Heroes of game ${no}`)
    const laneOf = Object.fromEntries(cards.map((c) => [c.name, c.lane]))
    if (lanes) assert.deepEqual(laneOf, lanes, `Game ${no} must carry over the lanes of the previous game`)
    lanes = laneOf
    await waitSaved(page, 10)

    flow.step(`game ${no}: lineup`)
    await ensureAdvanced(page)
    await btn(page, 'Phát đội hình').click()
    await waitScene(overlay, 'LINEUP')
    sameRows(await readLineup(overlay), cards, `LINEUP of game ${no}`)
    const text = await overlayText(overlay)
    assert.ok(text.includes(`VÁN ${no} / BO3`), `LINEUP must be for game ${no}`)
    assert.match(text, new RegExp(game.before.join('\\s*–\\s*')), `LINEUP score of game ${no}`)

    flow.step(`game ${no}: result`)
    await saveResultOnAir(flow, page, overlay, { winner: game.winner, series: game.series, score: game.after })
    assert.ok((await resultRegion(page).innerText()).includes(game.after), `Room must show ${game.after}`)
    await flow.shot(overlay, `overlay-result-${no}`)
    if (!game.series) {
      flow.step(`after game ${no}: Ván tiếp theo`)
      await btn(page, 'Ván tiếp theo').click()
      await btn(page, 'Bắt đầu trận').waitFor()
      await waitScene(overlay, 'WAITING')
      await until(() => overlayText(overlay), (t) => t.includes(`VÁN ${no + 1}`), `Waiting scene must be for game ${no + 1}`)
    }
  }
  await page.getByRole('heading', { name: `${BLUE} thắng chung cuộc` }).waitFor()
  await btn(page, 'Ván tiếp theo').waitFor({ state: 'hidden' })
}

async function flowE(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng người xem')
  const overlay = await connectOverlay(flow, page)
  await waitScene(overlay, 'WAITING')
  await splitTeams(page)
  await startGame(page)
  await waitScene(overlay, 'DRAFT_FRAME')
  const clicked = await declare(page, 10, { lanes: true })
  await waitSaved(page, 10)

  flow.step('viewer is read only')
  const viewer = await flow.newPage('viewer')
  await viewer.addInitScript(() => sessionStorage.setItem('customaov.mockRole', 'user'))
  await viewer.goto(page.url(), { waitUntil: 'networkidle' })
  const assertReadOnly = async () => {
    await viewer.getByText('10/10 đã xếp', { exact: true }).waitFor()
    sameRows(await readCards(viewer, 'group'), clicked, 'Viewer must see the declared lineup')
    await assertLocked(viewer)
    for (const name of ['Phát đội hình', 'Phát lại', 'Hiện game', 'Nhập kết quả', 'Xóa hết', 'Tướng ngẫu nhiên']) {
      assert.equal(await btn(viewer, name).count(), 0, `Viewer must not see ${name}`)
    }
    assert.equal(await viewer.getByText(/Trình chiếu OBS/).count(), 0, 'Viewer must not see the OBS bar')
  }
  await assertReadOnly()
  await flow.shot(viewer, 'viewer', { fullPage: true })
  await page.bringToFront()

  flow.step('reload with the draft frame on air')
  const onAir = await published(page)
  await reloadAll(page, viewer, overlay)
  await waitScene(overlay, 'DRAFT_FRAME')
  await assertReadOnly()
  await page.waitForTimeout(4000)
  assert.deepEqual(await published(page), onAir, 'Reloading must not publish while the draft frame is on air')

  flow.step('reload with nothing on air')
  await hideToGame(page, overlay)
  const hidden = await published(page)
  await reloadAll(page, viewer, overlay)
  await page.getByText('10/10 đã xếp', { exact: true }).waitFor()
  await page.waitForTimeout(4000)
  assert.deepEqual(await published(page), hidden, 'Reloading must not publish after Hiện game')
  assert.equal(await sceneNow(overlay), 'BLANK', 'Overlay must stay empty after every page reloads')
}

async function assertNoOverflow(flow, page, name) {
  const wide = []
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    // Two frames let the layout settle at the new width.
    const over = await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.documentElement.scrollWidth - innerWidth)))),
    )
    if (over > 0) wide.push(`${width}: +${over}px`)
    await flow.shot(page, `${name}-${width}`, { fullPage: true })
  }
  assert.deepEqual(wide, [], `No horizontal overflow allowed in ${name}`)
}

async function flowF(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng đủ cỡ màn hình')
  await splitTeams(page)
  flow.step('start on a phone')
  await page.setViewportSize({ width: 390, height: 844 })
  await startGame(page)
  await assertPickerFocused(flow, page, 'After Bắt đầu trận at 390')
  flow.step('empty lineup')
  await assertNoOverflow(flow, page, 'empty')
  flow.step('partial lineup and form')
  await declare(page, 5)
  await assertNoOverflow(flow, page, 'partial')
  const dialog = await openResult(page)
  await assertNoOverflow(flow, page, 'partial-form')
  await btn(dialog, 'Khai tiếp').click()
  await dialog.waitFor({ state: 'hidden' })
  flow.step('full lineup')
  await declare5More(page)
  await assertNoOverflow(flow, page, 'full')
  await waitSaved(page, 10)
  const viewer = await flow.newPage('viewer')
  await viewer.addInitScript(() => sessionStorage.setItem('customaov.mockRole', 'user'))
  await viewer.goto(page.url(), { waitUntil: 'networkidle' })
  await viewer.getByText('10/10 đã xếp', { exact: true }).waitFor()
  await assertNoOverflow(flow, viewer, 'viewer')
}

async function declare5More(page) {
  for (let i = 5; i < 10; i += 1) {
    await clickHero(page, HEROES[i])
    await page.getByText(`${i + 1}/10 đã xếp`, { exact: true }).waitFor()
  }
}

async function flowG(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng tắt cờ OBS v2')
  await splitTeams(page)
  await startGame(page)
  await assertPickerFocused(flow, page, 'After Bắt đầu trận with the flag off')
  const clicked = await declare(page, 10, { lanes: true })
  assert.equal(await btn(page, 'Phát đội hình').count(), 0, 'Flag off must have no Phát đội hình')
  flow.step('save result')
  await submitResult(page, await openResult(page), RED)
  const history = await readHistory(page, 1)
  assert.ok(history.winner?.includes(`${RED} thắng`))
  sameRows(history.rows, clicked, 'History must keep the declared heroes and lanes')
}

async function flowH(flow) {
  const page = await flow.newPage('host')
  await createRoom(flow, page, 'Phòng cấm chọn quốc tế', { bo: 3 })
  await splitTeams(page)
  await startGame(page)

  flow.step('game 1: switch visible, off by default, declare distinct teams')
  const sw = page.getByRole('switch', { name: 'Cấm chọn quốc tế' })
  await sw.waitFor()
  assert.equal(await sw.isChecked(), false, 'Global ban switch must be off by default')
  const heroesA = ['Heino', 'Krixi', 'Yorn', 'Violet', 'Valhein']
  const heroesB = ['Alice', 'Thane', 'Mina', 'Zuka', 'Nakroth']
  const g1Order = [...heroesA, ...heroesB]
  for (let i = 0; i < g1Order.length; i += 1) {
    await clickHero(page, g1Order[i])
    await page.getByText(`${i + 1}/10 đã xếp`, { exact: true }).waitFor()
  }
  await waitSaved(page, 10)
  await submitResult(page, await openResult(page), BLUE)
  await btn(page, 'Ván tiếp theo').click()
  await btn(page, 'Bắt đầu trận').waitFor()
  await startGame(page)

  flow.step('game 2: pre-pick conflict then enable global ban')
  const firstPlayer = await activeName(page)
  await clickHero(page, 'Heino')
  await page.getByText('1/10 đã xếp', { exact: true }).waitFor()
  await sw.click()
  assert.equal(await sw.isChecked(), true, 'Global ban switch must turn on')
  assert.equal(await page.getByText('1/10 đã xếp', { exact: true }).count(), 1, 'Conflicting pre-pick must not be deleted')
  const firstCard = page.getByRole('button', { name: new RegExp(`^${firstPlayer}, ${BLUE}, `) })
  await firstCard.getByText('Đã dùng ván 1', { exact: true }).waitFor()

  flow.step('game 2: same-team heroes disabled, opponent heroes enabled, Enter skips disabled')
  const grid = page.getByRole('group', { name: 'Danh sách tướng' })
  const krixiBtn = grid.getByRole('button', { name: 'Krixi, Đã dùng ván 1', exact: true })
  assert.equal(await krixiBtn.isDisabled(), true, 'Team A game 1 hero must be disabled')
  assert.equal(await btn(grid, 'Alice').isDisabled(), false, 'Opponent game 1 hero must stay available')
  const search = page.getByRole('searchbox', { name: 'Tìm tướng' })
  await search.fill('Krixi')
  await search.press('Enter')
  await page.getByText('1/10 đã xếp', { exact: true }).waitFor()
  await search.fill('')
  await page.getByRole('list', { name: `Tướng đã dùng của ${BLUE}` }).getByText('Heino').waitFor()
  await page.getByRole('list', { name: `Tướng đã dùng của ${RED}` }).getByText('Alice').waitFor()

  flow.step('game 2: screenshots and zero overflow at 1280 and 390')
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const over = await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.documentElement.scrollWidth - innerWidth)))),
    )
    assert.ok(over <= 0, `Global ban room overflows by ${over}px at ${width}`)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)))
    })
    await flow.shot(page, `global-ban-${width}`, { fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  flow.step('game 2: random heroes excludes used heroes per side and switch persists on reload')
  await btn(page, 'Tướng ngẫu nhiên').click()
  await btn(page.getByRole('dialog'), 'Chọn ngẫu nhiên').click()
  await page.getByText('10/10 đã xếp', { exact: true }).waitFor()
  await waitSaved(page, 10)
  const cards = await readCards(page)
  const g2A = cards.filter((c) => c.side === BLUE).map((c) => c.hero)
  const g2B = cards.filter((c) => c.side === RED).map((c) => c.hero)
  for (const h of heroesA) assert.ok(!g2A.includes(h), `Team A random hero must exclude ${h}`)
  for (const h of heroesB) assert.ok(!g2B.includes(h), `Team B random hero must exclude ${h}`)

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByText('10/10 đã xếp', { exact: true }).waitFor()
  assert.equal(await page.getByRole('switch', { name: 'Cấm chọn quốc tế' }).isChecked(), true, 'Global ban switch must persist after reload')
  await submitResult(page, await openResult(page), BLUE)
}

const FLOWS = [
  ['A', URL_V2, 'Đủ luồng: Phòng chờ, khung thi đấu, khai 10 người, tải lại, đội hình 30 giây, sửa, kết quả, lịch sử, giữ đội, đổi người', flowA],
  ['BC', URL_V2, 'Không khai lưu như cũ; khai thiếu có hai lối ra, Khai tiếp và Bỏ khai báo đúng', flowBC],
  ['D', URL_V2, 'BO3 tới ván 3: đường ván trước, cảnh và tỷ số từng ván', flowD],
  ['E', URL_V2, 'Người xem chỉ đọc; tải lại mọi trang không phát gì', flowE],
  ['F', URL_V2, '390/768/1280/1440 không tràn ngang; bắt đầu trận ở 390 thấy bộ chọn', flowF],
  ['G', URL_OFF, 'Tắt cờ OBS v2: khai báo, kết quả và lịch sử vẫn đúng, không có nút phát', flowG],
  ['H', URL_V2, 'BO3 cấm chọn quốc tế: khóa tướng đội mình, giữ đối thủ, cảnh báo chọn trước, ngẫu nhiên loại trừ, 390/1280', flowH],
]

const only = process.argv.slice(2)
const selected = FLOWS.filter(([id]) => only.length === 0 || only.includes(id))
const t0 = Date.now()
const servers = []
let browser

try {
  assert.ok(selected.length > 0, `Unknown flow: ${only.join(', ')}`)
  const needV2 = selected.some(([, url]) => url === URL_V2)
  const needOff = selected.some(([, url]) => url === URL_OFF)
  const ready = []
  if (needV2) {
    const s = startVite(PORT_V2, true)
    servers.push(s)
    ready.push(waitForServer(s, `${URL_V2}/overlay`))
  }
  if (needOff) {
    const s = startVite(PORT_OFF, false)
    servers.push(s)
    ready.push(waitForServer(s, `${URL_OFF}/rooms`))
  }
  await Promise.all(ready)
  browser = await chromium.launch({ channel: CHANNEL, headless: true })
  await Promise.all([...(needV2 ? [warmUp(browser, URL_V2)] : []), ...(needOff ? [warmUp(browser, URL_OFF)] : [])])
  const queue = [...selected]
  const results = []
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) results.push(await runFlow(browser, ...next))
  }
  await Promise.all(Array.from({ length: MAX_PARALLEL }, worker))
  results.sort((a, b) => a.id.localeCompare(b.id))
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.id}] ${r.seconds}s ${r.detail}`)
  const passed = results.filter((r) => r.ok).length
  console.log(`Saved results watched on the overlay: ${resultChecks}, empty repaints at the swap: ${swapGaps.join(', ') || 'none'} (ms)`)
  console.log(`SUMMARY: ${passed}/${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  if (passed !== results.length) process.exitCode = 1
} finally {
  if (browser) await browser.close()
  await Promise.all(servers.map(stopProcess))
}
