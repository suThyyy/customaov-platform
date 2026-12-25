// Nghiệm thu HUY-109 (Playwright): link mời, cổng phòng, đăng nhập, trang chủ khách, ảnh chia sẻ, cộng đồng, nhãn mức độ.
// Chỉ chạy với server trên máy. Mọi request tới supabase.co / supabase.in bị chặn và phải bằng 0.
//
//   npx vite build --mode mock --outDir <tmp>
//   npx vite preview --outDir <tmp> --port 5196 --strictPort --host 127.0.0.1
//   PW_CHANNEL=chrome node scripts/e2e-entry.mjs http://127.0.0.1:5196 [authUrl]
//
// Quên / đặt lại mật khẩu và Google chỉ có trong luồng Supabase, Mock không có. authUrl là bản build thứ hai trỏ tới
// backend giả http://127.0.0.1:59999 (script tự trả lời trong trình duyệt, không có server nào ở đó):
//   VITE_DATA_SOURCE=supabase VITE_SUPABASE_URL=http://127.0.0.1:59999 VITE_SUPABASE_ANON_KEY=local-fixture
//   npx vite build --mode e2e-fixture --outDir <tmp2>
// Thiếu authUrl thì phần này được báo NOT RUN, không tính là đạt.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5196').origin
const authBase = process.argv[3] ? new URL(process.argv[3]).origin : null
for (const url of [base, authBase]) {
  if (url && !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw Error('Local server required')
}
const FAKE_BACKEND = 'http://127.0.0.1:59999'
const SHOTS = new URL('../screenshots/entry/', import.meta.url)
mkdirSync(SHOTS, { recursive: true })

const WIDTHS = [390, 1280]
const PARALLEL = 5
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL })
let passed = 0
let failures = 0
const supabaseRequests = []

const ROOM_KEY = 'customaov.room-modes-demo.v2'
const OPEN_CODE = 'INVITE-OPEN-7f3a'
const CLOSED_CODE = 'INVITE-CLOSED-9c1b'
const SECRETS = ['uid-host-secret', 'uid-member-secret', 'member-row-secret', 'Người Trong Đội', 'LOBBY-554433', 'room-open-secret', 'room-closed-secret']

/** Phòng demo đúng dạng RoomV2State (src/mocks/roomModes.ts), chủ phòng không phải tài khoản mẫu. */
function demoRoom(id, invite, name, closed) {
  const joined = '2026-12-25T12:00:00.000Z'
  const member = (key, user, display) => ({ id: key, room_id: id, user_id: user, member_kind: 'account', display_name: display, status: 'active', joined_at: joined, left_at: null })
  const members = [member(`${id}-host`, 'uid-host-secret', 'Chủ Kèo Demo'), member(`${id}-member-row-secret`, 'uid-member-secret', 'Người Trong Đội')]
  return {
    room: { id, host_user_id: 'uid-host-secret', room_name: name, invite_code: invite, room_mode: 'COMPETITIVE', lifecycle_contract_version: 2,
      phase_v2: closed ? 'CLOSED' : 'OPEN', status: closed ? 'closed' : 'open', best_of: 3, visibility: 'private', play_style: 'tryhard',
      allocation_mode: 'random', version: 1, current_round_no: 0 },
    version: 1, members, currentPlayers: [], preparation: null, series: null, games: [], gamePlayers: [],
    queue: members.map((m, i) => ({ id: `${m.id}-queue`, room_id: id, member_id: m.id, queue_seq: i + 1, status: 'waiting', selected_round_no: null, joined_at: joined })),
  }
}
const DEMO_STORE = JSON.stringify({
  rooms: {
    'room-open-secret': demoRoom('room-open-secret', OPEN_CODE, 'Kèo tối thứ Sáu', false),
    'room-closed-secret': demoRoom('room-closed-secret', CLOSED_CODE, 'Kèo đã xong', true),
  },
  history: {}, receipts: {},
  lobby: { 'game-1': { room_id: 'room-open-secret', code: 'LOBBY-554433', updated_at: '2026-12-25T12:00:00.000Z' } },
})

