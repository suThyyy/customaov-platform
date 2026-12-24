import type { Lane } from '../../contract'

export interface LaneMeta {
  key: Lane
  short: string
  long: string
  path: string
}

export const LANES: readonly LaneMeta[] = [
  {
    key: 'top',
    short: 'Caesar',
    long: 'Đường Caesar',
    path: 'M3 18V5L5 3H18L15 6H6V15ZM8 10L11 7 17 13 13 17 7 11ZM19 8L21 6V21H6L8 19H19Z',
  },
  {
    key: 'jungle',
    short: 'Rừng',
    long: 'Đi rừng',
    path: 'M12 2L15 10 12 19 9 10ZM2 6L8 11 11 22 5 17ZM22 6L16 11 13 22 19 17Z',
  },
  {
    key: 'mid',
    short: 'Giữa',
    long: 'Đường giữa',
    path: 'M2 6L6 2H16L13 5H6L5 6V13L2 16ZM22 18L18 22H8L11 19H18L19 18V11L22 8ZM3 18L18 3 21 6 6 21Z',
  },
  {
    key: 'adc',
    short: 'Rồng',
    long: 'Đường Rồng',
    path: 'M21 6V19L19 21H6L9 18H18V9ZM16 14L13 17 7 11 11 7 17 13ZM5 16L3 18V3H18L16 5H5Z',
  },
  {
    key: 'support',
    short: 'Trợ thủ',
    long: 'Trợ thủ',
    path: 'M1 4L9 8 12 15 15 8 23 4 20 11 16 12 20 13 12 21 4 13 8 12 4 11ZM12 2L15 5 12 10 9 5Z',
  },
]

export const LANE_BY_KEY: Readonly<Record<Lane, LaneMeta>> = {
  top: LANES[0],
  jungle: LANES[1],
  mid: LANES[2],
  adc: LANES[3],
  support: LANES[4],
}
