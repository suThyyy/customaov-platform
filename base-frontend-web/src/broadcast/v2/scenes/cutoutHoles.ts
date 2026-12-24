export type CutoutHoleSide = 'blue' | 'red' | 'gold'

export interface CutoutHole {
  readonly id: string
  readonly side: CutoutHoleSide
  readonly n?: number
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export const CUTOUT_CHAMFER = 12

const ROW_SPANS: readonly (readonly [number, number])[] = [
  [220, 334],
  [339, 453],
  [457, 571],
  [576, 690],
  [694, 808],
]

// Danh sách lỗ duy nhất theo canvas 1920×1080 cho Khung thi đấu (cutout-16x9).
// Căn theo game 19.5:9 rộng 1920 đặt giữa khung. Chế độ đấu giải có 4 lượt cấm mỗi đội (đấu rank là 5).
export const CUTOUT_HOLES: readonly CutoutHole[] = [
  { id: 'ban-blue', side: 'blue', x: 44, y: 100, w: 296, h: 82 },
  { id: 'ban-red', side: 'red', x: 1580, y: 100, w: 296, h: 82 },
  { id: 'clock', side: 'gold', x: 690, y: 100, w: 540, h: 112 },
  ...ROW_SPANS.flatMap(([top, bottom], i): CutoutHole[] => [
    { id: `row-blue-${i}`, side: 'blue', n: i + 1, x: 60, y: top, w: 500, h: bottom - top },
    { id: `row-red-${i}`, side: 'red', n: i + 1, x: 1360, y: top, w: 500, h: bottom - top },
  ]),
]

export function getCutoutHolePoints(
  hole: CutoutHole,
  grow = 0,
): readonly (readonly [number, number])[] {
  const x = hole.x - grow
  const y = hole.y - grow
  const r = hole.x + hole.w + grow
  const b = hole.y + hole.h + grow
  const c = CUTOUT_CHAMFER
  if (hole.side === 'red') {
    return [
      [x, y],
      [r - c, y],
      [r, y + c],
      [r, b],
      [x + c, b],
      [x, b - c],
    ]
  }
  if (hole.side === 'gold') {
    return [
      [x + c, y],
      [r - c, y],
      [r, y + c],
      [r, b - c],
      [r - c, b],
      [x + c, b],
      [x, b - c],
      [x, y + c],
    ]
  }
  return [
    [x + c, y],
    [r, y],
    [r, b - c],
    [r - c, b],
    [x, b],
    [x, y + c],
  ]
}

export function pointsToSvgPath(points: readonly (readonly [number, number])[]): string {
  return `M${points.map(([px, py]) => `${px} ${py}`).join('L')}Z`
}

export function buildCutoutClipPath(holes: readonly CutoutHole[] = CUTOUT_HOLES): string {
  const inner = holes.map((h) => pointsToSvgPath(getCutoutHolePoints(h, 0))).join('')
  return `path(evenodd,'M0 0H1920V1080H0Z${inner}')`
}
