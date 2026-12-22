import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

// Usage: node scripts/e2e-quick-team.mjs [baseUrl] [screenshotDir]
const base = process.argv[2] || 'http://localhost:5174'
const shots = process.argv[3]
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  for (const width of [390, 768, 1280, 1440]) {
    const phone = width < 768
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    const writes = [], errors = []
    page.on('request', r => { if (r.url().includes('supabase.co')) writes.push(r.url()) })
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(`${base}/quick-team`)
    await page.getByRole('heading', { name: 'Chia đội nhanh', exact: true }).waitFor()
    const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/quick-${width}-${name}.png`, fullPage: !phone }) }

    // Paste ten names at once, then pick a tier for everyone.
    await page.getByRole('button', { name: 'Dán danh sách' }).click()
    await page.getByRole('dialog').locator('textarea').fill(Array.from({ length: 10 }, (_, i) => `${i + 1}. Người ${i + 1}`).join('\n'))
    await page.getByRole('button', { name: 'Điền vào danh sách' }).click()
    assert.equal(await page.getByLabel('Tên người chơi 10', { exact: true }).inputValue(), 'Người 10')
    await page.getByRole('button', { name: 'Chia đội', exact: true }).click()
    await page.getByText('Còn 10 người chưa chọn Tier.').first().waitFor()
    if (phone) {
      // Validation opens the tier sheet; it advances to the next player after each pick.
      for (let i = 0; i < 10; i++) await page.getByRole('dialog').getByRole('radio').nth(i % 5).click()
    } else {
      for (let i = 0; i < 10; i++) await page.getByRole('radiogroup', { name: `Tier cho người chơi ${i + 1}`, exact: true }).getByRole('radio', { name: `Tier ${(i % 5) + 1}` }).click()
    }
    await shot('list')
    await page.getByRole('button', { name: 'Chia đội', exact: true }).click()
    const region = page.getByRole('region', { name: 'Kết quả chia đội' })
    await region.getByText('Cân bằng', { exact: true }).waitFor()
    await shot('result')

    // Swap with undo.
    await region.getByRole('button', { name: /^Đổi chỗ / }).first().click()
    await page.getByRole('dialog').getByRole('button').filter({ hasText: /Chênh|Cân bằng/ }).first().click()
    await region.getByText('Chỉnh tay').waitFor()
    await page.getByRole('button', { name: 'Hoàn tác' }).click()
    assert.equal(await region.getByText('Chỉnh tay').count(), 0)

    // Share dialog.
    await region.getByRole('button', { name: 'Chia sẻ đội hình' }).click()
    await page.getByLabel(/ID phòng trong game/).fill('482913')
    assert.match(await page.getByRole('dialog').locator('textarea').inputValue(), /^Chia đội nhanh · Theo Tier\nID phòng trong game:482913\n\nĐội Xanh:/)
    await shot('share')
    await page.keyboard.press('Escape')

    // Stale result after editing, then clear with confirmation.
    if (phone) await region.getByRole('button', { name: '← Sửa danh sách' }).click()
    await page.getByLabel('Tên người chơi 1', { exact: true }).fill('Tên mới')
    if (phone) await page.getByRole('button', { name: 'Xem kết quả' }).click()
    await region.getByText('Danh sách đã thay đổi. Bấm Chia lại để cập nhật đội hình.').waitFor()
    assert.equal(await region.getByRole('button', { name: 'Chia sẻ đội hình' }).isDisabled(), true)
    await region.getByRole('button', { name: 'Chia lại' }).click()
    if (phone) await region.getByRole('button', { name: '← Sửa danh sách' }).click()
    await page.getByRole('button', { name: 'Xóa danh sách' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa danh sách' }).click()
    assert.equal(await page.getByLabel('Tên người chơi 1', { exact: true }).inputValue(), '')

    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'horizontal overflow')
    assert.equal(writes.length, 0, 'Quick Team emitted Supabase requests')
    assert.deepEqual(errors, [], 'console errors')
    console.log(`PASS ${width}: paste, tier pick, optimal split, swap + undo, share text, stale, clear, no overflow, no console errors, no Supabase requests`)
    await page.close()
  }
} finally { await browser.close() }
