// Quick Pick in the tournament room (Mock mode, Edge): declare -> air -> result -> next game, two matches on one channel.
// Usage: node scripts/e2e-quick-pick-cup.mjs   (starts and stops its own Vite servers on 5187 and 5188)
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const WEB_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SHOTS_DIR = resolve(WEB_DIR, '.shots-obs/e2e-quick-pick-cup')
// No HMR and no watcher: a source edit by someone else must not reload the page in the middle of a flow.
const VITE_SERVER = `
import { createServer } from 'vite'
const server = await createServer({
  mode: 'mock',
  server: { host: '127.0.0.1', port: Number(process.argv[1]), strictPort: true, hmr: false, watch: null },
})
await server.listen()
`
const PORT_ON = Number(process.env.E2E_PORT_ON || 5187)
const PORT_OFF = Number(process.env.E2E_PORT_OFF || 5188)
const CHANNEL = process.env.E2E_CHANNEL || 'msedge'
const URL_ON = `http://127.0.0.1:${PORT_ON}`
const URL_OFF = `http://127.0.0.1:${PORT_OFF}`

const EVENT = 'Đại chiến hai miền'
const ORGANIZER = 'a-linh'
const PLAYER = 'a-minz'
const OUTSIDER = 'suthy'
const LANES = ['Caesar', 'Rừng', 'Giữa', 'Rồng', 'Trợ thủ']
const LANE_KEYS = ['top', 'jungle', 'mid', 'adc', 'support']
const HEROES_G1 = ['Florentino', 'Nakroth', 'Tulen', 'Violet', 'Alice']
const HEROES_G2 = ['Alice', 'Violet', 'Tulen', 'Nakroth', 'Florentino']
// A tournament never lets both teams hold the same hero, so the other team has its own five.
const RED_G1 = ['Omen', 'Murad', 'Krixi', 'Yorn', 'Mina']
const RED_G2 = ['Mina', 'Yorn', 'Krixi', 'Murad', 'Omen']
const WIDTHS = [390, 768, 1280, 1440]
const PARALLEL = 4
const DESKTOP = { width: 1440, height: 960 }

mkdirSync(SHOTS_DIR, { recursive: true })

function startVite(port, v2) {
  return spawn(process.execPath, ['--input-type=module', '-e', VITE_SERVER, String(port)], {
    cwd: WEB_DIR,
    env: { ...process.env, VITE_DATA_SOURCE: 'mock', VITE_BROADCAST_V2: v2 ? '1' : '' },
    stdio: 'ignore',
  })
}

