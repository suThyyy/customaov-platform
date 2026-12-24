import { describe, expect, it } from 'vitest'
import { changeRoomModesDemo, createRoomModesDemo, emptyRoomModesDemo } from '../../../mocks/roomModes'
import type { RoomV2Action, RoomV2Actor } from '../../../api/roomModesTypes'
import { laneLabel, LANES, missingDeclarations, previousLanesOf, roomStepOf } from './roomFlow'

const owner: RoomV2Actor = { id: 'owner', role: 'admin' }
function fixture(bestOf: 3 | null = 3) {
  let store = createRoomModesDemo(emptyRoomModesDemo(), owner, { name: 'Phòng thử', roomMode: bestOf ? 'COMPETITIVE' : 'NORMAL', bestOf, access: 'private', playStyle: 'fun', splitTool: 'random' }, 'room')
  const state = () => store.rooms.room
  const act = (action: RoomV2Action) => { store = changeRoomModesDemo(store, owner, 'room', state().version, crypto.randomUUID(), action) }
  for (let i = 1; i < 10; i++) act({ kind: 'add', name: `P${i}` })
  const start = () => {
    if (!state().preparation) act({ kind: 'prepare' })
    act({ kind: 'lineup', preparationId: state().preparation!.id, players: state().currentPlayers.map((p, i) => ({ member_id: p.member_id, team: i < 5 ? 'a' : 'b', skill_mode: 'random', skill_value: null, skill_score: null })) })
    act({ kind: 'start', preparationId: state().preparation!.id })
    return state().games.at(-1)!
  }
  const confirm = () => act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId: '', winner: 'a', confirm: true })
  return { state, act, start, confirm }
}

it('uses one set of lane names', () => {
  expect(LANES.map(([, label]) => label)).toEqual(['Caesar', 'Rừng', 'Giữa', 'Rồng', 'Trợ thủ'])
  expect([laneLabel('adc'), laneLabel(null)]).toEqual(['Rồng', ''])
})

it('counts players who still need a declaration, but not in an empty lineup', () => {
  expect(missingDeclarations([])).toBe(0)
  expect(missingDeclarations([{ member_id: '1', hero: null, lane: null }])).toBe(0)
  expect(missingDeclarations([{ member_id: '1', hero: 'Yorn', lane: 'adc' }, { member_id: '2', hero: 'Aya', lane: null }])).toBe(9)
  expect(missingDeclarations(Array.from({ length: 10 }, (_, i) => ({ member_id: String(i), hero: 'Yorn', lane: 'adc' as const })))).toBe(0)
})

describe('previousLanesOf', () => {
  it('reads the last finished game of the series and skips cancelled games', () => {
    const f = fixture(), first = f.start(), member = f.state().gamePlayers[0].member_id
    expect(previousLanesOf(f.state(), first.id)).toEqual({})
    f.act({ kind: 'assign', gameId: first.id, mode: 'automatic' }); f.confirm()
    const cancelled = f.start()
    f.act({ kind: 'assign', gameId: cancelled.id, mode: 'manual', players: [{ member_id: member, hero: null, lane: 'support' }] })
    f.act({ kind: 'cancel', gameId: cancelled.id })
    const next = f.start(), lanes = previousLanesOf(f.state(), next.id)
    expect(Object.keys(lanes)).toHaveLength(10)
    expect(lanes[member]).toBe('top')
  })
  it('does not carry lanes between single games', () => {
    const f = fixture(null), first = f.start()
    f.act({ kind: 'assign', gameId: first.id, mode: 'automatic' }); f.confirm()
    f.act({ kind: 'rotate', gameId: first.id, action: 'keep' })
    expect(previousLanesOf(f.state(), f.start().id)).toEqual({})
  })
})

describe('roomStepOf', () => {
  it('follows a BO3 room from gathering to the next game', () => {
    const f = fixture(), step = (entering = false) => roomStepOf(f.state(), entering)
    expect(step()).toBe('waiting')
    f.act({ kind: 'prepare' }); expect(step()).toBe('waiting')
    f.start(); expect([step(), step(true)]).toEqual(['playing', 'entering-result'])
    // The result form may still be open for a moment after the result is saved.
    f.confirm(); expect([step(true), step()]).toEqual(['result-saved', 'result-saved'])
    f.act({ kind: 'prepare' }); expect(step()).toBe('waiting')
  })
  it('goes back to waiting after a cancelled game or a stopped series, and has no step once closed', () => {
    const f = fixture(), game = f.start()
    f.act({ kind: 'cancel', gameId: game.id }); expect(roomStepOf(f.state(), false)).toBe('waiting')
    f.start(); f.confirm(); f.act({ kind: 'abort' }); expect(roomStepOf(f.state(), false)).toBe('waiting')
    f.act({ kind: 'close' }); expect(roomStepOf(f.state(), false)).toBeUndefined()
  })
})
