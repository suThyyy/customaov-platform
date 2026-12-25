import { describe, expect, it } from 'vitest'
import type { RoomV2Action, RoomV2Actor } from '../../../api/roomModesTypes'
import { changeRoomModesDemo, createRoomModesDemo, emptyRoomModesDemo, roomModesHistory } from '../../../mocks/roomModes'
import { stateAfterGame } from './historyResult'
import { buildResultCard } from './resultImage'

const HOST: RoomV2Actor = { id: 'host', role: 'admin' }
const ROOM = 'room-1'

function playSeries(winners: ('a' | 'b')[]) {
  let store = createRoomModesDemo(emptyRoomModesDemo(), HOST, {
    name: 'Phòng thử', roomMode: 'COMPETITIVE', bestOf: 3, access: 'private', playStyle: 'fun', splitTool: 'random',
  }, ROOM)
  const state = () => store.rooms[ROOM]
  const act = (action: RoomV2Action) => {
    store = changeRoomModesDemo(store, HOST, ROOM, state().version, crypto.randomUUID(), action)
  }
  for (let i = 1; i < 10; i += 1) act({ kind: 'add', name: `Người ${i}` })
  for (const winner of winners) {
    if (!state().preparation) act({ kind: 'prepare' })
    act({
      kind: 'lineup',
      preparationId: state().preparation!.id,
      players: state().currentPlayers.map((p, i) => ({
        member_id: p.member_id, team: i < 5 ? 'a' : 'b', skill_mode: 'random', skill_value: null, skill_score: null,
      })),
    })
    act({ kind: 'start', preparationId: state().preparation!.id })
    act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId: '', winner, confirm: true })
  }
  const history = roomModesHistory(store, ROOM)
  const cardOf = (gameNo: number) => {
    const detail = store.history[history.find(row => row.game_no === gameNo)!.id]
    const past = stateAfterGame(state(), detail, history)
    return past && buildResultCard(past)
  }
  return { state, store, history, cardOf }
}

describe('stateAfterGame', () => {
  it('shows each older game with the score at that moment', () => {
    const { cardOf } = playSeries(['a', 'b', 'a'])
    expect(cardOf(1)).toMatchObject({ gameNo: 1, winner: 'a', final: false, seriesScore: { blue: 1, red: 0 } })
    expect(cardOf(2)).toMatchObject({ gameNo: 2, winner: 'b', final: false, seriesScore: { blue: 1, red: 1 } })
    expect(cardOf(3)).toMatchObject({ gameNo: 3, winner: 'a', final: true, seriesScore: { blue: 2, red: 1 } })
    expect(cardOf(1)!.teams.blue.players).toHaveLength(5)
  })

  it('gives nothing when earlier games of the series may be cut off', () => {
    const { state, store, history } = playSeries(['a', 'b'])
    const detail = store.history[history[0].id]
    const cut = [history[0], ...Array.from({ length: 49 }, () => ({ ...history[0], series_id: 'other' }))]
    expect(stateAfterGame(state(), detail, cut)).toBeNull()
    expect(stateAfterGame(state(), detail, history)).not.toBeNull()
  })
})
