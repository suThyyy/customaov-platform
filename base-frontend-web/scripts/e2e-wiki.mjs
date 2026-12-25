// Local Mock browser walk-through of the wiki and the hero Tier List. Refuses hosted URLs and blocks outside hosts.
// Usage: node scripts/e2e-wiki.mjs http://localhost:5174 <screenshot dir>
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const target = new URL(process.argv[2] ?? 'http://localhost:5174'), shots = process.argv[3];
if (!['127.0.0.1', 'localhost'].includes(target.hostname) || target.protocol !== 'http:') throw Error('Loopback Mock server required');
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
const outside = [], errors = [];
let checks = 0;
const verify = (a, b, m) => { assert.deepEqual(a, b, m); checks++ };
const url = path => new URL(path, target).href;
async function open(options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  await context.route('**/*', route => {
    const { hostname, protocol } = new URL(route.request().url());
    if (protocol.startsWith('http') && hostname !== target.hostname && !/^fonts\.(googleapis|gstatic)\.com$/.test(hostname)) { outside.push(hostname); return route.abort() }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) });
  return page;
}
const go = (page, path) => page.goto(url(path), { waitUntil: 'networkidle' });
async function shoot(page, name) {
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    verify(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width} (${name})`);
    if (shots) { await page.waitForTimeout(150); await page.screenshot({ path: `${shots}/${name}-${width}.png` }) }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}
const brokenImages = page => page.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src));

async function wiki() {
  const page = await open();
  await go(page, '/wiki');
  verify(new URL(page.url()).pathname, '/wiki/heroes', '/wiki opens the hero list');
  const cards = page.locator('main a[href^="/wiki/heroes/"]:has(img)');
  verify(await cards.count(), 130, 'All heroes are listed');
  await shoot(page, 'w01-heroes');
  await page.getByLabel('Tìm tướng').fill('dieu');
  await page.getByRole('link', { name: /Điêu Thuyền/ }).waitFor();
  verify(new URL(page.url()).searchParams.get('q'), 'dieu', 'Search is kept in the URL');
  await page.getByRole('link', { name: /Điêu Thuyền/ }).click();
  await page.getByRole('heading', { level: 1, name: 'Điêu Thuyền' }).waitFor();
  await page.locator('main h3').nth(3).waitFor();
  verify(await page.locator('main h3').count(), 4, 'Four skills');
  await page.waitForLoadState('networkidle');
  verify(await brokenImages(page), [], 'Skill pictures load');
  await shoot(page, 'w02-hero');
  await go(page, '/wiki/heroes/khong-co'); await page.getByRole('heading', { level: 1, name: 'Không tìm thấy tướng' }).waitFor(); checks++;
  for (const [path, title, count] of [['items', 'Trang bị', 114], ['runes', 'Ngọc', 90], ['badges', 'Phù hiệu', 33], ['spells', 'Phép bổ trợ', 11]]) {
    await go(page, `/wiki/${path}`);
    await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor();
    await page.locator('main li:has(h2)').first().waitFor();
    verify(await page.locator('main li:has(h2)').count(), count, `${title} count`);
    verify(await brokenImages(page), [], `${title} pictures load`);
    await shoot(page, `w03-${path}`);
  }
  await go(page, '/wiki/runes?tier=1&group=' + encodeURIComponent('Đỏ'));
  await page.locator('main li:has(h2)').first().waitFor();
  verify(await page.locator('main li:has(h2)').count() < 30, true, 'Filters from the URL apply');
}

const board = page => page.evaluate(() => JSON.parse(localStorage.getItem('customaov.tier-list.v1'))?.tiers.map(t => t.heroes) ?? []);
const middle = async locator => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] };
const pool = page => page.locator('[data-drop=""]');
const hero = (page, id) => page.locator(`[data-hero="${id}"]`);
const row = (page, id) => page.locator(`[data-drop="${id}"]`);

async function desktop() {
  const page = await open();
  await go(page, '/wiki/tier-list');
  await shoot(page, 't01-empty');
  const ids = await pool(page).locator('[data-hero]').evaluateAll(nodes => nodes.slice(0, 6).map(n => n.dataset.hero));
  const [a, b, c, d] = ids;
  async function drag(id, x, y, drop = true) {
    await page.mouse.move(...await middle(hero(page, id)));
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 8 });
    if (drop) await page.mouse.up();
  }
  await drag(a, ...await middle(row(page, 't0')));
  await drag(b, ...await middle(row(page, 't0')));
  verify((await board(page))[0], [a, b], 'Drag from the pool to S');
  const [ax, ay] = await middle(hero(page, a));
  await drag(b, ax - 20, ay);
  verify((await board(page))[0], [b, a], 'Drag reorders inside a row');
  await drag(a, ...await middle(row(page, 't2')), false);
  if (shots) await page.screenshot({ path: `${shots}/t02-dragging.png` });
  await page.keyboard.press('Escape'); await page.mouse.up();
  verify((await board(page))[0], [b, a], 'Escape cancels the drag');
  await page.waitForTimeout(80);
  verify(await page.locator('[aria-pressed="true"][data-hero]').count(), 0, 'A cancelled drag selects nothing');

  await hero(page, c).focus(); await page.keyboard.press('Enter');
  await hero(page, d).focus(); await page.keyboard.press('Space');
  if (shots) await page.screenshot({ path: `${shots}/t03-picked.png` });
  await page.getByRole('button', { name: 'Xếp vào hàng B' }).focus(); await page.keyboard.press('Enter');
  verify((await board(page))[2], [c, d], 'Keyboard places several heroes');
  await hero(page, c).click(); await hero(page, d).click();
  await drag(c, ...await middle(row(page, 't3')));
  verify((await board(page))[3], [c, d], 'Dragging one picked hero moves all of them');
  await drag(d, ...await middle(pool(page).locator('[data-hero]').first()));
  verify((await board(page))[3], [c], 'Drag back to the pool');

  await page.getByRole('button', { name: 'Sửa hàng S' }).click();
  await page.getByLabel('Tên hàng').fill('Bá đạo');
  await page.getByRole('button', { name: 'Lưu tên' }).click();
  await page.getByRole('button', { name: 'Sửa hàng Bá đạo' }).waitFor(); checks++;
  await page.getByLabel('Tên bảng').fill('Mùa này & ai mạnh?'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Thêm hàng' }).click();
  verify((await board(page)).length, 6, 'Row added');
  await page.getByRole('button', { name: 'Sửa hàng Hàng mới' }).click();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('customaov.tier-list.v1')).tiers.map(t => t.label + t.color));
  await page.getByRole('button', { name: 'Màu 8' }).click();
  await page.getByRole('button', { name: 'Lên', exact: true }).click();
  verify((await saved())[4], 'Hàng mới#ffa3cf', 'Row recoloured and moved up');
  await page.getByRole('button', { name: 'Xóa hàng' }).click();
  verify((await saved()).length, 5, 'Row deleted');
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await page.getByRole('button', { name: 'Xóa bảng' }).click();
  verify((await board(page)).flat(), [], 'Board cleared');
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  verify((await board(page))[0], [b, a], 'Undo brings the board back');
  await page.reload({ waitUntil: 'networkidle' });
  verify(await page.getByLabel('Tên bảng').inputValue(), 'Mùa này & ai mạnh?', 'Board survives a reload');
  await shoot(page, 't04-filled');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải ảnh' }).click()]);
  const png = readFileSync(await file.path());
  verify([png.readUInt32BE(16), file.suggestedFilename()], [2400, 'tier-list-tuong.png'], 'PNG download');
  if (shots) writeFileSync(`${shots}/t05-export.png`, png);

  const heroBoard = await board(page);
  await page.getByRole('link', { name: 'Trang bị', exact: true }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Tier List trang bị' }).waitFor();
  await pool(page).locator('[data-hero]').first().waitFor();
  const itemIds = await pool(page).locator('[data-hero]').evaluateAll(nodes => nodes.map(n => n.dataset.hero));
  await page.getByRole('radio', { name: 'Mọi cấp' }).or(page.getByRole('button', { name: 'Mọi cấp' })).first().click();
  verify([await pool(page).locator('[data-hero]').count(), itemIds.length < 114], [114, true], 'Items start at level III, all levels are available');
  const items = () => page.evaluate(() => JSON.parse(localStorage.getItem('customaov.tier-list.items.v1')).tiers.map(t => t.heroes));
  await drag(itemIds[0], ...await middle(row(page, 't0')));
  for (const id of itemIds.slice(1, 6)) await hero(page, id).click();
  await page.getByRole('button', { name: 'Xếp vào hàng A' }).click();
  verify([(await items())[0], (await items())[1]], [[itemIds[0]], itemIds.slice(1, 6)], 'Items are placed by drag and by selection');
  verify(await board(page), heroBoard, 'The item board leaves the hero board alone');
  await page.waitForLoadState('networkidle');
  verify(await brokenImages(page), [], 'Item pictures load');
  await shoot(page, 't07-items');
  const [itemFile] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải ảnh' }).click()]);
  verify(itemFile.suggestedFilename(), 'tier-list-trang-bi.png', 'Item PNG download');
  if (shots) writeFileSync(`${shots}/t08-items-export.png`, readFileSync(await itemFile.path()));
  await page.getByRole('button', { name: 'Sao chép link' }).click();
  const itemLink = await page.evaluate(() => navigator.clipboard.readText());
  const guest = await open();
  await go(guest, itemLink);
  await guest.getByText('Bạn đang xem bảng được chia sẻ.').waitFor();
  verify(await guest.locator('main section li').count(), 6, 'A shared item board opens');
  await page.getByRole('link', { name: 'Tướng', exact: true }).last().click();
  await page.getByRole('heading', { level: 1, name: 'Tier List tướng' }).waitFor();

  await page.getByRole('button', { name: 'Sao chép link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const friend = await open();
  await go(friend, '/wiki/tier-list');
  await friend.mouse.move(...await middle(hero(friend, d))); await friend.mouse.down(); await friend.mouse.move(...await middle(row(friend, 't0')), { steps: 5 }); await friend.mouse.up();
  await friend.goto(link, { waitUntil: 'networkidle' });
  await friend.reload({ waitUntil: 'networkidle' });
  await friend.getByRole('heading', { name: 'Mùa này & ai mạnh?' }).waitFor(); checks++;
  verify((await board(friend))[0], [d], 'Opening a link keeps the own board');
  await shoot(friend, 't06-shared');
  await friend.getByRole('link', { name: 'Bỏ qua tới nội dung chính' }).focus(); await friend.keyboard.press('Enter');
  verify([new URL(friend.url()).hash, await friend.getByRole('heading', { name: 'Mùa này & ai mạnh?' }).count()], ['#main', 1], 'The skip link keeps the shared board open');
  await friend.getByRole('button', { name: 'Chỉnh sửa bảng này' }).click();
  verify((await board(friend))[0], [b, a], 'Shared board becomes editable');
  await friend.getByRole('button', { name: 'Hoàn tác' }).click();
  verify((await board(friend))[0], [d], 'Undo restores the own board');
}

async function phone() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await go(page, '/wiki/tier-list');
  const first = pool(page).locator('[data-hero]').first(), id = await first.getAttribute('data-hero');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  async function swipe(from, to, hold) {
    await touch('touchStart', ...from);
    if (hold) await page.waitForTimeout(350);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await page.waitForTimeout(16) }
  }
  await first.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  let from = await middle(first), before = await page.evaluate(() => scrollY);
  await swipe(from, [from[0], from[1] - 250], false); await touch('touchEnd');
  await page.waitForTimeout(400);
  verify(await page.evaluate(() => scrollY) > before + 100, true, 'A quick swipe scrolls the page');
  verify((await board(page)).flat(), [], 'A quick swipe moves no hero');
  await row(page, 't4').evaluate(node => window.scrollBy({ top: node.getBoundingClientRect().top - 150, behavior: 'instant' }));
  from = await middle(first); before = await page.evaluate(() => scrollY);
  await swipe(from, await middle(row(page, 't4')), true);
  verify(await page.evaluate(() => scrollY), before, 'The page stays still while dragging');
  if (shots) await page.screenshot({ path: `${shots}/m01-dragging.png` });
  await touch('touchEnd');
  verify((await board(page))[4], [id], 'Hold and drag works with a finger');
  await page.waitForTimeout(100);
  const next = pool(page).locator('[data-hero]').first(), second = await next.getAttribute('data-hero');
  await next.tap();
  if (shots) await page.screenshot({ path: `${shots}/m02-picked.png` });
  await page.getByRole('button', { name: 'Xếp vào hàng S' }).tap();
  verify((await board(page))[0], [second], 'Tap, then choose a row');
}

async function header() {
  for (const role of [null, 'user', 'admin', 'super_admin']) {
    const page = await open();
    if (role) await page.addInitScript(r => { localStorage.setItem('customaov.mockLoggedIn', '1'); sessionStorage.setItem('customaov.mockRole', r) }, role);
    await go(page, '/wiki/spells');
    for (const width of [768, 1024, 1100, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const clash = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('header a, header button')].filter(n => n.closest('header').querySelector('nav')).map(n => n.getBoundingClientRect()).filter(b => b.width && b.height).sort((a, b) => a.left - b.left);
        return !boxes.length || boxes.some((b, i) => i && b.left < boxes[i - 1].right - 1);
      });
      verify(clash, false, `Header items do not overlap at ${width} (${role ?? 'guest'})`);
    }
    if (role === 'user') {
      await page.locator('header button[aria-haspopup="menu"]').last().click();
      verify(await page.getByRole('menuitem', { name: 'Bách khoa' }).count(), 1, 'Account menu links to the wiki');
    }
    await page.context().close();
  }
}

const results = await Promise.allSettled([wiki(), desktop(), phone(), header()]);
await browser.close();
for (const result of results) if (result.status === 'rejected') { console.error(result.reason); process.exitCode = 1 }
verify([...new Set(outside)], [], 'No request leaves the site');
verify(errors, [], 'No console errors');
console.log(`${process.exitCode ? 'FAIL' : 'PASS'}: ${checks} checks`);