const pathOf = (page) => page.evaluate(() => location.pathname + location.search)
const bodyText = (page) => page.locator('body').innerText()
const dialog = (page) => page.getByRole('dialog')
/** HTML đang hiển thị, bỏ href đăng nhập vì href đó buộc phải chứa link quay lại. */
const htmlWithoutLoginLinks = (page) => page.evaluate(() => {
  const copy = document.body.cloneNode(true)
  copy.querySelectorAll('a[href*="login="]').forEach((a) => a.removeAttribute('href'))
  copy.querySelectorAll('script').forEach((s) => s.remove())
  return copy.innerHTML
})
/** Chữ và nhãn người dùng đọc được, gồm cả aria-label, title, placeholder. */
const readable = (page) => page.evaluate(() => [
  document.body.innerText,
  ...[...document.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap((el) => ['aria-label', 'title', 'placeholder'].map((n) => el.getAttribute(n) ?? '')),
].join('\n'))

async function runCase(name, width, body) {
  const lines = []
  const check = (ok, msg) => {
    if (ok) passed++
    else failures++
    lines.push(`  ${ok ? 'ok  ' : 'FAIL'} ${msg}`)
  }
  const errors = []
  const evil = []
  const contexts = []

  async function open({ role, store, path, origin = base, backend, session, watch }) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', locale: 'vi-VN' })
    contexts.push(context)
    context.setDefaultTimeout(8000)
    await context.addInitScript(({ role, store, key }) => {
      // Chỉ cài một lần, để đăng nhập trong ca kiểm tra không bị ghi đè khi trang tải lại.
      if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || sessionStorage.getItem('e2e-entry')) return
      sessionStorage.setItem('e2e-entry', '1')
      if (role) { localStorage.setItem('customaov.mockLoggedIn', '1'); sessionStorage.setItem('customaov.mockRole', role) }
      if (store) localStorage.setItem(key, store)
    }, { role, store, key: ROOM_KEY })
    if (session) await context.addInitScript(([key, value]) => {
      if (!sessionStorage.getItem('e2e-session')) { sessionStorage.setItem('e2e-session', '1'); localStorage.setItem(key, value) }
    }, [SESSION_KEY, JSON.stringify(session)])
    // Ghi lại mọi câu khớp `watch` từng hiện ra, kể cả chỉ trong một khung hình.
    if (watch) await context.addInitScript((source) => {
      const pattern = new RegExp(source, 'i')
      window.e2eSeen = []
      new MutationObserver(() => {
        const text = document.querySelector('[role=dialog]')?.textContent ?? ''
        if (pattern.test(text) && window.e2eSeen.at(-1) !== text) window.e2eSeen.push(text)
      }).observe(document, { childList: true, subtree: true, characterData: true })
    }, watch.source)
    if (backend) await context.route(`${FAKE_BACKEND}/**`, backend)
    await context.route((url) => url.hostname === 'evil.example', (route) => { evil.push(route.request().url()); return route.abort() })
    await context.route((url) => /(^|\.)supabase\.(co|in)$/.test(url.hostname), (route) => {
      supabaseRequests.push(route.request().url())
      return route.abort()
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
    if (path) await page.goto(origin + path, { waitUntil: 'load' })
    return page
  }
  const shot = async (page, label) => {
    const size = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: document.documentElement.clientWidth }))
    check(size.scroll <= size.view, `${label}: không cuộn ngang (${size.scroll}/${size.view})`)
    await page.screenshot({ path: new URL(`${label}-${width}.png`, SHOTS).pathname.replace(/^\/([A-Za-z]:)/, '$1') })
  }

  try {
    await body({ check, open, shot, width, evil })
  } catch (e) {
    check(false, `dừng giữa chừng: ${e.message.split('\n').slice(0, 4).join(' | ')}`)
    const page = contexts.at(-1)?.pages()[0]
    if (page) await page.screenshot({ path: new URL(`FAIL-${name.split(' ')[0]}-${width}.png`, SHOTS).pathname.replace(/^\/([A-Za-z]:)/, '$1') }).catch(() => {})
  }
  check(errors.length === 0, `không có lỗi JavaScript${errors.length ? `: ${errors.join(' ; ')}` : ''}`)
  await Promise.all(contexts.map((c) => c.close()))
  console.log(`[${width}] ${name}\n${lines.join('\n')}`)
}

async function checkNoSecrets(page, check, label, codes) {
  const html = await htmlWithoutLoginLinks(page)
  const leaked = [...SECRETS, ...codes].filter((s) => html.includes(s))
  check(leaked.length === 0, `${label}: không lộ mã người dùng, mã mời, danh sách người chơi, mã sảnh${leaked.length ? ` (lộ ${leaked.join(', ')})` : ''}`)
}

