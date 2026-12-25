import { officialScore } from '../../../platform/forfeit'
import type { RoomV2State } from '../../../api/roomModesTypes'
import type { GameLane, Side } from '../../../api/supabase/series'
import { LANE_BY_KEY } from '../../../broadcast/v2/control/lineup/lanes'
import { getHeroPortrait, getHeroStage } from '../../../broadcast/v2/lineup/heroArt'
import { formatLabel, formatOf, winTarget, type Format } from './roomFlow'

export const RESULT_IMAGE_WIDTH = 1080
export const RESULT_IMAGE_HEIGHT = 1350
export const RESULT_DISCLAIMER = 'Chủ phòng ghi nhận, chưa xác minh từ game'
export const RESULT_BRAND_NAME = 'CustomAOV'
export const RESULT_BRAND_SUBTITLE = 'Đấu Trường Lập Đội'

export interface ResultCardPlayer {
  displayName: string
  hero: string | null
  laneKey: GameLane | null
  laneLabel: string | null
}

export interface ResultCardTeam {
  side: Side
  name: string
  won: boolean
  players: ResultCardPlayer[]
}

export interface ResultCardGameMark {
  gameNo: number
  winner: Side
}

export interface ResultCard {
  roomName: string
  formatLabel: string
  isSeries: boolean
  bestOf: 1 | 3 | 5 | 7 | null
  gameNo: number | null
  aborted: boolean
  final: boolean
  winner: Side | null
  winnerLabel: string | null
  headline: string
  seriesScore: { blue: number; red: number } | null
  gameHistory: ResultCardGameMark[]
  hasLineup: boolean
  teams: {
    blue: ResultCardTeam
    red: ResultCardTeam
  }
  disclaimer: string
  brandName: string
  fileName: string
}

export interface FitTextOptions {
  maxWidth: number
  maxSize: number
  minSize: number
  weight?: string | number
  style?: 'normal' | 'italic'
  family: string
}

export interface FitTextResult {
  text: string
  fontSize: number
  font: string
  truncated: boolean
}

const SIDE_LABEL: Record<Side, string> = {
  a: 'Đội Xanh',
  b: 'Đội Đỏ',
}

const FONT_DISPLAY = '"Barlow Condensed", "Inter", ui-sans-serif, system-ui, sans-serif'
const FONT_SANS = '"Inter", ui-sans-serif, system-ui, sans-serif'

const BRAND_POLYGONS: readonly (readonly [number, number][])[] = [
  [[32, 57], [32, 42], [21, 24], [1, 15], [18, 34], [13, 34]],
  [[32, 57], [32, 42], [43, 24], [63, 15], [46, 34], [51, 34]],
  [[32, 6], [39, 22], [32, 35], [25, 22]],
]

const BLUE_INSIGNIA = {
  main: [[9, 5], [44, 23], [74, 19], [91, 39], [112, 48], [99, 69], [77, 67], [90, 77], [58, 105], [54, 88], [24, 100], [32, 77], [6, 82], [22, 54], [5, 56], [22, 35]] as const,
  cut: [[19, 17], [48, 32], [71, 26], [85, 45], [104, 51], [94, 60], [68, 57], [81, 75], [61, 93], [60, 72], [36, 89], [48, 63], [20, 72], [42, 45], [20, 49], [32, 35]] as const,
  highlights: [
    [[51, 37], [78, 45], [66, 49]],
    [[9, 5], [44, 23], [74, 19], [45, 28]],
    [[91, 39], [112, 48], [100, 48]],
  ] as const,
  cutFill: '#041631',
}

const RED_INSIGNIA = {
  main: [[112, 5], [90, 41], [62, 52], [95, 46], [78, 64], [52, 66], [77, 71], [57, 82], [42, 105], [37, 76], [17, 62], [6, 68], [12, 47], [34, 36], [24, 26], [57, 30]] as const,
  cut: [[102, 15], [58, 38], [30, 36], [40, 44], [17, 51], [12, 60], [20, 56], [44, 70], [44, 89], [57, 72], [38, 57], [67, 45]] as const,
  highlights: [
    [[24, 50], [47, 47], [36, 54]],
    [[57, 30], [112, 5], [66, 32]],
  ] as const,
  cutFill: '#290e20',
}

type SegmenterCtor = new (
  locale: string,
  options: { granularity: 'grapheme' },
) => { segment(input: string): Iterable<{ segment: string }> }

function splitGraphemes(text: string): string[] {
  const nfc = text.normalize('NFC')
  const Segmenter = typeof Intl !== 'undefined'
    ? (Intl as typeof Intl & { Segmenter?: SegmenterCtor }).Segmenter
    : undefined
  if (Segmenter) {
    const segmenter = new Segmenter('vi', { granularity: 'grapheme' })
    return Array.from(segmenter.segment(nfc), item => item.segment)
  }
  return [...nfc]
}

export function slugifyAscii(input: string, maxLength = 48): string {
  const ascii = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!ascii) return 'phong-dau'
  const clipped = ascii.slice(0, maxLength).replace(/-+$/g, '')
  return clipped || 'phong-dau'
}

export function buildResultFileName(roomName: string, gameNo: number | null): string {
  const slug = slugifyAscii(roomName)
  const suffix = typeof gameNo === 'number' && Number.isFinite(gameNo) && gameNo > 0
    ? `van-${Math.trunc(gameNo)}`
    : 'ket-qua'
  return `customaov-${slug}-${suffix}.png`
}

