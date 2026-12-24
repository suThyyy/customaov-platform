// Nghiệm thu HUY-109 (Playwright): link mời, cổng phòng, đăng nhập, trang chủ khách, ảnh chia sẻ, cộng đồng, nhãn mức độ.
// Chỉ chạy với server trên máy. Mọi request tới supabase.co / supabase.in bị chặn và phải bằng 0.
//
//   npx vite build --mode mock --outDir <tmp>
//   npx vite preview --outDir <tmp> --port 5196 --strictPort --host 127.0.0.1
//   PW_CHANNEL=chrome node scripts/e2e-entry.mjs http://127.0.0.1:5196 [authUrl]
//
// Form "Quên mật khẩu" chỉ có trong luồng Supabase, Mock không có. authUrl là bản build thứ hai trỏ tới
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

  async function open({ role, store, path, origin = base, backend }) {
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

if (authBase) cases['forgot-password Form Quên mật khẩu (backend giả)'] = async ({ check, open, shot }) => {
  const recover = []
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  const backend = (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const json = (status, value) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(value) })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (path === '/auth/v1/settings') return json(200, { external: { google: false } })
    if (path === '/auth/v1/recover') { recover.push(request.postDataJSON()); return json(200, {}) }
    return json(404, { code: 'PGRST202', message: 'not in fixture' })
  }
  const page = await open({ origin: authBase, path: '/?login=login', backend })
  const box = dialog(page)
  await box.getByRole('button', { name: 'Quên mật khẩu?' }).click()
  await box.getByRole('heading', { name: 'Quên mật khẩu' }).waitFor()
  check(true, 'mở được form Quên mật khẩu')
  await box.getByLabel('Email').fill('khong-phai-email')
  await box.getByRole('button', { name: 'Gửi thư đặt lại' }).click()
  check(await box.getByRole('alert').innerText() === 'Hãy nhập địa chỉ email hợp lệ.', 'email sai bị báo lỗi')
  check(recover.length === 0, 'email sai thì không gửi yêu cầu')
  await shot(page, 'forgot-invalid')
  await box.getByRole('button', { name: 'Quay lại đăng nhập' }).click()
  await box.getByLabel('Mật khẩu', { exact: true }).waitFor()
  check(await box.getByRole('alert').count() === 0, 'quay lại form đăng nhập, không còn lỗi cũ')
  await box.getByRole('button', { name: 'Quên mật khẩu?' }).click()
  await box.getByLabel('Email').fill('nguoi.choi@example.test')
  await box.getByRole('button', { name: 'Gửi thư đặt lại' }).click()
  await box.getByRole('status').waitFor()
  check((await box.getByRole('status').innerText()).startsWith('Nếu email này có tài khoản'), 'gửi xong báo câu trung tính, không lộ email có tài khoản hay không')
  check(recover.length === 1 && recover[0].email === 'nguoi.choi@example.test', `gửi đúng một yêu cầu (${recover.length})`)
  await shot(page, 'forgot-sent')
  const reset = await open({ origin: authBase, path: '/?login=reset', backend })
  await dialog(reset).getByRole('alert').waitFor()
  check((await dialog(reset).getByRole('alert').innerText()).includes('không hợp lệ hoặc đã hết hạn'), 'mở /?login=reset không có liên kết hợp lệ thì báo hết hạn')
  await shot(reset, 'reset-invalid')
}

const started = Date.now()
const jobs = Object.entries(cases).flatMap(([name, body]) => WIDTHS.map((width) => () => runCase(name, width, body)))
await Promise.all(Array.from({ length: PARALLEL }, async () => { while (jobs.length) await jobs.shift()() }))
await browser.close()

if (supabaseRequests.length) failures++
console.log(`${supabaseRequests.length ? 'FAIL' : 'ok  '} ${supabaseRequests.length} request tới Supabase${supabaseRequests.length ? `: ${supabaseRequests.join(', ')}` : ''}`)
if (!authBase) console.log('NOT RUN: form Quên mật khẩu (thiếu authUrl, xem đầu file)')
console.log(`\n${passed} đạt, ${failures} FAIL, ${Math.round((Date.now() - started) / 1000)} giây`)
process.exit(failures ? 1 : 0)
