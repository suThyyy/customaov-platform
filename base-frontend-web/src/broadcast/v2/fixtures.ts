import type { ControlMember, ControlState, DraftSlot, Lane, MatchOption } from './contract'

export type EditingFixture = NonNullable<ControlState['editing']>

const UPDATED_AT = '2026-12-24T12:00:00.000Z'
const LANES: readonly Lane[] = ['top', 'jungle', 'mid', 'adc', 'support']

function makeMembers(prefix: string, teamA: readonly string[], teamB: readonly string[]): ControlMember[] {
  return [
    ...teamA.map((name, i) => ({ memberId: `${prefix}-a-${i + 1}`, side: 'a' as const, slot: i + 1, name })),
    ...teamB.map((name, i) => ({ memberId: `${prefix}-b-${i + 1}`, side: 'b' as const, slot: i + 1, name })),
  ]
}

function makeSlots(members: readonly ControlMember[], heroes: readonly (string | null)[]): DraftSlot[] {
  return members.map((member, index) => ({
    memberId: member.memberId,
    lane: LANES[index % 5],
    hero: heroes[index] ?? null,
  }))
}

const R3_TEAM_A = [
  'Chiến Thần Đường Giữa Không Ngại Giao Tranh',
  'Rồng Lửa 🔥⚡',
  '<script>alert(1)</script>',
  'Sói Bạc 04',
  'Mây Đen 05',
] as const

const R3_TEAM_B = [
  'Kiếm Khách 06',
  'Ánh Trăng 🌙',
  '<b>Đội Đỏ</b> & "Test"',
  'Gió Bắc 09',
  'Lá Phong 10',
] as const

const R3_MEMBERS = makeMembers('r3', R3_TEAM_A, R3_TEAM_B)
const R4_MEMBERS: ControlMember[] = [
  ...R3_MEMBERS.slice(0, 9),
  { memberId: 'r4-b-5-sub', side: 'b', slot: 5, name: 'Dự Bị Một' },
]

// Heino, Yorn, Zuka, Omen cố tình không có ảnh trong asset/reference để kiểm tra thẻ dự phòng.
const R3_HEROES = [
  'Florentino', 'Nakroth', 'Điêu Thuyền', 'Violet', 'Alice',
  'Heino', 'Aoi', 'Krixi', 'Yorn', 'Thane',
] as const

const R5_MEMBERS = makeMembers(
  'r5',
  ['Gió Đông 01', 'Sấm Sét 02 ⚡', 'Mây Trắng 03', 'Suối Nguồn 04', 'Bóng Tối 05'],
  ['Núi Lửa 01', 'Biển Cả 02', 'Rừng Già 03', 'Ánh Dương 04', 'Sao Băng 05'],
)

const T1_MEMBERS = makeMembers(
  't1',
  ['Bão Tố 01', 'Bão Tố 02 🔥', 'Bão Tố Đường Giữa Siêu Dài Có Dấu', 'Bão Tố 04', 'Bão Tố 05'],
  ['Hỏa Long 01', '<img src=x onerror=alert(1)>', 'Hỏa Long 03', 'Hỏa Long 04', 'Hỏa Long 05'],
)

const T2_MEMBERS = makeMembers(
  't2',
  ['Bão Tố 01', 'Bão Tố 02 🔥', 'Bão Tố Đường Giữa Siêu Dài Có Dấu', 'Bão Tố 04', 'Bão Tố 05'],
  ['Thiên Ưng 01', 'Thiên Ưng 02', 'Thiên Ưng 03', 'Thiên Ưng 04', 'Thiên Ưng 05'],
)

const T3_MEMBERS = makeMembers(
  't3',
  ['Nguyệt Quang 01', 'Nguyệt Quang 02', 'Nguyệt Quang 03', 'Nguyệt Quang 04', 'Nguyệt Quang 05'],
  ['Phong Vân 01', 'Phong Vân 02', 'Phong Vân 03', 'Phong Vân 04', 'Phong Vân 05'],
)

const T4_MEMBERS = makeMembers(
  't4',
  ['Tinh Tú 01 ✨', 'Tinh Tú 02', 'Tinh Tú 03', 'Tinh Tú 04', 'Tinh Tú 05'],
  ['Băng Tuyết 01', 'Băng Tuyết 02', 'Băng Tuyết 03', 'Băng Tuyết 04', 'Băng Tuyết 05'],
)

export const FIXTURE_R0: EditingFixture = {
  context: { roomId: 'room-r0', gameRef: 'room-r0:r1:1' },
  roundLabel: null,
  mode: 'NORMAL',
  bestOf: null,
  gameNumber: 1,
  teams: { a: { label: 'Đội Xanh', wins: null }, b: { label: 'Đội Đỏ', wins: null } },
  members: [],
  waiting: [],
  result: null,
  draft: { gameRef: 'room-r0:r1:1', version: 0, slots: [], updatedAt: null },
}

