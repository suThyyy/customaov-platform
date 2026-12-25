/* eslint-disable react-refresh/only-export-components -- các cảnh dùng chung một nơi nhập, hàm nhỏ đi kèm component. */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import logo from '../../brand/customaov.svg'
import { getHeroPortrait, getHeroStage } from '../../broadcast/v2/lineup/heroArt'
import { LANES } from '../../broadcast/v2/control/lineup/lanes'
import type { Frame, Player, Team } from '../model'
import { faceFocus } from './faces'
import css from './kit.css?inline'

export type SideKey = 'a' | 'b'
export interface SceneArt { src: string; position: string }

const WIDTH = 1920
const HEIGHT = 1080
/** Dải nghiêng 80px trên cả chiều cao 1080, dải thấp hơn giữ nguyên độ nghiêng. */
const SLANT = 80 / HEIGHT
const SMALLEST_FONT = 22
/** Ô nhỏ hơn mức này không đủ chỗ cho chữ thay tranh; tên đã nằm ngay cạnh ô. */
const TEXT_MIN_FACE = 150

/** Font và kiểu dùng chung. Đặt một lần trong <main> để màn cấm chọn và màn nghỉ cũng có font. */
export function StageStyle() {
  return <style>{css}</style>
}

/** Khung 1920x1080 tự co theo cửa sổ. */
export function StageCanvas({ win, children }: { win: Window; children: ReactNode }) {
  const measure = () => Math.min(win.innerWidth / WIDTH, win.innerHeight / HEIGHT)
  const [scale, setScale] = useState(measure)
  useLayoutEffect(() => {
    const resize = () => setScale(Math.min(win.innerWidth / WIDTH, win.innerHeight / HEIGHT))
    win.addEventListener('resize', resize)
    return () => win.removeEventListener('resize', resize)
  }, [win])
  const still = Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
  return <div className="st-stage" data-still={still} style={{ transform: `scale(${scale}) translate(-50%, -50%)` }}>{children}</div>
}

/** "Ván 3 / BO5"; đánh từng ván thì chỉ còn "Ván 3". */
export function gameLabel(frame: Frame): string {
  return /^BO\d/.test(frame.format) ? `Ván ${frame.number} / ${frame.format}` : `Ván ${frame.number}`
}

export function StageTop({ frame, style }: { frame: Frame; style?: CSSProperties }) {
  return <header className="st-top" style={style}>
    <span className="st-brand"><img src={logo} alt="" />CUSTOMAOV</span>
    <span>{gameLabel(frame)}</span>
  </header>
}

export function TeamMark({ team, side, className = '' }: { team: Team; side: SideKey; className?: string }) {
  const [failed, setFailed] = useState('')
  const names = `st-mark ${className}`.trim()
  if (team.logo && team.logo !== failed && /^https?:\/\//i.test(team.logo))
    return <img className={names} alt="" referrerPolicy="no-referrer" src={team.logo} onError={() => setFailed(team.logo!)} />
  return <svg viewBox="0 0 120 112" aria-hidden="true" className={names}>
    {side === 'b' ? <>
      <path fill="currentColor" d="M112 5 90 41 62 52 95 46 78 64 52 66 77 71 57 82 42 105 37 76 17 62 6 68 12 47 34 36 24 26 57 30Z" />
      <path fill="#290e20" d="M102 15 58 38 30 36 40 44 17 51 12 60 20 56 44 70 44 89 57 72 38 57 67 45Z" />
      <path fill="#fff" d="M24 50 47 47 36 54Z M57 30 112 5 66 32Z" />
    </> : <>
      <path fill="currentColor" d="M9 5 44 23 74 19 91 39 112 48 99 69 77 67 90 77 58 105 54 88 24 100 32 77 6 82 22 54 5 56 22 35Z" />
      <path fill="#041631" d="M19 17 48 32 71 26 85 45 104 51 94 60 68 57 81 75 61 93 60 72 36 89 48 63 20 72 42 45 20 49 32 35Z" />
      <path fill="#fff" d="M51 37 78 45 66 49Z M9 5 44 23 74 19 45 28Z M91 39 112 48 100 48Z" />
    </>}
  </svg>
}

/** Ảnh lớn phủ kín ô; ảnh nhỏ (chân dung, avatar) đặt giữa trên nền mờ của chính nó. */
export function HeroArt({ player, position, focusX, faceSize }: {
  player: Player; position?: string; /** Chỉ dời ngang tranh tướng, giữ nguyên độ cao. */ focusX?: string; faceSize?: number
}) {
  const [failed, setFailed] = useState<string[]>([])
  const stage = getHeroStage(player.hero)
  const portrait = getHeroPortrait(player.hero)
  const big = stage && stage.src !== portrait ? stage : null
  const pictures: { src: string | null | undefined; position?: string; small?: boolean }[] = [
    { src: player.photo, position: '50% 20%' },
    { src: big?.src, position: focusX && big ? `${focusX} ${big.position.split(' ')[1]}` : big?.position },
    { src: portrait, small: true },
    { src: player.avatar, small: true },
  ]
  const art = pictures.find(p => p.src && !failed.includes(p.src))
  const size = faceSize ? { '--fw': `${faceSize}px` } as CSSProperties : undefined
  if (!art?.src) return <div className="st-noart" style={size}>
    {(!faceSize || faceSize >= TEXT_MIN_FACE) && <p className="st-wait st-d">{player.hero ?? 'Chưa chọn tướng'}</p>}
  </div>
  const { src } = art
  const image = { src, alt: '', referrerPolicy: 'no-referrer', onError: () => setFailed(list => [...list, src]) } as const
  if (!art.small) return <img key={src} className="st-cover" {...image} style={{ objectPosition: position ?? art.position }} />
  return <div key={src} className="st-noart" style={size}>
    <img className="st-cover st-blur" src={src} alt="" referrerPolicy="no-referrer" />
    <img className="st-face" {...image} />
  </div>
}

export function LaneIcon({ lane, className }: { lane: Player['lane']; className?: string }) {
  const meta = LANES.find(l => l.key === lane)
  return meta ? <svg viewBox="0 0 24 24" aria-hidden="true" className={className}><path fill="currentColor" d={meta.path} /></svg> : null
}

export function laneName(lane: Player['lane'], long = false): string {
  const meta = LANES.find(l => l.key === lane)
  return meta ? (long ? meta.long : meta.short) : ''
}

function shrink(el: HTMLElement, win: Window, maxHeight: number) {
  el.style.fontSize = ''
  el.style.overflowWrap = ''
  let size = parseFloat(win.getComputedStyle(el).fontSize)
  const breakBelow = size * .58
  while (size > SMALLEST_FONT && (el.scrollHeight > maxHeight || el.scrollWidth > el.clientWidth + 1)) {
    if (size < breakBelow) el.style.overflowWrap = 'anywhere'
    size -= 2
    el.style.fontSize = `${size}px`
  }
  if (el.scrollWidth > el.clientWidth + 1) el.style.overflowWrap = 'anywhere'
}

/** Chữ tự nhỏ lại tới khi vừa ô, sau cùng mới ngắt giữa từ; không bao giờ cắt chữ. */
export function FitText({ as: Tag = 'b', className = '', maxHeight, children }: {
  as?: 'b' | 'p' | 'h1' | 'h2' | 'span'; className?: string; maxHeight: number; children: string
}) {
  const ref = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const win = el?.ownerDocument.defaultView as (Window & typeof globalThis) | null | undefined
    if (!el || !win) return
    const fit = () => shrink(el, win, maxHeight)
    fit()
    const fonts = el.ownerDocument.fonts as FontFaceSet | undefined
    fonts?.addEventListener?.('loadingdone', fit)
    let width = el.clientWidth
    const observer = win.ResizeObserver && new win.ResizeObserver(() => {
      if (el.clientWidth === width) return
      width = el.clientWidth
      fit()
    })
    observer?.observe(el)
    return () => {
      fonts?.removeEventListener?.('loadingdone', fit)
      observer?.disconnect()
    }
  }, [children, className, maxHeight])
  return <Tag ref={(el: HTMLElement | null) => { ref.current = el }} className={`st-fit ${className}`.trim()}>{children}</Tag>
}

