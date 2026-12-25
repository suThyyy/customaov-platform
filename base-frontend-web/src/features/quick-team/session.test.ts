import { beforeEach, expect, it, vi } from 'vitest'
import { emptyPlayers, generate } from './model'
import { loadSession, saveSession, SESSION_KEY, type QuickSession } from './session'

beforeEach(() => sessionStorage.clear())

const players = emptyPlayers().map((p, i) => ({ ...p, name: `Bạn ${i + 1}` }))
const lineup = { result: generate(players, 'random'), manual: false, stale: false }
const session: QuickSession = { players, mode: 'random', view: 'result', lineup, previous: { ...lineup, manual: true } }

it('restores exactly what was saved', () => {
  saveSession(session)
  expect(loadSession()).toEqual(session)
})

it('removes the record once the list is empty', () => {
  saveSession(session)
  saveSession({ players: emptyPlayers(), mode: 'random', view: 'list', lineup: null, previous: null })
  expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
})

it.each([
  ['broken JSON', '{'],
  ['an unknown mode', JSON.stringify({ ...session, mode: 'mam' })],
  ['the wrong number of players', JSON.stringify({ ...session, players: players.slice(1) })],
  ['a malformed player', JSON.stringify({ ...session, players: [{ id: 'quick-1' }, ...players.slice(1)] })],
])('ignores %s', (_, raw) => {
  sessionStorage.setItem(SESSION_KEY, raw)
  expect(loadSession()).toBeNull()
})

it('keeps the names but drops a malformed lineup', () => {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, lineup: { ...lineup, result: { mode: 'random', teamA: [], teamB: [] } } }))
  expect(loadSession()).toEqual({ ...session, view: 'list', lineup: null, previous: null })
})

it('does not throw when storage is blocked', () => {
  const blocked = () => { throw new Error('blocked') }
  vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
  expect(loadSession()).toBeNull()
  expect(() => saveSession(session)).not.toThrow()
  vi.unstubAllGlobals()
})
