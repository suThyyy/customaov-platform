// Local Mock browser walk-through of the Room flow (room.html). Refuses hosted URLs and blocks Supabase.
// Usage: node scripts/e2e-room-flow.mjs http://localhost:5174 <screenshot dir>
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const target = new URL(process.argv[2] ?? 'http://localhost:5174');
const shots = process.argv[3];
if (!['127.0.0.1', 'localhost'].includes(target.hostname) || target.protocol !== 'http:') throw Error('Loopback Mock server required');
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.ROOM_BROWSER || 'msedge' });
const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });
await context.addInitScript(() => { localStorage.setItem('customaov.mockLoggedIn', '1'); sessionStorage.setItem('customaov.mockRole', 'admin') });
const forbidden = [], errors = [];
await context.route('**/*', route => { if (/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)) { forbidden.push(route.request().url()); return route.abort() } return route.continue() });
const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) });
let checks = 0;
const verify = (a, b, m) => { assert.deepEqual(a, b, m); checks++ };
const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')));
const room = () => new URL(page.url()).pathname.split('/').at(-1);
const state = async () => (await store()).rooms[room()];
const btn = name => page.getByRole('button', { name, exact: true });
const dialog = () => page.getByRole('dialog');
async function shoot(name) {
  if (!shots) return;
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    verify(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width} (${name})`);
    if (width === 390 || width === 1280) await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}
async function create(name, bo) {
  await page.goto(new URL('/rooms/new', target).href);
  await page.getByLabel('Tên phòng').fill(name);
  await btn('Tạo phòng').click();
  await btn('Cấu hình phòng').click();
  await page.getByRole('dialog', { name: 'Cấu hình phòng' }).waitFor();
  await page.getByRole('radio', { name: new RegExp(`^${bo ? `BO${bo}` : 'Từng ván'}`) }).click();
  await page.getByRole('radio', { name: /^Vui vẻ/ }).click();
  await btn('Lưu cấu hình').click();
  await page.getByText('Danh sách ván này (1/10)').waitFor();
}
async function addGuests(n, from = 1) {
  if (!(await page.locator('#room-guest').isVisible())) await page.locator('.v3-add summary').click();
  for (let i = 0; i < n; i++) {
    await page.getByPlaceholder('Nhập tên người chơi').fill(`Người ${from + i}`);
    await page.getByRole('complementary', { name: 'Thông tin phòng và hàng chờ' }).getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.getByText(`Đã thêm Người ${from + i} vào phòng.`).first().waitFor();
  }
}
async function split() { await btn('Chia đội').click(); await page.getByRole('region', { name: 'Đội hình đã chia' }).or(page.locator('section[aria-label="Đội hình đã chia"]')).first().waitFor() }
async function start() { await btn('Bắt đầu trận').click(); await dialog().getByRole('button', { name: 'Bắt đầu trận' }).click(); await page.locator('section[aria-label="Đang đấu"]').waitFor() }
async function result(winner = 'Đội Xanh', matchId = '') {
  await btn('Nhập kết quả').click();
  await dialog().getByRole('radio', { name: `${winner} thắng` }).click();
  if (matchId) await dialog().getByPlaceholder('VD: 7731 0458 2210').fill(matchId);
  await dialog().getByRole('checkbox').check();
  await dialog().getByRole('button', { name: 'Xác nhận kết quả' }).click();
  await page.locator('section[aria-label="Kết quả ván đấu"]').waitFor();
}
try {
  // NORMAL: setup, gather 10 with the Host, split, start, lanes/heroes, lobby ID, result without Match ID, keep and requeue.
  await create('Custom tối thứ 6');
  await shoot('01-gather');
  await addGuests(10);
  verify((await state()).members.length, 11);
  await split();
  verify((await state()).currentPlayers.filter(p => p.team).length, 10);
  await shoot('02-split');
  const beforeDrag = await state();
  const blueFirst = beforeDrag.currentPlayers.find(p => p.team === 'a'), redFirst = beforeDrag.currentPlayers.find(p => p.team === 'b');
  await page.locator('section[aria-label="Đội hình đã chia"] section[aria-label="Đội Xanh"] li button').first().dragTo(page.locator('section[aria-label="Đội hình đã chia"] section[aria-label="Đội Đỏ"] li').first());
  // The swap is saved a moment after the drop; the two checks below still decide the outcome.
  await page.waitForFunction(({ roomId, memberId }) => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[roomId].currentPlayers.find(p => p.member_id === memberId).team === 'b', { roomId: room(), memberId: blueFirst.member_id }, { timeout: 5000 }).catch(() => undefined);
  verify((await state()).currentPlayers.find(p => p.member_id === blueFirst.member_id).team, 'b', 'Drag swaps Blue player to Red');
  verify((await state()).currentPlayers.find(p => p.member_id === redFirst.member_id).team, 'a', 'Drag swaps Red player to Blue');
  // Move a player to the queue before start: first waiting player takes the slot.
  const before = await state(), mover = before.members.find(m => m.id === before.currentPlayers.find(p => p.member_id !== before.members[0].id).member_id);
  await page.locator('section[aria-label="Đội hình đã chia"]').getByRole('button', { name: mover.display_name, exact: true }).click();
  await dialog().getByRole('button', { name: 'Chuyển xuống hàng chờ' }).click();
  await page.getByText(`Đã chuyển ${mover.display_name} xuống hàng chờ.`).first().waitFor();
  verify((await state()).currentPlayers.length, 10);
  const currentAfterQueueMove = await state(), kickedPlayer = currentAfterQueueMove.currentPlayers.find(p => currentAfterQueueMove.members.find(m => m.id === p.member_id).user_id !== currentAfterQueueMove.room.host_user_id);
  const kicked = currentAfterQueueMove.members.find(m => m.id === kickedPlayer.member_id);
  await page.locator('section[aria-label="Đội hình đã chia"] li').filter({ has: page.getByRole('button', { name: kicked.display_name, exact: true }) }).getByRole('button', { name: 'Thao tác người chơi' }).click();
  await page.getByRole('menuitem', { name: 'Kick' }).click();
  await dialog().getByRole('button', { name: 'Kick' }).click();
  await page.waitForFunction(({ roomId, memberId }) => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[roomId].members.find(m => m.id === memberId).status === 'kicked', { roomId: room(), memberId: kicked.id });
  verify((await state()).members.find(m => m.id === kicked.id).status, 'kicked', `Kick updates ${kicked.display_name}`);
  verify((await state()).currentPlayers.length, 9, 'Kick leaves an open team slot');
  await page.getByRole('button', { name: /Vị trí .* Thêm người chơi/ }).first().click();
  await dialog().getByRole('heading', { name: /Bổ sung vị trí/ }).waitFor();
  const queued = (await state()).queue.find(q => q.status === 'waiting');
  const queuedName = (await state()).members.find(m => m.id === queued.member_id).display_name;
  await dialog().getByRole('button', { name: new RegExp(queuedName) }).click();
  await page.waitForFunction(({ roomId, memberId }) => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[roomId].currentPlayers.some(p => p.member_id === memberId), { roomId: room(), memberId: queued.member_id });
  verify((await state()).currentPlayers.length, 10, 'Waiting player fills the open slot');
  const beforeQuickAdd = await state(), nextKickPlayer = beforeQuickAdd.currentPlayers.find(p => beforeQuickAdd.members.find(m => m.id === p.member_id).user_id !== beforeQuickAdd.room.host_user_id);
  const nextKickMember = beforeQuickAdd.members.find(m => m.id === nextKickPlayer.member_id);
  await page.locator('section[aria-label="Đội hình đã chia"] li').filter({ has: page.getByRole('button', { name: nextKickMember.display_name, exact: true }) }).getByRole('button', { name: 'Thao tác người chơi' }).click();
  await page.getByRole('menuitem', { name: 'Kick' }).click();
  await dialog().getByRole('button', { name: 'Kick' }).click();
  await page.waitForFunction(({ roomId, memberId }) => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[roomId].members.find(m => m.id === memberId).status === 'kicked', { roomId: room(), memberId: nextKickMember.id });
  verify((await state()).currentPlayers.length, 9, 'Second kick opens a slot for quick add');
  await page.getByRole('button', { name: /Vị trí .* Thêm người chơi/ }).first().click();
  await dialog().getByRole('textbox', { name: 'Thêm người chơi' }).fill('Quick Guest');
  await dialog().getByRole('button', { name: 'Thêm và xếp vào vị trí' }).click();
  await page.waitForFunction(({ roomId }) => { const s = JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[roomId]; const m = s.members.find(x => x.display_name === 'Quick Guest'); return m && s.currentPlayers.some(p => p.member_id === m.id) }, { roomId: room() });
  verify((await state()).currentPlayers.length, 10, 'Quick add places the new player directly in the lineup');
  await addGuests(1, 11);
  await start();
  await btn('Tướng ngẫu nhiên').click();
  await page.waitForFunction(id => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[id].games[0].assignments.length === 10, room());
  await btn('Streamer · Bật').click();
  await page.getByPlaceholder('Ví dụ: 482913').fill('482913');
  await btn('Gửi ID').click();
  await page.locator('button[aria-label="Hi\u1ec7n ID ph\u00f2ng trong game"]').click();
  await page.getByText('482913', { exact: true }).waitFor();
  await page.locator('button[aria-label="\u1ea8n ID ph\u00f2ng trong game"]').click();
  verify(await page.getByText('\u2022\u2022\u2022\u2022\u2022\u2022', { exact: true }).count(), 1, 'Lobby code can be masked again without another submit');
  verify(JSON.stringify(await state()).includes('482913'), false, 'Lobby code is not part of Room state');
  await btn('Streamer · Tắt').click();
  verify(await page.locator('.room-desk').evaluate(el => el.outerHTML.includes('482913')), false);
  const [stage] = await Promise.all([page.waitForEvent('popup'), btn('Trình chiếu').click()]);
  const scene = n => stage.locator('main[data-scene="' + n + '"]').waitFor();
  await scene(1);
  verify(new URL(stage.url()).pathname, '/presentation.html');
  verify(await stage.locator('body').evaluate(el => el.outerHTML.includes('482913')), false);
  await stage.keyboard.press('2');
  await scene(2);
  await btn('Trình chiếu').click();
  await scene(2);
  verify(context.pages().length, 2);
  await stage.reload();
  await stage.locator('main[data-scene]').waitFor();
  await stage.close();
  await shoot('03-ingame');
  await btn('Nhập kết quả').click();
  await shoot('04-result-dialog');
  await dialog().getByRole('button', { name: 'Hủy' }).click();
  await result('Đội Đỏ');
  verify((await state()).games[0].match_id, null);
  await shoot('05-result');
  await btn('Giữ đội, chơi tiếp').click();
  await page.locator('section[aria-label="Đội hình đã chia"]').waitFor();
  verify((await state()).currentPlayers.map(p => p.team).filter(Boolean).length, 10);
  await start();
  // Cancel keeps teams and does not score.
  await page.getByText('Quản lý', { exact:true }).click();
  await btn('Hủy ván').click();
  await dialog().getByRole('button', { name: 'Hủy ván' }).click();
  await page.locator('section[aria-label="Đội hình đã chia"]').waitFor();
  verify((await state()).games.at(-1).cancelled_at !== null, true);
  await start(); await result('Đội Xanh', 'AOV-2');
  const nextQueuePlayer = (await state()).queue.find(q => q.status === 'waiting').member_id;
  await btn('Đổi người (1 chờ)').click();
  await dialog().getByRole('button', { name: 'Đổi người' }).click();
  await page.locator('section[aria-label="Đội hình đã chia"]').waitFor();
  verify((await state()).currentPlayers[0].member_id, nextQueuePlayer, 'Waiting player plays first after requeue');

  // BO3: series score, abort, play on.
  await create('Kèo BO3', 3);
  await addGuests(9);
  await split(); await start(); await result('Đội Xanh');
  await shoot('06-bo-between');
  await btn('Ván tiếp theo').click();
  await page.locator('section[aria-label="Đội hình đã chia"]').waitFor();
  await btn('Dừng loạt').first().click();
  await dialog().getByRole('button', { name: 'Dừng loạt' }).click();
  await page.getByText(/đã dừng \(1–0\)/).waitFor();
  verify((await state()).series.aborted, true);
  await shoot('07-bo-aborted');
  await btn('Chơi tiếp').click();
  await dialog().getByRole('radio', { name: /^BO5/ }).click();
  await dialog().getByRole('button', { name: 'Chơi tiếp' }).click();
  await page.locator('section[aria-label="Đội hình đã chia"]').waitFor();
  verify((await state()).room.best_of, 5);
  verify(forbidden.length, 0); verify(errors, []);
  console.log(`PASS: ${checks} Room flow browser checks (setup, split, requeue, start, lanes/heroes, lobby ID, optional Match ID, keep, cancel, requeue rotation, BO3 abort, play on BO5; no overflow at 390/768/1280/1440; no Supabase).`);
} finally { await context.close(); await browser.close() }
