// End-to-end OBS v2 verification in Mock mode (ControlPanel -> /overlay) with Edge.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'
import { chromium } from 'playwright'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const WEB_DIR = resolve(SCRIPT_DIR, '..')
const SHOTS_DIR = resolve(WEB_DIR, '.shots-obs/e2e-obs-v2')
// Tắt theo dõi file và HMR: file khác trong worktree được lưu giữa chừng không được tải lại trang đang kiểm.
const VITE_SERVER = `
import { createServer } from 'vite'
const server = await createServer({
  mode: 'mock',
  server: { host: '127.0.0.1', port: Number(process.argv[1]), strictPort: true, hmr: false, watch: null },
})
await server.listen()
`

const PORT_V2 = 5179
const PORT_V1 = 5181
const URL_V2 = `http://127.0.0.1:${PORT_V2}`
const URL_V1 = `http://127.0.0.1:${PORT_V1}`

const CUTOUT_HOLES = [
  { id: 'ban-blue', x: 44, y: 100, w: 296, h: 82 },
  { id: 'ban-red', x: 1580, y: 100, w: 296, h: 82 },
  { id: 'clock', x: 690, y: 100, w: 540, h: 112 },
  ...[
    [220, 334],
    [339, 453],
    [457, 571],
    [576, 690],
    [694, 808],
  ].flatMap(([top, bottom], i) => [
    { id: `row-blue-${i}`, x: 60, y: top, w: 500, h: bottom - top },
    { id: `row-red-${i}`, x: 1360, y: top, w: 500, h: bottom - top },
  ]),
]

const LANE_LABELS = ['Caesar', 'Rừng', 'Giữa', 'Rồng', 'Trợ thủ']
const HERO_QUERIES = ['flo', 'nak', 'tulen', 'vio', 'alice', 'krixi', 'murad', 'lili', 'haya', 'thane']

mkdirSync(SHOTS_DIR, { recursive: true })

function readPngAlpha(filePath) {
  const buf = readFileSync(filePath)
  let offset = 8
  let width = 0
  let height = 0
  let colorType = 0
  const idat = []
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const data = buf.subarray(offset + 8, offset + 8 + len)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      colorType = data[9]
    } else if (type === 'IDAT') {
      idat.push(data)
    } else if (type === 'IEND') {
      break
    }
    offset += 12 + len
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0
  assert.ok(bpp > 0, `Unsupported PNG colorType ${colorType} in ${filePath}`)
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * bpp
  const pixels = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const rowStart = y * (stride + 1) + 1
    const outRow = y * stride
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + x]
      const a = x >= bpp ? pixels[outRow + x - bpp] : 0
      const b = y > 0 ? pixels[outRow - stride + x] : 0
      const c = x >= bpp && y > 0 ? pixels[outRow - stride + x - bpp] : 0
      let recon = val
      if (filter === 1) recon = (val + a) & 0xff
      else if (filter === 2) recon = (val + b) & 0xff
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        recon = (val + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff
      }
      pixels[outRow + x] = recon
    }
  }
  return {
    width,
    height,
    alphaAt(x, y) {
      if (bpp === 3) return 255
      return pixels[(Math.round(y) * width + Math.round(x)) * 4 + 3]
    },
  }
}

