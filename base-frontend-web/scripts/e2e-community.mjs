// Local Mock browser walk-through of the Community flow (community.html). Refuses hosted URLs and blocks Supabase.
// Usage: node scripts/e2e-community.mjs http://localhost:5174 <screenshot dir>
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const target = new URL(process.argv[2] ?? 'http://localhost:5174');
const shots = process.argv[3];
if (!['127.0.0.1', 'localhost'].includes(target.hostname) || target.protocol !== 'http:') throw Error('Loopback Mock server required');
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.E2E_CHANNEL });
const forbidden = [], errors = [];
let checks = 0;
const verify = (a, b, m) => { assert.deepEqual(a, b, m); checks++ };
async function open(loggedIn) {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });
  if (loggedIn) await context.addInitScript(() => { localStorage.setItem('customaov.mockLoggedIn', '1'); if (!sessionStorage.getItem('customaov.mockRole')) sessionStorage.setItem('customaov.mockRole', 'user') });
  await context.route('**/*', route => { if (/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)) { forbidden.push(route.request().url()); return route.abort() } return route.continue() });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  return page;
}
const page = await open(true);
const go = path => page.goto(new URL(path, target).href, { waitUntil: 'networkidle' });
const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true });
const tab = name => page.getByRole('tab', { name, exact: true });
const as = async id => { await page.getByRole('combobox', { name: /Xem với tư cách/ }).selectOption(id); await page.waitForTimeout(150) };
const toast = text => page.getByText(text).first().waitFor();
const community = id => page.evaluate(x => JSON.parse(localStorage.getItem('customaov.community-flow.v1')).communities.find(c => c.id === x), id);
async function shoot(name, p = page) {
  if (!shots) return;
  for (const width of [375, 390, 768, 1280, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    verify(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width} (${name})`);
    if (width === 390 || width === 1280) await p.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
  }
  await p.setViewportSize({ width: 1280, height: 900 });
}

// List: member sees their communities first.
await go('/communities');
verify(await page.getByRole('tab', { name: /^Của tôi \(2\)/ }).getAttribute('aria-selected'), 'true', 'Member lands on Của tôi');
await shoot('c01-list');

// Schedule after overview, RSVP keeps order: suthy becomes number 15 on tonight's event.
await page.getByRole('link', { name: 'Arena After Hours' }).click();
verify(await tab('Tổng quan').getAttribute('aria-selected'), 'true', 'Members see the overview first');
// Overview: tonight's card. Sign up, change your mind, open a player, share.
const patch = async (fn, arg) => { await page.evaluate(([src, a]) => { const k = 'customaov.community-flow.v1', d = JSON.parse(localStorage.getItem(k)); (0, eval)(`(${src})`)(d, a); localStorage.setItem(k, JSON.stringify(d)) }, [fn.toString(), arg]); await go('/communities/arena') };
const hours = h => new Date(Date.now() + h * 3600e3).toISOString();
const pristine = await page.evaluate(() => localStorage.getItem('customaov.community-flow.v1'));
await patch((d, t) => { d.sessions.forEach(s => { if (Date.parse(s.played_at) > Date.parse(t.old)) s.played_at = t.old }); const e = d.events.find(x => x.id === 'ev-tonight'); e.starts_at = t.soon; e.going.splice(5) }, { old: hours(-30), soon: hours(5) });
const card = page.getByRole('region', { name: 'Kèo tối nay · Giao hữu sau giờ làm' });
await btn('Đăng ký chỗ số 6', card).click();
await card.getByText('Bạn đã đăng ký, chỗ số 6.').waitFor(); checks++;
await shoot('c01b-tonight');
await btn('Thay đổi', card).click(); await btn('Hủy đăng ký', card).click();
await card.getByText('Bạn chưa đăng ký.').waitFor(); checks++;
verify(await card.evaluate(e => e.contains(document.activeElement)), true, 'Cancelling keeps focus on the card');
await card.getByRole('button', { name: /^Hà Phương/ }).click();
await page.getByRole('dialog', { name: 'Hà Phương' }).getByText(/Tháng này thắng|Chưa đấu ván nào/).waitFor(); checks++;
await page.keyboard.press('Escape');
await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: target.origin });
await btn('Chia sẻ kèo', card).click(); await toast('Đã sao chép lời mời vào kèo.');
verify((await page.evaluate(() => navigator.clipboard.readText())).includes('/communities/arena?event=ev-tonight'), true, 'Invite links to the event');

// Overview: the morning after, then its games in the schedule.
await patch((d, t) => { d.events.forEach(e => { if (Date.parse(e.starts_at) < Date.parse(t.next)) e.starts_at = t.next }); d.sessions.filter(s => s.community_id === 'arena')[0].played_at = t.played }, { next: hours(26), played: hours(-2) });
const recap = page.getByRole('region', { name: 'Kèo custom tối thứ Sáu' });
await recap.getByText('Kết quả do chủ phòng nhập, chưa xác minh từ game.').waitFor(); checks++;
await shoot('c01c-recap');
await btn('Chia sẻ kết quả', recap).click(); await toast('Đã sao chép kết quả.');
verify((await page.evaluate(() => navigator.clipboard.readText())).includes('chưa xác minh từ game'), true, 'Shared result names its source');
await btn('Xem các ván', recap).click();
await btn('Thu gọn').waitFor(); checks++; // lands on Đã đấu with that night expanded
await page.evaluate(v => localStorage.setItem('customaov.community-flow.v1', v), pristine);
await go('/communities/arena');

await tab('Lịch kèo').click();
await page.getByRole('tab', { name: 'Lịch kèo', exact: true, selected: true }).waitFor(); checks++; // the router switches tabs in a transition
const tonight = page.locator('#event-ev-tonight');
await btn('Đăng ký', tonight).click();
await tonight.getByText('Đã đăng ký · số 15').waitFor(); checks++;
await btn('Xem danh sách', tonight).click();
await shoot('c02-schedule');

// Feed: moderated community queues member posts.
await tab('Bảng tin').click();
await btn('Chia sẻ điều gì đó với cộng đồng…').click();
await page.getByLabel('Nội dung bài viết').fill('Tối nay mình đi rừng, ai đi đường giữa phối hợp nhé.');
await btn('Đăng bài').click();
await toast('Đã gửi bài, đang chờ duyệt.'); checks++;
await shoot('c03-feed');
await tab('Thành viên').click(); await shoot('c04-members');
await tab('Xếp hạng').click();
await page.locator('tr', { hasText: 'suthy (Bạn)' }).waitFor(); checks++; // own row is marked
await shoot('c05-ranking');

// Owner: inbox, settings, new event, open the room as event host with platform role user.
await tab('Lịch kèo').click();
await as('a-linh');
await btn(/^Cần xử lý \(\d+\)$/).click();
await page.getByRole('dialog').getByText('Nam Nguyễn').waitFor();
await shoot('c06-inbox');
await btn('Duyệt', page.getByRole('dialog')).first().click();
await toast('Đã duyệt Nam Nguyễn.'); checks++;
verify((await community('arena')).members.some(m => m.user_id === 'a-nam'), true, 'Approved request adds the member');
await page.keyboard.press('Escape');
await tab('Thành viên').click();
await page.getByRole('button', { name: /^Quản lý / }).first().click();
await btn('Mời ra khỏi cộng đồng', page.getByRole('dialog')).waitFor(); checks++;
verify(await page.getByText(/chuyển quyền/i).count(), 0, 'Ownership cannot be handed over');
await shoot('c06b-manage-member');
await page.keyboard.press('Escape');
await page.getByRole('link', { name: 'Thiết lập' }).click();
await page.getByRole('heading', { name: 'Thiết lập cộng đồng' }).waitFor();
await shoot('c07-settings');
await btn('Lưu thiết lập').click(); await toast('Đã lưu thiết lập.'); checks++;
await page.getByRole('link', { name: 'Quay lại' }).click();
await tab('Lịch kèo').click();
await btn('Tạo kèo').click();
await page.getByLabel('Tên kèo').fill('Kèo BO5 kiểm thử');
await page.getByText('BO5', { exact: true }).click();
await shoot('c08-event-dialog');
await btn('Tạo kèo', page.getByRole('dialog')).click();
await toast('Đã tạo kèo.'); checks++;
await btn('Mở phòng', tonight).click();
await page.waitForURL('**/rooms/**');
const roomId = new URL(page.url()).pathname.split('/').at(-1);
const room = await page.evaluate(id => JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[id], roomId);
verify([room.room.community_event_id, room.room.host_user_id, room.room.visibility], ['ev-tonight', 'a-linh', 'private'], 'Event room links the event and its host');
const order = room.queue.map(q => room.members.find(m => m.id === q.member_id).user_id);
verify([order[0], order[1], order.at(-1), order.length], ['a-linh', 'a-ha', 'a-tram', 18], 'Queue: host, going in RSVP order, then reserve');
await page.getByRole('button', { name: 'Cấu hình phòng' }).waitFor(); checks++; // host controls with platform role user
await shoot('c09-event-room');
await go('/communities/arena?event=ev-tonight');
await tonight.getByText('Phòng đã mở').waitFor(); checks++;
verify((await community('arena')).version > 1, true, 'Opening the room bumps the community version');

// Invited newcomer accepts from the list; invite-only stays closed to others.
await as('a-chi');
await go('/communities');
await page.getByRole('region', { name: 'Lời mời tham gia cộng đồng' }).waitFor();
await shoot('c10-invite');
await btn('Chấp nhận').click();
await page.waitForURL('**/communities/arena'); checks++;
await go('/communities/night');
await btn('Cần lời mời').waitFor(); checks++;
await shoot('c11-visitor');

// Create: platform admins only; one owned community per account, then the welcome checklist.
await go('/communities');
await page.getByRole('tab', { name: /^Khám phá/ }).waitFor();
verify(await page.getByRole('link', { name: 'Tạo cộng đồng' }).count(), 0, 'Plain users do not see Tạo cộng đồng');
await go('/communities/new');
await page.getByText('Bạn không có quyền truy cập').waitFor(); checks++;
await page.getByRole('combobox', { name: /Vai trò kiểm thử/ }).selectOption('admin');
await page.waitForURL('**/dashboard');
await go('/communities');
await page.getByRole('link', { name: 'Tạo cộng đồng' }).click();
await page.waitForURL('**/communities/new');
await page.getByLabel('Tên cộng đồng').fill('Hội Chi Chill');
await btn('Tạo cộng đồng').click();
await page.getByRole('region', { name: '3 việc đầu tiên' }).waitFor(); checks++;
await shoot('c12-created');
await go('/communities/new');
await page.getByText('Bạn đang là chủ của Hội Chi Chill').waitFor(); checks++;
await as('suthy');

// Guest sees the public preview only.
const guest = await open(false);
await guest.goto(new URL('/communities/arena', target).href, { waitUntil: 'networkidle' });
await guest.getByRole('link', { name: 'Đăng nhập để tham gia' }).waitFor(); checks++;
verify(await guest.getByRole('tab', { name: 'Thành viên' }).count(), 0, 'Guests do not see member tabs');
await shoot('c13-guest', guest);

verify(forbidden, [], 'No Supabase requests');
verify(errors, [], 'No page errors');
await browser.close();
console.log(`PASS: ${checks} Community flow browser checks (list, RSVP, moderated post, members, ranking, inbox, settings, create event, open event room as plain-member host, invite, visitor, create, guest; no overflow at 390/768/1280/1440; no Supabase).`);