const cases = {
  async 'join-open Khách mở link mời phòng đang mở'({ check, open, shot }) {
    const link = `/join/${OPEN_CODE}?ref=zalo`
    const page = await open({ store: DEMO_STORE, path: link })
    const info = page.getByRole('region', { name: 'Thông tin phòng' })
    await info.waitFor()
    const text = await info.innerText()
    for (const part of ['Kèo tối thứ Sáu', 'Chủ Kèo Demo', 'BO3', 'Nghiêm túc', '2 người', 'Đang chờ người']) check(text.includes(part), `tóm tắt có "${part}"`)
    await checkNoSecrets(page, check, 'link mở', [OPEN_CODE])
    await shot(page, 'join-open')
    const login = page.getByRole('main').getByRole('link', { name: 'Đăng nhập để vào phòng' })
    check(await login.getAttribute('href') === `/?login=login&next=${encodeURIComponent(link)}`, 'nút đăng nhập giữ link mời')
    await login.click()
    await dialog(page).getByRole('button', { name: 'Vào bằng tài khoản mẫu' }).click()
    await page.getByLabel('Tên hiển thị').waitFor()
    check(await pathOf(page) === link, `đăng nhập xong về đúng link mời (${await pathOf(page)})`)
    await shot(page, 'join-open-after-login')
    // Phiên Mock không có hồ sơ nên ô tên trống, phải tự điền.
    await page.getByLabel('Tên hiển thị').fill('Khách Nghiệm Thu')
    await page.getByRole('main').getByRole('button', { name: 'Vào phòng', exact: true }).click()
    await page.waitForURL('**/rooms/room-open-secret')
    check(true, 'bấm Vào phòng thì vào đúng phòng')
  },
  async 'join-closed Khách mở link mời phòng đã đóng'({ check, open, shot }) {
    const page = await open({ store: DEMO_STORE, path: `/join/${CLOSED_CODE}` })
    const main = page.getByRole('main')
    await main.getByRole('alert').waitFor()
    check((await main.getByRole('alert').innerText()).includes('Phòng đã đóng'), 'báo phòng đã đóng')
    check(await main.getByRole('heading', { name: 'Kèo đã xong' }).count() === 1, 'vẫn thấy tên phòng')
    check(await main.getByRole('link', { name: 'Đăng nhập để vào phòng' }).count() === 0, 'không mời đăng nhập vào phòng đã đóng')
    await checkNoSecrets(page, check, 'link đã đóng', [CLOSED_CODE])
    await shot(page, 'join-closed')
  },
  async 'join-wrong Khách mở link mời sai'({ check, open, shot }) {
    const page = await open({ store: DEMO_STORE, path: '/join/WRONG-CODE-0000' })
    const main = page.getByRole('main')
    await main.getByRole('alert').waitFor()
    check(await main.getByRole('alert').innerText() === 'Link mời không đúng hoặc đã hết hiệu lực.', 'báo link mời không đúng')
    check(!/Kèo tối thứ Sáu|Kèo đã xong|Chủ Kèo Demo/.test(await bodyText(page)), 'không hiện phòng nào khác')
    await checkNoSecrets(page, check, 'link sai', [OPEN_CODE, CLOSED_CODE, 'WRONG-CODE-0000'])
    await shot(page, 'join-wrong')
  },
  async 'room-gate Khách mở /rooms/AOV-1024'({ check, open, shot }) {
    const page = await open({ path: '/rooms/AOV-1024' })
    const main = page.getByRole('main')
    const login = main.getByRole('link', { name: 'Đăng nhập để vào phòng' })
    await login.waitFor()
    check(await pathOf(page) === '/rooms/AOV-1024', `ở lại trang (${await pathOf(page)})`)
    check(await dialog(page).count() === 0, 'không bật hộp đăng nhập đè lên trang')
    const html = await htmlWithoutLoginLinks(page)
    const shown = ['Kèo giao hữu', 'Team A vs B', 'Suthy', 'HieuKM', 'Rika', 'Long2K', 'PhucT', 'NaNM', 'AOV-1024'].filter((s) => html.toLowerCase().includes(s.toLowerCase()))
    check(shown.length === 0, `không có dữ liệu phòng${shown.length ? ` (thấy ${shown.join(', ')})` : ''}`)
    check(await page.evaluate((k) => localStorage.getItem(k), ROOM_KEY) === null, 'không chép phòng mẫu vào bộ nhớ của khách')
    await shot(page, 'room-gate')
    await login.click()
    await dialog(page).getByRole('button', { name: 'Vào bằng tài khoản mẫu' }).click()
    await page.waitForURL('**/rooms/AOV-1024')
    check(true, 'đăng nhập xong vào lại đúng phòng')
  },
  async 'dashboard-guard Khách mở /dashboard'({ check, open, shot }) {
    const page = await open({ path: '/dashboard' })
    await dialog(page).waitFor()
    check(await pathOf(page) === '/?login=login&next=%2Fdashboard', `chuyển về đăng nhập (${await pathOf(page)})`)
    await shot(page, 'dashboard-guard')
  },
  async 'login-reset /?login=reset ở Mock'({ check, open, shot }) {
    const guest = await open({ path: '/?login=reset' })
    await guest.getByRole('heading', { level: 1 }).first().waitFor()
    check(await dialog(guest).count() === 0, 'khách: Mock không mở form đặt lại mật khẩu')
    check(new URL(guest.url()).pathname === '/', 'khách: ở lại trang chủ')
    await shot(guest, 'login-reset')
    const user = await open({ role: 'user', path: '/?login=reset' })
    await user.waitForURL('**/dashboard')
    check(true, 'đã đăng nhập: về /dashboard')
  },
  async 'unsafe-next next trỏ ra ngoài'({ check, open, evil }) {
    for (const target of ['//evil.example', 'https://evil.example', '/\\evil.example']) {
      const query = `/?login=login&next=${encodeURIComponent(target)}`
      const guest = await open({ path: query })
      await dialog(guest).getByRole('button', { name: 'Vào bằng tài khoản mẫu' }).click()
      await guest.waitForURL('**/dashboard').catch(() => {})
      check(guest.url() === `${base}/dashboard`, `khách đăng nhập với next=${target} → ${guest.url()}`)
      const user = await open({ role: 'user', path: query })
      await user.waitForURL('**/dashboard').catch(() => {})
      check(user.url() === `${base}/dashboard`, `đã đăng nhập, next=${target} → ${user.url()}`)
    }
    check(evil.length === 0, `không có request tới evil.example (${evil.length})`)
  },
  async 'home-guest Trang chủ khách'({ check, open, shot }) {
    const page = await open({ path: '/' })
    const section = page.locator('#community')
    await section.scrollIntoViewIfNeeded()
    await page.getByRole('link', { name: 'Khám phá cộng đồng' }).waitFor()
    const text = await readable(page)
    check(!/12[.,]?400/.test(text), 'không có "12.400+"')
    check(!/3[.,]?800/.test(text), 'không có "3.800+"')
    const made45 = text.split('\n').filter((l) => /(?<![\d.,:/])45(?![\d.,:/])/.test(l))
    check(made45.length === 0, `không có số 45 bịa${made45.length ? ` (${made45.join(' | ')})` : ''}`)
    await shot(page, 'home-community')
    await page.evaluate(() => scrollTo(0, 0))
    await shot(page, 'home-top')
  },
  async 'share-image Ảnh chia sẻ link'({ check, open }) {
    const page = await open({})
    const html = await (await page.request.get(`${base}/`)).text()
    for (const name of ['og:image', 'twitter:image']) {
      const content = html.match(new RegExp(`<meta[^>]*(?:property|name)="${name}"[^>]*content="([^"]*)"`))?.[1] ?? ''
      check(/^https:\/\/[^/]+\/og\/cover\.jpg$/.test(content), `${name} là URL đầy đủ (${content})`)
    }
    const res = await page.request.get(`${base}/og/cover.jpg`)
    const bytes = await res.body()
    check(res.status() === 200, `/og/cover.jpg trả về ${res.status()}`)
    check(res.headers()['content-type'] === 'image/jpeg', `kiểu ${res.headers()['content-type']}`)
    check(bytes[0] === 0xff && bytes[1] === 0xd8, 'nội dung đúng là JPEG')
    check(bytes.length < 300 * 1024, `nặng ${Math.round(bytes.length / 1024)} KB, dưới 300 KB`)
  },
  async 'community Năm tab trong trang cộng đồng'({ check, open, shot, width }) {
    const page = await open({ role: 'user', path: '/communities/arena' })
    const list = page.getByRole('tablist', { name: 'Mục trong cộng đồng' })
    await list.waitFor()
    await page.evaluate(() => document.fonts.ready.then(() => true))
    for (const name of ['Lịch kèo', 'Xếp hạng', 'Thành viên', 'Bảng tin', 'Đội tuyển']) {
      const tab = list.getByRole('tab', { name, exact: true })
      await tab.click()
      check(await tab.getAttribute('aria-selected') === 'true', `mở được tab ${name}`)
      const boxes = await list.getByRole('tab').evaluateAll((tabs) => tabs.map((t) => { const r = t.getBoundingClientRect(); return [t.innerText, Math.round(r.left), Math.round(r.right)] }))
      const outside = boxes.filter(([, left, right]) => left < 0 || right > width)
      check(boxes.length === 5 && outside.length === 0, `đang ở ${name}: đủ 5 tab trong màn hình${outside.length ? ` (tràn ${JSON.stringify(outside)})` : ''}`)
      await shot(page, await tab.getAttribute('id'))
    }
  },
  async 'style-labels Nhãn mức độ ở danh sách và cấu hình phòng'({ check, open, shot }) {
    const noEnglish = async (page, label) => {
      const hits = (await readable(page)).split('\n').filter((l) => /\b(fun|tryhard)\b/i.test(l))
      check(hits.length === 0, `${label}: không có nhãn Fun / Tryhard${hits.length ? ` (${[...new Set(hits)].join(' | ')})` : ''}`)
    }
    const guest = await open({ path: '/rooms' })
    await guest.getByRole('heading', { name: 'Phòng đang mở' }).waitFor()
    await guest.getByRole('main').getByText('Vui vẻ', { exact: true }).filter({ visible: true }).first().waitFor()
    await noEnglish(guest, 'khách ở /rooms')
    await shot(guest, 'rooms-guest')
    const page = await open({ role: 'admin', path: '/rooms' })
    await page.getByRole('main').getByText('Nghiêm túc', { exact: true }).filter({ visible: true }).first().waitFor()
    await noEnglish(page, 'admin ở /rooms')
    await shot(page, 'rooms-admin')
    await page.goto(`${base}/rooms/new`)
    await page.getByLabel('Tên phòng').fill('Kèo nghiệm thu')
    await noEnglish(page, 'màn tạo phòng')
    await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click()
    await page.getByRole('button', { name: 'Cấu hình phòng', exact: true }).click()
    const settings = page.getByRole('dialog', { name: 'Cấu hình phòng' })
    const level = settings.getByRole('radiogroup', { name: 'Mức độ' })
    await level.waitFor()
    check(await level.getByRole('radio', { name: /^Vui vẻ/ }).count() === 1 && await level.getByRole('radio', { name: /^Nghiêm túc/ }).count() === 1, 'chủ phòng chọn giữa Vui vẻ và Nghiêm túc')
    await noEnglish(page, 'cấu hình phòng')
    await shot(page, 'room-settings')
  },
}

