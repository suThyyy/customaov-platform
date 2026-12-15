import { execFile } from 'node:child_process'
import { mkdtemp, mkdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { chromium } from 'playwright'

const execFileAsync = promisify(execFile)
const baseUrl = process.argv[2] ?? 'http://localhost:5176/gioi-thieu'
const outputDir = resolve('public/about')
const maxBytes = 3 * 1024 * 1024

async function makeGif(preset) {
  const workDir = await mkdtemp(join(tmpdir(), `customaov-ultimate-${preset}-`))
  const output = join(outputDir, `ultimate-${preset}.gif`)
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 })
    const url = new URL(baseUrl)
    url.searchParams.set('ultimate', preset)
    url.searchParams.set('autoplay', '1')
    await page.goto(url.toString(), { waitUntil: 'networkidle' })
    const demo = page.locator('.ult-demo')
    await demo.waitFor({ state: 'visible', timeout: 15_000 })
    await demo.scrollIntoViewIfNeeded()

    for (let frame = 0; frame < 48; frame += 1) {
      await demo.screenshot({ path: join(workDir, `frame-${String(frame).padStart(3, '0')}.png`) })
      await page.waitForTimeout(70)
    }

    const palette = join(workDir, 'palette.png')
    const input = join(workDir, 'frame-%03d.png')
    const filters = 'fps=12,scale=720:-1:flags=lanczos'
    await execFileAsync('ffmpeg', ['-y', '-framerate', '12', '-i', input, '-vf', `${filters},palettegen=max_colors=96:stats_mode=diff`, palette])
    await execFileAsync('ffmpeg', ['-y', '-framerate', '12', '-i', input, '-i', palette, '-lavfi', `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`, '-loop', '0', output])

    let size = (await stat(output)).size
    if (size > maxBytes) {
      const compactFilters = 'fps=10,scale=640:-1:flags=lanczos'
      await execFileAsync('ffmpeg', ['-y', '-framerate', '12', '-i', input, '-vf', `${compactFilters},palettegen=max_colors=64:stats_mode=diff`, palette])
      await execFileAsync('ffmpeg', ['-y', '-framerate', '12', '-i', input, '-i', palette, '-lavfi', `${compactFilters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', '0', output])
      size = (await stat(output)).size
    }
    if (size > maxBytes) throw new Error(`${output} vẫn lớn hơn 3MB (${size} bytes)`)
    return { output, size }
  } finally {
    await browser.close()
    await rm(workDir, { recursive: true, force: true })
  }
}

await mkdir(outputDir, { recursive: true })
for (const preset of ['ilumia', 'evita']) {
  const result = await makeGif(preset)
  console.log(`${result.output}: ${(result.size / 1024 / 1024).toFixed(2)} MB`)
}
