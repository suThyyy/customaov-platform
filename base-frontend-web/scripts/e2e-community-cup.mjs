// Chỉ chạy với Vite Mock trên loopback. Không gửi yêu cầu ra bên ngoài.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.argv[2] || 'http://127.0.0.1:5196')
assert.ok(base.protocol === 'http:' && ['localhost','127.0.0.1'].includes(base.hostname))
const browser = await chromium.launch({channel: process.env.E2E_CHANNEL})
try {
  for (const width of [375,390,768,1280,1440]) {
    const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'})
    const errors = []
    await context.route('**/*',route => {
      const url = new URL(route.request().url())
      if (url.origin === base.origin) return route.continue()
      if (/supabase/.test(url.hostname)) errors.push('Unexpected Supabase request')
      return route.abort()
    })
    await context.addInitScript(()=>{
      localStorage.setItem('customaov.mockLoggedIn','1')
      sessionStorage.setItem('customaov.mockRole','admin')
    })
    const page = await context.newPage()
    page.on('pageerror',e => errors.push(e.name))
    page.on('dialog',d=>{ errors.push('Native dialog'); void d.dismiss() })
    const button = name => page.getByRole('button',{name,exact:true})
    const tab = name => page.getByRole('tab',{name,exact:true})
    const check = async () => {
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), 'Overflow at '+width)
      assert.deepEqual(errors,[])
    }
    await page.goto(base.origin+'/communities/arena')
    await page.getByText(/Chế độ demo · Dữ liệu mẫu/).waitFor()
    await page.getByLabel('Xem với tư cách').selectOption('a-linh')
    await tab('Tổng quan').waitFor()
    await check()
    await tab('Đội tuyển').click()
    await button('Quản lý đội').click()
    await page.getByRole('link',{name:/Tìm giải đang nhận đội/}).click()
    await page.getByRole('searchbox',{name:'Tìm giải đấu'}).fill('cup mo rong')
    await page.getByRole('link',{name:/Cúp mở rộng/}).first().click()
    await button('Đăng ký đội').click()
    await button('Xác nhận đăng ký đội').click()
    await button('Gửi đăng ký').waitFor()
    await check()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({state:'hidden'})
    assert.ok(await button('Xác nhận đăng ký đội').evaluate(el=>el===document.activeElement))
    await button('Xác nhận đăng ký đội').click()
    await button('Gửi đăng ký').click()
    await page.getByText(/Đã gửi đăng ký Hỏa Phượng/).waitFor()
    await button('Quản lý giải').click()
    await button('Duyệt đăng ký').click()
    await button('Đã duyệt (1)').waitFor()
    await check()
    await page.getByRole('link',{name:'← Giải đấu'}).click()
    assert.equal(await page.getByRole('searchbox',{name:'Tìm giải đấu'}).inputValue(),'cup mo rong')
    await context.close()
    console.log('Community → team → tournament OK',width)
  }
} finally {
  await browser.close()
}
