import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { commandRoomV2, createRoomV2, readRoomV2 } from '../../../api/roomModes'
import type { RoomV2Action, RoomV2Actor } from '../../../api/roomModesTypes'
import { AppProviders } from '../../../context/AppContext'
import { RoomModesConsole } from './RoomModesConsole'

export const HOST: RoomV2Actor = { id: 'suthy', role: 'admin' }
export const HEROES = ['Heino', 'Krixi', 'Yorn', 'Violet', 'Valhein']

export function signIn(role: 'admin' | 'user' | null) {
  if (role) localStorage.setItem('customaov.mockLoggedIn', '1')
  else localStorage.removeItem('customaov.mockLoggedIn')
  if (role) sessionStorage.setItem('customaov.mockRole', role)
  else sessionStorage.removeItem('customaov.mockRole')
}

export async function liveRoom(bestOf: 3 | null = null, playStyle: 'fun' | 'tryhard' = 'fun') {
  const id = await createRoomV2(HOST, { name: 'Phòng thử', roomMode: bestOf ? 'COMPETITIVE' : 'NORMAL', bestOf, access: 'private', playStyle, splitTool: 'random' }, crypto.randomUUID())
  const state = () => readRoomV2(id)
  const act = async (action: RoomV2Action) => { await commandRoomV2(HOST, id, (await state()).version, crypto.randomUUID(), action); return state() }
  for (let i = 1; i < 10; i++) await act({ kind: 'add', name: `Người ${i}` })
  await act({ kind: 'prepare' })
  const start = async () => {
    const s = await state()
    await act({ kind: 'lineup', preparationId: s.preparation!.id, players: s.currentPlayers.map((p, i) => ({ member_id: p.member_id, team: i < 5 ? 'a' : 'b', skill_mode: 'random', skill_value: null, skill_score: null })) })
    return act({ kind: 'start', preparationId: s.preparation!.id })
  }
  await start()
  return { id, state, act, start, game: async () => (await state()).games.at(-1)! }
}

export const openRoom = (roomId: string) => render(<AppProviders><MemoryRouter initialEntries={[`/rooms/${roomId}`]}><RoomModesConsole roomId={roomId} /></MemoryRouter></AppProviders>)

export async function pick(hero: string) {
  fireEvent.change(await screen.findByLabelText('Tìm tướng'), { target: { value: hero } })
  fireEvent.click(within(screen.getByRole('group', { name: 'Danh sách tướng' })).getByRole('button', { name: hero }))
}

export async function fillResult(winner = 'Đội Đỏ') {
  fireEvent.click(await screen.findByRole('button', { name: 'Nhập kết quả' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('radio', { name: `${winner} thắng` }))
  fireEvent.click(within(dialog).getByRole('checkbox'))
  return within(dialog)
}
