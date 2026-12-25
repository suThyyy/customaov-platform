import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { GameAssignment } from '../api/supabase/series'
import type { Play } from './types'

type Op = Play | { type: 'lobby'; code: string } | { type: 'assign'; players: GameAssignment[] }
const h = vi.hoisted(() => ({
  actor: { id: 'a-linh', name: 'Linh', role: 'user' as const },
  plays: [] as unknown[],
  before: undefined as undefined | ((a: { type: string }) => Promise<void> | void),
  readError: undefined as undefined | Error,
  provider: vi.fn(),
  context: undefined as unknown,
}))
vi.mock('../components/domain/community/useCommunity', () => ({ useCommunityActor: () => h.actor }))
vi.mock('./api', async (original) => {
  const real = await original<typeof import('./api')>()
  return {
    ...real,
    competition: (actor: Parameters<typeof real.competition>[0]) => {
      const api = real.competition(actor)
      return {
        ...api,
        readRoom: async (id: string) => {
          if (h.readError) throw h.readError
          return api.readRoom(id)
        },
        play: async (...args: Parameters<typeof api.play>) => {
          h.plays.push(args[1])
          await h.before?.(args[1])
          return api.play(...args)
        },
      }
    },
  }
})
vi.mock('../broadcast/v2/control/ControlPanel', () => ({ ControlPanel: () => <div>panel v2</div> }))
vi.mock('../broadcast/v2/control/BroadcastControl', async () => {
  const { BroadcastControlContext } = await import('../broadcast/v2/control/broadcastControlContext')
  return {
    BroadcastControlProvider: ({ children, ...props }: { children: ReactNode }) => {
      h.provider(props)
      return <BroadcastControlContext.Provider value={h.context as never}>{children}</BroadcastControlContext.Provider>
    },
    LineupAirButton: ({ disabledReason }: { disabledReason?: string | null }) => (
      <button title={disabledReason ?? ''}>Phát đội hình</button>
    ),
  }
})