export function isSameOriginUrl(url: string, baseOrigin?: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) return true
  const origin = baseOrigin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  if (!origin) return trimmed.startsWith('/') && !trimmed.startsWith('//')
  try {
    const parsed = new URL(trimmed, origin)
    return parsed.origin === origin
  } catch {
    return false
  }
}

export function initialsOf(label: string): string {
  const cleaned = label.normalize('NFC').trim()
  if (!cleaned) return '?'
  const words = cleaned.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    const first = splitGraphemes(words[0])[0] ?? ''
    const second = splitGraphemes(words[1])[0] ?? ''
    return `${first}${second}`.toLocaleUpperCase('vi-VN')
  }
  return splitGraphemes(cleaned).slice(0, 2).join('').toLocaleUpperCase('vi-VN')
}

function makeFont(size: number, weight: string | number, style: 'normal' | 'italic', family: string): string {
  const prefix = style === 'italic' ? 'italic ' : ''
  return `${prefix}${weight} ${size}px ${family}`
}

export function fitText(
  ctx: Pick<CanvasRenderingContext2D, 'font' | 'measureText'>,
  rawText: string,
  options: FitTextOptions,
): FitTextResult {
  const text = rawText.normalize('NFC').trim()
  const weight = options.weight ?? 700
  const style = options.style ?? 'normal'
  const maxWidth = Math.max(1, options.maxWidth)

  for (let size = options.maxSize; size >= options.minSize; size -= 1) {
    const font = makeFont(size, weight, style, options.family)
    ctx.font = font
    if (ctx.measureText(text).width <= maxWidth) {
      return { text, fontSize: size, font, truncated: false }
    }
  }

  const font = makeFont(options.minSize, weight, style, options.family)
  ctx.font = font
  const graphemes = splitGraphemes(text)
  const ellipsis = '…'
  if (ctx.measureText(ellipsis).width > maxWidth) {
    return { text: ellipsis, fontSize: options.minSize, font, truncated: true }
  }

  let lo = 0
  let hi = graphemes.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    const candidate = `${graphemes.slice(0, mid).join('').trimEnd()}${ellipsis}`
    if (ctx.measureText(candidate).width <= maxWidth) lo = mid
    else hi = mid - 1
  }
  const clipped = `${graphemes.slice(0, lo).join('').trimEnd()}${ellipsis}`
  return { text: clipped, fontSize: options.minSize, font, truncated: true }
}

/** Pure whitelisted projection of room state; excludes all private identifiers and codes. */
export function buildResultCard(state: RoomV2State): ResultCard | null {
  const { series } = state
  const games = state.games.filter(
    g => g.ended_at && g.winner && !g.cancelled_at && (!series || g.series_id === series.id),
  )
  const game = games.at(-1)
  const bo: Format = series
    ? series.best_of > 1
      ? series.best_of
      : state.room.room_mode === 'NORMAL'
        ? null
        : series.best_of
    : formatOf(state.room)
  const aborted = Boolean(series?.aborted)
  if (!game && !series?.complete && !aborted) return null

  const score = officialScore(series)
  const gameNo = game ? games.length : null
  const final = Boolean(bo && series?.complete && !aborted)
  const winner: Side | null = aborted
    ? null
    : final && series
      ? score.a >= winTarget(series.best_of)
        ? 'a'
        : score.b >= winTarget(series.best_of)
          ? 'b'
          : null
      : game?.winner ?? null

  const headline = aborted
    ? 'Loạt đấu đã dừng'
    : !winner
      ? 'Chưa có kết quả'
      : final
        ? series?.forfeit_loser ? 'Thắng do đối thủ bị xử thua' : 'Chiến thắng chung cuộc'
        : bo && gameNo
          ? `Chiến thắng ván ${gameNo}`
          : 'Chiến thắng'

  const roomName = String(state.room.room_name ?? '').trim() || 'Phòng đấu'
  const roster = game ? state.gamePlayers.filter(p => p.game_id === game.id) : []
  const buildTeam = (side: Side): ResultCardTeam => {
    const players = roster
      .filter(p => p.team === side)
      .sort((a, b) => a.slot - b.slot)
      .map<ResultCardPlayer>(p => {
        const pick = game?.assignments.find(row => row.member_id === p.member_id)
        const lane = pick?.lane ? LANE_BY_KEY[pick.lane] : undefined
        const hero = pick?.hero?.trim() || null
        return {
          displayName: String(p.display_name ?? '').trim() || 'Người chơi',
          hero,
          laneKey: lane?.key ?? null,
          laneLabel: lane?.short ?? null,
        }
      })
    return {
      side,
      name: SIDE_LABEL[side],
      won: winner === side,
      players,
    }
  }

  const blue = buildTeam('a')
  const red = buildTeam('b')
  const hasLineup = [...blue.players, ...red.players].some(p => Boolean(p.hero || p.laneKey))

  return {
    roomName,
    formatLabel: formatLabel(bo),
    isSeries: Boolean(bo && series),
    bestOf: bo,
    gameNo,
    aborted,
    final,
    winner,
    winnerLabel: winner ? SIDE_LABEL[winner] : null,
    headline,
    seriesScore: bo && series ? { blue: score.a, red: score.b } : null,
    gameHistory: bo ? games.map((g, index) => ({ gameNo: index + 1, winner: g.winner! })) : [],
    hasLineup,
    teams: { blue, red },
    disclaimer: RESULT_DISCLAIMER,
    brandName: RESULT_BRAND_NAME,
    fileName: buildResultFileName(roomName, gameNo),
  }
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function fillPolygon(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], fill: string) {
  if (!points.length) return
  ctx.beginPath()
  ctx.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1])
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function drawBrandMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  const scale = size / 64
  ctx.scale(scale, scale)
  for (const poly of BRAND_POLYGONS) fillPolygon(ctx, poly, '#f7c974')
  ctx.restore()
}