// ---- Luồng Supabase với backend giả ----
// Token chỉ là dữ liệu mẫu, không ký (alg none), không dùng được ở đâu khác.
const SESSION_KEY = 'sb-127-auth-token'
const LINK = '/join/E2E-CODE?ref=mail'
const RESET_PATH = `/?login=reset&next=${encodeURIComponent(LINK)}`
const NEW_PASSWORD = 'fixture-new-password'
const EXPIRED = /hết hạn|không hợp lệ|không đúng/
const TOTP = { id: '00000000-0000-4000-8000-0000000000f1', factor_type: 'totp', status: 'verified', friendly_name: 'fixture', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const fakeUser = (factors = []) => ({
  id: '00000000-0000-4000-8000-00000000e2e1', aud: 'authenticated', role: 'authenticated', email: 'nguoi.choi@example.test',
  app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], factors, created_at: '2026-12-01T00:00:00Z',
})
function fakeSession(user, aal = 'aal1') {
  const now = Math.floor(Date.now() / 1000)
  const claims = { sub: user.id, aud: 'authenticated', role: 'authenticated', aal, amr: [{ method: 'otp', timestamp: now }], session_id: 'fixture-session', iat: now, exp: now + 3600 }
  return { access_token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.fixture-not-signed`, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user }
}
const recoveryHash = (session) => `#${new URLSearchParams({
  access_token: session.access_token, expires_in: '3600', expires_at: String(session.expires_at), refresh_token: session.refresh_token, token_type: 'bearer', type: 'recovery',
})}`

/** Trả lời mọi request tới backend giả ngay trong trình duyệt và ghi lại các lần gọi Auth theo thứ tự. */
function fakeAuth({ google = false, userDelay = 0, factors = [] } = {}) {
  const user = fakeUser(factors)
  const calls = []
  const handler = async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const cors = {
      'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
    }
    const json = (status, value) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(value) })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const name = `${request.method()} ${url.pathname.replace('/auth/v1', '')}`
    if (url.pathname.startsWith('/auth/v1/')) calls.push({ name, query: url.searchParams, body: request.postData() ? request.postDataJSON() : null })
    switch (name) {
      case 'GET /settings': return json(200, { external: { google } })
      case 'GET /user':
        if (userDelay) await new Promise((resolve) => setTimeout(resolve, userDelay))
        return json(200, user)
      case 'PUT /user': return json(200, user)
      case 'POST /recover': return json(200, {})
      case 'POST /logout': return route.fulfill({ status: 204, headers: cors })
      case 'POST /token': return json(200, fakeSession(user))
      case `POST /factors/${TOTP.id}/challenge`: return json(200, { id: 'fixture-challenge', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 })
      case `POST /factors/${TOTP.id}/verify`: return json(200, fakeSession(user, 'aal2'))
      case 'GET /authorize': return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Google giả</title><h1>Google giả</h1>' })
      case 'GET /rest/v1/profiles': return json(200, { id: user.id, role: 'user', display_name: 'Người Chơi Mẫu', avatar_url: null, bio: null, created_at: user.created_at })
      case 'POST /rest/v1/rpc/read_my_platform_role': return json(200, 'user')
      default: return json(404, { code: 'PGRST202', message: 'not in fixture' })
    }
  }
  return { user, calls, handler, named: (name) => calls.filter((c) => c.name === name) }
}

const authCases = {
  async 'forgot-password Form Quên mật khẩu, focus và link quay lại'({ check, open, shot }) {
    const auth = fakeAuth()
    const page = await open({ origin: authBase, path: `/?login=login&next=${encodeURIComponent(LINK)}`, backend: auth.handler })
    const box = dialog(page)
    /** Đi hết vòng Tab: focus phải luôn ở trong hộp thoại. */
    const focusStays = async (label) => {
      const outside = () => page.evaluate(() => {
        const el = document.activeElement
        return el?.closest('[role=dialog]') ? '' : `${el?.tagName} "${(el?.getAttribute('aria-label') ?? el?.textContent ?? '').trim().slice(0, 40)}"`
      })
      // Hộp thoại đặt focus sau một setTimeout(0)
      await page.waitForFunction(() => document.activeElement?.closest('[role=dialog]'), null, { timeout: 500 }).catch(() => {})
      const first = await outside()
      check(!first, `${label}: focus nằm trong hộp thoại ngay khi đổi màn${first ? ` (đang ở ${first})` : ''}`)
      const escaped = []
      for (const [i, key] of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab'].entries()) {
        await page.keyboard.press(key)
        const place = await outside()
        if (place) escaped.push(`lần ${i + 1} ${key}: ${place}`)
      }
      check(escaped.length === 0, `${label}: bấm Tab nhiều lần vẫn trong hộp thoại${escaped.length ? ` (${escaped.join('; ')})` : ''}`)
    }
    const forgot = box.getByRole('button', { name: 'Quên mật khẩu?' })
    await forgot.focus()
    await page.keyboard.press('Enter')
    await box.getByRole('heading', { name: 'Quên mật khẩu' }).waitFor()
    await focusStays('form Quên mật khẩu')
    await box.getByLabel('Email').fill('khong-phai-email')
    await box.getByRole('button', { name: 'Gửi thư đặt lại' }).click()
    check(await box.getByRole('alert').innerText() === 'Hãy nhập địa chỉ email hợp lệ.', 'email sai bị báo lỗi')
    check(auth.named('POST /recover').length === 0, 'email sai thì không gửi yêu cầu')
    await shot(page, 'forgot-invalid')
    await box.getByRole('button', { name: 'Quay lại đăng nhập' }).click()
    await box.getByLabel('Mật khẩu', { exact: true }).waitFor()
    check(await box.getByRole('alert').count() === 0, 'quay lại form đăng nhập, không còn lỗi cũ')
    await forgot.click()
    await box.getByLabel('Email').fill('nguoi.choi@example.test')
    await page.keyboard.press('Enter')
    const sent = box.getByText(/^Nếu email này có tài khoản/)
    await sent.waitFor()
    check(true, 'gửi xong báo câu trung tính, không lộ email có tài khoản hay không')
    await focusStays('màn đã gửi thư')
    const recover = auth.named('POST /recover')
    check(recover.length === 1 && recover[0].body.email === 'nguoi.choi@example.test', `gửi đúng một yêu cầu (${recover.length})`)
    const back = new URL(recover[0]?.query.get('redirect_to') ?? 'about:blank')
    check(back.origin === authBase && back.searchParams.get('login') === 'reset' && back.searchParams.get('next') === LINK, `redirect_to mang theo next (${back.href})`)
    await shot(page, 'forgot-sent')
  },
  async 'recovery-link Link đặt lại mật khẩu, máy chủ trả lời ngay và chậm 1,5 giây'({ check, open, shot }) {
    for (const userDelay of [0, 1500]) {
      const label = userDelay ? 'máy chủ chậm' : 'máy chủ nhanh'
      const auth = fakeAuth({ userDelay })
      const page = await open({ origin: authBase, path: RESET_PATH + recoveryHash(fakeSession(auth.user)), backend: auth.handler, watch: EXPIRED })
      await dialog(page).getByLabel('Mật khẩu mới', { exact: true }).waitFor()
      check(auth.named('GET /user').length > 0, `${label}: link được máy chủ kiểm tra`)
      check(true, `${label}: hiện form mật khẩu mới`)
      const seen = await page.evaluate(() => window.e2eSeen)
      check(seen.length === 0, `${label}: không chớp thông báo hết hạn${seen.length ? ` (${seen.join(' | ')})` : ''}`)
      await page.waitForTimeout(600)
      check(await dialog(page).getByLabel('Mật khẩu mới', { exact: true }).isVisible(), `${label}: form không tự biến mất`)
      check(!page.url().includes('access_token'), `${label}: token không còn trên thanh địa chỉ`)
      if (userDelay) await shot(page, 'recovery-form')
    }
  },
  async 'recovery-save Tải lại giữa chừng rồi lưu mật khẩu'({ check, open, shot }) {
    const auth = fakeAuth()
    const page = await open({ origin: authBase, path: RESET_PATH + recoveryHash(fakeSession(auth.user)), backend: auth.handler, watch: EXPIRED })
    const field = dialog(page).getByLabel('Mật khẩu mới', { exact: true })
    await field.waitFor()
    await page.reload({ waitUntil: 'load' })
    await field.waitFor()
    check(true, 'tải lại trang vẫn còn form')
    check((await page.evaluate(() => window.e2eSeen)).length === 0, 'tải lại không chớp thông báo hết hạn')
    await shot(page, 'recovery-reload')
    await field.fill(NEW_PASSWORD)
    await dialog(page).getByLabel('Nhập lại mật khẩu mới').fill(NEW_PASSWORD)
    await dialog(page).getByRole('button', { name: 'Cập nhật mật khẩu' }).click()
    await page.waitForURL((url) => url.pathname + url.search === LINK)
    check(true, 'lưu xong tới đúng next')
    const puts = auth.named('PUT /user')
    check(puts.length === 1 && puts[0].body.password === NEW_PASSWORD, `gọi PUT /auth/v1/user đúng một lần với mật khẩu mới (${puts.length})`)
    await shot(page, 'recovery-saved')
  },
  async 'recovery-close Đóng form, và phiên thường mở /?login=reset'({ check, open, shot }) {
    const auth = fakeAuth()
    const page = await open({ origin: authBase, path: RESET_PATH + recoveryHash(fakeSession(auth.user)), backend: auth.handler })
    await dialog(page).getByLabel('Mật khẩu mới', { exact: true }).waitFor()
    await page.mouse.click(4, 4)
    check(await dialog(page).getByLabel('Mật khẩu mới', { exact: true }).isVisible(), 'bấm nhầm ra nền không làm mất form')
    await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).click()
    const notice = page.getByText(/mật khẩu.*(chưa|không).*đổi|(chưa|không).*đổi.*mật khẩu/i).first()
    await notice.waitFor().catch(() => {})
    check(await notice.isVisible(), 'đóng form thì báo mật khẩu chưa đổi')
    check(auth.named('PUT /user').length === 0, 'đóng form thì không gọi đổi mật khẩu')
    await shot(page, 'recovery-closed')

    const plain = fakeAuth()
    const user = await open({ origin: authBase, path: '/?login=reset', backend: plain.handler, session: fakeSession(plain.user), watch: /Nhập lại mật khẩu mới/ })
    await user.getByRole('button', { name: /^Tài khoản/ }).first().waitFor()
    await user.waitForTimeout(600)
    check(await user.getByLabel('Mật khẩu mới', { exact: true }).count() === 0, 'phiên đăng nhập thường không được form đổi mật khẩu')
    check((await user.evaluate(() => window.e2eSeen)).length === 0, 'form đó cũng không chớp lên')
    await shot(user, 'reset-plain-session')
  },
  async 'recovery-expired Link đã hết hạn'({ check, open, shot }) {
    const auth = fakeAuth()
    const hash = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    const page = await open({ origin: authBase, path: RESET_PATH + hash, backend: auth.handler })
    const box = dialog(page)
    await box.getByText(/hết hạn/).first().waitFor()
    check(true, 'báo link đã hết hạn')
    check(await box.getByLabel('Mật khẩu mới', { exact: true }).count() === 0, 'không cho nhập mật khẩu mới')
    await shot(page, 'recovery-expired')
    await box.getByRole('button', { name: /gửi lại|gửi thư/i }).click()
    await box.getByLabel('Email').fill('nguoi.choi@example.test')
    await box.getByRole('button', { name: 'Gửi thư đặt lại' }).click()
    await box.getByText(/^Nếu email này có tài khoản/).waitFor()
    const back = new URL(auth.named('POST /recover')[0]?.query.get('redirect_to') ?? 'about:blank')
    check(back.searchParams.get('next') === LINK, `xin thư mới được và vẫn giữ next (${back.href})`)
    const guest = await open({ origin: authBase, path: '/?login=reset', backend: fakeAuth().handler })
    await dialog(guest).getByRole('alert').waitFor()
    check((await dialog(guest).getByRole('alert').innerText()).includes('không hợp lệ hoặc đã hết hạn'), 'khách mở /?login=reset không có link thì báo hết hạn')
    check(await dialog(guest).getByLabel('Mật khẩu mới', { exact: true }).count() === 0, 'khách không có link thì không được form đổi mật khẩu')
    await shot(guest, 'reset-invalid')
  },
  async 'google Nút Google, đường đi và đường về khi lỗi'({ check, open, shot }) {
    const path = `/?login=login&next=${encodeURIComponent(LINK)}`
    const off = fakeAuth({ google: false })
    const offPage = await open({ origin: authBase, backend: off.handler })
    const answered = offPage.waitForResponse((r) => r.url().endsWith('/auth/v1/settings'))
    await offPage.goto(authBase + path)
    await answered
    await offPage.waitForTimeout(400)
    check(await dialog(offPage).isVisible() && await dialog(offPage).getByRole('button', { name: /Google/ }).count() === 0, 'máy chủ tắt Google thì ẩn nút')
    const on = fakeAuth({ google: true })
    const page = await open({ origin: authBase, path, backend: on.handler })
    const button = dialog(page).getByRole('button', { name: /Google/ })
    await button.waitFor()
    check(true, 'máy chủ bật Google thì hiện nút')
    await shot(page, 'google-button')
    await button.click()
    await page.getByRole('heading', { name: 'Google giả' }).waitFor()
    const [authorize] = on.named('GET /authorize')
    check(authorize?.query.get('provider') === 'google', 'bấm nút thì tới /auth/v1/authorize của Google')
    const back = new URL(authorize?.query.get('redirect_to') ?? 'about:blank')
    check(back.origin === authBase && back.searchParams.get('next') === LINK, `redirect_to mang theo next (${back.href})`)
    // Supabase gắn lỗi vào cả query lẫn hash của chính redirect_to.
    const error = { error: 'access_denied', error_description: 'The user denied the request' }
    for (const [key, value] of Object.entries(error)) back.searchParams.set(key, value)
    back.hash = new URLSearchParams(error).toString()
    await page.goto(back.href)
    await dialog(page).getByRole('alert').waitFor()
    const text = await dialog(page).getByRole('alert').innerText()
    check(text.length > 0 && !/denied|access_/.test(text), `quay về có lỗi thì báo trong hộp đăng nhập ("${text}")`)
    await shot(page, 'google-error')
    await dialog(page).getByLabel('Email').fill('nguoi.choi@example.test')
    await dialog(page).getByLabel('Mật khẩu', { exact: true }).fill('fixture-password')
    await dialog(page).getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await page.waitForURL((url) => url.pathname + url.search === LINK)
    check(true, 'sau lỗi, đăng nhập bằng email vẫn tới đúng next')
  },
  async 'recovery-mfa Tài khoản có xác thực hai lớp'({ check, open, shot }) {
    const auth = fakeAuth({ factors: [TOTP] })
    const page = await open({ origin: authBase, path: RESET_PATH + recoveryHash(fakeSession(auth.user, 'aal1')), backend: auth.handler })
    const box = dialog(page)
    await box.getByLabel('Mật khẩu mới', { exact: true }).fill(NEW_PASSWORD)
    await box.getByLabel('Nhập lại mật khẩu mới').fill(NEW_PASSWORD)
    await box.getByRole('button', { name: 'Cập nhật mật khẩu' }).click()
    const code = box.getByRole('textbox', { name: /mã/i })
    await code.waitFor()
    check(auth.named('PUT /user').length === 0, 'hỏi mã trước khi lưu mật khẩu')
    await shot(page, 'recovery-mfa')
    await code.fill('123456')
    await box.locator('button[type=submit]').click()
    await page.waitForURL((url) => url.pathname + url.search === LINK)
    const order = auth.calls.map((c) => c.name).filter((n) => /\/factors\/|^PUT/.test(n)).map((n) => n.split('/').at(-1))
    check(order.join(' → ') === 'challenge → verify → user', `thứ tự gọi: ${order.join(' → ')}`)
    check(auth.named(`POST /factors/${TOTP.id}/verify`)[0]?.body.code === '123456', 'gửi đúng mã đã nhập')
    check(auth.named('PUT /user')[0]?.body.password === NEW_PASSWORD, 'lưu đúng mật khẩu mới')
  },
}
if (authBase) Object.assign(cases, authCases)

const started = Date.now()
const jobs = Object.entries(cases).flatMap(([name, body]) => WIDTHS.map((width) => () => runCase(name, width, body)))
await Promise.all(Array.from({ length: PARALLEL }, async () => { while (jobs.length) await jobs.shift()() }))
await browser.close()

if (supabaseRequests.length) failures++
console.log(`${supabaseRequests.length ? 'FAIL' : 'ok  '} ${supabaseRequests.length} request tới Supabase${supabaseRequests.length ? `: ${supabaseRequests.join(', ')}` : ''}`)
if (!authBase) console.log('NOT RUN: quên / đặt lại mật khẩu và Google (thiếu authUrl, xem đầu file)')
console.log(`\n${passed} đạt, ${failures} FAIL, ${Math.round((Date.now() - started) / 1000)} giây`)
process.exit(failures ? 1 : 0)