function startVite(port, v2Enabled) {
  const env = { ...process.env, VITE_DATA_SOURCE: 'mock' }
  if (v2Enabled) env.VITE_BROADCAST_V2 = '1'
  else env.VITE_BROADCAST_V2 = ''
  const child = spawn(
    process.execPath,
    ['--input-type=module', '-e', VITE_SERVER, String(port)],
    { cwd: WEB_DIR, env, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  child.stderr.on('data', (chunk) => {
    const text = String(chunk)
    if (/error|EADDRINUSE/i.test(text)) process.stderr.write(`[vite:${port}] ${text}`)
  })
  return child
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Server did not respond on ${url}`)
}

function stopProcess(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    child.kill('SIGTERM')
  }
}

async function createContext(browser, viewport = { width: 1440, height: 960 }) {
  const context = await browser.newContext({ viewport })
  await context.addInitScript(() => {
    localStorage.setItem('customaov.mockLoggedIn', '1')
    sessionStorage.setItem('customaov.mockRole', 'admin')
  })
  const forbidden = []
  await context.route('**/*', (route) => {
    const host = new URL(route.request().url()).hostname
    if (/supabase\.(co|in)$/.test(host)) {
      forbidden.push(route.request().url())
      return route.abort()
    }
    return route.continue()
  })
  const errors = []
  const attachErrorListeners = (page, label) => {
    page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`${label} console.error: ${msg.text()}`)
    })
  }
  return { context, errors, forbidden, attachErrorListeners }
}

async function openOverlayPage(context, attachErrorListeners, url, label = 'overlay') {
  const page = await context.newPage()
  await page.setViewportSize({ width: 1920, height: 1080 })
  attachErrorListeners(page, label)
  await page.goto(url, { waitUntil: 'networkidle' })
  return page
}

// Tương thích cả bản mở sẵn lẫn bản thanh thu gọn "Trình chiếu OBS" (aria-expanded).
async function openObsPanel(page) {
  const toggle = page.getByRole('button', { name: /Trình chiếu OBS/i }).first()
  const panel = page.getByRole('region', { name: 'Điều khiển trình chiếu OBS' })
  await toggle.or(panel).first().waitFor({ state: 'visible', timeout: 15_000 })
  if ((await toggle.count()) > 0 && (await toggle.isVisible())) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') {
      await toggle.click()
    }
  }
  await panel.waitFor({ state: 'visible', timeout: 15_000 })
  await panel.getByRole('tablist', { name: 'Phần điều khiển OBS' }).waitFor({ state: 'visible', timeout: 15_000 })
  return panel
}

// Cảnh tự đổi được kiểm ở e2e-quick-pick.mjs; script này phát tay nên tắt công tắc trước khi OBS nối vào.
async function turnOffAutoScene(panel) {
  await panel.getByRole('tab', { name: 'Điều khiển' }).click()
  const autoSwitch = panel.getByRole('switch', { name: 'Tự đổi cảnh' })
  await autoSwitch.waitFor({ state: 'visible', timeout: 10_000 })
  assert.equal(await autoSwitch.isChecked(), true, 'Tự đổi cảnh must be on by default')
  await autoSwitch.click()
  assert.equal(await autoSwitch.isChecked(), false, 'Tự đổi cảnh should turn off')
}

async function revealAndReadOverlayUrl(panel, origin) {
  const showBtn = panel.getByRole('button', { name: 'Hiện link', exact: true })
  if ((await showBtn.count()) > 0 && (await showBtn.isVisible())) {
    await showBtn.click()
  }
  const escapedOrigin = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const urlRe = new RegExp(`${escapedOrigin}/overlay#[0-9a-f-]{36}`, 'i')
  const matchEl = panel.getByText(urlRe).first()
  await matchEl.waitFor({ state: 'visible', timeout: 10_000 })
  const text = (await matchEl.textContent()) ?? ''
  const found = text.match(urlRe)
  assert.ok(found, `Expected revealed overlay URL in "${text}"`)
  return found[0]
}

// Tương thích cả nút "Tạo link" (khi chưa có link) lẫn "Cấp link mới" (kèm hộp thoại xác nhận).
async function ensureObsLink(page, panel, origin) {
  await panel.getByRole('tab', { name: 'Cài đặt OBS' }).click()
  const showBtn = panel.getByRole('button', { name: 'Hiện link', exact: true })
  const hideBtn = panel.getByRole('button', { name: 'Ẩn link', exact: true })
  if ((await showBtn.count()) === 0 && (await hideBtn.count()) === 0) {
    const createBtn = panel.getByRole('button', { name: /^(Tạo link|Cấp link mới)$/i }).first()
    await createBtn.waitFor({ state: 'visible', timeout: 10_000 })
    await createBtn.click()
    const dlg = page.getByRole('dialog')
    try {
      await dlg.waitFor({ state: 'visible', timeout: 1500 })
      const confirmBtn = dlg.getByRole('button', { name: /^(Tạo link|Cấp link mới)$/i }).first()
      await confirmBtn.click()
      await dlg.waitFor({ state: 'hidden', timeout: 5000 })
    } catch {
      // Tạo link trực tiếp không mở hộp thoại xác nhận
    }
  }
  const url = await revealAndReadOverlayUrl(panel, origin)
  await panel.getByRole('tab', { name: 'Điều khiển' }).click()
  return url
}

async function reissueObsLink(page, panel, origin, onConfirmed) {
  await panel.getByRole('tab', { name: 'Cài đặt OBS' }).click()
  await panel.getByRole('button', { name: 'Cấp link mới', exact: true }).click()
  const dlg = page.getByRole('dialog')
  await dlg.waitFor({ state: 'visible', timeout: 5000 })
  await dlg.getByRole('button', { name: 'Cấp link mới', exact: true }).click()
  await dlg.waitFor({ state: 'hidden', timeout: 5000 })
  const confirmedAt = Date.now()
  if (onConfirmed) await onConfirmed(confirmedAt)
  const url = await revealAndReadOverlayUrl(panel, origin)
  await panel.getByRole('tab', { name: 'Điều khiển' }).click()
  return url
}

async function revokeObsLink(page, panel) {
  await panel.getByRole('tab', { name: 'Cài đặt OBS' }).click()
  await panel.getByRole('button', { name: 'Tắt link', exact: true }).click()
  const dlg = page.getByRole('dialog')
  await dlg.waitFor({ state: 'visible', timeout: 5000 })
  await dlg.getByRole('button', { name: 'Tắt link', exact: true }).click()
  await dlg.waitFor({ state: 'hidden', timeout: 5000 })
  await panel.getByRole('tab', { name: 'Điều khiển' }).click()
}

async function waitForOutputConnected(panel) {
  const actions = panel.getByRole('region', { name: 'Phát và ẩn' })
  await actions.getByRole('button', { name: /^Phát / }).waitFor({ state: 'visible', timeout: 10_000 })
  await panel.getByText('Chưa có đầu ra', { exact: true }).first().waitFor({ state: 'hidden', timeout: 10_000 })
}

async function selectScene(panel, sceneLabel) {
  const group = panel.getByRole('radiogroup', { name: 'Chọn cảnh' })
  await group.getByRole('radio', { name: new RegExp(sceneLabel) }).click()
}

async function publishCurrentScene(panel) {
  const pubBtn = panel.getByRole('region', { name: 'Phát và ẩn' }).getByRole('button', { name: /^Phát / })
  await pubBtn.waitFor({ state: 'visible', timeout: 10_000 })
  await assertEnabled(pubBtn, 'Publish button should be enabled')
  await pubBtn.click()
}

async function assertEnabled(locator, message, timeoutMs = 10_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (!(await locator.isDisabled())) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`${message} (remained disabled after ${timeoutMs}ms)`)
}

async function assertPreviewIsRealScene(panel) {
  const preview = panel.getByRole('region', { name: 'Xem trước' })
  await preview.waitFor({ state: 'visible', timeout: 10_000 })
  const info = await preview.evaluate((el) => {
    const text = el.textContent ?? ''
    const hasPlaceholderText = /Phòng chờ · |Đội hình xuất trận · /.test(text)
    const stage = el.querySelector('[data-scene]')
    const style = stage ? getComputedStyle(stage) : null
    return {
      hasPlaceholderText,
      scene: stage?.getAttribute('data-scene') ?? null,
      width: style?.width ?? null,
      height: style?.height ?? null,
    }
  })
  assert.equal(info.hasPlaceholderText, false, 'Preview must render real SceneView, not ScenePlaceholder')
  assert.ok(info.scene, 'Preview should contain a rendered scene root')
  assert.equal(info.width, '1920px', `Preview scene width expected 1920px, got ${info.width}`)
  assert.equal(info.height, '1080px', `Preview scene height expected 1080px, got ${info.height}`)
}

async function waitOverlayEmpty(overlayPage, timeoutMs = 6000) {
  await overlayPage.waitForFunction(
    () => (document.querySelector('main')?.textContent ?? '').trim() === '' && document.querySelector('[data-scene]') === null,
    { timeout: timeoutMs },
  )
}

async function waitOverlayScene(overlayPage, scene, timeoutMs = 8000) {
  await overlayPage.waitForFunction(
    (expected) => document.querySelector('[data-scene]')?.getAttribute('data-scene') === expected,
    scene,
    { timeout: timeoutMs },
  )
  await overlayPage.evaluate(async () => {
    await document.fonts.ready
    const imgs = Array.from(document.querySelectorAll('img'))
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
              img.addEventListener('load', res, { once: true })
              img.addEventListener('error', res, { once: true })
            }),
      ),
    )
  })
}

