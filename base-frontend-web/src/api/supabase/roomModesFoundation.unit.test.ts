import { afterEach, describe, expect, it, vi } from 'vitest'
import { readGameRosterSnapshot, readRoomModesCapabilities } from './roomModesFoundation'

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('./client', () => ({ getSupabaseClient: () => ({ rpc: mocks.rpc }) }))
afterEach(() => vi.resetAllMocks())
const caps = () => ({ schema_version: 2, lifecycle_contract_version: 1, room_mode: 'COMPETITIVE',
  game_roster_snapshots: true, v2_mutations_enabled: false, normal_enabled: false,
  between_game_preparation: false, immutable_results_enabled: false, create_best_of: [3, 5, 7],
  planned_best_of: [1, 3, 5, 7], hero_lane_timing: 'post_start_until_result_confirmation', hero_lane_integration_ready: false })
const snapshot = () => ({ game_id: 'game-1', room_id: 'room-1', source_version: 1,
  snapshot_origin: 'legacy_series_backfill', captured_at: '2026-11-30T00:00:00Z',
  players: Array.from({ length: 10 }, (_, i) => ({ game_id: 'game-1', member_id: `m${i}`,
    slot: i + 1, team: i < 5 ? 'a' : 'b', display_name: `Player ${i}`,
    skill_mode: null, skill_value: null, skill_score: null })) })
describe('HUY-31 fail-closed read contracts', () => {
  it('accepts an activated global gate while a historical Room remains v1',async()=>{
    const data={...caps(),normal_enabled:true,between_game_preparation:true,immutable_results_enabled:true,hero_lane_integration_ready:true,create_best_of:[1,3,5,7]}
    mocks.rpc.mockResolvedValue({data,error:null})
    expect((await readRoomModesCapabilities('room-1')).v2_mutations_enabled).toBe(false)
  })
  it('accepts a sealed v2 roster without inventing a legacy Series roster',async()=>{
    const data={...snapshot(),source_version:2,snapshot_origin:'game_start_v2'}
    mocks.rpc.mockResolvedValue({data,error:null})
    expect((await readGameRosterSnapshot('game-1')).source_version).toBe(2)
  })
  it('reads foundation capability without enabling new mutations', async () => {
    mocks.rpc.mockResolvedValue({ data: caps(), error: null })
    expect(await readRoomModesCapabilities('room-1')).toEqual(caps())
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('read_room_capabilities', { p_room_id: 'room-1' })
  })
  it.each(['PGRST202', '42883'])('negotiates legacy only for missing RPC %s', async code => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code, message: 'function read_room_capabilities missing' } })
    expect(await readRoomModesCapabilities()).toMatchObject({ schema_version: 1, lifecycle_contract_version: 1,
      game_roster_snapshots: false, v2_mutations_enabled: false, create_best_of: [3, 5, 7] })
  })
  it.each(['42501', 'NETWORK', 'PGRST301'])('does not hide %s errors with legacy or mock data', async code => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code, message: 'read failed' } })
    await expect(readRoomModesCapabilities()).rejects.toThrow()
  })
  it('does not mistake a broken internal dependency for an absent capability RPC', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42883', message: 'function internal_helper missing' } })
    await expect(readRoomModesCapabilities()).rejects.toThrow()
  })
  it.each([{ ...caps(), v2_mutations_enabled: true }, { ...caps(), lifecycle_contract_version: 2 },
    { ...caps(), create_best_of: [1, 3, 5, 7] }, null])('rejects unsupported capabilities', async data => {
    mocks.rpc.mockResolvedValue({ data, error: null })
    await expect(readRoomModesCapabilities()).rejects.toThrow('chưa tương thích')
  })
  it('returns the per-Game snapshot including unknown historical skill metadata', async () => {
    mocks.rpc.mockResolvedValue({ data: snapshot(), error: null })
    expect(await readGameRosterSnapshot('game-1')).toEqual(snapshot())
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('read_game_roster', { p_game_id: 'game-1' })
  })
  it.each(['wrong-game', 'duplicate-member', 'duplicate-slot', 'invalid-teams', 'missing-player'])('rejects corrupt %s snapshot', async kind => {
    const data = snapshot()
    if (kind === 'wrong-game') data.game_id = 'other'
    if (kind === 'duplicate-member') data.players[1].member_id = data.players[0].member_id
    if (kind === 'duplicate-slot') data.players[1].slot = data.players[0].slot
    if (kind === 'invalid-teams') data.players[0].team = 'b'
    if (kind === 'missing-player') data.players.pop()
    mocks.rpc.mockResolvedValue({ data, error: null })
    await expect(readGameRosterSnapshot('game-1')).rejects.toThrow()
  })
  it('does not fall back to Series roster when Game snapshot read is denied/missing', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied' } })
    await expect(readGameRosterSnapshot('game-1')).rejects.toThrow()
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it('rejects empty IDs before calling Backend', async () => {
    await expect(readGameRosterSnapshot(' ')).rejects.toThrow()
    await expect(readRoomModesCapabilities(' ')).rejects.toThrow()
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})
