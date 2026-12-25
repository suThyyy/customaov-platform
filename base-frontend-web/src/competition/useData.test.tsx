import { act, cleanup, renderHook } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Status = 'connecting' | 'connected' | 'disconnected'
const h = vi.hoisted(() => ({
  refresh: (() => undefined) as (changed?: boolean) => void,
  status: (() => undefined) as (status: Status) => void,
}))
vi.mock('../components/domain/community/useCommunity', () => ({ useCommunityActor: () => null }))
vi.mock('../api/community', () => ({ subscribeCommunity: () => () => undefined }))
vi.mock('../context/AppContext', () => ({ useToast: () => ({ notify: vi.fn() }) }))
vi.mock('./api', () => ({ competition: () => ({}), message: String, subscribeCompetition: () => undefined }))
vi.mock('../api/roomModes', () => ({
  subscribeRoomV2: (_id: string, refresh: typeof h.refresh, status: typeof h.status) => {
    h.refresh = refresh
    h.status = status
    return () => undefined
  },
}))
import { LIVE_DELAY, useData } from './useData'

it('stops recurring reads after a terminal snapshot and keeps manual retry', async () => {
  const loadOnce = vi.fn(async () => ({ terminal: true }))
  const interval = (data: {terminal:boolean}) => data.terminal ? 0 : 30000
  const view = renderHook(() => useData('event:closed', loadOnce, interval))
  await wait(90000)
  expect(loadOnce).toHaveBeenCalledTimes(1)
  await act(async () => view.result.current.reload())
  expect(loadOnce).toHaveBeenCalledTimes(2)
})

const FAST = 4000
let version = 1
const load = vi.fn(async () => ({ version }))
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const event = () => act(async () => { version += 1; h.refresh(true) })
async function open(key = 'room:1') {
  const view = renderHook(() => useData(key, load, FAST, (data) => data.version))
  await act(async () => { h.status('connected'); h.refresh() })
  load.mockClear()
  return view
}
beforeEach(() => { vi.useFakeTimers(); version = 1 })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('keeps the event draft mounted through a network error but clears it on denied access', async () => {
  const fetchDetail = vi.fn(async () => ({version:4}))
  const view = renderHook(() => useData('event:draft', fetchDetail, 0))
  await wait(0)
  fetchDetail.mockRejectedValueOnce(new Error('Failed to fetch'))
  await act(async () => view.result.current.reload())
  expect(view.result.current.data?.version).toBe(4)
  expect(view.result.current.error).toContain('Failed to fetch')
  await act(async () => view.result.current.reload())
  expect(view.result.current.error).toBeUndefined()
  fetchDetail.mockRejectedValueOnce(new Error('NOT_ALLOWED'))
  await act(async () => view.result.current.reload())
  expect(view.result.current.data).toBeUndefined()
})

it('keeps the short interval for someone who is connected but hears nothing', async () => {
  await open()
  await wait(FAST * 5)
  expect(load).toHaveBeenCalledTimes(5)
})

it('reads at once on a realtime change, then only polls as a backup', async () => {
  const { result } = await open()
  await event()
  expect(load).toHaveBeenCalledTimes(1)
  expect(result.current.data).toEqual({ version: 2 })
  load.mockClear()
  await wait(LIVE_DELAY - 1)
  expect(load).not.toHaveBeenCalled()
  await wait(1)
  expect(load).toHaveBeenCalledTimes(1)
})

it('returns to the short interval when realtime drops', async () => {
  await open()
  await event()
  load.mockClear()
  act(() => h.status('disconnected'))
  await wait(FAST * 3)
  expect(load).toHaveBeenCalledTimes(3)
})

it('returns to the short interval when a poll finds a change realtime never announced', async () => {
  await open()
  await event()
  version += 1
  await wait(LIVE_DELAY)
  load.mockClear()
  await wait(FAST * 3)
  expect(load).toHaveBeenCalledTimes(3)
})

it('does not render again when nothing changed', async () => {
  let commits = 0
  load.mockClear()
  const { result } = renderHook(() => {
    useEffect(() => { commits += 1 })
    return useData('event:1', load, FAST)
  })
  await wait(0)
  const before = commits, data = result.current.data
  await wait(FAST * 3)
  expect(load).toHaveBeenCalledTimes(4)
  expect(commits).toBe(before)
  expect(result.current.data).toBe(data)
})