async function shootOverlay(overlayPage, fileName) {
  const path = resolve(SHOTS_DIR, fileName)
  await overlayPage.screenshot({ path, omitBackground: true })
  return path
}

async function shootPanel(panelPage, fileName) {
  // Chờ hết hiệu ứng vào cảnh rồi mới chụp.
  await panelPage.waitForTimeout(1500)
  await panelPage.setViewportSize({ width: 1440, height: 1500 })
  const panel = panelPage.getByRole('region', { name: 'Điều khiển trình chiếu OBS' })
  await panel.scrollIntoViewIfNeeded()
  const path = resolve(SHOTS_DIR, fileName)
  await panel.screenshot({ path })
  await panelPage.setViewportSize({ width: 1440, height: 960 })
  return path
}

async function createRoom(page, origin, name, bo = null) {
  await page.goto(`${origin}/rooms/new`, { waitUntil: 'networkidle' })
  await page.getByLabel('Tên phòng').fill(name)
  if (bo) {
    await page.getByText(/^Luật chơi ·/).click()
    await page.getByRole('radio', { name: new RegExp(`^BO${bo}`) }).click()
  }
  await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click()
  await page.getByText('Danh sách ván này (1/10)').waitFor({ state: 'visible', timeout: 15_000 })
}

async function addGuests(page, count, startFrom = 1) {
  const aside = page.getByRole('complementary', { name: 'Thông tin phòng và hàng chờ' })
  const input = page.getByPlaceholder('Nhập tên người chơi')
  const addBtn = aside.getByRole('button', { name: 'Thêm', exact: true })
  for (let i = 0; i < count; i++) {
    const guestName = `Người ${startFrom + i}`
    await input.fill(guestName)
    await addBtn.click()
    await page.getByText(`Đã thêm ${guestName} vào phòng.`).first().waitFor({ state: 'visible' })
  }
}

async function startMatch(page) {
  await page.getByRole('button', { name: 'Chia đội', exact: true }).click()
  await page.getByRole('button', { name: 'Bắt đầu trận', exact: true }).waitFor({ state: 'visible' })
  await page.getByRole('button', { name: 'Bắt đầu trận', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Bắt đầu trận', exact: true }).click()
  await page.getByRole('button', { name: 'Nhập kết quả', exact: true }).waitFor({ state: 'visible' })
}

function roomMatchStep(page) {
  return page.getByRole('region', { name: 'Đang đấu', exact: true })
}

// Khai ở Quick Pick của phòng: chọn đường, gõ tìm + Enter lấy tướng đầu tiên, web tự chuyển sang người kế tiếp.
async function declareInRoom(page, count) {
  const step = roomMatchStep(page)
  const picker = step.getByRole('region', { name: /^Chọn tướng cho / })
  const heroGrid = picker.getByRole('group', { name: 'Danh sách tướng' })
  await heroGrid.getByRole('button').first().waitFor({ state: 'visible', timeout: 10_000 })
  await step.getByText('0/10 đã xếp', { exact: true }).waitFor({ state: 'visible' })
  for (let i = 0; i < count; i++) {
    const laneBtn = picker.getByRole('button', { name: LANE_LABELS[i % 5], exact: true })
    if ((await laneBtn.getAttribute('aria-pressed')) !== 'true') await laneBtn.click()
    const searchBox = picker.getByRole('searchbox', { name: 'Tìm tướng' })
    await searchBox.fill(HERO_QUERIES[i])
    await picker.getByText(/^Kết quả tìm kiếm/).waitFor({ state: 'visible' })
    await searchBox.press('Enter')
    await step.getByText(`${i + 1}/10 đã xếp`, { exact: true }).waitFor({ state: 'visible', timeout: 5000 })
  }
}

async function readRoomLineup(page) {
  const rows = []
  for (const team of ['Đội Xanh', 'Đội Đỏ']) {
    const cards = roomMatchStep(page).getByRole('region', { name: team, exact: true }).getByRole('button')
    for (const label of await cards.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))) {
      const [name, side, lane, hero] = label.split(', ')
      rows.push({ name, side, lane, hero })
    }
  }
  return rows
}

async function watchLineupHide(overlay) {
  await overlay.evaluate(() => {
    const onAir = () => document.querySelector('[data-scene="LINEUP"]') !== null
    window.__lineupSeenAt = onAir() ? Date.now() : null
    window.__lineupHiddenAt = null
    const obs = new MutationObserver(() => {
      if (onAir() && window.__lineupSeenAt === null) {
        window.__lineupSeenAt = Date.now()
      } else if (!onAir() && window.__lineupSeenAt !== null && window.__lineupHiddenAt === null) {
        window.__lineupHiddenAt = Date.now()
        obs.disconnect()
      }
    })
    obs.observe(document.querySelector('main') ?? document.body, { childList: true, subtree: true })
  })
}