function drawTeamInsignia(ctx: CanvasRenderingContext2D, side: Side, cx: number, cy: number, size: number, glow = false) {
  const spec = side === 'a' ? BLUE_INSIGNIA : RED_INSIGNIA
  const accent = side === 'a' ? '#57c9ff' : '#ff7286'
  ctx.save()
  if (glow) {
    ctx.shadowColor = side === 'a' ? 'rgba(87, 201, 255, 0.55)' : 'rgba(255, 114, 134, 0.55)'
    ctx.shadowBlur = 26
  }
  const scale = size / 120
  ctx.translate(cx - 60 * scale, cy - 56 * scale)
  ctx.scale(scale, scale)
  fillPolygon(ctx, spec.main, accent)
  ctx.shadowBlur = 0
  fillPolygon(ctx, spec.cut, spec.cutFill)
  for (const poly of spec.highlights) fillPolygon(ctx, poly, '#ffffff')
  ctx.restore()
}

function drawAbortedEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const half = size / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.moveTo(0, -half)
  ctx.lineTo(half * 0.84, -half * 0.56)
  ctx.lineTo(half * 0.72, half * 0.26)
  ctx.lineTo(0, half)
  ctx.lineTo(-half * 0.72, half * 0.26)
  ctx.lineTo(-half * 0.84, -half * 0.56)
  ctx.closePath()
  ctx.fillStyle = 'rgba(25, 54, 87, 0.85)'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#f7c974'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(-half * 0.45, -half * 0.42)
  ctx.lineTo(half * 0.45, half * 0.42)
  ctx.lineWidth = 4.5
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#f7c974'
  ctx.stroke()
  ctx.restore()
}

function drawLaneIcon(ctx: CanvasRenderingContext2D, laneKey: GameLane, x: number, y: number, size: number, color: string) {
  const meta = LANE_BY_KEY[laneKey]
  if (!meta || typeof Path2D === 'undefined') return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = color
  ctx.fill(new Path2D(meta.path))
  ctx.restore()
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const img = image as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }
  const sw = img.naturalWidth || img.width || 0
  const sh = img.naturalHeight || img.height || 0
  if (!sw || !sh) return
  const scale = Math.max(w / sw, h / sh)
  const dw = sw * scale
  const dh = sh * scale
  const dx = x + (w - dw) / 2
  const dy = y + (h - dh) / 2
  ctx.drawImage(image, dx, dy, dw, dh)
}

function drawBackdrop(ctx: CanvasRenderingContext2D, card: ResultCard) {
  const W = RESULT_IMAGE_WIDTH
  const H = RESULT_IMAGE_HEIGHT

  const base = ctx.createLinearGradient(0, 0, 0, H)
  base.addColorStop(0, '#0c1e38')
  base.addColorStop(0.38, '#071324')
  base.addColorStop(1, '#040b16')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H)

  const spotColor = card.winner === 'a'
    ? 'rgba(34, 150, 232, 0.34)'
    : card.winner === 'b'
      ? 'rgba(218, 60, 94, 0.34)'
      : 'rgba(116, 138, 170, 0.28)'
  const spot = ctx.createRadialGradient(W / 2, 230, 30, W / 2, 260, 560)
  spot.addColorStop(0, spotColor)
  spot.addColorStop(0.55, 'rgba(16, 37, 64, 0.16)')
  spot.addColorStop(1, 'rgba(7, 19, 36, 0)')
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, W, 760)

  if (card.winner) {
    const goldHalo = ctx.createRadialGradient(W / 2, 275, 10, W / 2, 275, 310)
    goldHalo.addColorStop(0, 'rgba(247, 201, 116, 0.16)')
    goldHalo.addColorStop(1, 'rgba(247, 201, 116, 0)')
    ctx.fillStyle = goldHalo
    ctx.fillRect(0, 0, W, 560)
  }

  // Subtle diagonal Thiên Quang arena rays.
  ctx.save()
  ctx.fillStyle = 'rgba(244, 250, 255, 0.025)'
  ctx.beginPath()
  ctx.moveTo(140, 0)
  ctx.lineTo(310, 0)
  ctx.lineTo(80, 560)
  ctx.lineTo(-40, 560)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(W - 140, 0)
  ctx.lineTo(W - 310, 0)
  ctx.lineTo(W - 80, 560)
  ctx.lineTo(W + 40, 560)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Top split spectrum bar.
  const bar = ctx.createLinearGradient(0, 0, W, 0)
  bar.addColorStop(0, '#57c9ff')
  bar.addColorStop(0.5, '#f7c974')
  bar.addColorStop(1, '#ff7286')
  ctx.fillStyle = bar
  ctx.fillRect(0, 0, W, 6)

  // Architectural outer border with gold corner ticks.
  ctx.strokeStyle = 'rgba(66, 103, 139, 0.45)'
  ctx.lineWidth = 1.5
  roundedRect(ctx, 24, 24, W - 48, H - 48, 20)
  ctx.stroke()

  ctx.strokeStyle = '#f7c974'
  ctx.lineWidth = 2.5
  const c = 26
  const m = 24
  const corners: [number, number, number, number][] = [
    [m, m, 1, 1],
    [W - m, m, -1, 1],
    [m, H - m, 1, -1],
    [W - m, H - m, -1, -1],
  ]
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + dy * c)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + dx * c, cy)
    ctx.stroke()
  }
}