async function waitForServer(url, child) {
  const end = Date.now() + 30_000
  while (Date.now() < end) {
    // A busy port makes --strictPort exit; never test against someone else's server.
    if (child.exitCode !== null) throw new Error(`Vite for ${url} exited (${child.exitCode}); is the port busy?`)
    try {
      if ((await fetch(url)).ok) return
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`No server on ${url}`)
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else child.kill('SIGTERM')
}

async function until(read, message, timeout = 12_000) {
  const end = Date.now() + timeout
  let last
  for (;;) {
    last = await read()
    if (last) return last
    if (Date.now() > end) throw new Error(`Timed out: ${message}`)
    await new Promise((r) => setTimeout(r, 100))
  }
}

const sessions = new Map()

async function createSession(browser, label, persona = ORGANIZER) {
  const context = await browser.newContext({ viewport: DESKTOP })
  context.setDefaultTimeout(25_000)
  await context.addInitScript((id) => {
    // about:blank has no storage; only the app origin needs the Mock session.
    if (location.origin === 'null') return
    localStorage.setItem('customaov.mockLoggedIn', '1')
    sessionStorage.setItem('customaov.mockRole', 'admin')
    sessionStorage.setItem('customaov.streamer', 'off')
    if (!localStorage.getItem('customaov.community-persona')) localStorage.setItem('customaov.community-persona', id)
  }, persona)
  const problems = []
  const dialogs = []
  await context.route(/supabase\.(co|in)/, (route) => {
    problems.push(`${label} Supabase request: ${route.request().url()}`)
    return route.abort()
  })
  context.on('page', (page) => {
    page.on('pageerror', (e) => problems.push(`${label} pageerror: ${e.stack ?? e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`${label} console.error: ${m.text()}`)
    })
    page.on('dialog', (d) => {
      dialogs.push(d.message())
      void d.accept()
    })
  })
  const session = { context, problems, dialogs, label }
  sessions.set(label, session)
  return session
}

const shoot = (page, name) => page.screenshot({ path: resolve(SHOTS_DIR, `${name}.png`), fullPage: true })
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const lineup = (page) => page.getByRole('region', { name: 'Đường và tướng' })
const airButton = (page) => page.getByRole('button', { name: /^(Phát đội hình|Phát lại)$/ })

async function openAdvanced(page) {
  const summary = page.getByText('Nâng cao · Quản lý nguồn OBS', { exact: true })
  if ((await summary.count()) === 0) return
  const open = await summary.evaluate((el) => Boolean(el.closest('details')?.open))
  if (!open) await summary.click()
}

async function openRoom(session, origin, node, bestOf) {
  const page = await session.context.newPage()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${origin}/tournaments`)
  await page.getByRole('link', { name: new RegExp(EVENT) }).first().click()
  await page.getByRole('heading', { level: 1, name: EVENT }).waitFor()
  await page.goto(`${page.url().split('?')[0]}?view=bracket`)
  const match = page.getByRole('button', { name: new RegExp(`· ${node} · BO`) }).first()
  await match.click()
  if (bestOf) {
    await page.getByLabel('Thể thức trận').selectOption(String(bestOf))
    await button(page, 'Lưu lịch và thể thức').click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: new RegExp(`· ${node} · BO${bestOf}`) }).first().click()
  }
  await button(page.getByRole('dialog'), 'Mở phòng đấu').click()
  const lock = page.getByRole('dialog',{name:'Mở phòng và khóa sơ đồ toàn giải?'})
  await Promise.race([lock.waitFor(), page.waitForURL(/\/rooms\//)])
  if (await lock.isVisible()) {
    assert.equal(await lock.count(),1)
    session.dialogs.push('Khóa toàn giải')
    await button(lock,'Mở phòng và khóa').click()
  }
  await page.waitForURL(/\/rooms\//)
  await page.getByLabel('Đội a vị trí 1').waitFor()
  return page
}

/** Fills empty starter slots, saves when needed and starts the game. */
async function startGame(page, gameNo) {
  await page.getByLabel('Đội a vị trí 1').waitFor()
  for (const side of ['a', 'b']) {
    for (let slot = 1; slot <= 5; slot++) {
      const select = page.getByLabel(`Đội ${side} vị trí ${slot}`)
      if (await select.inputValue()) continue
      const taken = await Promise.all([1, 2, 3, 4, 5].map((s) => page.getByLabel(`Đội ${side} vị trí ${s}`).inputValue()))
      const ids = await select.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean))
      await select.selectOption(ids.find((id) => !taken.includes(id)))
    }
  }
  const start = button(page, 'Bắt đầu ván')
  if (await start.isDisabled()) await button(page, 'Lưu đội hình').click()
  await start.click()
  await page.getByRole('heading', { level: 2, name: `Ván ${gameNo}`, exact: true }).waitFor()
  await lineup(page).getByText('0/10 đã xếp').waitFor()
}

/** Reads the ten cards: "<name>, <team>, <lane>, <hero>". */
async function readCards(page, readOnly = false) {
  const labels = await lineup(page)
    .getByRole('listitem')
    .getByRole(readOnly ? 'group' : 'button', { name: /, (Caesar|Rừng|Giữa|Rồng|Trợ thủ|chưa chọn đường), / })
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label')))
  return labels.map((label) => {
    const [name, team, lane, hero] = label.split(', ')
    return { name, team, lane, hero }
  })
}

const countText = (page, n) => lineup(page).getByText(`${n}/10 đã xếp`, { exact: true }).waitFor()

async function pickHero(page, hero) {
  const section = lineup(page)
  await section.getByRole('searchbox', { name: 'Tìm tướng' }).fill(hero)
  await section.getByRole('group', { name: 'Danh sách tướng' }).getByRole('button', { name: hero, exact: true }).click()
}

async function declare(page, heroes, from = 0) {
  for (let i = from; i < heroes.length; i++) {
    await pickHero(page, heroes[i])
    await countText(page, i + 1)
  }
}

const waitSaved = (page) =>
  until(async () => {
    const id = page.url().split('/rooms/')[1].split(/[?#]/)[0]
    const saved = await page.evaluate((roomId) => {
      const find = (x) => {
        if (!x || typeof x !== 'object') return null
        if (x.room_id === roomId && x.active_game) return x.active_game
        for (const v of Object.values(x)) {
          const hit = find(v)
          if (hit) return hit
        }
        return null
      }
      return (find(JSON.parse(localStorage.getItem('customaov.competition.v1')))?.game.assignments ?? [])
        .filter((a) => a.hero && a.lane)
    }, id)
    const cards = (await readCards(page)).filter((c) => LANES.includes(c.lane))
    const stored = saved.map((a) => `${a.hero}·${LANES[LANE_KEYS.indexOf(a.lane)]}`).sort()
    return JSON.stringify(stored) === JSON.stringify(cards.map((c) => `${c.hero}·${c.lane}`).sort())
  }, 'declaration stored')

async function confirmResult(page, team) {
  await page.getByLabel('Đội thắng').selectOption({ label: team })
  await button(page, 'Xác nhận kết quả').click()
  const dialog = page.getByRole('dialog').filter({hasText:/Xác nhận đội thắng|Bỏ khai báo và lưu kết quả/})
  await dialog.waitFor()
  const accept = button(dialog,'Xác nhận đội thắng')
  if (await accept.isVisible()) {
    assert.equal(await dialog.getByRole('heading').innerText(), 'Xác nhận ' + team + ' thắng ván này?')
    await accept.click()
  }
}

async function openPanel(page) {
  await openAdvanced(page)
  const panel = page.getByRole('region', { name: 'Điều khiển trình chiếu OBS' })
  if (!(await panel.isVisible())) await page.getByRole('button', { name: /Trình chiếu OBS/ }).first().click()
  await panel.getByRole('tab', { name: 'Điều khiển', exact: true }).waitFor()
  return panel
}

async function openOverlay(session, page, origin) {
  const panel = await openPanel(page)
  await panel.getByRole('tab', { name: 'Cài đặt OBS' }).click()
  await button(panel, 'Tạo link').click()
  const show = button(panel, 'Hiện link')
  const link = panel.getByText(new RegExp(`${origin}/overlay#[0-9a-f-]{36}`)).first()
  await show.or(link).first().waitFor()
  if (await show.isVisible()) await show.click()
  const url = (await link.textContent()).match(/http\S+\/overlay#[0-9a-f-]{36}/)[0]
  await panel.getByRole('tab', { name: 'Điều khiển', exact: true }).click()
  const overlay = await session.context.newPage()
  await overlay.setViewportSize({ width: 1920, height: 1080 })
  await overlay.goto(url)
  await overlay.waitForFunction(() => document.querySelector('main'))
  // Every state the viewer could have seen, so a short wrong flash is caught too.
  await overlay.evaluate(() => {
    window.__seen = []
    const note = () => {
      const scene = document.querySelector('[data-scene]')
      const text = scene ? `${scene.getAttribute('data-scene')}|${scene.textContent}` : 'EMPTY'
      if (window.__seen.at(-1)?.text !== text) window.__seen.push({ text, at: performance.now() })
    }
    note()
    new MutationObserver(note).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true })
  })
  await page.bringToFront()
  return overlay
}

const overlayScene = (overlay, scene) =>
  overlay.waitForFunction((s) => document.querySelector('[data-scene]')?.getAttribute('data-scene') === s, scene, { timeout: 12_000 })

async function shootOverlay(overlay, name) {
  await overlay.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)))
  })
  await overlay.screenshot({ path: resolve(SHOTS_DIR, `${name}.png`) })
}

