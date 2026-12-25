// Làm sạch dữ liệu game: game-data/raw + overrides.json -> src/game-data/*.json
// Dùng: node scripts/game-data/build.mjs [--check]   (--check chỉ báo lỗi khi file xuất ra đã cũ)
// Đặc tả: docs/project/GAME_DATA.md
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { normalizeItem, normalizeProse, normalizeRuneDescription, normalizeRuneName, sentenceCase, slug, tidyLines, unwrapQuotes } from './normalize.mjs'

const pathOf = path => new URL(`../../${path}`, import.meta.url)
const readJson = path => JSON.parse(readFileSync(pathOf(path), 'utf8'))
const fail = message => { throw new Error(message) }

const overrides = readJson('game-data/overrides.json')
const catalog = readJson('game-data/hero-catalog.json').heroes
const ROLES = ['Đỡ đòn', 'Đấu sĩ', 'Sát thủ', 'Pháp sư', 'Xạ thủ', 'Trợ thủ']
const SKILL_TYPES = { 'Nội tại': 'Nội tại', 'Chiêu 1': 'Chiêu 1', 'Chiêu 2': 'Chiêu 2', 'Chiêu 3 (Chiêu cuối)': 'Chiêu cuối' }
const COLORS = { 'NGỌC ĐỎ': 'do', 'NGỌC TÍM': 'tim', 'NGỌC XANH': 'xanh' }
const TIERS = { 'Cấp 1': 1, 'Cấp 2': 2, 'Cấp 3': 3, 'NGỌC CẤP I': 1, 'NGỌC CẤP II': 2, 'NGỌC CẤP III': 3 }

const usedText = new Set()
function fixText(text) {
  for (const [from, to] of overrides.text) {
    if (!text.includes(from)) continue
    usedText.add(from)
    text = text.replaceAll(from, to)
  }
  return text
}
const nameOf = raw => sentenceCase(fixText(tidyLines(raw)))
const textOf = raw => fixText(unwrapQuotes(tidyLines(raw ?? '')))
const proseOf = (raw, isPassive) => raw ? normalizeProse(textOf(raw), isPassive) : null

// Nhiều mục dùng chung một ảnh: giữ đường dẫn của mục gặp trước.
const imagePaths = new Map()
function imageOf(path, url) {
  if (!url) fail(`Thiếu ảnh: ${path}`)
  if (!imagePaths.has(url)) imagePaths.set(url, `${path}.webp`)
  return `/game-data/${imagePaths.get(url)}`
}

function applyPatch(entry, { note: _note, replace = [], ...fields }) {
  const patched = { ...entry, ...fields }
  for (const [from, to] of replace) {
    if (!patched.description?.includes(from)) fail(`overrides.json: ${entry.name} không còn chữ "${from}"`)
    patched.description = patched.description.replaceAll(from, to)
  }
  return patched
}

function buildKind(kind, path, toEntry) {
  const pending = { ...overrides[kind] }
  const entries = [...readJson(path), ...(overrides.add[kind] ?? [])].map(raw => {
    const patch = pending[raw.id] ?? {}
    delete pending[raw.id]
    return toEntry(raw, patch)
  })
  if (Object.keys(pending).length) fail(`overrides.json: ${kind} không có ${Object.keys(pending).join(', ')}`)
  const ids = entries.map(entry => entry.id)
  const repeated = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (repeated.length) fail(`Trùng id trong ${kind}: ${repeated.join(', ')}`)
  return entries
}

const skillsByHero = {}
const heroes = buildKind('heroes', 'game-data/raw/all_heroes_skills.json', (raw, { skills: skillPatches = {}, ...patch }) => {
  const name = patch.name ?? tidyLines(raw.name)
  const id = patch.id ?? slug(raw.id)
  const role = patch.role ?? raw.roles[0]
  if (!ROLES.includes(role)) fail(`${name}: vai trò lạ ${role}`)
  const unknownSkill = Object.keys(skillPatches).find(key => !raw.skills.some(skill => skill.id === key))
  if (unknownSkill) fail(`overrides.json: ${id} không có ${unknownSkill}`)
  const image = imageOf(`heroes/${id}`, raw.avatar_url)
  skillsByHero[id] = raw.skills.map(skill => {
    const skillId = `${id}-${skill.id.replace('heroSkill-', '')}`
    const type = SKILL_TYPES[skill.type] ?? fail(`${name}: loại chiêu lạ ${skill.type}`)
    return applyPatch({
      id: skillId,
      type,
      name: nameOf(skill.name),
      image: imageOf(`skills/${skillId}`, skill.icon_url),
      description: proseOf(skill.description, type === 'Nội tại'),
    }, skillPatches[skill.id] ?? {})
  })
  return { id, name, catalogName: catalog.includes(name) ? name : null, role, image }
}).sort((a, b) => a.name.localeCompare(b.name, 'vi'))