function drawTopBar(ctx: CanvasRenderingContext2D, card: ResultCard) {
  drawBrandMark(ctx, 50, 48, 42)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `italic 700 28px ${FONT_DISPLAY}`
  ctx.fillStyle = '#f7c974'
  ctx.fillText(card.brandName.toUpperCase(), 104, 64)

  ctx.font = `700 13px ${FONT_SANS}`
  ctx.fillStyle = '#9bb8d6'
  ctx.fillText(RESULT_BRAND_SUBTITLE.toUpperCase(), 104, 86)

  const badgeParts = [card.formatLabel]
  if (card.aborted) badgeParts.push('Đã dừng')
  else if (card.gameNo) badgeParts.push(`Ván ${card.gameNo}`)
  const badgeText = badgeParts.join(' · ').toUpperCase()

  ctx.font = `700 16px ${FONT_SANS}`
  const textWidth = ctx.measureText(badgeText).width
  const pillW = Math.min(340, Math.max(150, textWidth + 54))
  const pillH = 42
  const pillX = RESULT_IMAGE_WIDTH - 50 - pillW
  const pillY = 48

  roundedRect(ctx, pillX, pillY, pillW, pillH, 21)
  ctx.fillStyle = 'rgba(16, 37, 64, 0.92)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(247, 201, 116, 0.55)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(pillX + 20, pillY + pillH / 2, 4.5, 0, Math.PI * 2)
  ctx.fillStyle = card.aborted ? '#f7c974' : card.winner === 'a' ? '#57c9ff' : card.winner === 'b' ? '#ff7286' : '#f7c974'
  ctx.fill()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f4faff'
  ctx.fillText(badgeText, pillX + 34, pillY + pillH / 2 + 1)
}

