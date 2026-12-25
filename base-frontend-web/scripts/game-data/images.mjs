// Tải ảnh Bách khoa theo game-data/images.json, đổi sang WebP tối đa 128px. Chạy: node scripts/game-data/images.mjs
// Bỏ qua ảnh đã có. Ảnh tướng nằm riêng ở asset/heroes (xem download-heroes.mjs).
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'

const SOURCE = 'https://lienquan.garena.vn/wp-content/uploads/'
const root = 'public/game-data'
const jobs = Object.entries(JSON.parse(await readFile('game-data/images.json', 'utf8')))
  .filter(([path]) => !path.startsWith('heroes/') && !existsSync(join(root, path)))
for (const [path, url] of jobs) {
  if (!/^[a-z]+\/[a-z0-9-]+\.webp$/.test(path) || !url.startsWith(SOURCE)) throw Error(`Invalid source for ${path}`)
}

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge' })
const page = await browser.newPage()
const toWebp = (base64, type) => page.evaluate(async ([data, mime]) => {
  const blob = await (await fetch(`data:${mime};base64,${data}`)).blob()
  const image = await createImageBitmap(blob)
  const scale = Math.min(1, 128 / Math.max(image.width, image.height))
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 })).arrayBuffer())
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}, [base64, type])

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' })
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || !type.startsWith('image/')) throw Error(`HTTP ${res.status} ${type}`)
      return [Buffer.from(await res.arrayBuffer()).toString('base64'), type]
    } catch (error) {
      if (attempt >= 3) throw error
    }
  }
}

let written = 0
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [path, url] = job
    try {
      const webp = await toWebp(...await download(url))
      await mkdir(dirname(join(root, path)), { recursive: true })
      await writeFile(join(root, path), Buffer.from(webp, 'base64'))
      written++
    } catch (error) {
      console.error(path, error.message)
      process.exitCode = 1
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
await browser.close()
console.log(`${written} images written`)
