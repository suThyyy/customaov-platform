import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode, RefObject } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fillResult, liveRoom, openRoom, pick, signIn } from './roomConsoleTestKit'

const steps: (string | undefined)[] = []
const actions: { step?: string; at: number }[] = []
vi.mock('../../../broadcast/v2/flags', () => ({ BROADCAST_V2_ENABLED: true, isBroadcastV2Enabled: () => true }))
vi.mock('../../../broadcast/v2/control/BroadcastControl', () => ({
  BroadcastControlProvider: ({ step, hostActionRef, children }: { step?: string; hostActionRef?: RefObject<number>; children: ReactNode }) => {
    if (steps.at(-1) !== step) { steps.push(step); actions.push({ step, at: hostActionRef?.current ?? -1 }) }
    return <div data-testid="provider">{children}</div>
  },
}))
vi.mock('../../../broadcast/v2/control/ControlPanel', () => ({ ControlPanel: ({ onEditLineup }: { onEditLineup?: () => void }) => <button type="button" onClick={onEditLineup}>Khai báo ở phòng</button> }))
vi.mock('../../../broadcast/v2/control/LineupAirButton', () => ({ LineupAirButton: ({ disabledReason }: { disabledReason?: string | null }) => <button type="button" disabled={Boolean(disabledReason)}>Phát đội hình</button> }))

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); signIn('admin'); steps.length = 0; actions.length = 0 })
afterEach(cleanup)

it('moves through the steps once each, even when late updates arrive', async () => {
  const room = await liveRoom(3); openRoom(room.id)
  const form = await fillResult()
  fireEvent.click(form.getByRole('button', { name: 'Hủy' }))
  await fillResult().then(again => fireEvent.click(again.getByRole('button', { name: 'Xác nhận kết quả' })))
  await screen.findByLabelText('Kết quả ván đấu')
  await act(async () => { window.dispatchEvent(new Event('customaov:room-modes')) })
  await waitFor(() => expect((screen.getByRole('button', { name: 'Ván tiếp theo' }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Ván tiếp theo' }))
  await screen.findByLabelText('Đội hình đã chia')
  expect(steps).toEqual(['playing', 'entering-result', 'playing', 'entering-result', 'result-saved', 'waiting'])
})

it('blocks airing until the last pick is saved and lets the OBS panel jump to the picker', async () => {
  const room = await liveRoom(); openRoom(room.id)
  fireEvent.click(await screen.findByRole('button',{name:'Streamer · Bật'}))
  fireEvent.click(screen.getByText(/Nâng cao · Quản lý nguồn OBS/))
  await screen.findByRole('button',{name:'Phát đội hình'})
  await pick('Yorn')
  const air = await screen.findByRole('button', { name: 'Phát đội hình' }) as HTMLButtonElement
  expect(air.disabled).toBe(true)
  await waitFor(() => expect(air.disabled).toBe(false), { timeout: 2000 })
  expect((await room.game()).assignments).toHaveLength(1)
  fireEvent.click(await screen.findByRole('button', { name: 'Khai báo ở phòng' }))
  await waitFor(() => expect(document.activeElement?.closest('.qp')).not.toBeNull())
})

it('mounts no broadcast control for a player', async () => {
  const room = await liveRoom(); signIn('user'); openRoom(room.id)
  await screen.findByText('0/10 đã xếp')
  expect(screen.queryByTestId('provider')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Phát đội hình' })).toBeNull()
})

it('marks each step change made in this tab, but not one made on another device', async () => {
  const room = await liveRoom(3); openRoom(room.id)
  await fillResult().then(form => fireEvent.click(form.getByRole('button', { name: 'Xác nhận kết quả' })))
  await screen.findByLabelText('Kết quả ván đấu')
  expect(actions.map(a => a.step)).toEqual(['playing', 'entering-result', 'result-saved'])
  expect(actions[0].at).toBe(0)
  for (const change of actions.slice(1)) expect(Date.now() - change.at).toBeLessThan(5000)
  const last = actions.at(-1)!.at
  await act(async () => { await room.act({ kind: 'prepare' }) })
  await screen.findByLabelText('Đội hình đã chia')
  expect(actions.at(-1)).toEqual({ step: 'waiting', at: last })
})