function drawVerdictHero(ctx: CanvasRenderingContext2D, card: ResultCard) {
  const x = 48
  const y = 116
  const w = RESULT_IMAGE_WIDTH - 96
  const h = 342
  const cx = RESULT_IMAGE_WIDTH / 2

  roundedRect(ctx, x, y, w, h, 18)
  const panelGrad = ctx.createLinearGradient(x, y, x, y + h)
  if (card.winner === 'a') {
    panelGrad.addColorStop(0, 'rgba(18, 62, 108, 0.84)')
    panelGrad.addColorStop(1, 'rgba(9, 24, 46, 0.92)')
  } else if (card.winner === 'b') {
    panelGrad.addColorStop(0, 'rgba(78, 26, 52, 0.84)')
    panelGrad.addColorStop(1, 'rgba(18, 17, 36, 0.92)')
  } else {
    panelGrad.addColorStop(0, 'rgba(29, 46, 72, 0.85)')
    panelGrad.addColorStop(1, 'rgba(9, 21, 38, 0.92)')
  }
  ctx.fillStyle = panelGrad
  ctx.fill()

  ctx.strokeStyle = card.final
    ? 'rgba(247, 201, 116, 0.72)'
    : card.winner === 'a'
      ? 'rgba(87, 201, 255, 0.55)'
      : card.winner === 'b'
        ? 'rgba(255, 114, 134, 0.55)'
        : 'rgba(175, 200, 225, 0.4)'
  ctx.lineWidth = 2
  ctx.stroke()

  // Top gold accent rule inside verdict card.
  const ruleW = 240
  const ruleGrad = ctx.createLinearGradient(cx - ruleW / 2, y, cx + ruleW / 2, y)
  ruleGrad.addColorStop(0, 'rgba(247, 201, 116, 0)')
  ruleGrad.addColorStop(0.5, '#f7c974')
  ruleGrad.addColorStop(1, 'rgba(247, 201, 116, 0)')
  ctx.fillStyle = ruleGrad
  ctx.fillRect(cx - ruleW / 2, y, ruleW, 3)

  // Room name (with graceful shrink + ellipsis for long Vietnamese names).
  const roomFit = fitText(ctx, card.roomName, {
    maxWidth: w - 96,
    maxSize: 22,
    minSize: 16,
    weight: 700,
    family: FONT_SANS,
  })
  ctx.font = roomFit.font
  ctx.fillStyle = '#c5dcf2'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(roomFit.text, cx, y + 34)

  // Flanking ornamental lines around the emblem.
  const emblemY = y + 96
  ctx.strokeStyle = 'rgba(247, 201, 116, 0.35)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx - 210, emblemY)
  ctx.lineTo(cx - 64, emblemY)
  ctx.moveTo(cx + 64, emblemY)
  ctx.lineTo(cx + 210, emblemY)
  ctx.stroke()

  if (card.winner) {
    drawTeamInsignia(ctx, card.winner, cx, emblemY, 76, true)
  } else {
    drawAbortedEmblem(ctx, cx, emblemY, 64)
  }

  // Main verdict headline.
  const headlineFit = fitText(ctx, card.headline.toUpperCase(), {
    maxWidth: w - 80,
    maxSize: 56,
    minSize: 34,
    weight: 700,
    style: 'italic',
    family: FONT_DISPLAY,
  })
  ctx.save()
  ctx.font = headlineFit.font
  ctx.fillStyle = card.aborted ? '#f4faff' : '#ffda8c'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(4, 11, 22, 0.85)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 4
  ctx.fillText(headlineFit.text, cx, y + 174)
  ctx.restore()

  // Scoreboard (for BO) or prominent Winner Banner (for single game).
  if (card.seriesScore) {
    const scoreY = y + 250
    const scoreBoxW = 540
    const scoreBoxH = 74
    roundedRect(ctx, cx - scoreBoxW / 2, scoreY - scoreBoxH / 2, scoreBoxW, scoreBoxH, 14)
    ctx.fillStyle = 'rgba(7, 19, 36, 0.78)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(66, 103, 139, 0.65)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // Blue team label on left of scoreboard.
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.font = `italic 700 28px ${FONT_DISPLAY}`
    ctx.fillStyle = card.winner === 'a' ? '#79d5ff' : 'rgba(121, 213, 255, 0.72)'
    ctx.fillText('ĐỘI XANH', cx - 86, scoreY + 1)

    // Red team label on right of scoreboard.
    ctx.textAlign = 'left'
    ctx.fillStyle = card.winner === 'b' ? '#ff98a6' : 'rgba(255, 152, 166, 0.72)'
    ctx.fillText('ĐỘI ĐỎ', cx + 86, scoreY + 1)

    // Score digits centered.
    ctx.textAlign = 'center'
    ctx.font = `700 56px ${FONT_DISPLAY}`
    ctx.fillStyle = card.winner === 'a' ? '#ffda8c' : '#f4faff'
    ctx.fillText(String(card.seriesScore.blue), cx - 38, scoreY + 2)
    ctx.fillStyle = '#7c98b6'
    ctx.fillText('–', cx, scoreY - 2)
    ctx.fillStyle = card.winner === 'b' ? '#ffda8c' : '#f4faff'
    ctx.fillText(String(card.seriesScore.red), cx + 38, scoreY + 2)

    // Game-by-game history strip.
    if (card.gameHistory.length > 0) {
      const chipW = 78
      const chipH = 28
      const gap = 10
      const shown = card.gameHistory.slice(-7)
      const totalW = shown.length * chipW + (shown.length - 1) * gap
      let chipX = cx - totalW / 2
      const chipY = y + 300

      for (const mark of shown) {
        const isBlue = mark.winner === 'a'
        roundedRect(ctx, chipX, chipY, chipW, chipH, 6)
        ctx.fillStyle = isBlue ? 'rgba(18, 54, 91, 0.92)' : 'rgba(57, 35, 56, 0.92)'
        ctx.fill()
        ctx.fillStyle = isBlue ? '#57c9ff' : '#ff7286'
        ctx.fillRect(chipX + 2, chipY + chipH - 3, chipW - 4, 3)

        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = `700 13px ${FONT_SANS}`
        ctx.fillStyle = isBlue ? '#9ee2ff' : '#ffb3be'
        ctx.fillText(`VÁN ${mark.gameNo}`, chipX + chipW / 2, chipY + chipH / 2 - 1)
        chipX += chipW + gap
      }
    }
  } else if (card.winner && card.winnerLabel) {
    const pillW = 360
    const pillH = 66
    const pillY = y + 226
    const isBlue = card.winner === 'a'
    roundedRect(ctx, cx - pillW / 2, pillY, pillW, pillH, 14)
    ctx.fillStyle = isBlue ? 'rgba(18, 54, 91, 0.9)' : 'rgba(57, 35, 56, 0.9)'
    ctx.fill()
    ctx.strokeStyle = isBlue ? '#57c9ff' : '#ff7286'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `italic 700 40px ${FONT_DISPLAY}`
    ctx.fillStyle = isBlue ? '#8cdcff' : '#ffa2af'
    ctx.fillText(card.winnerLabel.toUpperCase(), cx, pillY + pillH / 2 + 2)
  } else if (card.aborted) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `400 20px ${FONT_SANS}`
    ctx.fillStyle = '#afc8e1'
    ctx.fillText('Các ván đã đấu vẫn được giữ trong lịch sử.', cx, y + 258)
  }
}

function drawPortraitTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  side: Side,
  won: boolean,
  portrait: CanvasImageSource | null,
  fallbackText: string,
) {
  const isBlue = side === 'a'
  ctx.save()
  roundedRect(ctx, x, y, size, size, 12)
  ctx.clip()

  if (portrait) {
    drawCoverImage(ctx, portrait, x, y, size, size)
    if (!won) {
      ctx.fillStyle = 'rgba(7, 19, 36, 0.22)'
      ctx.fillRect(x, y, size, size)
    }
  } else {
    const grad = ctx.createLinearGradient(x, y, x + size, y + size)
    if (isBlue) {
      grad.addColorStop(0, '#163c66')
      grad.addColorStop(1, '#0b1e36')
    } else {
      grad.addColorStop(0, '#4a233d')
      grad.addColorStop(1, '#1b1428')
    }
    ctx.fillStyle = grad
    ctx.fillRect(x, y, size, size)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `italic 700 30px ${FONT_DISPLAY}`
    ctx.fillStyle = isBlue ? '#8cdcff' : '#ffa4b1'
    ctx.fillText(initialsOf(fallbackText), x + size / 2, y + size / 2 + 2)
  }
  ctx.restore()

  roundedRect(ctx, x, y, size, size, 12)
  ctx.lineWidth = won ? 2 : 1.5
  ctx.strokeStyle = won ? 'rgba(247, 201, 116, 0.85)' : isBlue ? 'rgba(87, 201, 255, 0.5)' : 'rgba(255, 114, 134, 0.5)'
  ctx.stroke()
}

