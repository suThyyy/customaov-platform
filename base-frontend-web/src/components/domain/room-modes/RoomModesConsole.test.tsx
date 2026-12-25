import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { commandRoomV2, createRoomV2, readRoomV2 } from '../../../api/roomModes'
import type { RoomV2Action } from '../../../api/roomModesTypes'
import { fillResult, HEROES, HOST, liveRoom, openRoom, pick, signIn } from './roomConsoleTestKit'

type Api = typeof import('../../../api/roomModes')
vi.mock('../../../api/roomModes', async load => {
  const real = await load<Api>()
  return { ...real, commandRoomV2: vi.fn(real.commandRoomV2) }
})
const real = await vi.importActual<Api>('../../../api/roomModes')
const command = vi.mocked(commandRoomV2)
const sent = (kind: RoomV2Action['kind']) => command.mock.calls.filter(call => call[4].kind === kind)
const status = () => document.querySelector('.qp-status')?.textContent

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); signIn('admin') })
afterEach(() => { cleanup(); command.mockReset(); command.mockImplementation(real.commandRoomV2) })

it.each([null, 3] as const)('unlocks split and settings on a zero-score cancellation (%s)', async bestOf => {
  const room = await liveRoom(bestOf)
  await room.act({ kind: 'cancel', gameId: (await room.game()).id })
  openRoom(room.id)
  await screen.findByRole('button', { name: 'Chia lại' })
  expect(screen.queryByText('Xử thua')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Cấu hình phòng' }))
  expect((screen.getByRole('radio', { name: /^BO5/ }) as HTMLButtonElement).disabled).toBe(false)
})

it('forfeits the leading team after cancellation and displays both scores', async () => {
  const room = await liveRoom(3)
  await room.act({ kind: 'confirm', winner: 'a', matchId: '', confirm: true, gameId: (await room.game()).id })
  await room.act({ kind: 'prepare' })
  await room.start()
  await room.act({ kind: 'cancel', gameId: (await room.game()).id })
  openRoom(room.id)
  fireEvent.click(await screen.findByRole('button', { name: 'Xử thua' }))
  expect(screen.queryByText('Chia lại')).toBeNull()
  expect(screen.queryByText('Dừng loạt')).toBeNull()
  const dialog = within(screen.getByRole('dialog'))
  fireEvent.change(dialog.getByRole('combobox'), { target: { value: 'a' } })
  const confirm = dialog.getByRole('button', { name: 'Xác nhận xử thua' }) as HTMLButtonElement
  expect(confirm.disabled).toBe(true)
  dialog.getByText('Tỉ số chính thức · 1 – 2')
  fireEvent.change(dialog.getByLabelText('Lý do'), { target: { value: 'Bỏ trận' } })
  fireEvent.click(confirm)
  await screen.findByRole('heading', { name: 'Đội Đỏ thắng chung cuộc' })
  screen.getByText('Tỉ số thực tế · 1–0')
  screen.getByText('1–2')
  expect(sent('forfeit')).toHaveLength(1)
  expect(document.querySelector('.room-desk')?.getAttribute('data-reveal')).toBe('final')
})

it('edits room settings from the header and discards changes on dismiss', async () => {
  const id = await createRoomV2(HOST, { name: 'Phòng thử', roomMode: 'NORMAL', bestOf: null, access: 'private', playStyle: 'fun', splitTool: 'random' }, crypto.randomUUID())
  openRoom(id)
  const gear = await screen.findByRole('button', { name: 'Cấu hình phòng' })
  expect(gear.closest('header')?.textContent).toContain('Từng ván · Vui vẻ')
  expect(screen.queryByText('Cấu hình')).toBeNull()
  expect(screen.queryByLabelText('Quyền riêng tư')).toBeNull()
  fireEvent.click(gear)
  fireEvent.click(screen.getByRole('radio', { name: 'Công khai' }))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(sent('visibility')).toHaveLength(0)
  fireEvent.click(gear)
  const modal = within(screen.getByRole('dialog', { name: 'Cấu hình phòng' }))
  expect(modal.getByRole('radio', { name: 'Riêng tư' }).getAttribute('aria-checked')).toBe('true')
  for (const name of [/^BO3/, /^Nghiêm túc/, /^Công khai/]) fireEvent.click(modal.getByRole('radio', { name }))
  fireEvent.click(modal.getByRole('button', { name: 'Lưu cấu hình' }))
  await screen.findByText('BO3 · Nghiêm túc')
  expect((await readRoomV2(id)).room).toMatchObject({ visibility: 'public', best_of: 3, play_style: 'tryhard' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the running game intact when changing visibility', async () => {
  const room = await liveRoom()
  const game = await room.game()
  openRoom(room.id)
  fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình phòng' }))
  const modal = within(screen.getByRole('dialog', { name: 'Cấu hình phòng' }))
  expect(modal.queryByRole('radiogroup', { name: 'Thể thức' })).toBeNull()
  expect(modal.queryByRole('radiogroup', { name: 'Mức độ' })).toBeNull()
  fireEvent.click(modal.getByRole('radio', { name: 'Công khai' }))
  fireEvent.click(modal.getByRole('button', { name: 'Lưu cấu hình' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await room.state()).room.visibility).toBe('public')
  expect(await room.game()).toEqual(game)
})

it('saves ten fast picks in few commands, without a toast', async () => {
  const room = await liveRoom(); command.mockClear(); openRoom(room.id)
  for (let i = 0; i < 10; i++) await pick(HEROES[i % 5])
  await waitFor(async () => expect((await room.game()).assignments.filter(a => a.hero && a.lane)).toHaveLength(10), { timeout: 3000 })
  expect(sent('assign').length).toBeLessThan(10)
  await screen.findByText('10/10 đã xếp')
  expect(screen.queryByText(/^Đã lưu/)).toBeNull()
  expect(screen.queryByText(/Khai tướng và đường để có/)).toBeNull()
})

it('keeps the page usable while a pick is being saved', async () => {
  const room = await liveRoom()
  let release = () => {}
  command.mockImplementation(async (...args) => {
    if (args[4].kind === 'assign') await new Promise<void>(resolve => { release = resolve })
    return real.commandRoomV2(...args)
  })
  openRoom(room.id); await pick('Yorn')
  await waitFor(() => expect(sent('assign')).toHaveLength(1), { timeout: 2000 })
  expect(status()).toContain('Đang lưu')
  for (const name of ['Nhập kết quả', 'Hủy ván', 'Xóa hết', 'Tướng ngẫu nhiên']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false)
  release()
  await waitFor(() => expect(status()).not.toContain('Đang lưu'))
  expect((await room.game()).assignments).toHaveLength(1)
})

it('retries a version conflict once with the new version and a new command id', async () => {
  const room = await liveRoom()
  let clash = true
  command.mockImplementation(async (...args) => {
    if (args[4].kind === 'assign' && clash) {
      clash = false
      await real.commandRoomV2(HOST, room.id, args[2], crypto.randomUUID(), { kind: 'visibility', visibility: 'public' })
    }
    return real.commandRoomV2(...args)
  })
  openRoom(room.id); await screen.findByLabelText('Tìm tướng'); command.mockClear(); await pick('Yorn')
  await waitFor(async () => expect((await room.game()).assignments[0]?.hero).toBe('Yorn'), { timeout: 3000 })
  const [first, second, ...more] = sent('assign')
  expect(more).toHaveLength(0)
  expect(second[2]).toBe(first[2] + 1)
  expect(second[3]).not.toBe(first[3])
  await waitFor(() => expect(status()).not.toContain('Đang lưu'))
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull()
})

it('saves the pending pick before sending the lobby ID, so they do not compete for a version', async () => {
  const room = await liveRoom(); openRoom(room.id); await pick('Yorn'); command.mockClear()
  fireEvent.click(screen.getByRole('button', {name:'Streamer · Bật'}))
  fireEvent.change(screen.getByLabelText('ID phòng trong game'), { target: { value: '482913' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi ID' }))
  await screen.findByText('Đã lưu ID phòng trong game.')
  expect(command.mock.calls.map(call => call[4].kind)).toEqual(['assign', 'lobby'])
  expect(screen.queryByRole('alert')).toBeNull()
})

it.each([['player', 'user'], ['guest', null]] as const)('shows the lineup read-only to a %s', async (_, role) => {
  const room = await liveRoom(), game = await room.game()
  await room.act({ kind: 'assign', gameId: game.id, mode: 'automatic' })
  signIn(role); openRoom(room.id)
  await screen.findByText('10/10 đã xếp')
  expect(screen.queryByLabelText('Tìm tướng')).toBeNull()
  for (const name of ['Xóa hết', 'Tướng ngẫu nhiên', 'Nhập kết quả']) expect(screen.queryByRole('button', { name })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Trình chiếu' })).toBeNull()
  expect(document.querySelectorAll('.qp-card')).toHaveLength(10)
})

it('keeps the lane of the previous game in a series', async () => {
  const room = await liveRoom(3), first = await room.game()
  await room.act({ kind: 'assign', gameId: first.id, mode: 'automatic' })
  const lanes = (await room.game()).assignments
  await room.act({ kind: 'confirm', gameId: first.id, matchId: '', winner: 'a', confirm: true })
  await room.act({ kind: 'prepare' }); await room.start()
  openRoom(room.id); await pick('Yorn'); await pick('Krixi')
  await waitFor(async () => expect((await room.game()).assignments).toHaveLength(2), { timeout: 3000 })
  for (const row of (await room.game()).assignments) expect(row.lane).toBe(lanes.find(a => a.member_id === row.member_id)!.lane)
})

it('confirms without any warning when nothing is declared', async () => {
  const room = await liveRoom(); openRoom(room.id)
  const form = await fillResult()
  expect(form.queryByText(/người chưa khai/)).toBeNull()
  fireEvent.click(form.getByRole('button', { name: 'Xác nhận kết quả' }))
  await screen.findByLabelText('Kết quả ván đấu')
  expect((await room.game()).winner).toBe('b')
  expect(sent('assign')).toHaveLength(0)
})

it('returns to the picker from a partial lineup', async () => {
  const room = await liveRoom(); openRoom(room.id); await pick('Yorn')
  fireEvent.click(await screen.findByRole('button', { name: 'Nhập kết quả' }))
  const dialog = within(await screen.findByRole('dialog'))
  dialog.getByText('Còn 9 người chưa khai')
  expect((await room.game()).assignments).toHaveLength(1)
  fireEvent.click(dialog.getByRole('button', { name: 'Khai tiếp' }))
  await waitFor(() => expect(document.activeElement?.closest('.qp')).not.toBeNull())
  expect(screen.queryByRole('dialog')).toBeNull()
  expect((await room.game()).winner).toBeNull()
})

it('drops a partial lineup, then saves the result', async () => {
  const room = await liveRoom(); openRoom(room.id); await pick('Yorn')
  const form = await fillResult()
  fireEvent.click(form.getByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  await screen.findByLabelText('Kết quả ván đấu')
  expect(await room.game()).toMatchObject({ winner: 'b', assignments: [] })
})

it('keeps the chosen winner when the lineup was dropped but the result was not saved', async () => {
  const room = await liveRoom()
  let fail = true
  command.mockImplementation(async (...args) => {
    if (args[4].kind === 'confirm' && fail) { fail = false; throw new Error('Mất kết nối máy chủ.') }
    return real.commandRoomV2(...args)
  })
  openRoom(room.id); await pick('Yorn')
  const form = await fillResult()
  fireEvent.click(form.getByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  expect((await form.findByRole('alert')).textContent).toBe('Đã bỏ khai báo nhưng chưa lưu được kết quả. Mất kết nối máy chủ.')
  expect(await room.game()).toMatchObject({ winner: null, assignments: [] })
  expect(form.getByRole('radio', { name: 'Đội Đỏ thắng' }).getAttribute('aria-checked')).toBe('true')
  fireEvent.click(form.getByRole('button', { name: 'Xác nhận kết quả' }))
  await screen.findByLabelText('Kết quả ván đấu')
  expect((await room.game()).winner).toBe('b')
})

it('keeps an unsaved draft, says why, and does not let it block the result', async () => {
  const room = await liveRoom()
  let fail = false
  command.mockImplementation(async (...args) => {
    if (args[4].kind === 'assign' && fail) throw new Error('Mất kết nối máy chủ.')
    return real.commandRoomV2(...args)
  })
  openRoom(room.id); await pick('Yorn')
  await waitFor(async () => expect((await room.game()).assignments).toHaveLength(1), { timeout: 2000 })
  fail = true; await pick('Krixi')
  await screen.findByText('Mất kết nối máy chủ.', undefined, { timeout: 2000 })
  expect(screen.getByText('2/10 đã xếp')).toBeTruthy()
  const form = await fillResult()
  // Dropping the lineup fails too: nothing is confirmed and the pick is still there.
  fireEvent.click(form.getByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  expect((await form.findByRole('alert')).textContent).toBe('Chưa bỏ được khai báo nên kết quả chưa được lưu. Hãy thử lại.')
  expect(sent('confirm')).toHaveLength(0)
  expect(screen.getByText('2/10 đã xếp')).toBeTruthy()
  await screen.findByRole('button', { name: 'Thử lại' }, { timeout: 2000 }); fail = false
  fireEvent.click(form.getByRole('button', { name: 'Khai tiếp' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  await waitFor(async () => expect((await room.game()).assignments).toHaveLength(2))
})

it('asks before random heroes replace a declaration', async () => {
  const room = await liveRoom(); openRoom(room.id)
  fireEvent.click(await screen.findByRole('button', { name: 'Tướng ngẫu nhiên' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await screen.findByText('10/10 đã xếp')
  const before = JSON.stringify((await room.game()).assignments)
  fireEvent.click(screen.getByRole('button', { name: 'Tướng ngẫu nhiên' }))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Hủy' }))
  expect(JSON.stringify((await room.game()).assignments)).toBe(before)
  expect(screen.queryByLabelText('Tìm tướng')).toBeNull()
  fireEvent.click(document.querySelector('button.qp-card')!)
  expect(screen.getByLabelText('Tìm tướng')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Xóa hết' }))
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }))
  await screen.findByText('0/10 đã xếp')
  expect((await room.game()).assignments).toEqual([])
})

it('keeps the picks another device saved first, and does not call a merged lineup dropped', async () => {
  const room = await liveRoom(), other = (await room.state()).gamePlayers[9].member_id
  let clash = true
  command.mockImplementation(async (...args) => {
    if (args[4].kind === 'assign' && clash) {
      clash = false
      const game = await room.game(), rows = game.assignments.filter(a => a.member_id !== other)
      await real.commandRoomV2(HOST, room.id, args[2], crypto.randomUUID(), { kind: 'assign', gameId: game.id, mode: 'manual', players: [...rows, { member_id: other, hero: 'Aya', lane: 'support' }] })
    }
    return real.commandRoomV2(...args)
  })
  openRoom(room.id); await pick('Yorn')
  await waitFor(async () => expect((await room.game()).assignments.map(a => a.hero).sort()).toEqual(['Aya', 'Yorn']), { timeout: 3000 })
  await screen.findByText('2/10 đã xếp')
  const form = await fillResult()
  // The other device changes its pick while this one is dropping the lineup.
  command.mockImplementationOnce(async (...args) => {
    const game = await room.game()
    await real.commandRoomV2(HOST, room.id, args[2], crypto.randomUUID(), { kind: 'assign', gameId: game.id, mode: 'manual', players: game.assignments.map(a => a.member_id === other ? { ...a, hero: 'Krixi' } : { ...a, lane: 'top' as const }) })
    await room.act({ kind: 'assign', gameId: game.id, mode: 'manual', players: [...(await room.game()).assignments, { member_id: (await room.state()).gamePlayers[8].member_id, hero: 'Heino', lane: 'mid' }] })
    return real.commandRoomV2(...args)
  })
  fireEvent.click(form.getByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  expect((await form.findByRole('alert')).textContent).toBe('Thiết bị khác vừa khai thêm nên kết quả chưa được lưu. Hãy thử lại.')
  expect((await room.game()).winner).toBeNull()
  fireEvent.click(form.getByRole('button', { name: 'Bỏ khai báo và lưu kết quả' }))
  await screen.findByLabelText('Kết quả ván đấu')
  expect(await room.game()).toMatchObject({ winner: 'b', assignments: [] })
})