const host = { id: 'a-linh', name: 'Linh', role: 'user' as const }
const plays = (type: string) => h.plays.filter((x) => (x as Op).type === type) as Op[]
async function modules() {
  // One at a time: loading these in parallel deadlocks on the mocked ./api module.
  const { mock } = await import('./mock')
  const { ROOM_DEMO_HEROES } = await import('../mocks/roomModes')
  const { AppProviders } = await import('../context/AppContext')
  const { TournamentRoom } = await import('./Room')
  return { TournamentRoom, AppProviders, api: mock(host), heroes: ROOM_DEMO_HEROES }
}
type Mods = Awaited<ReturnType<typeof modules>>
async function start(m: Mods, index = 0) {
  const t = (await m.api.events()).find((e) => e.format === 'DE')!
  const match = (await m.api.detail(t.id)).matches[index]
  const id = await m.api.open(t.id, match.node_id)
  const read = () => m.api.readRoom(id)
  const begin = async () => {
    const r = await read()
    const players = (['a', 'b'] as const).flatMap((side) =>
      r.live_roster.filter((p) => p.side === side).slice(0, 5).map((p, i) => ({ side, slot: i + 1, account_id: p.account_id })),
    )
    await m.api.play(r, { type: 'lineup', players }, crypto.randomUUID())
    await m.api.play(await read(), { type: 'start' }, crypto.randomUUID())
  }
  await begin()
  const rows = async () => {
    const { LANES } = await import('../components/domain/room-modes/roomFlow')
    return (await read()).active_game!.roster.players.map(({ member_id, slot }) => ({
      member_id, hero: m.heroes[slot - 1], lane: LANES[slot - 1][0],
    }))
  }
  const assign = async (players: GameAssignment[]) => m.api.play(await read(), { type: 'assign', players }, crypto.randomUUID())
  const finish = async (winner: 'a' | 'b' = 'a') => {
    const r = await read()
    await m.api.play(r, { type: 'result', winner, match_id: null, game_id: r.active_game!.game.id, confirm: true }, crypto.randomUUID())
  }
  return { t, id, read, begin, rows, assign, finish }
}
type Started = Awaited<ReturnType<typeof start>>
async function show(m: Mods, s: Started) {
  h.plays.length = 0
  render(
    <m.AppProviders>
      <MemoryRouter initialEntries={[`/tournaments/${s.t.id}/rooms/${s.id}`]}>
        <Routes>
          <Route path="/tournaments/:slug/rooms/:roomId" element={<m.TournamentRoom />} />
        </Routes>
      </MemoryRouter>
    </m.AppProviders>,
  )
  return screen.findByRole('region', { name: 'Đường và tướng' })
}
async function pick(section: HTMLElement, hero: string) {
  const all = within(section).queryByRole('button', { name: /^Tất cả \(/ })
  if (all) fireEvent.click(all)
  fireEvent.click(await within(section).findByRole('button', { name: hero }))
}
function submitResult(winner = 'a') {
  const select = screen.getByLabelText('Đội thắng') as HTMLSelectElement
  fireEvent.change(select, { target: { value: winner } })
  fireEvent.submit(select.form!)
}
const later = { timeout: 5000 }

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.resetModules()
  h.actor = host
  h.plays.length = 0
  h.before = undefined
  h.readError = undefined
  h.context = undefined
  h.provider.mockClear()
  vi.stubGlobal('confirm', vi.fn(() => true))
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('saves quick picks through assign without locking the page', async () => {
  const m = await modules(), s = await start(m)
  const section = await show(m, s)
  let release = () => {}
  h.before = (a) => (a.type === 'assign' ? new Promise<void>((done) => { release = done }) : undefined)
  await pick(section, m.heroes[0])
  await waitFor(() => expect(plays('assign')).toHaveLength(1), later)
  expect((screen.getByLabelText('Đội thắng') as HTMLSelectElement).matches(':disabled')).toBe(false)
  await pick(section, m.heroes[1])
  h.before = undefined
  await act(async () => release())
  await waitFor(async () => {
    const heroes = (await s.read()).active_game!.game.assignments.map((x) => x.hero).filter(Boolean)
    expect(heroes.sort()).toEqual([m.heroes[0], m.heroes[1]].sort())
  }, later)
  expect((plays('assign').at(-1) as { players: unknown[] }).players).toHaveLength(10)
  await waitFor(() => expect(section.querySelector('.qp-status')?.textContent).not.toMatch(/Đang lưu|Chưa lưu/), later)
}, 20_000)

it('merges and resends once when another device declared at the same time', async () => {
  const m = await modules(), s = await start(m)
  const theirs = (await s.rows()).at(-1)!
  const section = await show(m, s)
  h.before = async (a) => {
    if (a.type !== 'assign') return
    h.before = undefined
    await s.assign([theirs])
  }
  await pick(section, m.heroes[0])
  await waitFor(async () => expect((await s.read()).active_game!.game.assignments.some((x) => x.hero === m.heroes[0])).toBe(true), later)
  expect((await s.read()).active_game!.game.assignments).toContainEqual(theirs)
  expect(plays('assign')).toHaveLength(2)
  expect(screen.queryByText('Chưa thực hiện được')).toBeNull()
  expect(within(section).queryByText('Chưa lưu được')).toBeNull()
}, 20_000)

it('keeps the draft when the connection drops and saves it on retry', async () => {
  const m = await modules(), s = await start(m)
  const section = await show(m, s)
  h.readError = new Error('TypeError: Failed to fetch')
  h.before = () => { throw new Error('TypeError: Failed to fetch') }
  await pick(section, m.heroes[0])
  const retry = await within(section).findByRole('button', { name: 'Thử lại' }, later)
  await screen.findByText('Mất kết nối. Đang hiện dữ liệu gần nhất.', {}, later)
  expect(section.isConnected).toBe(true)
  expect(section.querySelector('.qp-count')?.textContent).toContain('1/10')
  h.readError = undefined
  h.before = undefined
  fireEvent.click(retry)
  await waitFor(async () => expect((await s.read()).active_game!.game.assignments.some((x) => x.hero === m.heroes[0])).toBe(true), later)
}, 20_000)

it('lets a player in the match read the lineup but not change it', async () => {
  const m = await modules(), s = await start(m)
  await s.assign(await s.rows())
  const other = (await s.read()).active_game!.roster.players.find((p) => p.member_id !== host.id)!
  h.actor = { id: other.member_id, name: other.display_name, role: 'user' }
  const section = await show(m, s)
  expect(within(section).getAllByText(m.heroes[0]).length).toBeGreaterThan(0)
  expect(section.querySelector('.qp-picker')).toBeNull()
  expect(section.querySelector('button.qp-card')).toBeNull()
  expect(screen.queryByLabelText('Đội thắng')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Trình chiếu' })).toBeNull()
}, 20_000)

it('returns to the picker, or drops a partial lineup and saves the chosen winner', async () => {
  const m = await modules(), s = await start(m)
  await s.assign((await s.rows()).slice(0, 7))
  const section = await show(m, s)
  submitResult('b')
  let dialog = await screen.findByRole('dialog', { name: 'Còn 3 người chưa khai' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Khai tiếp' }))
  await waitFor(() => expect(document.activeElement).toBe(section))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(h.plays).toEqual([])

  submitResult('b')
  dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  await waitFor(async () => expect((await s.read()).completed_games).toHaveLength(1), later)
  const done = (await s.read()).completed_games[0].game
  expect(done).toMatchObject({ winner: 'b', assignments: [] })
  expect(h.plays.map((x) => (x as Op).type)).toEqual(['assign', 'result'])
  expect(confirm).not.toHaveBeenCalled()
}, 20_000)

it('says so when the lineup was dropped but the result was not saved', async () => {
  const m = await modules(), s = await start(m)
  await s.assign((await s.rows()).slice(0, 7))
  await show(m, s)
  submitResult()
  h.before = (a) => { if (a.type === 'result') throw new Error('INVALID_GAME_STATE') }
  fireEvent.click(await screen.findByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  expect(await screen.findByText(/Đã bỏ khai báo nhưng chưa lưu được kết quả/, {}, later)).toBeTruthy()
  expect((await s.read()).active_game!.game.assignments).toEqual([])
  expect((await s.read()).completed_games).toEqual([])
}, 20_000)

it('puts the partial lineup back when it could not be dropped', async () => {
  const m = await modules(), s = await start(m)
  const partial = (await s.rows()).slice(0, 7)
  await s.assign(partial)
  const section = await show(m, s)
  submitResult()
  h.before = () => { throw new Error('boom') }
  fireEvent.click(await screen.findByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  expect(await screen.findByText(/Chưa bỏ được khai báo/, {}, later)).toBeTruthy()
  expect(plays('result')).toEqual([])
  expect(section.querySelector('.qp-count')?.textContent).toContain('7/10')
}, 20_000)

it('confirms as before when nobody or everybody is declared', async () => {
  const m = await modules(), s = await start(m)
  await show(m, s)
  submitResult()
  const accept = await screen.findByRole('button', {name:'Xác nhận đội thắng'}, later)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(plays('result')).toEqual([])
  fireEvent.click(accept)
  await waitFor(async () => expect((await s.read()).completed_games).toHaveLength(1), later)
  expect(plays('result')).toHaveLength(1)
  expect(confirm).not.toHaveBeenCalled()
  expect(plays('assign')).toEqual([])
  expect(screen.queryByRole('dialog')).toBeNull()
}, 20_000)

it('keeps finished games in the compact history and reuses their lanes in the next game', async () => {
  const m = await modules(), s = await start(m)
  const rows = await s.rows()
  // Slot 1 played support, so the hero role alone would never suggest that lane.
  const swapped = rows.map((x, i) => ({ ...x, lane: rows[(i % 5 === 0 ? 4 : i % 5 === 4 ? 0 : i % 5) + (i >= 5 ? 5 : 0)].lane }))
  await s.assign(swapped)
  await s.finish()
  await s.begin()
  const section = await show(m, s)
  const history = document.querySelector('details.plate')!
  expect(history.querySelectorAll('.snapshot-board .plate>.line')).toHaveLength(10)
  expect(history.querySelector('select, button, .qp')).toBeNull()
  expect(history.textContent).toContain(m.heroes[0])
  await pick(section, m.heroes[0])
  await waitFor(async () => {
    const first = (await s.read()).active_game!.game.assignments.find((x) => x.hero)
    expect(first).toEqual({ member_id: rows[0].member_id, hero: m.heroes[0], lane: swapped[0].lane })
  }, later)
}, 20_000)

const steps = () => h.provider.mock.calls.map(([props]) => props.step).filter((x, i, all) => x !== all[i - 1])

it('mounts the shared provider for organizers only and blocks airing while a pick is being saved', async () => {
  vi.stubEnv('VITE_BROADCAST_V2', '1')
  const m = await modules(), s = await start(m)
  h.context = { enabled: true, swapSides: false, control: { state: null } }
  const section = await show(m, s)
  fireEvent.click(screen.getByRole('button',{name:'Streamer · Bật'}))
  fireEvent.click(screen.getByText(/Nâng cao · Quản lý nguồn OBS/))
  const air = await screen.findByRole('button', { name: 'Phát đội hình' }, later)
  expect(air.title).toBe('')
  await pick(section, m.heroes[0])
  expect(air.title).toBe('Đang lưu khai báo')
  await waitFor(() => expect(air.title).toBe(''), later)
  expect(h.provider).toHaveBeenLastCalledWith(expect.objectContaining({
    target: { tournamentId: s.t.id }, initialRoomId: s.id, refreshKey: `${s.id}:${(await s.read()).version}`,
  }))
  cleanup()

  h.provider.mockClear()
  const viewer = (await s.read()).active_game!.roster.players.find((p) => p.member_id !== host.id)!
  h.actor = { id: viewer.member_id, name: viewer.display_name, role: 'user' }
  await show(m, s)
  expect(h.provider).not.toHaveBeenCalled()
  expect(screen.queryByText('panel v2')).toBeNull()
}, 20_000)

it('follows the match from playing to result, preparation and the next game', async () => {
  vi.stubEnv('VITE_BROADCAST_V2', '1')
  const m = await modules(), s = await start(m)
  await show(m, s)
  expect(steps()).toEqual(['playing'])
  const hostAction = () => h.provider.mock.lastCall![0].hostActionRef.current as number
  expect(hostAction()).toBe(0)
  const winner = screen.getByLabelText('Đội thắng')
  fireEvent.change(winner, { target: { value: 'a' } })
  expect(steps().at(-1)).toBe('entering-result')
  expect(Date.now() - hostAction()).toBeLessThan(5000)
  fireEvent.change(winner, { target: { value: '' } })
  expect(steps().at(-1)).toBe('playing')
  submitResult()
  fireEvent.click(await screen.findByRole("button", {name:"Xác nhận đội thắng"}, later))
  const slot = await screen.findByLabelText('Đội a vị trí 1', {}, later)
  expect(steps().at(-1)).toBe('result-saved')
  fireEvent.change(slot, { target: { value: '' } })
  expect(steps()).toEqual(['playing', 'entering-result', 'playing', 'entering-result', 'result-saved', 'waiting'])
  const own = hostAction()
  await act(async () => s.begin())
  await waitFor(() => expect(steps().at(-1)).toBe('playing'), later)
  // Another device started this game, so this tab must not claim it.
  expect(hostAction()).toBe(own)
}, 20_000)

it('shows only the web preview when broadcast v2 is off', async () => {
  vi.stubEnv('VITE_BROADCAST_V2', '0')
  const m = await modules(), s = await start(m)
  const section = await show(m, s)
  expect(screen.getByRole('button', { name: 'Trình chiếu' })).toBeTruthy()
  expect(within(section).queryByRole('button', { name: 'Phát đội hình' })).toBeNull()
  expect(h.provider).not.toHaveBeenCalled()
  expect(screen.queryByText(/Trình chiếu OBS/)).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'Streamer · Bật'}))
  fireEvent.click(screen.getByText(/Nâng cao · Quản lý nguồn OBS/))
  expect(await screen.findByText(/Trình chiếu OBS/)).toBeTruthy()
}, 20_000)

it('wires global ban in BO tournament rooms, persists per room, hides for viewers, and warns without blocking result', async () => {
  const m = await modules(), s = await start(m)
  const g1Players = (await s.read()).active_game!.roster.players
  const lanes = ['top', 'jungle', 'mid', 'adc', 'support'] as const
  const teamAHeroes = m.heroes.slice(0, 5)
  const teamBHeroes = m.heroes.slice(5, 10)
  await s.assign([
    ...g1Players.filter((p) => p.team === 'a').map((p, i) => ({ member_id: p.member_id, hero: teamAHeroes[i], lane: lanes[i] })),
    ...g1Players.filter((p) => p.team === 'b').map((p, i) => ({ member_id: p.member_id, hero: teamBHeroes[i], lane: lanes[i] })),
  ])
  await s.finish('a')
  await s.begin()

  // Pre-pick a conflicting hero for Team A slot 1 before turning global ban on.
  const g2Players = (await s.read()).active_game!.roster.players
  const firstA = g2Players.find((p) => p.team === 'a')!
  await s.assign([{ member_id: firstA.member_id, hero: teamAHeroes[0], lane: 'top' }])

  // Viewer does not see the switch.
  const viewer = g2Players.find((p) => p.member_id !== host.id)!
  h.actor = { id: viewer.member_id, name: viewer.display_name, role: 'user' }
  await show(m, s)
  expect(screen.queryByRole('switch', { name: 'Cấm chọn quốc tế' })).toBeNull()
  cleanup()

  // Organizer toggles global ban on: persists in localStorage, disables Team A heroes, keeps Team B heroes available.
  h.actor = host
  const section = await show(m, s)
  const sw = within(section).getByRole('switch', { name: 'Cấm chọn quốc tế' }) as HTMLInputElement
  expect(sw.checked).toBe(false)
  fireEvent.click(sw)
  expect(sw.checked).toBe(true)
  expect(localStorage.getItem(`customaov.quick-pick.global-ban.room:${s.id}`)).toBe('1')

  // Active player is a2 (Team A): Team A's game 1 heroes disabled with "Đã dùng ván 1", Team B's hero enabled.
  const grid = within(section).getByRole('group', { name: 'Danh sách tướng' })
  const disabledHero = within(grid).getByRole('button', { name: `${teamAHeroes[1]}, Đã dùng ván 1` }) as HTMLButtonElement
  expect(disabledHero.disabled).toBe(true)
  expect((within(grid).getByRole('button', { name: teamBHeroes[0] }) as HTMLButtonElement).disabled).toBe(false)

  // Pre-existing pick on firstA is NOT deleted and has a warning on that player only.
  expect(within(section).getByText('1/10 đã xếp')).toBeTruthy()
  const card = within(section).getByRole('button', { name: new RegExp(`^${firstA.display_name}, `) })
  expect(within(card).getByText('Đã dùng ván 1')).toBeTruthy()
}, 20_000)

it('swaps the blue side for the current game and keeps picks and scores with their team', async () => {
  vi.stubEnv('VITE_BROADCAST_V2', '1')
  h.context = { enabled: true, swapSides: false, control: { state: null } }
  const m = await modules()
  const s = await start(m)
  await s.assign(await s.rows())
  await s.finish('a')
  await s.begin()
  const section = await show(m, s)
  const order = () => [...section.querySelectorAll('.qp-team')].map((x) => x.getAttribute('aria-label'))
  const [first, second] = order()
  expect(screen.getByText(`Ván 2 · ${first} chọn trước`)).toBeTruthy()
  await pick(section, m.heroes[0])
  await waitFor(() => expect(plays('assign')).toHaveLength(1), later)

  fireEvent.click(screen.getByRole('button', { name: 'Đổi bên' }))
  await screen.findByText(`Ván 2 · ${second} chọn trước`, undefined, later)
  expect(order()).toEqual([second, first])
  expect(plays('side')).toEqual([{ type: 'side', blue_side: 'b' }])
  const r = await s.read()
  expect(r.game_sides).toEqual([{ game_no: 2, blue_side: 'b' }])
  expect(r.official_score).toEqual({ a: 1, b: 0 })
  expect(r.active_game!.game.assignments.find((x) => x.hero)?.hero).toBe(m.heroes[0])
  expect(document.querySelector('.arena-center b')?.textContent).toBe('0 – 1')
  expect(screen.getAllByRole('heading', { name: `Bên xanh · ${first}`, hidden: true })).toHaveLength(1)
  await waitFor(() => expect(h.provider.mock.lastCall![0]).toMatchObject({ roomSwapSides: true }))
})