// Đếm khung hình được vẽ mà không có cảnh nào, tức lúc người xem thấy game lộ ra.
async function watchBlankFrames(overlay) {
  await overlay.evaluate(() => {
    let frames = 0
    let ms = 0
    let last = performance.now()
    let running = true
    const step = () => {
      if (!running) return
      const now = performance.now()
      if (document.querySelector('[data-scene]') === null) {
        frames += 1
        ms += now - last
      }
      last = now
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    window.__blankFrames = () => {
      running = false
      return { frames, ms: Math.round(ms) }
    }
  })
}

async function readLineupHideMs(overlay) {
  const timing = await overlay.evaluate(() => {
    const chKey = Object.keys(localStorage).find((k) => k.startsWith('customaov.broadcast.v2.channel.'))
    const rec = chKey ? JSON.parse(localStorage.getItem(chKey) ?? 'null') : null
    const startsAt = rec?.published?.presentation?.startsAt ? Date.parse(rec.published.presentation.startsAt) : null
    return { seenAt: window.__lineupSeenAt, hiddenAt: window.__lineupHiddenAt, startsAt }
  })
  assert.ok(timing.hiddenAt, 'Overlay hide moment was not observed')
  return timing.hiddenAt - (timing.startsAt ?? timing.seenAt)
}

async function flowA(browser) {
  const { context, errors, forbidden, attachErrorListeners } = await createContext(browser)
  try {
    const page = await context.newPage()
    attachErrorListeners(page, 'A:panel')
    await createRoom(page, URL_V2, 'Phòng Chờ Chưa Chia', null)
    await addGuests(page, 2)

    const panel = await openObsPanel(page)
    await turnOffAutoScene(panel)
    const overlayUrl = await ensureObsLink(page, panel, URL_V2)
    const overlay = await openOverlayPage(context, attachErrorListeners, overlayUrl, 'A:overlay')

    // Trước khi phát: overlay trong suốt thật
    await waitOverlayEmpty(overlay)
    const preShot = await shootOverlay(overlay, 'overlay-a-empty.png')
    assert.equal(readPngAlpha(preShot).alphaAt(960, 540), 0, 'Pre-publish overlay must be alpha=0')

    // Bảng nhận ra đầu ra và xem trước dùng cảnh thật
    await waitForOutputConnected(panel)
    await selectScene(panel, 'Phòng chờ')
    await assertPreviewIsRealScene(panel)

    // Phát Phòng chờ -> overlay hiện đúng tên người
    await publishCurrentScene(panel)
    await waitOverlayScene(overlay, 'WAITING')
    await shootPanel(page, 'panel-waiting-1440.png')
    await shootOverlay(overlay, 'overlay-waiting.png')

    const overlayText = (await overlay.locator('main').textContent()) ?? ''
    assert.ok(overlayText.includes('Người 1'), `Overlay WAITING missing Người 1 (got: "${overlayText.slice(0, 160)}")`)
    assert.ok(overlayText.includes('Người 2'), `Overlay WAITING missing Người 2 (got: "${overlayText.slice(0, 160)}")`)

    // Hiện game -> overlay trong suốt ngay
    await panel.getByRole('button', { name: 'Hiện game', exact: true }).click()
    await waitOverlayEmpty(overlay)
    const hiddenShot = await shootOverlay(overlay, 'overlay-a-hidden.png')
    assert.equal(readPngAlpha(hiddenShot).alphaAt(960, 540), 0, 'After HIDE overlay must be alpha=0')

    assert.deepEqual(forbidden, [], 'No Supabase requests allowed')
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join('; ')}`)
    return { id: 'A', ok: true, detail: 'Phòng chờ chưa chia, nhận đầu ra, xem trước thật, Hiện game alpha=0' }
  } catch (err) {
    return { id: 'A', ok: false, detail: err.message }
  } finally {
    await context.close()
  }
}

async function flowBCD(browser, parts) {
  const results = []
  const { context, errors, forbidden, attachErrorListeners } = await createContext(browser)
  try {
    let page
    let panel
    let overlay
    try {
      page = await context.newPage()
      attachErrorListeners(page, 'BCD:panel')
      await createRoom(page, URL_V2, 'Kèo BO3 Trực Tiếp', 3)
      await addGuests(page, 9)
      await startMatch(page)

      panel = await openObsPanel(page)
      await turnOffAutoScene(panel)
      const overlayUrl = await ensureObsLink(page, panel, URL_V2)
      overlay = await openOverlayPage(context, attachErrorListeners, overlayUrl, 'BCD:overlay')
      await waitForOutputConnected(panel)
    } catch (setupErr) {
      return parts.map((id) => ({ id, ok: false, detail: `Setup failed: ${setupErr.message}` }))
    }

    // --- FLOW B: Cấm chọn 3 mẫu + alpha 13 lỗ + đổi bên ---
    if (parts.includes('B')) try {
      await selectScene(panel, 'Cấm chọn')
      await assertPreviewIsRealScene(panel)
      const draftProfiles = panel.getByRole('radiogroup', { name: 'Mẫu khung Cấm chọn' })

      // 1) Khung thi đấu (cutout-16x9)
      await draftProfiles.getByRole('radio', { name: /Khung thi đấu/ }).click()
      await publishCurrentScene(panel)
      await waitOverlayScene(overlay, 'DRAFT_FRAME')
      await overlay.waitForFunction(() => document.querySelector('[data-layout]')?.getAttribute('data-layout') === 'cutout-16x9')
      await overlay.waitForTimeout(1600)
      const cutoutShot = await shootOverlay(overlay, 'overlay-draft-cutout.png')
      await shootPanel(page, 'panel-draft-cutout-1440.png')
      const cutoutPng = readPngAlpha(cutoutShot)
      for (const hole of CUTOUT_HOLES) {
        const cx = hole.x + hole.w / 2
        const cy = hole.y + hole.h / 2
        assert.equal(cutoutPng.alphaAt(cx, cy), 0, `Cutout hole ${hole.id} center (${cx},${cy}) alpha != 0`)
      }

      // 2) Game thu nhỏ (safe-16x9)
      await draftProfiles.getByRole('radio', { name: /Game thu nhỏ/ }).click()
      await publishCurrentScene(panel)
      await overlay.waitForFunction(() => document.querySelector('[data-layout]')?.getAttribute('data-layout') === 'safe-16x9')
      await overlay.waitForTimeout(600)
      const safeShot = await shootOverlay(overlay, 'overlay-draft-safe.png')
      assert.equal(readPngAlpha(safeShot).alphaAt(960, 552), 0, 'Safe frame game center alpha != 0')

      // 3) Phủ lên game (direct-16x9) + đổi bên xanh/đỏ
      await draftProfiles.getByRole('radio', { name: /Phủ lên game/ }).click()
      await publishCurrentScene(panel)
      await overlay.waitForFunction(() => document.querySelector('[data-layout]')?.getAttribute('data-layout') === 'direct-16x9')
      await overlay.waitForTimeout(600)
      const directShot = await shootOverlay(overlay, 'overlay-draft-direct.png')
      assert.equal(readPngAlpha(directShot).alphaAt(960, 540), 0, 'Direct frame center alpha != 0')

      const beforeX = await overlay.evaluate(() => {
        const els = Array.from(document.querySelectorAll('b'))
        const blueEl = els.find((e) => e.textContent?.trim() === 'Đội Xanh')
        const redEl = els.find((e) => e.textContent?.trim() === 'Đội Đỏ')
        return { blue: blueEl?.getBoundingClientRect().x ?? -1, red: redEl?.getBoundingClientRect().x ?? -1 }
      })
      assert.ok(beforeX.blue >= 0 && beforeX.red > beforeX.blue, `Expected Đội Xanh left of Đội Đỏ before swap: ${JSON.stringify(beforeX)}`)

      const swapSwitch = panel.getByRole('switch', { name: /Đổi bên xanh và đỏ/ })
      await swapSwitch.click()
      await publishCurrentScene(panel)
      await overlay.waitForFunction(() => {
        const els = Array.from(document.querySelectorAll('b'))
        const blueEl = els.find((e) => e.textContent?.trim() === 'Đội Xanh')
        const redEl = els.find((e) => e.textContent?.trim() === 'Đội Đỏ')
        return blueEl && redEl && blueEl.getBoundingClientRect().x > redEl.getBoundingClientRect().x
      }, { timeout: 6000 })
      await swapSwitch.click()

      results.push({ id: 'B', ok: true, detail: '3 mẫu Cấm chọn, alpha=0 tâm 13 lỗ Khung thi đấu, đổi bên xanh/đỏ' })
    } catch (err) {
      results.push({ id: 'B', ok: false, detail: err.message })
    }

    // --- FLOW C: Khai báo ở phòng, phát đội hình ---
    if (parts.includes('C')) try {
      const room = roomMatchStep(page)
      const airBtn = room.getByRole('button', { name: 'Phát đội hình', exact: true })
      await selectScene(panel, 'Đội hình')
      const pubBtn = panel.getByRole('button', { name: /^Phát Đội hình/ })
      await pubBtn.waitFor({ state: 'visible' })
      assert.equal(await pubBtn.isDisabled(), true, 'Publish LINEUP must be disabled when heroes/lanes are missing')
      await airBtn.waitFor({ state: 'visible', timeout: 10_000 })
      assert.equal(await airBtn.isDisabled(), true, 'Room Phát đội hình must be disabled when heroes/lanes are missing')
      await room.getByText('Còn 10 người', { exact: true }).waitFor({ state: 'visible', timeout: 5000 })

      // Thiếu đúng một người thì cả hai nút vẫn khóa
      await declareInRoom(page, 9)
      await room.getByText('Còn 1 người', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 })
      assert.equal(await airBtn.isDisabled(), true, 'Room Phát đội hình must stay disabled at 9/10')
      assert.equal(await pubBtn.isDisabled(), true, 'Publish LINEUP must stay disabled at 9/10')

      const picker = room.getByRole('region', { name: /^Chọn tướng cho / })
      await picker.getByRole('button', { name: LANE_LABELS[4], exact: true }).click()
      const searchBox = picker.getByRole('searchbox', { name: 'Tìm tướng' })
      await searchBox.fill(HERO_QUERIES[9])
      await searchBox.press('Enter')
      await room.getByText('10/10 đã xếp', { exact: true }).waitFor({ state: 'visible', timeout: 5000 })

      // Bảng OBS chỉ đọc lại từ phòng: đủ 10/10 nghĩa là khai báo đã lưu
      await panel.getByText('Đủ 10/10', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 })
      await assertEnabled(airBtn, 'Room Phát đội hình should unlock once 10 players are saved')
      await assertEnabled(pubBtn, 'Publish LINEUP should unlock once 10 players are saved')
      await assertPreviewIsRealScene(panel)
      const declared = await readRoomLineup(page)
      assert.equal(declared.length, 10, `Expected 10 Quick Pick cards, got ${declared.length}`)

      // Phát từ phòng: 30 giây, đúng 10 người với đúng tướng và đường vừa khai
      await airBtn.click()
      await waitOverlayScene(overlay, 'LINEUP')
      await room.getByText(/^Đang phát · \d+ giây$/).waitFor({ state: 'visible', timeout: 5000 })
      const cards = await overlay.locator('article').allTextContents()
      assert.equal(cards.length, 10, `Expected 10 lineup cards, got ${cards.length}`)
      for (const row of declared) {
        const matching = cards.filter((text) => [row.name, row.hero, row.lane].every((part) => text.includes(part)))
        assert.equal(matching.length, 1, `Overlay must show ${JSON.stringify(row)} once in ${JSON.stringify(cards)}`)
      }

      // Tải lại overlay giữa chừng: đếm ngược chạy tiếp, không quay về 30
      await overlay.waitForTimeout(3000)
      const remBefore = Number((await overlay.locator('[data-remaining]').textContent())?.trim())
      assert.ok(Number.isFinite(remBefore) && remBefore > 0 && remBefore <= 28, `Expected remaining <= 28s before reload, got ${remBefore}`)
      await overlay.reload({ waitUntil: 'networkidle' })
      await waitOverlayScene(overlay, 'LINEUP')
      const remAfter = Number((await overlay.locator('[data-remaining]').textContent())?.trim())
      assert.ok(
        Number.isFinite(remAfter) && remAfter > 0 && remAfter <= remBefore && remAfter < 28,
        `Reload should keep countdown moving (before=${remBefore}, after=${remAfter})`,
      )

      // Bỏ qua phần mở -> chuyển thẳng sang thẻ hai đội (phase=team)
      const phase = () => overlay.locator('[data-phase]').getAttribute('data-phase')
      assert.notEqual(await phase(), 'team', 'Intro must still be running before Bỏ qua phần mở')
      const skipBtn = panel.getByRole('button', { name: 'Bỏ qua phần mở', exact: true })
      await skipBtn.waitFor({ state: 'visible', timeout: 5000 })
      await watchBlankFrames(overlay)
      await skipBtn.click()
      await overlay.waitForFunction(
        () => document.querySelector('[data-phase]')?.getAttribute('data-phase') === 'team',
        { timeout: 5000 },
      )
      await overlay.waitForTimeout(500)
      const skipBlank = await overlay.evaluate(() => window.__blankFrames())
      await watchLineupHide(overlay)
      await shootPanel(page, 'panel-lineup-1440.png')
      await shootOverlay(overlay, 'overlay-lineup.png')
      await room.screenshot({ path: resolve(SHOTS_DIR, 'room-lineup-on-air.png') })

      // Hết 30 giây tự ẩn, phòng trở lại nút Phát đội hình
      await waitOverlayEmpty(overlay, 32_000)
      const hide30Ms = await readLineupHideMs(overlay)
      assert.ok(hide30Ms >= 29_000 && hide30Ms <= 31_000, `Room lineup should auto-hide at 30000ms (±1s), actual=${hide30Ms}ms`)
      await assertEnabled(airBtn, 'Room Phát đội hình should return after the lineup expires')

      // Hiện game ở phòng cắt cảnh ngay
      await airBtn.click()
      await waitOverlayScene(overlay, 'LINEUP')
      await room.getByRole('button', { name: 'Hiện game', exact: true }).click()
      await waitOverlayEmpty(overlay)
      const cutShot = await shootOverlay(overlay, 'overlay-lineup-cut.png')
      assert.equal(readPngAlpha(cutShot).alphaAt(960, 540), 0, 'After room Hiện game overlay must be alpha=0')

      // Bảng OBS vẫn phát được với thời gian riêng: 5 giây tự ẩn, Phát lại
      const durGroup = panel.getByRole('radiogroup', { name: 'Thời gian trình chiếu' })
      await durGroup.getByRole('radio', { name: '5 giây', exact: true }).click()
      await assertEnabled(pubBtn, 'Publish 5s LINEUP enabled')
      await watchLineupHide(overlay)
      await pubBtn.click()
      await waitOverlayScene(overlay, 'LINEUP')
      await waitOverlayEmpty(overlay, 8000)
      const hide5Ms = await readLineupHideMs(overlay)
      assert.ok(hide5Ms >= 4000 && hide5Ms <= 6000, `5s lineup should auto-hide at 5000ms (±1s), actual=${hide5Ms}ms`)

      const replayBtn = panel.getByRole('button', { name: 'Phát lại', exact: true })
      await replayBtn.waitFor({ state: 'visible', timeout: 5000 })
      await replayBtn.click()
      await waitOverlayScene(overlay, 'LINEUP')
      await waitOverlayEmpty(overlay, 8000)

      assert.equal(skipBlank.frames, 0, `Bỏ qua phần mở must not blank the overlay: ${skipBlank.frames} frames, ${skipBlank.ms}ms without a scene`)

      results.push({ id: 'C', ok: true, detail: `Khóa khi thiếu (0/10, 9/10), khai 10 người ở phòng, phát từ phòng tự ẩn (${hide30Ms}ms), reload giữ nhịp (${remBefore}s→${remAfter}s), Bỏ qua phần mở, Hiện game, bảng OBS 5s (${hide5Ms}ms) và Phát lại` })
    } catch (err) {
      results.push({ id: 'C', ok: false, detail: err.message })
    }

    // --- FLOW D: Kết quả ---
    if (parts.includes('D')) try {
      await selectScene(panel, 'Kết quả')
      await assertPreviewIsRealScene(panel)
      await publishCurrentScene(panel)
      await waitOverlayScene(overlay, 'RESULT_FRAME')
      await overlay.waitForFunction(
        () => document.querySelector('[data-result-status]')?.getAttribute('data-result-status') === 'pending',
        { timeout: 6000 },
      )
      const pendingText = (await overlay.locator('main').textContent()) ?? ''
      assert.ok(pendingText.includes('Đang chờ xác nhận'), 'Pending result should show waiting text')
      await shootOverlay(overlay, 'overlay-result-pending.png')

      // Nhập kết quả trong phòng -> Đội Xanh thắng
      await page.getByRole('button', { name: 'Nhập kết quả', exact: true }).click()
      const dlg = page.getByRole('dialog')
      await dlg.getByRole('radio', { name: 'Đội Xanh thắng' }).click()
      await dlg.getByRole('checkbox').check()
      await dlg.getByRole('button', { name: 'Xác nhận kết quả', exact: true }).click()
      await dlg.waitFor({ state: 'hidden', timeout: 5000 })

      // Phát lại cảnh Kết quả -> hiện đúng đội thắng và tỷ số 1-0
      const updatedPanel = await openObsPanel(page)
      const quickRepublish = updatedPanel.getByRole('button', { name: 'Phát kết quả mới', exact: true })
      if ((await quickRepublish.count()) > 0 && (await quickRepublish.isVisible())) {
        await quickRepublish.click()
      } else {
        await selectScene(updatedPanel, 'Kết quả')
        await publishCurrentScene(updatedPanel)
      }

      await overlay.waitForFunction(
        () => document.querySelector('[data-result-status]')?.getAttribute('data-result-status') === 'game_won',
        { timeout: 6000 },
      )
      const wonText = (await overlay.locator('main').textContent()) ?? ''
      assert.ok(wonText.includes('Đội Xanh'), 'Result overlay should show Đội Xanh as winner')
      assert.ok(wonText.includes('1') && wonText.includes('0'), 'Result overlay should show 1-0 score')
      await shootPanel(page, 'panel-result-1440.png')
      await shootOverlay(overlay, 'overlay-result-won.png')

      results.push({ id: 'D', ok: true, detail: 'Chờ kết quả pending, nhập kết quả Đội Xanh thắng -> phát hiện đúng đội thắng & tỷ số 1–0' })
    } catch (err) {
      results.push({ id: 'D', ok: false, detail: err.message })
    }

    if (forbidden.length > 0 || errors.length > 0) {
      const msg = [...forbidden.map((u) => `forbidden ${u}`), ...errors].join('; ')
      for (const r of results) {
        r.ok = false
        r.detail += ` | ERRORS: ${msg}`
      }
    }
  } finally {
    await context.close()
  }
  return results
}

async function flowEF(browser) {
  const results = []
  const { context, errors, forbidden, attachErrorListeners } = await createContext(browser)
  try {
    // --- FLOW F: Link sai hoặc thiếu mã ---
    try {
      for (const [label, path] of [
        ['missing', '/overlay'],
        ['malformed', '/overlay#not-a-uuid'],
        ['unknown', '/overlay#00000000-0000-4000-8000-000000000000'],
      ]) {
        const p = await openOverlayPage(context, attachErrorListeners, `${URL_V2}${path}`, `F:${label}`)
        await p.waitForTimeout(900)
        const text = ((await p.locator('body').textContent()) ?? '').trim()
        assert.equal(text, '', `Invalid overlay (${label}) must show no text, got "${text}"`)
        const shot = await shootOverlay(p, `overlay-f-${label}.png`)
        assert.equal(readPngAlpha(shot).alphaAt(960, 540), 0, `Invalid overlay (${label}) must be transparent`)
        await p.close()
      }
      results.push({ id: 'F', ok: true, detail: 'Thiếu mã / sai định dạng / mã không tồn tại đều trong suốt, không chữ lỗi' })
    } catch (err) {
      results.push({ id: 'F', ok: false, detail: err.message })
    }

    // --- FLOW E: Cấp link mới + Tắt link ---
    try {
      const page = await context.newPage()
      attachErrorListeners(page, 'E:panel')
      await createRoom(page, URL_V2, 'Phòng Đổi Link', null)
      const panel = await openObsPanel(page)
      await turnOffAutoScene(panel)
      const url1 = await ensureObsLink(page, panel, URL_V2)
      const ov1 = await openOverlayPage(context, attachErrorListeners, url1, 'E:ov1')
      await waitForOutputConnected(panel)

      await selectScene(panel, 'Phòng chờ')
      await publishCurrentScene(panel)
      await waitOverlayScene(ov1, 'WAITING')

      // Cấp link mới -> link cũ trống ngay trong một chu kỳ thăm dò (~700ms)
      let revokeMs = 0
      const url2 = await reissueObsLink(page, panel, URL_V2, async (confirmedAt) => {
        await waitOverlayEmpty(ov1, 2500)
        revokeMs = Date.now() - confirmedAt
      })
      assert.notEqual(url2, url1, 'Reissued link must differ from old link')

      // Link mới hoạt động bình thường
      const ov2 = await openOverlayPage(context, attachErrorListeners, url2, 'E:ov2')
      await waitForOutputConnected(panel)
      await selectScene(panel, 'Phòng chờ')
      await publishCurrentScene(panel)
      await waitOverlayScene(ov2, 'WAITING')

      // Tắt link -> trống
      await revokeObsLink(page, panel)
      await waitOverlayEmpty(ov2, 2500)

      results.push({ id: 'E', ok: true, detail: `Cấp link mới cắt link cũ (${revokeMs}ms), link mới phát tốt, Tắt link trống ngay` })
    } catch (err) {
      results.push({ id: 'E', ok: false, detail: err.message })
    }

    if (forbidden.length > 0 || errors.length > 0) {
      const msg = [...forbidden.map((u) => `forbidden ${u}`), ...errors].join('; ')
      for (const r of results) {
        r.ok = false
        r.detail += ` | ERRORS: ${msg}`
      }
    }
  } finally {
    await context.close()
  }
  return results
}

async function flowH(browser) {
  const { context, errors, forbidden, attachErrorListeners } = await createContext(browser)
  try {
    const page = await context.newPage()
    attachErrorListeners(page, 'H:panel')
    page.on('dialog', (d) => void d.accept())
    await page.goto(`${URL_V2}/tournaments`, { waitUntil: 'networkidle' })
    const persona = page.getByLabel('Xem với tư cách')
    if ((await persona.count()) > 0) {
      await persona.selectOption('a-linh')
    }
    await page.getByRole('link', { name: /Đại chiến hai miền/i }).first().click()
    await page.getByRole('heading', { name: /Đại chiến hai miền/i }).waitFor({ state: 'visible', timeout: 10_000 })
    const tournamentUrl = page.url().split('?')[0] + '?view=bracket'
    await page.goto(tournamentUrl, { waitUntil:'networkidle' })

    // Mở phòng trận 1 (Hỏa Phượng vs Sóng Ngầm) để có room_id
    await page.getByRole('button', { name: /Hỏa Phượng.*Sóng Ngầm/i }).first().click()
    await page.getByRole('button', { name: 'Mở phòng đấu', exact: true }).click()
    await page.getByRole('button', { name: 'Mở phòng và khóa', exact: true }).click()
    await page.waitForURL(/\/tournaments\/[^/]+\/rooms\/[^/]+/, { timeout: 10_000 })

    // Quay lại giải, mở phòng trận 2 (Bão Đêm vs Thiên Hà) rồi đứng tại phòng trận 2
    await page.goto(tournamentUrl, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: /Bão Đêm.*Thiên Hà/i }).first().click()
    await page.getByRole('button', { name: 'Mở phòng đấu', exact: true }).click()
    await page.waitForURL(/\/tournaments\/[^/]+\/rooms\/[^/]+/, { timeout: 10_000 })

    const panel = await openObsPanel(page)
    await turnOffAutoScene(panel)
    const overlayUrl = await ensureObsLink(page, panel, URL_V2)
    const overlay = await openOverlayPage(context, attachErrorListeners, overlayUrl, 'H:overlay')
    await waitForOutputConnected(panel)

    // Đổi trận trong giải sang trận 1 (Hỏa Phượng vs Sóng Ngầm)
    await panel.getByRole('button', { name: 'Đổi trận', exact: true }).click()
    const pickDlg = page.getByRole('dialog')
    await pickDlg.waitFor({ state: 'visible', timeout: 5000 })
    const switchBtn = pickDlg.getByRole('button', { name: /Hỏa Phượng.*Sóng Ngầm/i })
    await switchBtn.waitFor({ state: 'visible', timeout: 5000 })
    await switchBtn.click()
    await pickDlg.waitFor({ state: 'hidden', timeout: 5000 })

    // Phát Cấm chọn và kiểm tên 2 đội thật + nhãn vòng đấu
    await selectScene(panel, 'Cấm chọn')
    await assertPreviewIsRealScene(panel)
    await publishCurrentScene(panel)
    await waitOverlayScene(overlay, 'DRAFT_FRAME')

    const overlayText = (await overlay.locator('main').textContent()) ?? ''
    assert.ok(overlayText.includes('Hỏa Phượng'), `Overlay missing Hỏa Phượng in "${overlayText}"`)
    assert.ok(overlayText.includes('Sóng Ngầm'), `Overlay missing Sóng Ngầm in "${overlayText}"`)
    assert.ok(!overlayText.includes('CẤM CHỌN'), `Tournament draft should show roundLabel instead of generic CẤM CHỌN: "${overlayText}"`)

    await shootPanel(page, 'panel-tournament-1440.png')
    await shootOverlay(overlay, 'overlay-tournament-draft.png')

    // Trong trận: đoạn mở phủ kín, sau đó chỉ còn hai dải 97px
    await selectScene(panel, 'Trong trận')
    await publishCurrentScene(panel)
    await waitOverlayScene(overlay, 'IN_GAME')
    await overlay.waitForTimeout(2300)
    const introPng = readPngAlpha(await shootOverlay(overlay, 'overlay-ingame-intro.png'))
    assert.equal(introPng.alphaAt(960, 540), 255, 'In-game intro must cover the game')
    await overlay.waitForTimeout(3600)
    const barPng = readPngAlpha(await shootOverlay(overlay, 'overlay-ingame-bar.png'))
    for (const y of [100, 540, 980]) assert.equal(barPng.alphaAt(960, y), 0, `In-game y=${y} must be transparent`)
    for (const y of [48, 1040]) assert.equal(barPng.alphaAt(960, y), 255, `In-game band y=${y} must be opaque`)
    await shootPanel(page, 'panel-ingame-1440.png')

    assert.deepEqual(forbidden, [], 'No Supabase requests allowed')
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join('; ')}`)
    return { id: 'H', ok: true, detail: 'Phòng giải Đổi trận -> phát Cấm chọn có Hỏa Phượng vs Sóng Ngầm & nhãn vòng đấu; Trong trận có đoạn mở rồi thanh tỷ số' }
  } catch (err) {
    return { id: 'H', ok: false, detail: err.message }
  } finally {
    await context.close()
  }
}