const unmatched = catalog.filter(name => heroes.filter(hero => hero.catalogName === name).length !== 1)
if (unmatched.length) fail(`Tên trong series_hero_catalog không khớp đúng một tướng: ${unmatched.join(', ')}`)

const items = buildKind('items', 'game-data/raw/all_equipment.json', (raw, { description, ...patch }) => {
  const id = slug(raw.id)
  return applyPatch({
    id,
    name: nameOf(raw.name),
    group: raw.category,
    tier: TIERS[raw.tier] ?? fail(`Cấp lạ: ${raw.tier}`),
    price: raw.price_gold,
    image: imageOf(`items/${id}`, raw.icon_url),
    description: normalizeItem(description ?? textOf(raw.description)),
  }, patch)
})

const runes = buildKind('runes', 'game-data/raw/all_runes.json', (raw, { description, ...patch }) => {
  const name = normalizeRuneName(fixText(tidyLines(raw.name)))
  const id = slug(name)
  return applyPatch({
    id,
    name,
    color: COLORS[raw.color] ?? fail(`Màu ngọc lạ: ${raw.color}`),
    tier: TIERS[raw.tier] ?? fail(`Cấp lạ: ${raw.tier}`),
    image: imageOf(`runes/${id}`, raw.icon_url),
    description: normalizeRuneDescription(name, description ?? textOf(raw.description)),
  }, patch)
}).sort((a, b) => a.color.localeCompare(b.color) || a.tier - b.tier || a.name.localeCompare(b.name, 'vi'))

const spells = buildKind('spells', 'game-data/raw/all_talents.json', (raw, patch) => {
  const id = slug(raw.id)
  const [, cooldown, text] = textOf(raw.description).match(/^(?:(\d+) giây hồi chiêu: )?([^]+)$/)
  return applyPatch({
    id,
    name: nameOf(raw.name),
    cooldown: cooldown ? Number(cooldown) : null,
    image: imageOf(`spells/${id}`, raw.icon_url),
    description: normalizeProse(text),
  }, patch)
})

const badges = buildKind('badges', 'game-data/raw/all_enchantments.json', (raw, patch) => {
  const name = nameOf(raw.effect_name)
  const id = slug(name)
  return applyPatch({
    id,
    name,
    effect: nameOf(raw.name),
    branch: raw.branch,
    tier: raw.tier,
    image: imageOf(`badges/${id}`, raw.icon_url),
    description: proseOf(raw.description),
  }, patch)
})
const branches = [...new Set(badges.map(badge => badge.branch))]
badges.sort((a, b) => branches.indexOf(a.branch) - branches.indexOf(b.branch) || a.tier - b.tier)

const staleText = overrides.text.filter(([from]) => !usedText.has(from))
if (staleText.length) fail(`overrides.json: không còn chữ nào khớp "${staleText.map(([from]) => from).join('", "')}"`)

const outputs = {
  'src/game-data/heroes.json': heroes,
  'src/game-data/hero-skills.json': skillsByHero,
  'src/game-data/items.json': items,
  'src/game-data/runes.json': runes,
  'src/game-data/spells.json': spells,
  'src/game-data/badges.json': badges,
  'game-data/images.json': Object.fromEntries([...imagePaths].map(([url, path]) => [path, url])),
}

const checkOnly = process.argv.includes('--check')
const changed = Object.entries(outputs).filter(([path, data]) => {
  const next = `${JSON.stringify(data, null, 2)}\n`
  const current = existsSync(pathOf(path)) ? readFileSync(pathOf(path), 'utf8').replaceAll('\r\n', '\n') : ''
  if (next === current) return false
  if (!checkOnly) writeFileSync(pathOf(path), next)
  return true
}).map(([path]) => path)

if (checkOnly && changed.length) fail(`File xuất ra đã cũ, chạy lại build.mjs: ${changed.join(', ')}`)

const withoutCatalog = heroes.filter(hero => !hero.catalogName).map(hero => hero.name)
console.log(`${heroes.length} tướng (${catalog.length} khớp danh mục, chưa có: ${withoutCatalog.join(', ') || 'không'}), ${items.length} trang bị, ${runes.length} ngọc, ${spells.length} phép bổ trợ, ${badges.length} phù hiệu, ${imagePaths.size} ảnh.`)
console.log(changed.length ? `Đã ghi: ${changed.join(', ')}` : 'Không có gì đổi.')