/** Đường vàng chéo từ x 1080 ở trên xuống x 840 ở dưới. `charge` vẽ dần từ dưới lên. */
export function Seam({ charge = false }: { charge?: boolean }) {
  const line = { x1: 1080, y1: 0, x2: 840, y2: 1080 }
  return <svg className="st-seam" data-charge={charge} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
    <line className="st-glow" {...line} /><line {...line} />
  </svg>
}

/** Người chơi một bên theo thứ tự đường, chưa rõ đường thì xếp cuối. */
export function squad(frame: Frame, side: SideKey): Player[] {
  const rank = (player: Player) => {
    const index = LANES.findIndex(l => l.key === player.lane)
    return index < 0 ? LANES.length : index
  }
  return frame.players.filter(p => p.side === side).sort((x, y) => rank(x) - rank(y))
}

export function ScoreText({ score, className = '' }: { score?: string; className?: string }) {
  if (!score) return null
  const [a, b] = score.split(/\s*–\s*/)
  return <span className={`st-num ${className}`.trim()}>{a}{b !== undefined && <><i>–</i>{b}</>}</span>
}

/** Dải tranh nghiêng dùng cho đội hình và kết quả. `first` giữ cạnh trái thẳng đứng. */
export function Strip({ player, left, width, height, order, first = false, artTop = 0 }: {
  player: Player; left: number; width: number; height: number; order: number; first?: boolean; artTop?: number
}) {
  const slant = Math.round(height * SLANT)
  const boxWidth = width + slant - 6
  // Mặt nằm ở khoảng 35% chiều cao; dải cuối thò ra ngoài khung nên chỉ tính phần còn thấy.
  const seenFrom = first ? 0 : slant * .65
  const seenTo = Math.min(boxWidth - slant * .35, WIDTH - left)
  const focus = faceFocus(player.hero, boxWidth, height - artTop, (seenFrom + seenTo) / 2)
  const style = {
    '--k': `${slant}px`, ...(first && { '--k0': '0px' }), '--at': `${artTop}px`, '--i': order,
    left, width: boxWidth, height,
  } as CSSProperties
  return <article className="st-strip" data-side={player.side} style={style}>
    <div className="st-strip-art"><HeroArt player={player} focusX={focus} /></div>
    <div className="st-cap" style={{ width: width - 22 }}>
      <LaneIcon lane={player.lane} />
      <FitText as="b" className="st-d" maxHeight={96}>{player.name}</FitText>
      <span>{player.hero ?? 'Chưa chọn tướng'}</span>
    </div>
  </article>
}