async function flowG(browser) {
  const { context, errors, forbidden, attachErrorListeners } = await createContext(browser)
  try {
    const page = await context.newPage()
    attachErrorListeners(page, 'G:v1')
    const v2Requests = []
    const sceneRequests = []
    page.on('request', (req) => {
      const url = req.url()
      if (/broadcast\/v2\/(control\/(ControlPanel|BroadcastControl|LineupAirButton)\.|api\/|useControl|useOutput)/i.test(url)) {
        v2Requests.push(url)
      }
      if (/broadcast\/v2\/scenes\//i.test(url)) sceneRequests.push(url)
    })
    const assertNoV2 = async (when) => {
      assert.equal(
        await page.getByRole('region', { name: 'Điều khiển trình chiếu OBS' }).count(),
        0,
        `Broadcast v2 panel must not render when VITE_BROADCAST_V2 is unset (${when})`,
      )
      const v2Keys = await page.evaluate(() =>
        Object.keys(localStorage).filter((k) => /^customaov\.(broadcast\.v2|obs-v2)\./.test(k)),
      )
      assert.deepEqual(v2Keys, [], `No broadcast v2 localStorage keys expected (${when}): ${v2Keys.join(', ')}`)
      assert.deepEqual(v2Requests, [], `No broadcast v2 module requests expected (${when}): ${v2Requests.join(', ')}`)
    }
    await createRoom(page, URL_V1, 'Phòng Cờ Tắt V1', null)

    // Studio v1 hiện summary "Trình chiếu OBS · Điều khiển", không hiện bảng v2
    await page.getByText('Trình chiếu OBS · Điều khiển').waitFor({ state: 'visible', timeout: 10_000 })
    await assertNoV2('gather')
    assert.deepEqual(sceneRequests, [], `No scene file expected before a match: ${sceneRequests.join(', ')}`)

    // Khai báo và xem trước vẫn dùng được khi cờ tắt, chỉ không có nút phát
    await addGuests(page, 9)
    await startMatch(page)
    await declareInRoom(page, 1)
    const room = roomMatchStep(page)
    const previewBtn = room.getByRole('button', { name: 'Xem đội hình', exact: true })
    await assertEnabled(previewBtn, 'Xem đội hình should unlock after one player is declared')
    assert.equal(await room.getByRole('button', { name: 'Phát đội hình', exact: true }).count(), 0, 'Phát đội hình must not render when the flag is off')
    await page.waitForLoadState('networkidle')
    await assertNoV2('playing')
    const scenesBeforePreview = [...sceneRequests]

    await previewBtn.click()
    const preview = page.getByRole('dialog', { name: 'Xem trước đội hình' })
    await preview.locator('[data-scene="LINEUP"]').waitFor({ state: 'visible', timeout: 10_000 })
    assert.equal(await preview.locator('article').count(), 1, 'Preview must show the one declared player')
    assert.ok(sceneRequests.length > 0, 'Preview should load the scene files')
    await page.screenshot({ path: resolve(SHOTS_DIR, 'flag-off-preview.png') })
    await preview.getByRole('button', { name: 'Đóng xem trước đội hình' }).click()
    await preview.waitFor({ state: 'hidden', timeout: 5000 })
    await assertNoV2('after preview')
    assert.deepEqual(forbidden, [], 'No Supabase requests allowed')
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join('; ')}`)
    assert.deepEqual(scenesBeforePreview, [], `No scene file expected before Xem đội hình is opened: ${scenesBeforePreview.join(', ')}`)
    return { id: 'G', ok: true, detail: 'Tắt VITE_BROADCAST_V2 -> hiện Studio v1, không gọi hay ghi gì của kênh v2; khai báo và Xem đội hình vẫn chạy, file cảnh chỉ tải khi mở xem trước' }
  } catch (err) {
    return { id: 'G', ok: false, detail: err.message }
  } finally {
    await context.close()
  }
}

const t0 = Date.now()
const srvV2 = startVite(PORT_V2, true)
const srvV1 = startVite(PORT_V1, false)
let browser

try {
  await Promise.all([waitForServer(`${URL_V2}/overlay`), waitForServer(`${URL_V1}/rooms`)])
  browser = await chromium.launch({ channel: 'msedge', headless: true })

  // Ba làn song song, mỗi làn chạy tuần tự: mở cả sáu context cùng lúc làm Edge hết bộ nhớ và sập trang.
  const lanes = await Promise.all([
    [() => flowBCD(browser, ['C'])],
    [() => flowBCD(browser, ['B', 'D']), () => flowH(browser)],
    [() => flowA(browser), () => flowG(browser), () => flowEF(browser)],
  ].map(async (flows) => {
    const laneResults = []
    for (const run of flows) {
      const startedAt = Date.now()
      const flowResults = [await run()].flat()
      console.log(`${flowResults.map((r) => r.id).join('+')} took ${((Date.now() - startedAt) / 1000).toFixed(1)}s`)
      laneResults.push(...flowResults)
    }
    return laneResults
  }))

  const all = lanes.flat().sort((x, y) => x.id.localeCompare(y.id))
  for (const r of all) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.id}] ${r.detail}`)
  }
  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1)
  const failed = all.filter((r) => !r.ok)
  console.log(`SUMMARY: ${all.length - failed.length}/${all.length} passed in ${elapsedSec}s`)
  if (failed.length > 0) process.exitCode = 1
} finally {
  if (browser) await browser.close()
  stopProcess(srvV2)
  stopProcess(srvV1)
}
