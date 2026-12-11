// Quy tắc viết chuẩn cho tên và mô tả lấy từ Garena. Bảng quy tắc: docs/project/GAME_DATA.md, mục 3.

const capitalize = text => text.replace(/^\p{Ll}/u, letter => letter.toUpperCase())
const endSentence = text => /[\p{L}\d%)”]$/u.test(text) && !/[.!?] \([^()]*\)$/.test(text) ? `${text}.` : text

// hoả -> hỏa, huỷ -> hủy
const TONES = Object.fromEntries('oàòa oáóa oảỏa oãõa oạọa oèòe oéóe oẻỏe oẽõe oẹọe uỳùy uýúy uỷủy uỹũy uỵụy'.split(' ').map(pair => [pair.slice(0, 2), pair.slice(2)]))
const fixTones = text => text.replace(/(?<![qQ])(?:o[àáảãạèéẻẽẹ]|u[ỳýỷỹỵ])(?!\p{L})/gu, vowels => TONES[vowels])

export const tidyLines = text => text.normalize('NFC').replaceAll('’', "'").split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(line => line && line !== '---').join('\n')

export const slug = text => text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const PROPER_NOUNS = new Set(['Berith', 'Carano', 'Fafnir', 'Fenrir', 'Gaia', 'Gnoll', 'Hecate', 'Hermes', 'Incubus', 'Lapis', 'Leviathan', 'Loki', 'Longinus', 'Muramasa', 'Ra', 'Rhea', 'Skadi', 'Troy', 'Uriel'])

/** "Long Kiếm" -> "Long kiếm", "ÁC HẬN" -> "Ác hận" */
export function sentenceCase(raw) {
  const name = raw === raw.toUpperCase() ? capitalize(raw.toLowerCase()) : raw
  const words = name.replace(/ ?\/ ?/g, ' / ').split(' ')
  return fixTones(words.map((word, i) => i > 0 && words[i - 1] !== '/' && /^\p{Lu}\p{Ll}+$/u.test(word) && !PROPER_NOUNS.has(word) ? word.toLowerCase() : word).join(' '))
}

export function unwrapQuotes(text) {
  if (/^"[^"]*"$/.test(text)) return tidyLines(text.slice(1, -1))
  if (/^[^"]*"$/.test(text)) return tidyLines(text.slice(0, -1))
  return text
}

/** Dấu câu, đơn vị, cách viết dùng chung cho mọi mô tả. */
export function normalizeText(text) {
  return fixTones(text)
    .replace(/\n(?=\p{Ll})/gu, ' ')
    .replace(/ +(?=\)|[,.;](\s|$))/g, '')
    .replace(/\( +/g, '(')
    .replace(/\/ (?=\p{L})/gu, '/')
    .replace(/; (?=\p{Lu})/gu, '. ')
    .replace(/\)\(/g, ') (')
    .replace(/([\p{Ll})])\.(?=\p{Lu})/gu, '$1. ')
    .replace(/^\+ +(?=\d)/gm, '+')
    .replace(/(\d),(?=\d{1,2}(?!\d))/g, '$1.')
    .replace(/(?<![/\d.])(\d+(?:\.\d+)?) ?s(?!\p{L})/gu, '$1 giây')
    .replace(/(\d%?) ?[-–] ?(?=\d)/g, '$1 – ')
    .replace(/ ?->/g, ' →')
    .replace(/ [-–] ?(?=\S)/g, ' – ')
    .replace(/(\d%? (?:công vật lý|công phép))\+(?=\d)/g, '$1 + ')
    .replace(/(?<!\p{L})EXP(?!\p{L})/gu, 'kinh nghiệm')
    .replace(/(?<!\p{L})ST(?!\p{L})/gu, 'sát thương')
    .replace(/(?<!\p{L})S(?=\d)/gu, 'chiêu ')
    .replace(/(?<=\p{Ll} )Chiêu (?=\d)/gu, 'chiêu ')
    .replace(/(?<!\p{L})([Kk])ĩ năng/gu, '$1ỹ năng')
    .replace(/(?<!\p{L})([Tt])ỉ lệ/gu, '$1ỷ lệ')
    .replace(/"([^"\n]*)"/g, '“$1”')
}

/** Mô tả chiêu, phù hiệu, phép bổ trợ: câu nào cũng có dấu kết thúc, dòng tiêu đề ngắn thì không. */
export function normalizeProse(text, isPassive = false) {
  const body = isPassive ? text.replace(/^Nội tại ?[:–-]\s*/, '') : text
  const lines = normalizeText(body).split('\n')
  return lines.map((line, i) => i === lines.length - 1 || line.length > 40 || line.includes(': ') ? endSentence(capitalize(line)) : capitalize(line)).join('\n')
}

const ITEM_STATS = ['Xuyên giáp phép', 'Xuyên giáp', 'Công vật lý', 'Công phép', 'Giáp phép', 'Giáp', 'Máu tối đa', 'Hồi máu/5s', 'Hồi năng lượng/5s', 'Năng lượng tối đa', 'Năng lượng', 'Hút máu phép', 'Hút máu', 'Tốc đánh', 'Tốc chạy', 'Giảm hồi chiêu', 'Tỷ lệ chí mạng', 'Kháng hiệu ứng']
const TAG = 'nội tại duy nhất|nội tại|kích hoạt duy nhất|kích hoạt chủ động'
const tagLabel = tag => /^kích hoạt/i.test(tag) ? 'Kích hoạt' : capitalize(tag.toLowerCase())
const effect = (tag, name, body) => endSentence(`${tagLabel(tag)}${name ? ` – ${sentenceCase(capitalize(name))}` : ''}: ${capitalize(body)}`)