export const FIXTURE_R1: EditingFixture = {
  context: { roomId: 'room-r1', gameRef: 'room-r1:r1:1' },
  roundLabel: null,
  mode: 'NORMAL',
  bestOf: null,
  gameNumber: 1,
  teams: { a: { label: 'Đội Xanh', wins: null }, b: { label: 'Đội Đỏ', wins: null } },
  members: [],
  waiting: [{ name: 'Chiến Thần Đường Giữa Không Ngại Giao Tranh' }],
  result: null,
  draft: { gameRef: 'room-r1:r1:1', version: 0, slots: [], updatedAt: null },
}

export const FIXTURE_R2: EditingFixture = {
  context: { roomId: 'room-r2', gameRef: 'room-r2:r1:1' },
  roundLabel: null,
  mode: 'NORMAL',
  bestOf: null,
  gameNumber: 1,
  teams: { a: { label: 'Đội Xanh', wins: null }, b: { label: 'Đội Đỏ', wins: null } },
  members: [],
  waiting: [...R3_TEAM_A, ...R3_TEAM_B].map(name => ({ name })),
  result: null,
  draft: { gameRef: 'room-r2:r1:1', version: 0, slots: [], updatedAt: null },
}

export const FIXTURE_R3: EditingFixture = {
  context: { roomId: 'room-r3', gameRef: 'series-r3:1' },
  roundLabel: null,
  mode: 'COMPETITIVE',
  bestOf: 3,
  gameNumber: 1,
  teams: { a: { label: 'Đội Xanh', wins: 0 }, b: { label: 'Đội Đỏ', wins: 0 } },
  members: R3_MEMBERS,
  waiting: [{ name: 'Dự Bị Một' }, { name: 'Dự Bị Hai' }, { name: 'Dự Bị Ba' }],
  result: { context: { roomId: 'room-r3', gameRef: 'series-r3:1' }, gameNumber: 1, status: 'pending' },
  draft: {
    gameRef: 'series-r3:1',
    version: 1,
    slots: makeSlots(R3_MEMBERS, R3_HEROES),
    updatedAt: UPDATED_AT,
  },
}

export const FIXTURE_R4: EditingFixture = {
  context: { roomId: 'room-r3', gameRef: 'series-r3:1' },
  roundLabel: null,
  mode: 'COMPETITIVE',
  bestOf: 3,
  gameNumber: 1,
  teams: { a: { label: 'Đội Xanh', wins: 0 }, b: { label: 'Đội Đỏ', wins: 0 } },
  members: R4_MEMBERS,
  waiting: [{ name: 'Dự Bị Hai' }, { name: 'Dự Bị Ba' }],
  result: { context: { roomId: 'room-r3', gameRef: 'series-r3:1' }, gameNumber: 1, status: 'pending' },
  draft: {
    gameRef: 'series-r3:1',
    version: 2,
    slots: [
      ...makeSlots(R3_MEMBERS.slice(0, 9), R3_HEROES.slice(0, 9)),
      { memberId: 'r4-b-5-sub', lane: null, hero: null },
    ],
    updatedAt: UPDATED_AT,
  },
}

/** Phòng Từng ván (NORMAL, bestOf null) đã chia đội sẵn sàng phát. */
export const FIXTURE_R5_NORMAL: EditingFixture = {
  context: { roomId: 'room-r5', gameRef: 'room-r5:r1:1' },
  roundLabel: null,
  mode: 'NORMAL',
  bestOf: null,
  gameNumber: 1,
  teams: { a: { label: 'Đội Xanh', wins: null }, b: { label: 'Đội Đỏ', wins: null } },
  members: R5_MEMBERS,
  waiting: [],
  result: { context: { roomId: 'room-r5', gameRef: 'room-r5:r1:1' }, gameNumber: 1, status: 'pending' },
  draft: {
    gameRef: 'room-r5:r1:1',
    version: 1,
    slots: makeSlots(R5_MEMBERS, [
      'Airi', 'Nakroth', 'Krixi', 'Valhein', 'Alice',
      'Heino', 'Murad', 'Điêu Thuyền', 'Yorn', 'Grakk',
    ]),
    updatedAt: UPDATED_AT,
  },
}

export const FIXTURE_T1: EditingFixture = {
  context: { roomId: 'room-t1', gameRef: 'series-t1:1' },
  roundLabel: 'Tứ kết 1',
  mode: 'COMPETITIVE',
  bestOf: 1,
  gameNumber: 1,
  teams: { a: { label: 'Bão Tố Esports', wins: 1 }, b: { label: 'Hỏa Long <Club>', wins: 0 } },
  members: T1_MEMBERS,
  waiting: [],
  result: {
    context: { roomId: 'room-t1', gameRef: 'series-t1:1' },
    gameNumber: 1,
    status: 'series_won',
    winner: 'a',
  },
  draft: {
    gameRef: 'series-t1:1',
    version: 3,
    slots: makeSlots(T1_MEMBERS, [
      'Yena', 'Murad', 'Tulen', 'Hayate', 'Zip',
      'Zuka', 'Aoi', 'Liliana', 'Capheny', 'Grakk',
    ]),
    updatedAt: UPDATED_AT,
  },
}