const readOverlayLineup = (overlay) =>
  overlay.evaluate(() => {
    const text = (s) => document.querySelector(s)?.textContent ?? null
    const side = (s) =>
      [...document.querySelectorAll(`.obss-ln-over .obss-lr--${s}`)].map((row, i) => ({
        name: row.querySelector('b').textContent,
        hero: row.querySelector('.obss-lr-text span').textContent,
        lane: document.querySelectorAll('.obss-ln-over .obss-lo-lane')[i].textContent,
      }))
    return {
      event: text('.obss-lh-event'),
      blueTeam: text('.obss-lh-team--blue .obss-lh-name'),
      redTeam: text('.obss-lh-team--red .obss-lh-name'),
      header: text('.obss-lh-row'),
      tag: text('.obss-lh-tag'),
      blue: side('blue'),
      red: side('red'),
    }
  })

async function assertOverlayLineup(overlay, page, { teams, score, tag, visible = true }) {
  await overlayScene(overlay, 'LINEUP')
  const cards = await readCards(page)
  const shown = await readOverlayLineup(overlay)
  const expected = (team) =>
    LANES.map((lane) => cards.find((c) => c.team === team && c.lane === lane)).map(({ name, hero, lane }) => ({ name, hero, lane }))
  assert.equal(shown.event, EVENT)
  assert.deepEqual([shown.blueTeam, shown.redTeam], teams, 'Overlay team names')
  assert.match(shown.header.replace(/\s/g, ''), new RegExp(`${score[0]}\\D*${score[1]}`), `Overlay score ${score.join('-')}`)
  assert.equal(shown.tag, tag, 'Overlay game number')
  assert.deepEqual(shown.blue, expected(teams[0]), 'Overlay blue players, heroes and lanes')
  assert.deepEqual(shown.red, expected(teams[1]), 'Overlay red players, heroes and lanes')
  if (!visible) return
  // The rows are always in the DOM; the viewer only sees them once the overview has faded in.
  await overlay.waitForFunction(() => {
    const rows = [...document.querySelectorAll('.obss-ln-over .obss-lr b, .obss-ln-over .obss-lo-lane span')]
    return rows.length === 15 && rows.every((row) => row.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      (() => { let o = 1; for (let n = row; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o > 0.95 })())
  }, null, { timeout: 25_000 })
}

async function airLineup(page) {
  await openAdvanced(page)
  const air = airButton(page)
  await until(() => air.isEnabled(), 'air button enabled')
  await air.click()
  await page.getByText('Đội hình đang lên sóng').waitFor()
}

const airReason = async (page) => {
  await openAdvanced(page)
  return airButton(page).evaluate((b) => (b.disabled ? document.getElementById(b.getAttribute('aria-describedby'))?.textContent ?? '' : null))
}

async function assertNoOverflow(page, name) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 960 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (width === 390 || width === 1440) await shoot(page, `${name}-${width}`)
    assert.ok(over <= 0, `${name}: page overflows by ${over}px at ${width}`)
  }
  await page.setViewportSize(DESKTOP)
}