function drawTeamPanel(
  ctx: CanvasRenderingContext2D,
  team: ResultCardTeam,
  hasLineup: boolean,
  x: number,
  y: number,
  w: number,
  h: number,
  images: ReadonlyMap<string, CanvasImageSource>,
) {
  const isBlue = team.side === 'a'
  const accent = isBlue ? '#57c9ff' : '#ff7286'
  const accentLight = isBlue ? '#8cdcff' : '#ffa4b1'

  roundedRect(ctx, x, y, w, h, 16)
  const bg = ctx.createLinearGradient(x, y, x, y + h)
  if (isBlue) {
    bg.addColorStop(0, 'rgba(16, 42, 74, 0.86)')
    bg.addColorStop(1, 'rgba(8, 21, 39, 0.92)')
  } else {
    bg.addColorStop(0, 'rgba(49, 24, 44, 0.86)')
    bg.addColorStop(1, 'rgba(19, 16, 33, 0.92)')
  }
  ctx.fillStyle = bg
  ctx.fill()
  ctx.lineWidth = team.won ? 2.2 : 1.5
  ctx.strokeStyle = team.won ? 'rgba(247, 201, 116, 0.8)' : isBlue ? 'rgba(87, 201, 255, 0.36)' : 'rgba(255, 114, 134, 0.36)'
  ctx.stroke()

  // Team header.
  const headerY = y + 40
  if (isBlue) {
    drawTeamInsignia(ctx, 'a', x + 36, headerY, 38)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = `italic 700 32px ${FONT_DISPLAY}`
    ctx.fillStyle = accentLight
    ctx.fillText(team.name.toUpperCase(), x + 64, headerY + 2)
  } else {
    drawTeamInsignia(ctx, 'b', x + w - 36, headerY, 38)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.font = `italic 700 32px ${FONT_DISPLAY}`
    ctx.fillStyle = accentLight
    ctx.fillText(team.name.toUpperCase(), x + w - 64, headerY + 2)
  }

  if (team.won) {
    const badgeW = 94
    const badgeH = 30
    const badgeX = isBlue ? x + w - 18 - badgeW : x + 18
    const badgeY = headerY - badgeH / 2
    roundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 15)
    ctx.fillStyle = 'rgba(247, 201, 116, 0.16)'
    ctx.fill()
    ctx.strokeStyle = '#f7c974'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `700 14px ${FONT_SANS}`
    ctx.fillStyle = '#ffda8c'
    ctx.fillText('THẮNG', badgeX + badgeW / 2, headerY + 1)
  }

  // Divider under team header.
  ctx.fillStyle = isBlue ? 'rgba(87, 201, 255, 0.22)' : 'rgba(255, 114, 134, 0.22)'
  ctx.fillRect(x + 18, y + 72, w - 36, 1.5)

  // Player rows.
  const rowX = x + 16
  const rowW = w - 32
  const startY = y + 86
  const rowCount = Math.max(team.players.length, 5)
  const gap = 14
  const availH = h - 102
  const rowH = Math.floor((availH - gap * (rowCount - 1)) / rowCount)

  for (let i = 0; i < team.players.length; i += 1) {
    const player = team.players[i]
    const ry = startY + i * (rowH + gap)

    roundedRect(ctx, rowX, ry, rowW, rowH, 12)
    const rowGrad = ctx.createLinearGradient(rowX, ry, rowX + rowW, ry)
    if (isBlue) {
      rowGrad.addColorStop(0, 'rgba(18, 46, 80, 0.92)')
      rowGrad.addColorStop(1, 'rgba(11, 27, 49, 0.85)')
    } else {
      rowGrad.addColorStop(0, 'rgba(24, 19, 39, 0.85)')
      rowGrad.addColorStop(1, 'rgba(52, 24, 46, 0.92)')
    }
    ctx.fillStyle = rowGrad
    ctx.fill()
    ctx.strokeStyle = team.won ? 'rgba(247, 201, 116, 0.28)' : 'rgba(150, 186, 215, 0.14)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Side accent strip.
    ctx.fillStyle = accent
    if (isBlue) {
      roundedRect(ctx, rowX, ry + 10, 4, rowH - 20, 2)
    } else {
      roundedRect(ctx, rowX + rowW - 4, ry + 10, 4, rowH - 20, 2)
    }
    ctx.fill()

    if (hasLineup) {
      const portraitSize = Math.min(82, rowH - 28)
      const portraitY = ry + Math.round((rowH - portraitSize) / 2)
      const portraitX = isBlue ? rowX + 16 : rowX + rowW - 16 - portraitSize
      const portraitImg = player.hero ? images.get(player.hero) ?? null : null
      drawPortraitTile(
        ctx,
        portraitX,
        portraitY,
        portraitSize,
        team.side,
        team.won,
        portraitImg,
        player.hero || player.displayName,
      )

      const textX = isBlue ? portraitX + portraitSize + 16 : rowX + 16
      const textMaxW = rowW - portraitSize - 48
      const nameFit = fitText(ctx, player.displayName, {
        maxWidth: textMaxW,
        maxSize: 24,
        minSize: 16,
        weight: 700,
        family: FONT_SANS,
      })
      ctx.font = nameFit.font
      ctx.fillStyle = '#f4faff'
      ctx.textAlign = isBlue ? 'left' : 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(nameFit.text, isBlue ? textX : textX + textMaxW, ry + Math.round(rowH * 0.36))

      // Hero + Lane detail row.
      const detailParts = [player.laneLabel, player.hero].filter(Boolean)
      const detailText = detailParts.join(' · ') || 'Chưa khai báo'
      const iconSpace = player.laneKey ? 24 : 0
      const detailFit = fitText(ctx, detailText, {
        maxWidth: Math.max(80, textMaxW - iconSpace),
        maxSize: 18,
        minSize: 14,
        weight: 700,
        family: FONT_SANS,
      })
      const detailY = ry + Math.round(rowH * 0.69)
      ctx.font = detailFit.font
      const measuredDetailW = ctx.measureText(detailFit.text).width

      if (isBlue) {
        if (player.laneKey) {
          drawLaneIcon(ctx, player.laneKey, textX, detailY - 9, 18, '#f7c974')
        }
        ctx.textAlign = 'left'
        ctx.fillStyle = detailParts.length ? accentLight : '#8fb0d0'
        ctx.fillText(detailFit.text, textX + iconSpace, detailY)
      } else {
        const rightEdge = textX + textMaxW
        ctx.textAlign = 'right'
        ctx.fillStyle = detailParts.length ? accentLight : '#8fb0d0'
        ctx.fillText(detailFit.text, rightEdge, detailY)
        if (player.laneKey) {
          drawLaneIcon(ctx, player.laneKey, rightEdge - measuredDetailW - 24, detailY - 9, 18, '#f7c974')
        }
      }
    } else {
      // Undeclared lineup: balanced names-only esports roster.
      const badgeSize = 54
      const badgeY = ry + Math.round((rowH - badgeSize) / 2)
      const badgeX = isBlue ? rowX + 18 : rowX + rowW - 18 - badgeSize

      roundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 10)
      ctx.fillStyle = isBlue ? 'rgba(12, 34, 62, 0.95)' : 'rgba(42, 19, 39, 0.95)'
      ctx.fill()
      ctx.strokeStyle = isBlue ? 'rgba(87, 201, 255, 0.45)' : 'rgba(255, 114, 134, 0.45)'
      ctx.lineWidth = 1.5
      ctx.stroke()

      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `italic 700 26px ${FONT_DISPLAY}`
      ctx.fillStyle = accentLight
      ctx.fillText(String(i + 1).padStart(2, '0'), badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 2)

      const textX = isBlue ? badgeX + badgeSize + 18 : rowX + 18
      const textMaxW = rowW - badgeSize - 54
      const nameFit = fitText(ctx, player.displayName, {
        maxWidth: textMaxW,
        maxSize: 27,
        minSize: 17,
        weight: 700,
        family: FONT_SANS,
      })
      ctx.font = nameFit.font
      ctx.fillStyle = '#f4faff'
      ctx.textAlign = isBlue ? 'left' : 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(nameFit.text, isBlue ? textX : textX + textMaxW, ry + rowH / 2 + 1)
    }
  }
}

