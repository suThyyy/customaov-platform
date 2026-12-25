import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RoomV2Action, RoomV2Actor } from '../../../api/roomModesTypes'
import { AppProviders } from '../../../context/AppContext'
import { changeRoomModesDemo, createRoomModesDemo, emptyRoomModesDemo } from '../../../mocks/roomModes'
import { RoomResultBoard } from './RoomResultBoard'

const shareMock = vi.fn<() => Promise<'shared' | 'downloaded' | 'cancelled'>>()
vi.mock('./resultImage', () => ({
  shareOrDownloadResultImage: () => shareMock(),
}))

const HOST: RoomV2Actor = { id: 'suthy', role: 'admin' }

function makeState(mode: 'empty' | 'confirmed' | 'aborted') {
  let store = createRoomModesDemo(
    emptyRoomModesDemo(),
    HOST,
    {
      name: 'Phòng Kiểm Thử',
      roomMode: mode === 'aborted' ? 'COMPETITIVE' : 'NORMAL',
      bestOf: mode === 'aborted' ? 3 : null,
      access: 'private',
      playStyle: 'fun',
      splitTool: 'random',
    },
    'room-1',
  )
  const state = () => store.rooms['room-1']
  const act = (action: RoomV2Action) => {
    store = changeRoomModesDemo(store, HOST, 'room-1', state().version, crypto.randomUUID(), action)
  }
  for (let i = 1; i < 10; i += 1) act({ kind: 'add', name: `Người ${i}` })
  act({ kind: 'prepare' })
  act({
    kind: 'lineup',
    preparationId: state().preparation!.id,
    players: state().currentPlayers.map((p, i) => ({
      member_id: p.member_id,
      team: i < 5 ? 'a' : 'b',
      skill_mode: 'random',
      skill_value: null,
      skill_score: null,
    })),
  })
  act({ kind: 'start', preparationId: state().preparation!.id })
  if (mode !== 'empty') {
    act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId: '', winner: 'a', confirm: true })
  }
  if (mode === 'aborted') {
    act({ kind: 'abort' })
  }
  return state()
}

afterEach(() => {
  cleanup()
  shareMock.mockReset()
})

describe('RoomResultBoard share image button', () => {
  it('hides "Chia sẻ ảnh" when there is no confirmed game or completed series', () => {
    render(
      <AppProviders>
        <RoomResultBoard state={makeState('empty')} streamer={false} />
      </AppProviders>,
    )
    expect(screen.queryByRole('button', { name: 'Chia sẻ ảnh' })).toBeNull()
    expect(shareMock).not.toHaveBeenCalled()
  })

  it('shows "Chia sẻ ảnh" for a confirmed game and recovers from busy state under StrictMode', async () => {
    let resolveShare!: (value: 'downloaded') => void
    shareMock.mockImplementation(
      () => new Promise(resolve => { resolveShare = resolve }),
    )

    render(
      <StrictMode>
        <AppProviders>
          <RoomResultBoard state={makeState('confirmed')} streamer={false} />
        </AppProviders>
      </StrictMode>,
    )

    const button = screen.getByRole('button', { name: 'Chia sẻ ảnh' }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
    expect(shareMock).not.toHaveBeenCalled()

    fireEvent.click(button)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Đang tạo ảnh…' })).toBeTruthy())
    expect((screen.getByRole('button', { name: 'Đang tạo ảnh…' }) as HTMLButtonElement).disabled).toBe(true)

    resolveShare('downloaded')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Chia sẻ ảnh' })).toBeTruthy())
    expect((screen.getByRole('button', { name: 'Chia sẻ ảnh' }) as HTMLButtonElement).disabled).toBe(false)
    expect(shareMock).toHaveBeenCalledTimes(1)
  })

  it('numbers games sequentially skipping cancelled games and uses series.best_of after format change', () => {
    let store = createRoomModesDemo(
      emptyRoomModesDemo(),
      HOST,
      { name: 'Phòng BO3', roomMode: 'COMPETITIVE', bestOf: 3, access: 'private', playStyle: 'fun', splitTool: 'random' },
      'room-bo',
    )
    const state = () => store.rooms['room-bo']
    const act = (action: RoomV2Action) => {
      store = changeRoomModesDemo(store, HOST, 'room-bo', state().version, crypto.randomUUID(), action)
    }
    for (let i = 1; i < 10; i += 1) act({ kind: 'add', name: `Người ${i}` })
    const start = () => {
      if (!state().preparation) act({ kind: 'prepare' })
      act({
        kind: 'lineup',
        preparationId: state().preparation!.id,
        players: state().currentPlayers.map((p, i) => ({
          member_id: p.member_id,
          team: i < 5 ? 'a' : 'b',
          skill_mode: 'random',
          skill_value: null,
          skill_score: null,
        })),
      })
      act({ kind: 'start', preparationId: state().preparation!.id })
      return state().games.at(-1)!
    }
    start()
    act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId: '', winner: 'a', confirm: true })
    const cancelled = start()
    act({ kind: 'cancel', gameId: cancelled.id })
    start()
    act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId: '', winner: 'b', confirm: true })
    start()
    act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId: '', winner: 'a', confirm: true })
    act({ kind: 'format', roomMode: 'COMPETITIVE', bestOf: 5 })

    render(
      <AppProviders>
        <RoomResultBoard state={state()} streamer={false} />
      </AppProviders>,
    )

    expect(screen.getByText('BO3 · Ván 3')).toBeTruthy()
    const history = screen.getByRole('list', { name: 'Lịch sử từng ván' })
    const items = within(history).getAllByRole('listitem').map(li => li.textContent)
    expect(items).toEqual(['Ván 1Đội Xanh thắng', 'Ván 2Đội Đỏ thắng', 'Ván 3Đội Xanh thắng'])
  })

  it('shows "Chia sẻ ảnh" for an aborted series and keeps AbortError silent', async () => {
    shareMock.mockRejectedValueOnce(new DOMException('User cancelled', 'AbortError'))

    render(
      <AppProviders>
        <RoomResultBoard state={makeState('aborted')} streamer={false} />
      </AppProviders>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ ảnh' }))
    await waitFor(() => expect(shareMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Chia sẻ ảnh' }) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText(/Không tạo được ảnh/)).toBeNull()
  })

  it('shows a short error toast on unexpected failures', async () => {
    shareMock.mockRejectedValueOnce(new Error('Canvas failure'))

    render(
      <AppProviders>
        <RoomResultBoard state={makeState('confirmed')} streamer={false} />
      </AppProviders>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ ảnh' }))
    await screen.findByText('Không tạo được ảnh kết quả. Hãy thử lại.')
  })
})
