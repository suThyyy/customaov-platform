// npm run assets:heroes [-- --force] • Requires cwebp and gif2webp (libwebp) for conversion only.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const json = async path => JSON.parse(await readFile(path, 'utf8'))
const heroes = await json('src/game-data/heroes.json')
const images = await json('game-data/images.json')
const skins = await json('game-data/hero-skins.json')
const root = 'asset/heroes'
const jobs = [
  ...heroes.map(({ id }) => ({ id, folder: 'portraits', url: images[`heroes/${id}.webp`] })),
  ...Object.entries(skins).map(([id, { url }]) => ({ id, folder: 'splashes', url })),
]
for (const { id, folder, url } of jobs) {
  if (!/^[a-z0-9-]+$/.test(id) || !url?.startsWith('https://lienquan.garena.vn/wp-content/uploads/')) {
    throw Error(`Invalid source for ${folder}/${id}`)
  }
  await mkdir(join(root, folder), { recursive: true })
}

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' })
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) {
        throw Error(`Expected image, received HTTP ${res.status}`)
      }
      return Buffer.from(await res.arrayBuffer())
    } catch (error) {
      if (attempt >= 3) throw error
      await delay(1000 * attempt)
    }
  }
}

let written = 0
async function worker() {
  while (jobs.length) {
    const { id, folder, url } = jobs.shift()
    const dest = join(root, folder, id + '.webp')
    if (existsSync(dest) && !process.argv.includes('--force')) continue
    const tmp = dest + '.' + process.pid
    try {
      const cache = process.env.HERO_SOURCE_DIR
      const source = cache
        ? await readFile(join(cache, id + (folder === 'portraits' ? '-avatar' : '-splash')))
        : await download(url)
      await writeFile(tmp, source)
      const encoder = source.toString('ascii', 0, 3) === 'GIF' ? 'gif2webp' : 'cwebp'
      await run(encoder, ['-quiet', '-q', '88', tmp, '-o', tmp + '.webp'])
      await rename(tmp + '.webp', dest)
      written++
    } catch (error) {
      console.error(dest, error.message)
      process.exitCode = 1
    } finally {
      await rm(tmp, { force: true })
      await rm(tmp + '.webp', { force: true })
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
if (!process.exitCode) {
  const names = Object.fromEntries(Object.entries(skins).filter(([, skin]) => skin.name).map(([id, skin]) => [id, skin.name]))
  await writeFile(join(root, 'names.json'), JSON.stringify(names, null, 2) + '\n')
  console.log(`${heroes.length} portraits, ${Object.keys(skins).length} splash files, ${written} images written`)
}