// Trong câu thì tên chỉ số viết thường; "+60 Tốc chạy" giữ nguyên.
const STATS_IN_SENTENCE = new RegExp(`(?<!\\+[\\d.]+%? )(?<=[\\p{Ll}\\d%,] )(?:${[...ITEM_STATS, 'Máu', 'Quái rừng'].join('|')})(?!\\p{L})`, 'gu')

const normalizeCooldown = text => text
  .replace(/\(([\d.]+) giây hồi chiêu\)/g, '(hồi chiêu $1 giây)')
  .replace(/[,;.] ([\d.]+) giây hồi(?: chiêu)?(?!\p{L}| \p{Ll})/gu, '. Hồi chiêu $1 giây')
  .replace(/(?<=\. )Thời gian hồi chiêu: /g, 'Hồi chiêu ')
  .replace(/, hồi chiêu (?=\d)/g, '. Hồi chiêu ')
  .replace(/([Hh]ồi chiêu): /g, '$1 ')

function statLine(text) {
  const [, value, rest] = text.match(/^\+([\d.]+%?) ?(.+)$/) ?? []
  const stat = rest && ITEM_STATS.find(name => rest.toLowerCase().startsWith(name.toLowerCase()))
  if (!stat) throw new Error(`Chỉ số lạ: ${text}`)
  const tail = rest.slice(stat.length)
  const line = `+${value} ${stat}`
  if (!tail) return line
  const [, name, tag, note = ''] = tail.match(new RegExp(`^(?: – ([^–:(]+))? – (${TAG})(?:: ([^(]+))?`, 'i')) ?? []
  if (!tag) throw new Error(`Chỉ số lạ: ${text}`)
  const extra = tail.match(/\([^)]*\)$/)?.[0]
  return effect(tag, name ?? note, extra ? `${line} ${extra}` : line)
}

function effectLine(raw) {
  const text = normalizeCooldown(raw.replace(STATS_IN_SENTENCE, stat => stat.toLowerCase()))
  let match = text.match(new RegExp(`^(${TAG}) – ([^:–]+?) ?[:–] (.+)$`, 'i'))
  if (match) return effect(match[1], match[2], match[3])
  match = text.match(new RegExp(`^(${TAG}) ?: (.+)$`, 'i'))
  if (match) return effect(match[1], '', match[2])
  match = text.match(new RegExp(`^(?:([\\p{L} ]+?)(?::| –) )?(.+?)[. ]* – (${TAG})(?!\\p{L})[. –&]*(.*)$`, 'iu'))
  if (match) {
    const [, name, body, tag, extra] = match
    return effect(tag, name ?? '', extra ? `${endSentence(body)} ${capitalize(extra.replace(/^\((.*)\)$/, '$1'))}` : body)
  }
  match = text.match(/^([\p{L} ]{2,30}): (.+)$/u)
  if (match) return effect('Nội tại', match[1], match[2])
  return endSentence(capitalize(text))
}

/** Mỗi chỉ số một dòng "+60 Công vật lý", mỗi hiệu ứng một dòng "Nội tại duy nhất – Tên: mô tả." */
export function normalizeItem(text) {
  return normalizeText(text).replace(/^Thuộc tính: /gm, '').split('\n')
    .flatMap(line => line.startsWith('+') ? line.split(/,? (?=\+\d)/).map(statLine) : effectLine(line)).join('\n')
}

const RUNE_STATS = {
  'Công': 'Công phép', 'Máu': 'Máu tối đa', 'Hồi chiêu': 'Giảm hồi chiêu', 'Hút phép': 'Hút máu phép', 'Chạy': 'Tốc chạy', 'Thủ phép': 'Giáp phép',
  'Xuyên thủ phép': 'Xuyên giáp phép', 'Tỉ lệ chí mạng': 'Tỷ lệ chí mạng', 'Tỷ lệ': 'Tỷ lệ chí mạng', 'Hồi máu/5s': 'Hồi máu',
}
const runeStat = name => RUNE_STATS[capitalize(name)] ?? capitalize(name)

/** "Tím I Máu/Hồi máu" -> "Tím I Máu tối đa/Hồi máu" */
export function normalizeRuneName(raw) {
  const [, color, tier, stats] = raw.match(/^(\S+) (I{1,3}) (.+)$/i) ?? []
  const shouting = raw === raw.toUpperCase()
  return `${capitalize(color.toLowerCase())} ${tier.toUpperCase()} ${stats.split('/').map(stat => runeStat(shouting ? stat.toLowerCase() : stat)).join('/')}`
}

/** Chỉ số theo đúng thứ tự trong tên ngọc; tên và mô tả không khớp nhau thì báo lỗi. */
export function normalizeRuneDescription(name, text) {
  const order = name.replace(/^\S+ I+ /, '').split('/')
  const lines = text.split('\n').map(line => line.match(/^(.+?) \+?([\d.]+%?)$/) ?? [line, line, ''])
  const values = Object.fromEntries(lines.map(([, label, value]) => [runeStat(label), { label, value }]))
  if (lines.length !== order.length || order.some(stat => !values[stat]?.value)) throw new Error(`Ngọc ${name}: mô tả không khớp tên (${text.replaceAll('\n', ', ')})`)
  return order.map(stat => `${stat === 'Hồi máu' ? 'Hồi máu/5s' : stat} +${values[stat].value}`).join('\n')
}