/** Finished game: closed <details>, ten read-only rows, both sides. */
async function assertFinishedGame(page, title, rows) {
  const item = page.getByRole('group').filter({ has: page.getByText(title, { exact: true }) }).last()
  await page.getByText(title, { exact: true }).click()
  await item.getByRole('heading', { name: 'Bên xanh' }).waitFor()
  await item.getByRole('heading', { name: 'Bên đỏ' }).waitFor()
  assert.equal(await item.locator('button, select, input').count(), 0, `${title} must be read only`)
  const text = await item.innerText()
  for (const row of rows) assert.ok(text.includes(row), `${title} should show "${row}"`)
  return text
}

// A: full round trip with the overlay open.
async function flowA(browser) {
  const session = await createSession(browser, 'A')
  const page = await openRoom(session, URL_ON, 'W1-1')
  assert.equal(session.dialogs.length, 1, 'First room locks the bracket after one confirmation')
  const overlay = await openOverlay(session, page, URL_ON)
  await startGame(page, 1)
  const teams = [...new Set((await readCards(page)).map((c) => c.team))]
  assert.equal(teams.length, 2)
  await overlayScene(overlay, 'DRAFT_FRAME')

  await declare(page, [...HEROES_G1, ...RED_G1])
  // Swap two lanes by hand, so carried lanes cannot be mistaken for automatic ones.
  const first = (await readCards(page))[0]
  await lineup(page).getByRole('button', { name: new RegExp(`^${first.name}, `) }).click()
  const other = first.lane === 'Giữa' ? 'Rồng' : 'Giữa'
  await lineup(page).getByRole('group', { name: `Chọn đường cho ${first.name}` }).getByRole('button', { name: other, exact: true }).click()
  const declared = await readCards(page)
  assert.equal(declared[0].lane, other)
  for (const team of teams) {
    assert.deepEqual(declared.filter((c) => c.team === team).map((c) => c.lane).sort(), [...LANES].sort(), `${team} has five lanes`)
  }
  await waitSaved(page)
  await page.reload()
  await countText(page, 10)
  assert.deepEqual(await readCards(page), declared, 'Reload keeps the ten declarations')
  await shoot(page, 'A1-declared-after-reload')

  await airLineup(page)
  await assertOverlayLineup(overlay, page, { teams, score: [0, 0], tag: 'VÁN 1 / BO5' })
  await shootOverlay(overlay, 'A2-overlay-lineup')

  await page.bringToFront()
  await overlay.evaluate(() => { window.__seen = [] })
  await confirmResult(page, teams[0])
  assert.deepEqual(session.dialogs,['Khóa toàn giải'], 'DOM confirmation only')
  await overlay.waitForFunction(() => document.querySelector('[data-result-status="game_won"]'), null, { timeout: 12_000 })
  const result = overlay.locator('[data-result-status="game_won"]')
  assert.equal(await result.getAttribute('data-winner'), 'blue')
  assert.ok((await result.innerText()).toLowerCase().includes(teams[0].toLowerCase()), 'Overlay names the winner')
  await shootOverlay(overlay, 'A3-overlay-result')
  // The result must stay: watch it for longer than three overlay polls (700 ms each).
  await page.waitForTimeout(2500)
  assert.equal(await result.count(), 1, 'Result stays on air')
  const seen = await overlay.evaluate(() => window.__seen)
  const saved = seen.findIndex((x) => x.text.startsWith('RESULT_FRAME') && x.text.includes('1–0'))
  assert.ok(saved >= 0 && !seen.slice(saved).some((x) => x.text === 'EMPTY'), 'Overlay never goes blank once the saved result is on')
  // Output.tsx clears the old scene while it preloads the next one, for at most 1500 ms.
  const gaps = seen.flatMap((x, i) => (x.text === 'EMPTY' && seen[i + 1] ? [seen[i + 1].at - x.at] : []))
  assert.ok(Math.max(0, ...gaps) < 1800, `Overlay stayed blank for ${Math.round(Math.max(0, ...gaps))} ms before the result`)

  await page.bringToFront()
  await assertFinishedGame(page, `Ván 1 · ${teams[0]} thắng`, declared.map((c) => `${c.hero} · ${c.lane}`))
  await startGame(page, 2)
  await declare(page, [...HEROES_G2, ...RED_G2])
  const second = await readCards(page)
  assert.deepEqual(second.map((c) => [c.name, c.lane]), declared.map((c) => [c.name, c.lane]), 'Game 2 carries the lanes of game 1')
  assert.deepEqual(second.map((c) => c.hero), [...HEROES_G2, ...RED_G2])
  await waitSaved(page)
  await airLineup(page)
  await assertOverlayLineup(overlay, page, { teams, score: [1, 0], tag: 'VÁN 2 / BO5', visible: false })
}

