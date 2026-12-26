import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AVATAR_UPLOAD_PATTERN } from '@customaov/contracts'
import { setSupabaseClientForUnitTests } from './client'
import { mapSupabaseProfile, supabaseProfileAdapter } from './profile'
import type { GameProfileRow, MyGameLinkRow, ProfileRow } from './types'

const account: ProfileRow = { id: 'u1', role: 'player', display_name: 'An', avatar_url: null, bio: 'Xin chào', created_at: '2026-01-01' }
const game: GameProfileRow = { id: 'g1', user_id: 'u1', ingame_name: 'AnGame', current_tier: '3', current_rank: 'Cao thủ', main_roles: [], system_mmr: 1000, created_at: '2026-01-01' }
const gameLink: MyGameLinkRow = { uid: '123', worldId: 1011, ingameName: 'AnGame', linkedAt: '2026-01-01T00:00:00Z', changeAvailableAt: '2026-01-16T00:00:00Z', canChangeUid: false, verified: false }

afterEach(() => setSupabaseClientForUnitTests(null))

describe('Supabase profile adapter (unit)', () => {
  it('map profiles + game link mà không bịa thống kê', () => {
    const result = mapSupabaseProfile(account, game, 'u1', gameLink)
    expect(result.player.name).toBe('An')
    expect(result.uid).toBe('123')
    expect(result.hasGameData).toBe(false)
    expect(result.history).toEqual([])
    expect(result.achievements).toEqual([])
  })

  it('map được khi thiếu game profile/link', () => {
    expect(mapSupabaseProfile(account, null, 'u1', null)).toMatchObject({ uid: 'Chưa liên kết', playerBadge: 'Chưa có hạng' })
  })

  it('khách/anonymous không gọi read_my_game_link và bị chặn AUTH_REQUIRED', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } })
    const from = vi.fn()
    const client = {
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'anon-1', is_anonymous: true } } }, error: null }) },
      from,
      rpc,
    } as unknown as SupabaseClient
    setSupabaseClientForUnitTests(client)
    await expect(supabaseProfileAdapter.load()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })
    expect(rpc).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })

  it('không có session thì load() không gọi read_my_game_link', async () => {
    const rpc = vi.fn()
    const from = vi.fn()
    const client = {
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }) },
      from,
      rpc,
    } as unknown as SupabaseClient
    setSupabaseClientForUnitTests(client)
    await expect(supabaseProfileAdapter.load()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('chỉ update cột profile được policy cho phép và đổi UID qua RPC set_my_game_link', async () => {
    const single = vi.fn().mockResolvedValue({ data: account, error: null })
    const updateQuery = { eq: vi.fn(() => updateQuery), select: vi.fn(() => updateQuery), single }
    const update = vi.fn(() => updateQuery)
    const client = {
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'u1' } } }, error: null }) },
      from: vi.fn(() => ({ update })),
      rpc: vi.fn().mockResolvedValue({ data: gameLink, error: null }),
    } as unknown as SupabaseClient
    setSupabaseClientForUnitTests(client)
    await supabaseProfileAdapter.update({ displayName: 'Mới', bio: 'Bio', bioExtra: 'không có cột', avatarUrl: null })
    expect(update).toHaveBeenCalledWith({ display_name: 'Mới', avatar_url: null, bio: 'Bio' })
    await supabaseProfileAdapter.requestGameUidChange!({ worldId: 1011, uid: ' 999 ', ingameName: ' Ten ' })
    expect(client.rpc).toHaveBeenCalledWith('set_my_game_link', { p_world: 1011, p_uid: '999', p_ingame_name: 'Ten' })
  })

  it('tải avatar vào thư mục của mình, giữ ảnh đang dùng cho tới khi lưu xong', async () => {
    const id = '00000000-0000-4000-8000-000000000001', saved = `upload:${id}/a.jpg`
    const remove = vi.fn().mockResolvedValue({ error: null })
    const upload = vi.fn().mockResolvedValue({ error: null })
    const list = vi.fn().mockResolvedValue({ data: [{ name: 'a.jpg' }, { name: 'thua.jpg' }], error: null })
    const read = { eq: () => read, maybeSingle: vi.fn().mockResolvedValue({ data: { avatar_url: saved }, error: null }) }
    const eq = vi.fn().mockResolvedValue({ error: null })
    setSupabaseClientForUnitTests({
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id } } }, error: null }) },
      from: vi.fn(() => ({ select: () => read, update: () => ({ eq }) })),
      storage: { from: () => ({ list, remove, upload }) },
    } as unknown as SupabaseClient)
    const image = new Blob(['x'], { type: 'image/jpeg' })
    const code = await supabaseProfileAdapter.uploadAvatar(image)
    expect(code).toMatch(AVATAR_UPLOAD_PATTERN)
    expect(upload).toHaveBeenCalledWith(code.slice(7), image, expect.objectContaining({ contentType: 'image/jpeg' }))
    expect(remove).toHaveBeenLastCalledWith([`${id}/thua.jpg`])

    await supabaseProfileAdapter.update({ displayName: 'An' })
    expect(remove).toHaveBeenCalledTimes(1)
    await supabaseProfileAdapter.update({ avatarUrl: code })
    expect(remove).toHaveBeenLastCalledWith([`${id}/a.jpg`, `${id}/thua.jpg`])
    remove.mockRejectedValueOnce(new Error('mất mạng'))
    await expect(supabaseProfileAdapter.update({ avatarUrl: null })).resolves.toBeUndefined()

    upload.mockResolvedValueOnce({ error: { message: 'row-level security' } })
    await expect(supabaseProfileAdapter.uploadAvatar(image)).rejects.toThrow('Không tải được ảnh lên')
  })
})
