import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

function mockRoomFixture(canManage: boolean) {
  return {
    t: {
      id: 'tour-1',
      slug: 'cup-test',
      name: 'Cúp Test',
      format: 'single_elim',
      matches: [
        {
          node_id: 'qf-1',
          room_id: 'room-t1',
          team_a: 'ta',
          team_b: 'tb',
          best_of: 3,
          scheduled_at: '2026-12-24T12:00:00.000Z',
        },
      ],
      registrations: [
        { team_id: 'ta', team_name: 'Đội Xanh', team_logo: null, roster: [] },
        { team_id: 'tb', team_name: 'Đội Đỏ', team_logo: null, roster: [] },
      ],
      standings: [],
    },
    r: {
      room_id: 'room-t1',
      version: 1,
      phase: 'PREPARING',
      can_manage: canManage,
      match: {
        node_id: 'qf-1',
        room_id: 'room-t1',
        team_a: 'ta',
        team_b: 'tb',
        best_of: 3,
        scheduled_at: '2026-12-24T12:00:00.000Z',
      },
      live_roster: [],
      preparation: { editable: true, players: [] },
      actual_score: { a: 0, b: 0 },
      official_score: { a: 0, b: 0 },
      can_read_games: true,
      active_game: null,
      completed_games: [],
      cancelled_games: [],
    },
  }
}

describe('Broadcast v2 app integration and feature flag', () => {
  afterEach(() => {
    cleanup()
    sessionStorage.clear()
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  it('hides OBS controls from non-owner/non-BTC even when VITE_BROADCAST_V2=1', async () => {
    vi.stubEnv('VITE_BROADCAST_V2', '1')
    vi.doMock('../../../competition/useData', () => ({
      useData: () => ({
        data: mockRoomFixture(false),
        error: null,
        busy: false,
        run: vi.fn(),
        command: vi.fn(),
      }),
    }))

    vi.doMock('../../../competition/Shared', () => ({
      Crest: () => null,
      Loading: () => null,
      Member: () => null,
      Persona: () => null,
    }))
    const { TournamentRoom } = await import('../../../competition/Room')
    render(
      <MemoryRouter initialEntries={['/tournaments/cup-test/rooms/room-t1']}>
        <Routes>
          <Route path="/tournaments/:slug/rooms/:roomId" element={<TournamentRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Cúp Test' })).toBeTruthy()
    expect(screen.queryByText(/Trình chiếu OBS/)).toBeNull()
    expect(screen.queryByLabelText('Điều khiển trình chiếu OBS')).toBeNull()
  }, 15_000)

  async function openAdvanced() {
    expect(await screen.findByRole('button', { name: 'Trình chiếu' })).toBeTruthy()
    expect(screen.queryByText(/Trình chiếu OBS/)).toBeNull()
    fireEvent.click(screen.getByText('Streamer · Bật'))
    fireEvent.click(screen.getByText(/Nâng cao · Quản lý nguồn OBS/))
  }

  it('renders v1 Studio when VITE_BROADCAST_V2 is off', async () => {
    vi.stubEnv('VITE_BROADCAST_V2', '0')
    vi.doMock('../../../competition/useData', () => ({
      useData: () => ({
        data: mockRoomFixture(true),
        error: null,
        busy: false,
        run: vi.fn(),
        command: vi.fn(),
      }),
    }))

    vi.doMock('../../../competition/Shared', () => ({
      Crest: () => null,
      Loading: () => null,
      Member: () => null,
      Persona: () => null,
    }))
    const { TournamentRoom } = await import('../../../competition/Room')
    render(
      <MemoryRouter initialEntries={['/tournaments/cup-test/rooms/room-t1']}>
        <Routes>
          <Route path="/tournaments/:slug/rooms/:roomId" element={<TournamentRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    await openAdvanced()
    expect(await screen.findByText(/Trình chiếu OBS/)).toBeTruthy()
    expect(screen.queryByLabelText('Điều khiển trình chiếu OBS')).toBeNull()
  }, 15_000)

  it('renders ControlPanel v2 lazily for BTC when VITE_BROADCAST_V2=1', async () => {
    vi.stubEnv('VITE_BROADCAST_V2', '1')
    vi.doMock('../../../competition/useData', () => ({
      useData: () => ({
        data: mockRoomFixture(true),
        error: null,
        busy: false,
        run: vi.fn(),
        command: vi.fn(),
      }),
    }))

    vi.doMock('../../../competition/Shared', () => ({
      Crest: () => null,
      Loading: () => null,
      Member: () => null,
      Persona: () => null,
    }))
    const { TournamentRoom } = await import('../../../competition/Room')
    render(
      <MemoryRouter initialEntries={['/tournaments/cup-test/rooms/room-t1']}>
        <Routes>
          <Route path="/tournaments/:slug/rooms/:roomId" element={<TournamentRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    await openAdvanced()
    const bar = await screen.findByRole('button', { name: /Trình chiếu OBS/ })
    expect(bar.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByLabelText('Điều khiển trình chiếu OBS')).toBeNull()

    fireEvent.click(bar)
    expect(await screen.findByLabelText('Điều khiển trình chiếu OBS')).toBeTruthy()
    expect(await screen.findByRole('button', { name: /Phát Phòng chờ/ })).toBeTruthy()
  }, 15_000)
})