// B: partial declaration, both exits. Runs with the broadcast flag on and off.
async function flowB(browser, origin, tag) {
  const session = await createSession(browser, `B-${tag}`)
  const page = await openRoom(session, origin, 'W1-1')
  await startGame(page, 1)
  await openAdvanced(page)
  if (tag === 'on') await airButton(page).waitFor()
  else assert.equal(await airButton(page).count(), 0, 'No air button without the broadcast flag')
  await declare(page, HEROES_G1.slice(0, 4))
  const [team, otherTeam] = [...new Set((await readCards(page)).map((c) => c.team))]
  const before = await readCards(page)

  await confirmResult(page, otherTeam)
  const dialog = page.getByRole('dialog', { name: 'Còn 6 người chưa khai' })
  await dialog.waitFor()
  await shoot(page, `B1-dialog-${tag}`)
  await button(dialog, 'Khai tiếp').click()
  await dialog.waitFor({ state: 'hidden' })
  await until(() => lineup(page).evaluate((n) => n.contains(document.activeElement)), 'focus moves to the lineup')
  assert.deepEqual(await readCards(page), before, '"Khai tiếp" keeps what was declared')
  await declare(page, [...HEROES_G1, ...RED_G1], 4)
  const full = await readCards(page)
  await confirmResult(page, otherTeam)
  await assertFinishedGame(page, `Ván 1 · ${otherTeam} thắng`, full.map((c) => `${c.hero} · ${c.lane}`))

  await startGame(page, 2)
  await declare(page, HEROES_G2.slice(0, 3))
  const asked = session.dialogs.length
  await confirmResult(page, team)
  const again = page.getByRole('dialog', { name: 'Còn 7 người chưa khai' })
  await again.waitFor()
  await button(again, 'Bỏ khai báo và lưu kết quả').click()
  await again.waitFor({ state: 'hidden' })
  const text = await assertFinishedGame(page, `Ván 2 · ${team} thắng`, ['Tướng: Chưa có dữ liệu · Đường: Chưa có dữ liệu'])
  assert.equal(text.split('Tướng: Chưa có dữ liệu').length - 1, 10, 'All ten declarations of game 2 are dropped')
  assert.equal(session.dialogs.length, asked, 'No second confirmation after choosing in the dialog')
  await shoot(page, `B2-discarded-${tag}`)
}

// C: two matches of one tournament share one channel.
async function flowC(browser) {
  const session = await createSession(browser, 'C')
  const pageA = await openRoom(session, URL_ON, 'W1-1')
  const overlay = await openOverlay(session, pageA, URL_ON)
  await startGame(pageA, 1)
  const cardsA = await readCards(pageA)
  const namesA = cardsA.map((c) => c.name)
  const teamsA = [...new Set(cardsA.map((c) => c.team))]
  await overlayScene(overlay, 'DRAFT_FRAME')
  await overlay.waitForFunction((t) => t.every((x) => document.querySelector('[data-scene]').textContent.includes(x)), teamsA)
  const onAir = await overlay.locator('[data-scene]').textContent()
  const watch = () => overlay.evaluate(() => { window.__seen = [] })
  // Automatic scenes are sent within moments of a step; wait past three overlay polls before judging.
  const assertUntouched = async (when) => {
    await overlay.waitForTimeout(2500)
    assert.deepEqual(await overlay.evaluate(() => window.__seen), [], `Overlay changed by itself: ${when}`)
    assert.equal(await overlay.locator('[data-scene]').textContent(), onAir, `Overlay still shows match A: ${when}`)
  }

  await watch()
  const pageB = await openRoom(session, URL_ON, 'W1-2', 3)
  await startGame(pageB, 1)
  const cardsB = await readCards(pageB)
  const teamsB = [...new Set(cardsB.map((c) => c.team))]
  assert.equal(cardsB.length, 10)
  assert.deepEqual(cardsB.filter((c) => namesA.includes(c.name)), [], 'No player of A in room B')
  const reason = await until(() => airReason(pageB), 'air button of B blocked with a reason')
  assert.match(reason, /^(Bảng OBS đang chọn trận khác|Kênh đang phát trận khác)/)
  await shoot(pageB, 'C1-blocked')
  await confirmResult(pageB, teamsB[0])
  await pageB.getByText(`Ván 1 · ${teamsB[0]} thắng`, { exact: true }).waitFor()
  await startGame(pageB, 2)
  await declare(pageB, [...HEROES_G2, ...RED_G2])
  await waitSaved(pageB)

  const panel = await openPanel(pageB)
  if (/^Bảng OBS/.test((await airReason(pageB)) ?? '')) {
    await button(panel, 'Đổi trận').click()
    await pageB.getByRole('dialog', { name: 'Chọn trận để soạn' }).getByRole('button', { name: new RegExp(`${teamsB[0]} vs ${teamsB[1]}`) }).click()
    const confirm = pageB.getByRole('dialog', { name: `Đổi sang ${teamsB[0]} vs ${teamsB[1]}?` })
    await button(confirm, 'Đổi trận').click()
    await confirm.waitFor({ state: 'hidden' })
  }
  await until(async () => /^Kênh đang phát trận khác/.test((await airReason(pageB)) ?? ''), 'B still blocked while A is on air')
  // The recorder has been running since before B was opened, so one check covers every step above.
  await assertUntouched('opening B, playing a game of it, starting the next and choosing B in the panel')

  await panel.getByRole('radiogroup', { name: 'Chọn cảnh' }).getByRole('radio', { name: /Đội hình/ }).click()
  const publish = panel.getByRole('region', { name: 'Phát và ẩn' }).getByRole('button', { name: /^Phát / })
  await until(() => publish.isEnabled(), 'publish enabled for B')
  await publish.click()
  await assertOverlayLineup(overlay, pageB, { teams: teamsB, score: [1, 0], tag: 'VÁN 2 / BO3' })
  const shown = await overlay.locator('[data-scene]').textContent()
  for (const x of [...namesA, ...teamsA]) assert.ok(!shown.includes(x), `"${x}" of match A shown in match B`)
  await shootOverlay(overlay, 'C2-overlay-b')

  // The channel now belongs to B: A is blocked and silent, B drives it again.
  await pageA.bringToFront()
  await until(() => airReason(pageA), 'air button of A blocked after the handover')
  await pageB.bringToFront()
  await openAdvanced(pageB)
  await button(pageB, 'Hiện game').first().click()
  await overlay.waitForFunction(() => !document.querySelector('[data-scene]'), null, { timeout: 12_000 })
  await watch()
  await confirmResult(pageA, teamsA[0])
  await pageA.getByText(`Ván 1 · ${teamsA[0]} thắng`, { exact: true }).waitFor()
  await overlay.waitForTimeout(2500)
  assert.deepEqual(await overlay.evaluate(() => window.__seen.filter((x) => x.text !== 'EMPTY')), [], 'A no longer changes the overlay')
  await confirmResult(pageB, teamsB[1])
  await overlay.waitForFunction(() => document.querySelector('[data-result-status="game_won"]'), null, { timeout: 12_000 })
  assert.ok((await overlay.locator('[data-scene]').innerText()).toLowerCase().includes(teamsB[1].toLowerCase()), 'Result of B on air')
  await shootOverlay(overlay, 'C3-overlay-b-result')
}

