import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const capabilities = {
  schema_version: 2, lifecycle_contract_version: 2, room_mode: null, game_roster_snapshots: true, v2_mutations_enabled: true,
  normal_enabled: true, between_game_preparation: true, immutable_results_enabled: true, create_best_of: [1, 3, 5, 7],
  planned_best_of: [1, 3, 5, 7], hero_lane_timing: 'post_start_until_result_confirmation', hero_lane_integration_ready: true,
}
const row = (n: number, play_style = 'fun') => ({
  room_id: `r${n}`, room_name: `Kèo ${n}`, room_mode: 'NORMAL', best_of: null, play_style, allocation_mode: 'random',
  invite_code: `code-${n}`, host_name: 'Linh', member_count: 3, round_state: 'idle', is_member: false,
})
const missing = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.discover_rooms_page_v2(p_limit, p_offset, p_query, p_style) in the schema cache' } }
const rpc = vi.fn()

async function adapter() {
  vi.resetModules() // the missing-function answer is remembered for the life of the page
  const { setSupabaseClientForUnitTests } = await import('./client')
  setSupabaseClientForUnitTests({ auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) }, rpc } as unknown as SupabaseClient)
  return (await import('./index')).supabaseRoomsAdapter
}
const answer = (replies: Record<string, unknown>) => rpc.mockImplementation(async (name: string) => replies[name])
const called = (name: string) => rpc.mock.calls.filter(call => call[0] === name)

beforeEach(() => { rpc.mockReset() })
afterEach(() => { vi.resetModules() })

it('asks the server for one page with the filters', async () => {
  answer({ read_room_capabilities: { data: capabilities, error: null }, discover_rooms_page_v2: { data: { items: [row(11)], total: 21 }, error: null } })
  const page = await (await adapter()).page({ q: 'kèo', mode: 'friendly', page: 2, pageSize: 10 })
  expect(called('discover_rooms_page_v2')).toEqual([['discover_rooms_page_v2', { p_query: 'kèo', p_style: 'fun', p_limit: 10, p_offset: 10 }]])
  expect(page).toMatchObject({ total: 21, page: 2, pageSize: 10 })
  expect(page.items[0]).toMatchObject({ id: 'r11', title: 'Kèo 11', playerCount: 3, status: 'waiting' })
  expect(called('discover_rooms_v2')).toHaveLength(0)
})

it('pages the full list itself until migration 33 is applied, and asks only once', async () => {
  const rows = Array.from({ length: 12 }, (_, i) => row(i + 1, i % 2 ? 'tryhard' : 'fun'))
  answer({ read_room_capabilities: { data: capabilities, error: null }, discover_rooms_page_v2: missing, discover_rooms_v2: { data: rows, error: null } })
  const rooms = await adapter()
  const second = await rooms.page({ page: 2, pageSize: 10 })
  expect([second.total, second.items.map(r => r.id)]).toEqual([12, ['r11', 'r12']])
  expect((await rooms.page({ mode: 'normal', page: 1, pageSize: 10 })).total).toBe(6)
  expect((await rooms.page({ q: 'KÈO 12', page: 1, pageSize: 10 })).items.map(r => r.id)).toEqual(['r12'])
  expect(called('discover_rooms_page_v2')).toHaveLength(1)
})

it('shows other server errors instead of falling back', async () => {
  answer({ read_room_capabilities: { data: capabilities, error: null }, discover_rooms_page_v2: { data: null, error: { code: '42501', message: 'Permanent account required' } } })
  await expect((await adapter()).page({ page: 1, pageSize: 10 })).rejects.toMatchObject({ name: 'RoomMutationError' })
  expect(called('discover_rooms_v2')).toHaveLength(0)
})
