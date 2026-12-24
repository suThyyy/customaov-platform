import type { Board } from './tierBoard'

const WIDTH = 1200, PAD = 24, LABEL = 128, TILE = 84, GAP = 6
const COLUMNS = Math.floor((WIDTH - PAD * 2 - LABEL - GAP) / (TILE + GAP))
const INK = '#071324'

const load = (src: string) => new Promise<HTMLImageElement | null>(resolve => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = () => resolve(null)
  image.src = src
})

function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  let short = text
  while (short && ctx.measureText(`${short}…`).width > width) short = short.slice(0, -1)
  return `${short.trimEnd()}…`
}

/** Item names are long: up to two lines, then an ellipsis. */
function twoLines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  if (ctx.measureText(text).width <= width) return [text]
  const words = text.split(' ')
  let count = 1
  while (count < words.length - 1 && ctx.measureText(words.slice(0, count + 1).join(' ')).width <= width) count++
  return [words.slice(0, count).join(' '), words.slice(count).join(' ')].filter(Boolean).map(line => fit(ctx, line, width))
}

export async function drawBoard(board: Board, entry: (id: string) => { name: string; image: string | null }): Promise<Blob> {
  const ids = board.tiers.flatMap(tier => tier.heroes)
  const [images] = await Promise.all([
    Promise.all(ids.map(async id => { const src = entry(id).image; return [id, src ? await load(src) : null] as const })).then(rows => new Map(rows)),
    // Canvas does not wait for web fonts by itself.
    Promise.all(['italic 700 40px "Barlow Condensed"', '700 13px Inter', '400 13px Inter'].map(font => document.fonts.load(font, 'Tiếng Việt'))).catch(() => undefined),
  ])
  const heights = board.tiers.map(tier => Math.max(1, Math.ceil(tier.heroes.length / COLUMNS)) * (TILE + GAP) + GAP)
  const top = 88
  const canvas = document.createElement('canvas')
  const scale = 2
  const height = top + heights.reduce((sum, h) => sum + h + 4, 0) + 48
  canvas.width = WIDTH * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('Canvas unavailable')
  ctx.scale(scale, scale)
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f7c974'
  ctx.font = 'italic 700 40px "Barlow Condensed", sans-serif'
  ctx.fillText(fit(ctx, board.title, WIDTH - PAD * 2), PAD, 48)

  let y = top
  board.tiers.forEach((tier, row) => {
    const h = heights[row]
    ctx.fillStyle = '#102540'
    ctx.fillRect(PAD, y, WIDTH - PAD * 2, h)
    ctx.fillStyle = tier.color
    ctx.fillRect(PAD, y, LABEL, h)
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.font = `700 ${tier.label.length <= 3 ? 36 : tier.label.length <= 8 ? 22 : 15}px Inter, sans-serif`
    ctx.fillText(fit(ctx, tier.label, LABEL - 12), PAD + LABEL / 2, y + h / 2)
    tier.heroes.forEach((id, i) => {
      const x = PAD + LABEL + GAP + (i % COLUMNS) * (TILE + GAP), top = y + GAP + Math.floor(i / COLUMNS) * (TILE + GAP)
      const image = images.get(id)
      if (image) {
        const side = Math.min(image.naturalWidth, image.naturalHeight)
        ctx.drawImage(image, (image.naturalWidth - side) / 2, 0, side, side, x, top, TILE, TILE)
      } else {
        ctx.fillStyle = '#23466a'
        ctx.fillRect(x, top, TILE, TILE)
      }
      ctx.fillStyle = 'rgb(7 19 36 / 0.82)'
      ctx.font = '700 12px Inter, sans-serif'
      const lines = twoLines(ctx, entry(id).name, TILE - 6), strip = lines.length * 14 + 6
      ctx.fillRect(x, top + TILE - strip, TILE, strip)
      ctx.fillStyle = '#f4faff'
      lines.forEach((line, n) => ctx.fillText(line, x + TILE / 2, top + TILE - strip + 11 + n * 14))
    })
    ctx.textAlign = 'left'
    y += h + 4
  })
  ctx.fillStyle = '#afc8e1'
  ctx.font = '400 13px Inter, sans-serif'
  ctx.fillText(`customAOV · ${new Date().toLocaleDateString('vi-VN')} · Hình ảnh game thuộc Garena`, PAD, height - 24)
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Export failed')), 'image/png'))
}