function drawEmptyTeamsNotice(ctx: CanvasRenderingContext2D, card: ResultCard) {
  const x = 48
  const y = 488
  const w = RESULT_IMAGE_WIDTH - 96
  const h = 320
  roundedRect(ctx, x, y, w, h, 16)
  ctx.fillStyle = 'rgba(16, 37, 64, 0.72)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(66, 103, 139, 0.5)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `italic 700 34px ${FONT_DISPLAY}`
  ctx.fillStyle = '#f7c974'
  ctx.fillText(card.aborted ? 'KHÔNG CÓ ĐỘI HÌNH VÁN ĐÃ CHỐT' : 'CHƯA CÓ ĐỘI HÌNH THI ĐẤU', x + w / 2, y + h / 2 - 18)

  ctx.font = `400 20px ${FONT_SANS}`
  ctx.fillStyle = '#afc8e1'
  ctx.fillText('Loạt đấu dừng trước khi có ván hoàn tất.', x + w / 2, y + h / 2 + 28)
}

function drawFooter(ctx: CanvasRenderingContext2D, card: ResultCard) {
  const y = RESULT_IMAGE_HEIGHT - 84
  ctx.fillStyle = 'rgba(66, 103, 139, 0.45)'
  ctx.fillRect(48, y, RESULT_IMAGE_WIDTH - 96, 1.5)

  const midY = y + 36
  // Subtle info circle icon.
  ctx.beginPath()
  ctx.arc(62, midY, 10, 0, Math.PI * 2)
  ctx.strokeStyle = '#8fb0d0'
  ctx.lineWidth = 1.6
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `700 13px ${FONT_SANS}`
  ctx.fillStyle = '#8fb0d0'
  ctx.fillText('i', 62, midY + 0.5)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `400 18px ${FONT_SANS}`
  ctx.fillStyle = '#afc8e1'
  ctx.fillText(card.disclaimer, 82, midY + 1)

  ctx.textAlign = 'right'
  ctx.font = `700 18px ${FONT_SANS}`
  ctx.fillStyle = '#f7c974'
  ctx.fillText(card.brandName, RESULT_IMAGE_WIDTH - 48, midY + 1)
}

