import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const host = vi.hoisted(() => {
  vi.stubEnv('VITE_BROADCAST_V2', '1')
  return { id: 'a-linh', name: 'Linh', role: 'user' as const }
})
vi.mock('../components/domain/community/useCommunity', () => ({ useCommunityActor: () => host }))

import { createMockBroadcast } from '../broadcast/v2/api/mockBroadcast'
import { buildTournamentBroadcastSource } from '../broadcast/v2/control/sourceAdapters'
import { AppProviders } from '../context/AppContext'
import { TournamentRoom } from './Room'
import { mock } from './mock'

const api = mock(host)
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('confirm', () => true)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open(index: number) {
  const t = (await api.events()).find((e) => e.format === 'DE')!
  const id = await api.open(t.id, (await api.detail(t.id)).matches[index].node_id)
  const r = await api.readRoom(id)
  const players = (['a', 'b'] as const).flatMap((side) =>
    r.live_roster.filter((p) => p.side === side).slice(0, 5).map((p, i) => ({ side, slot: i + 1, account_id: p.account_id })),
  )
  await api.play(r, { type: 'lineup', players }, crypto.randomUUID())
  await api.play(await api.readRoom(id), { type: 'start' }, crypto.randomUUID())
  return { tid: t.id, id }
}

it('changes scenes for the match on air and never for another match of the tournament', async () => {
  const a = await open(0), b = await open(1)
  let t = await api.detail(a.tid), room = await api.readRoom(a.id)
  const channel = createMockBroadcast({ getSource: () => buildTournamentBroadcastSource(t, room) })
  const target = { tournamentId: a.tid }
  let state = await channel.open(target)
  state = await channel.command(state.channel.id, {
    action: 'ISSUE_LINK', commandId: crypto.randomUUID(), expectedRevision: state.channel.revision,
  })
  const grant = state.channel.grant!, client = crypto.randomUUID()
  const overlay = () => channel.read(grant, 0, { clientId: client, renderedRevision: 0, state: 'hidden' }, new AbortController().signal)
  await overlay()
  state = await channel.readControl(state.channel.id, a.id)
  const request = {
    context: state.editing!.context, scene: 'DRAFT_FRAME' as const, swapSides: false,
    layoutProfile: 'cutout-16x9' as const, durationSeconds: null, showCountdown: false,
  }
  const preview = await channel.preview(state.channel.id, request)
  await channel.command(state.channel.id, {
    action: 'PUBLISH', ...request, sourceVersion: preview.sourceVersion!,
    commandId: crypto.randomUUID(), expectedRevision: state.channel.revision,
  })
  const onAir = async () => {
    const p = (await channel.readControl(state.channel.id, a.id)).published
    return [p?.context.roomId, p?.presentation?.scene]
  }
  expect(await onAir()).toEqual([a.id, 'DRAFT_FRAME'])

  const show = async (id: string) => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={[`/tournaments/${a.tid}/rooms/${id}`]}>
          <Routes><Route path="/tournaments/:slug/rooms/:roomId" element={<TournamentRoom />} /></Routes>
        </MemoryRouter>
      </AppProviders>,
    )
    const section = await screen.findByRole('region', { name: 'Đường và tướng' }, { timeout: 8000 })
    // The button only leaves its loading reason once the provider is connected to the channel.
    if (screen.queryByText('Streamer · Bật')) fireEvent.click(screen.getByText('Streamer · Bật'))
    fireEvent.click(screen.getByText(/Nâng cao · Quản lý nguồn OBS/))
    await screen.findByRole('button', { name: 'Phát đội hình' }, { timeout: 8000 })
    await waitFor(() => expect(section.parentElement?.textContent).not.toContain('Đang tải kênh OBS'), { timeout: 5000 })
  }
  const enterResult = () => fireEvent.change(screen.getByLabelText('Đội thắng'), { target: { value: 'a' } })

  await show(b.id)
  enterResult()
  await new Promise((done) => setTimeout(done, 1500))
  expect(await onAir()).toEqual([a.id, 'DRAFT_FRAME'])
  cleanup()

  await show(a.id)
  enterResult()
  await waitFor(async () => expect(await onAir()).toEqual([a.id, 'RESULT_FRAME']), { timeout: 5000 })

  fireEvent.submit((screen.getByLabelText('Đội thắng') as HTMLSelectElement).form!)
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đội thắng' }))
  await waitFor(async () => {
    t = await api.detail(a.tid)
    room = await api.readRoom(a.id)
    const p = (await channel.readControl(state.channel.id, a.id)).published
    expect(p?.presentation).toMatchObject({
      scene: 'RESULT_FRAME', payload: { result: { status: 'game_won', winner: 'blue' } },
    })
  }, { timeout: 8000 })
}, 40_000)