// D: read-only viewers and forfeit. Runs with the broadcast flag on and off.
async function flowD(browser, origin, tag) {
  const session = await createSession(browser, `D-${tag}`)
  const page = await openRoom(session, origin, 'W1-1')
  await startGame(page, 1)
  await declare(page, [...HEROES_G1, ...RED_G1])
  await waitSaved(page)
  const cards = await readCards(page)
  const [team, otherTeam] = [...new Set(cards.map((c) => c.team))]
  const persona = page.getByLabel('Xem với tư cách')

  const assertNoHostControls = async (who) => {
    for (const name of ['Xác nhận kết quả', 'Xử thua', 'Lưu mã phòng', 'Phát đội hình']) {
      assert.equal(await button(page, name).count(), 0, `${who} must not see "${name}"`)
    }
    assert.equal(await page.getByLabel('Đội thắng').count(), 0, `${who} has no result form`)
    assert.equal(await page.getByRole('button', { name: /Trình chiếu OBS/ }).count(), 0, `${who} has no OBS panel`)
    assert.equal(await page.getByRole('searchbox', { name: 'Tìm tướng' }).count(), 0, `${who} has no hero picker`)
  }
  await persona.selectOption(PLAYER)
  await lineup(page).getByRole('listitem').getByRole('group').first().waitFor()
  await assertNoHostControls('player')
  assert.deepEqual(await readCards(page, true), cards, 'Player reads the same lineup')
  assert.equal(await lineup(page).getByRole('listitem').getByRole('button').count(), 0, 'Player cannot select a card')
  await shoot(page, `D1-player-${tag}`)
  await persona.selectOption(OUTSIDER)
  await page.getByText('Bạn không có quyền truy cập.').waitFor()
  assert.equal(await lineup(page).count(), 0, 'Outsider sees no lineup')
  await assertNoHostControls('outsider')
  await shoot(page, `D2-outsider-${tag}`)

  await page.evaluate((id) => localStorage.setItem('customaov.community-persona', id), ORGANIZER)
  await page.reload()
  await confirmResult(page, team)
  await page.getByText(`Ván 1 · ${team} thắng`, { exact: true }).waitFor()
  await startGame(page, 2)
  await declare(page, HEROES_G2.slice(0, 2))
  await button(page, 'Xử thua').click()
  const dialog = page.getByRole('dialog', { name: 'Xác nhận xử thua' })
  await dialog.getByLabel('Đội bị xử thua').selectOption({ label: team })
  await dialog.getByLabel('Lý do').fill('Bỏ cuộc')
  await button(dialog, 'Xác nhận xử thua').click()
  await page.getByText(`Chiến thắng · ${otherTeam}`).waitFor()
  await page.getByText(/Xử thua Bỏ cuộc · Tỉ số thực tế 1 – 0/).waitFor()
  assert.equal(await lineup(page).count(), 0, 'No lineup editor after the forfeit')
  await assertFinishedGame(page, `Ván 1 · ${team} thắng`, cards.map((c) => `${c.hero} · ${c.lane}`))
  await assertFinishedGame(page, 'Ván 2 · Đã hủy', [])
  await shoot(page, `D3-forfeit-${tag}`)
}

// E: no page-level horizontal overflow in every state of the room.
async function flowE(browser) {
  const session = await createSession(browser, 'E')
  const page = await openRoom(session, URL_ON, 'W1-1')
  await assertNoOverflow(page, 'E1-preparation')
  await startGame(page, 1)
  await declare(page, HEROES_G1.slice(0, 4))
  await assertNoOverflow(page, 'E2-partial')
  const [team] = (await readCards(page)).map((c) => c.team)
  await confirmResult(page, team)
  const dialog = page.getByRole('dialog', { name: 'Còn 6 người chưa khai' })
  await dialog.waitFor()
  await assertNoOverflow(page, 'E3-dialog')
  await button(dialog, 'Khai tiếp').click()
  await declare(page, [...HEROES_G1, ...RED_G1], 4)
  await openPanel(page)
  await assertNoOverflow(page, 'E4-declared-obs-panel')
  await confirmResult(page, team)
  await page.getByText(`Ván 1 · ${team} thắng`, { exact: true }).click()
  await assertNoOverflow(page, 'E5-finished-game')
}