export function drawResultCard(
  canvas: HTMLCanvasElement,
  card: ResultCard,
  images: ReadonlyMap<string, CanvasImageSource> = new Map(),
): void {
  canvas.width = RESULT_IMAGE_WIDTH
  canvas.height = RESULT_IMAGE_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Không khởi tạo được vùng vẽ ảnh.')

  drawBackdrop(ctx, card)
  drawTopBar(ctx, card)
  drawVerdictHero(ctx, card)

  const teamsY = 482
  const teamsH = 760
  const hasAnyPlayers = card.teams.blue.players.length > 0 || card.teams.red.players.length > 0
  if (hasAnyPlayers) {
    const colW = 476
    const gap = 32
    drawTeamPanel(ctx, card.teams.blue, card.hasLineup, 48, teamsY, colW, teamsH, images)
    drawTeamPanel(ctx, card.teams.red, card.hasLineup, 48 + colW + gap, teamsY, colW, teamsH, images)

    // Subtle vertical gold arena divider between Blue & Red panels.
    const divGrad = ctx.createLinearGradient(0, teamsY + 40, 0, teamsY + teamsH - 40)
    divGrad.addColorStop(0, 'rgba(247, 201, 116, 0)')
    divGrad.addColorStop(0.5, 'rgba(247, 201, 116, 0.45)')
    divGrad.addColorStop(1, 'rgba(247, 201, 116, 0)')
    ctx.fillStyle = divGrad
    ctx.fillRect(RESULT_IMAGE_WIDTH / 2 - 1, teamsY + 40, 2, teamsH - 80)
  } else {
    drawEmptyTeamsNotice(ctx, card)
  }

  drawFooter(ctx, card)
}

async function waitForFonts(timeoutMs = 2000): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) return
  const loadFonts = async () => {
    const loads = typeof document.fonts.load === 'function'
      ? [
          document.fonts.load('700 48px "Barlow Condensed"'),
          document.fonts.load('italic 700 64px "Barlow Condensed"'),
          document.fonts.load('400 24px "Inter"'),
          document.fonts.load('700 24px "Inter"'),
        ]
      : []
    await Promise.allSettled(loads)
    await document.fonts.ready
  }
  await Promise.race([
    loadFonts().catch(() => undefined),
    new Promise<void>(resolve => { setTimeout(resolve, timeoutMs) }),
  ])
}

function loadSameOriginImage(url: string, timeoutMs = 4000): Promise<HTMLImageElement | null> {
  if (!isSameOriginUrl(url) || typeof Image === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    const img = new Image()
    let settled = false
    const finish = (value: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      img.onload = null
      img.onerror = null
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), timeoutMs)
    img.decoding = 'async'
    img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null)
    img.onerror = () => finish(null)
    img.src = url
  })
}

async function loadHeroPortraits(card: ResultCard): Promise<Map<string, CanvasImageSource>> {
  const map = new Map<string, CanvasImageSource>()
  if (!card.hasLineup) return map

  const heroes = new Set<string>()
  for (const player of [...card.teams.blue.players, ...card.teams.red.players]) {
    if (player.hero) heroes.add(player.hero)
  }

  await Promise.all(
    [...heroes].map(async hero => {
      const candidates = [getHeroPortrait(hero), getHeroStage(hero)?.src].filter(
        (src): src is string => Boolean(src && isSameOriginUrl(src)),
      )
      for (const src of candidates) {
        const img = await loadSameOriginImage(src)
        if (img) {
          map.set(hero, img)
          return
        }
      }
    }),
  )
  return map
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('Không xuất được tệp ảnh PNG.'))
    }, 'image/png')
  })
}

export async function renderResultImageBlob(card: ResultCard): Promise<Blob> {
  const [, images] = await Promise.all([waitForFonts(), loadHeroPortraits(card)])
  const canvas = document.createElement('canvas')
  drawResultCard(canvas, card, images)
  return canvasToPngBlob(canvas)
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function shareOrDownloadResultImage(
  state: RoomV2State,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const card = buildResultCard(state)
  if (!card) throw new Error('Chưa có kết quả để tạo ảnh.')

  const blob = await renderResultImageBlob(card)
  const file = new File([blob], card.fileName, { type: 'image/png' })

  // Chrome và Edge trên Windows cũng có bảng chia sẻ, nhưng ở máy tính người dùng cần file ảnh.
  const isTouchDevice = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  let canShareFiles = false
  if (
    isTouchDevice &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      canShareFiles = navigator.canShare({ files: [file] })
    } catch {
      canShareFiles = false
    }
  }

  if (canShareFiles) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (isAbortError(error)) return 'cancelled'
      triggerDownload(blob, card.fileName)
      return 'downloaded'
    }
  }

  triggerDownload(blob, card.fileName)
  return 'downloaded'
}
