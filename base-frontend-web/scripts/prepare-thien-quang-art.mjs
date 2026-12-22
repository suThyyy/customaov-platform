import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = new URL('../asset/', import.meta.url)
const output = new URL('review/', source)
const placements = JSON.parse(readFileSync(new URL('../src/lib/thienQuangArt.json', import.meta.url), 'utf8'))
mkdirSync(output, { recursive: true })

for (const [placement, [file, nativeWidth]] of Object.entries(placements)) {
  for (const [name, width] of [['640', 640], ['native', nativeWidth]]) {
    const input = fileURLToPath(new URL(`skins/${file}`, source))
    const dest = fileURLToPath(new URL(`${placement}-${name}.webp`, output))
    const resize = width < nativeWidth ? ['-resize', String(width), '0'] : []
    const result = spawnSync('cwebp', ['-quiet', '-q', '90', '-sharp_yuv', ...resize, input, '-o', dest], { stdio: 'inherit' })
    if (result.error || result.status !== 0) throw new Error(`Không tạo được ảnh ${placement} ${width}`, { cause: result.error })
  }
}