// G: side swap, first pick and no shared heroes, on the page and on air.
async function flowG(browser) {
  const session = await createSession(browser, 'G')
  const page = await openRoom(session, URL_ON, 'W1-1')
  const overlay = await openOverlay(session, page, URL_ON)
  await startGame(page, 1)
  const teamOrder = () => lineup(page).locator('.qp-team').evaluateAll((n) => n.map((x) => x.getAttribute('aria-label')))
  const [first, second] = await teamOrder()
  await page.getByText(`Ván 1 · ${first} chọn trước`, { exact: true }).waitFor()
  await lineup(page).getByRole('region', { name: first, exact: true }).getByText('Chọn trước', { exact: true }).waitFor()

  await button(page, 'Đổi bên').press('Enter')
  await page.getByText(`Ván 1 · ${second} chọn trước`, { exact: true }).waitFor()
  assert.deepEqual(await teamOrder(), [second, first], 'The team on the blue side moves to the left')

  // The first turn belongs to the blue side; its hero is then closed to the other team.
  await declare(page, HEROES_G1)
  const cards = await readCards(page)
  assert.deepEqual(cards.filter((c) => HEROES_G1.includes(c.hero)).map((c) => c.team), Array(5).fill(second))
  const search = lineup(page).getByRole('searchbox', { name: 'Tìm tướng' })
  await search.fill(HEROES_G1[0])
  const taken = lineup(page).getByRole('button', { name: `${HEROES_G1[0]}, ${second} đã chọn`, exact: true })
  assert.equal(await taken.isDisabled(), true, 'A hero of the other team must be disabled')
  await search.press('Enter')
  await countText(page, 5)
  await declare(page, [...HEROES_G1, ...RED_G1], 5)
  await waitSaved(page)
  await assertNoOverflow(page, 'G1-sides')

  // A player sees the same sides, without the button.
  const persona = page.getByLabel('Xem với tư cách')
  await persona.selectOption(PLAYER)
  await lineup(page).getByRole('listitem').getByRole('group').first().waitFor()
  await page.getByText(`Ván 1 · ${second} chọn trước`, { exact: true }).waitFor()
  assert.deepEqual(await teamOrder(), [second, first], 'Player sees the same sides')
  assert.equal(await button(page, 'Đổi bên').count(), 0, 'Player cannot swap sides')
  await persona.selectOption(ORGANIZER)
  await button(page, 'Đổi bên').waitFor()
  await airLineup(page)
  await assertOverlayLineup(overlay, page, { teams: [second, first], score: [0, 0], tag: 'VÁN 1 / BO5' })
  await shootOverlay(overlay, 'G2-overlay-swapped')

  await page.bringToFront()
  await confirmResult(page, second)
  await overlay.waitForFunction(() => document.querySelector('[data-result-status="game_won"]'), null, { timeout: 12_000 })
  assert.equal(await overlay.locator('[data-result-status="game_won"]').getAttribute('data-winner'), 'blue')
  await page.getByText(`Ván 2 · ${second} chọn trước`, { exact: true }).waitFor()

  // Unsaved starters survive a side swap between games.
  const slot = page.getByLabel('Đội a vị trí 1')
  await slot.selectOption('')
  await button(page, 'Đổi bên').click()
  await page.getByText(`Ván 2 · ${first} chọn trước`, { exact: true }).waitFor()
  assert.equal(await slot.inputValue(), '', 'Swapping sides keeps the lineup being edited')
  await assertFinishedGame(page, `Ván 1 · ${second} thắng`, [])
  // Game 1 keeps the sides it was played on.
  await page.getByRole('heading', { name: `Bên xanh · ${second}`, exact: true }).waitFor()
  await page.getByRole('heading', { name: `Bên đỏ · ${first}`, exact: true }).waitFor()
  await page.reload()
  await page.getByText(`Ván 2 · ${first} chọn trước`, { exact: true }).waitFor()
  await shoot(page, 'G3-next-game')
}