/** Giữa hai ván của BO3: đang soạn ván 2, kết quả đang giữ là ván 1 đã chốt. */
export const FIXTURE_T2: EditingFixture = {
  context: { roomId: 'room-t2', gameRef: 'series-t2:2' },
  roundLabel: 'Bán kết 1',
  mode: 'COMPETITIVE',
  bestOf: 3,
  gameNumber: 2,
  teams: { a: { label: 'Bão Tố Esports', wins: 1 }, b: { label: 'Thiên Ưng 🔥', wins: 0 } },
  members: T2_MEMBERS,
  waiting: [],
  result: {
    context: { roomId: 'room-t2', gameRef: 'series-t2:1' },
    gameNumber: 1,
    status: 'game_won',
    winner: 'a',
  },
  draft: {
    gameRef: 'series-t2:2',
    version: 1,
    slots: makeSlots(T2_MEMBERS, [
      'Florentino', 'Nakroth', 'Điêu Thuyền', 'Tel\'Annas', 'Alice',
      'Omen', 'Keera', 'Krixi', 'Elsu', null,
    ]),
    updatedAt: UPDATED_AT,
  },
}

export const FIXTURE_T3: EditingFixture = {
  context: { roomId: 'room-t3', gameRef: 'series-t3:1' },
  roundLabel: 'Bán kết 2',
  mode: 'COMPETITIVE',
  bestOf: 3,
  gameNumber: 1,
  teams: {
    a: { label: 'Nguyệt Quang', wins: 0 },
    b: { label: 'Phong Vân Tự Do Mở Rộng', wins: 0 },
  },
  members: T3_MEMBERS,
  waiting: [],
  result: null,
  draft: {
    gameRef: 'series-t3:1',
    version: 0,
    slots: T3_MEMBERS.map(m => ({ memberId: m.memberId, lane: null, hero: null })),
    updatedAt: null,
  },
}

export const FIXTURE_T4: EditingFixture = {
  context: { roomId: 'room-t4', gameRef: 'series-t4:3' },
  roundLabel: 'Chung kết',
  mode: 'COMPETITIVE',
  bestOf: 5,
  gameNumber: 3,
  teams: { a: { label: 'Tinh Tú ✨', wins: 1 }, b: { label: 'Băng Tuyết', wins: 1 } },
  members: T4_MEMBERS,
  waiting: [],
  result: { context: { roomId: 'room-t4', gameRef: 'series-t4:3' }, gameNumber: 3, status: 'pending' },
  draft: {
    gameRef: 'series-t4:3',
    version: 2,
    slots: makeSlots(T4_MEMBERS, [
      'Airi', 'Butterfly', 'Lauriel', 'Laville', 'Aya',
      'Maloch', 'Zill', 'Zata', 'Valhein', 'Mina',
    ]),
    updatedAt: UPDATED_AT,
  },
}

export const EDITING_FIXTURES = {
  R0: FIXTURE_R0,
  R1: FIXTURE_R1,
  R2: FIXTURE_R2,
  R3: FIXTURE_R3,
  R4: FIXTURE_R4,
  R5: FIXTURE_R5_NORMAL,
  T1: FIXTURE_T1,
  T2: FIXTURE_T2,
  T3: FIXTURE_T3,
  T4: FIXTURE_T4,
} as const satisfies Record<string, EditingFixture>

export const TOURNAMENT_1_MATCHES: MatchOption[] = [
  {
    roomId: 'room-t1',
    nodeId: 'tour-1-qf1',
    label: 'Tứ kết 1',
    teamA: 'Bão Tố Esports',
    teamB: 'Hỏa Long <Club>',
    bestOf: 1,
    finalized: true,
  },
  {
    roomId: 'room-t2',
    nodeId: 'tour-1-sf1',
    label: 'Bán kết 1',
    teamA: 'Bão Tố Esports',
    teamB: 'Thiên Ưng 🔥',
    bestOf: 3,
    finalized: false,
  },
  {
    roomId: 'room-t3',
    nodeId: 'tour-1-sf2',
    label: 'Bán kết 2',
    teamA: 'Nguyệt Quang',
    teamB: 'Phong Vân Tự Do Mở Rộng',
    bestOf: 3,
    finalized: false,
  },
]

export const TOURNAMENT_2_MATCHES: MatchOption[] = [
  {
    roomId: 'room-t4',
    nodeId: 'tour-2-final',
    label: 'Chung kết',
    teamA: 'Tinh Tú ✨',
    teamB: 'Băng Tuyết',
    bestOf: 5,
    finalized: false,
  },
]

export const FIXTURE_MATCHES: MatchOption[] = [
  ...TOURNAMENT_1_MATCHES,
  ...TOURNAMENT_2_MATCHES,
]