// F: BO3 global ban in a tournament room.
async function flowF(browser) {
  const session = await createSession(browser, 'F')
  const page = await openRoom(session, URL_ON, 'W1-2', 3)
  await startGame(page, 1)
  const teams = [...new Set((await readCards(page)).map((c) => c.team))]
  assert.equal(teams.length, 2)
  const sw = lineup(page).getByRole('switch', { name: 'Cấm chọn quốc tế' })
  await sw.waitFor()
  assert.equal(await sw.isChecked(), false, 'Global ban switch must be off by default')

  const heroesA = ['Florentino', 'Nakroth', 'Tulen', 'Violet', 'Alice']
  const heroesB = ['Heino', 'Krixi', 'Yorn', 'Valhein', 'Thane']
  await declare(page, [...heroesA, ...heroesB])
  await waitSaved(page)
  await confirmResult(page, teams[0])
  await page.getByText(`Ván 1 · ${teams[0]} thắng`, { exact: true }).waitFor()

  await startGame(page, 2)
  const firstA = (await readCards(page))[0]
  // Pre-pick a conflicting hero for Team A before turning global ban on.
  await pickHero(page, heroesA[0])
  await countText(page, 1)

  await sw.click()
  assert.equal(await sw.isChecked(), true, 'Global ban switch must turn on')
  await countText(page, 1)
  const firstCard = lineup(page).getByRole('button', { name: new RegExp(`^${firstA.name}, `) })
  await firstCard.getByText('Đã dùng ván 1', { exact: true }).waitFor()

  const grid = lineup(page).getByRole('group', { name: 'Danh sách tướng' })
  assert.equal(
    await grid.getByRole('button', { name: `${heroesA[1]}, Đã dùng ván 1`, exact: true }).isDisabled(),
    true,
    'Team A game 1 hero must be disabled',
  )
  assert.equal(
    await grid.getByRole('button', { name: heroesB[0], exact: true }).isDisabled(),
    false,
    'Opponent game 1 hero must stay available',
  )
  const search = lineup(page).getByRole('searchbox', { name: 'Tìm tướng' })
  await search.fill(heroesA[1])
  await search.press('Enter')
  await countText(page, 1)
  await search.fill('')
  await lineup(page).getByRole('list', { name: `Tướng đã dùng của ${teams[0]}` }).getByText(heroesA[0]).waitFor()
  await lineup(page).getByRole('list', { name: `Tướng đã dùng của ${teams[1]}` }).getByText(heroesB[0]).waitFor()

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(over <= 0, `F-global-ban overflows by ${over}px at ${width}`)
    await shoot(page, `F-global-ban-${width}`)
  }
  await page.setViewportSize(DESKTOP)

  await waitSaved(page)
  await page.reload()
  await countText(page, 1)
  assert.equal(await lineup(page).getByRole('switch', { name: 'Cấm chọn quốc tế' }).isChecked(), true, 'Global ban switch must persist after reload')

  // Fill remaining 9 players mostly with the opponent's game 1 heroes while keeping Team A slot 1's pre-existing conflict.
  await declare(page, [heroesA[0], ...heroesB.slice(0, 4), 'Omen', ...heroesA.slice(1)], 1)
  await waitSaved(page)
  await confirmResult(page, teams[1])
  await page.getByText(`Ván 2 · ${teams[1]} thắng`, { exact: true }).waitFor()
}

const servers = []
let browser
let failed = 0
try {
  const only = process.argv[2]
  const allEntries = Object.entries({
    C: () => flowC(browser),
    A: () => flowA(browser),
    'B-on': () => flowB(browser, URL_ON, 'on'),
    'D-on': () => flowD(browser, URL_ON, 'on'),
    'B-off': () => flowB(browser, URL_OFF, 'off'),
    'D-off': () => flowD(browser, URL_OFF, 'off'),
    E: () => flowE(browser),
    F: () => flowF(browser),
    G: () => flowG(browser),
  }).filter(([name]) => !only || name.startsWith(only))
  const needOn = allEntries.some(([name]) => !name.endsWith('-off'))
  const needOff = allEntries.some(([name]) => name.endsWith('-off'))
  const ready = []
  const warmUrls = []
  if (needOn) {
    const s = startVite(PORT_ON, true)
    servers.push(s)
    ready.push(waitForServer(URL_ON, s))
    warmUrls.push(URL_ON)
  }
  if (needOff) {
    const s = startVite(PORT_OFF, false)
    servers.push(s)
    ready.push(waitForServer(URL_OFF, s))
    warmUrls.push(URL_OFF)
  }
  await Promise.all(ready)
  browser = await chromium.launch({ channel: CHANNEL, headless: true })
  // Load every module once, so the first flows do not spend their timeouts on Vite compiling.
  await Promise.all(warmUrls.map(async (origin) => {
    const session = await createSession(browser, 'warm-up')
    await openRoom(session, origin, 'W1-1')
    await session.context.close()
  }))
  const queue = allEntries
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next
      const began = Date.now()
      try {
        await run()
        assert.deepEqual(sessions.get(name).problems, [], 'Console errors, page errors or Supabase requests')
        console.log(`PASS ${name} (${((Date.now() - began) / 1000).toFixed(1)}s)`)
      } catch (e) {
        failed++
        console.error(`FAIL ${name}: ${e.stack}`)
        const session = sessions.get(name)
        if (session?.problems.length) console.error(session.problems.join('\n'))
        for (const [i, page] of (session?.context.pages() ?? []).entries()) {
          await shoot(page, `FAIL-${name}-${i}`).catch(() => undefined)
        }
      }
      await sessions.get(name)?.context.close()
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
} catch (e) {
  failed++
  console.error(e)
} finally {
  await browser?.close()
  servers.forEach(stopServer)
}
console.log(failed ? `FAILED: ${failed} flow(s)` : 'ALL PASS')
process.exit(failed ? 1 : 0)
