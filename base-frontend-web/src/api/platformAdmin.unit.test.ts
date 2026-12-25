import { beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, remove, heroes } = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn(), heroes: [] as string[] }))
vi.mock('./source', () => ({ DATA_SOURCE: 'supabase' }))
vi.mock('./supabase/client', () => ({ getSupabaseClient: () => ({ rpc, storage: { from: () => ({ remove }) }, from: () => ({ select: () => ({ order: () => ({ returns: async () => ({ data: heroes.map(hero => ({ hero })), error: null }) }) }) }) }) }))
import { adminErrorText, platformAdmin as admin } from './platformAdmin'
import { readCommunityLock, readInbox, readPublicAsset, readPublicConfig, reportContent } from './platformPublic'
import { DEFAULTS } from '../platform/config'

const answer = (error: { code?: string; message?: string; details?: string } | null, data: unknown = null, status = error ? 400 : 200) => rpc.mockResolvedValueOnce({ data, error, status })
beforeEach(() => { rpc.mockReset(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('Supabase calls', () => {
  it('sends what the contract names', async () => {
    answer(null); await admin.setRole('u', 'user', 'admin', 'Lý do')
    expect(rpc).toHaveBeenLastCalledWith('set_platform_role', { p_target: 'u', p_expected_role: 'user', p_role: 'admin', p_reason: 'Lý do' })
    answer(null, 4); expect(await admin.applyConfig('settings', 3, DEFAULTS.settings, 'Lý do')).toBe(4)
    expect(rpc).toHaveBeenLastCalledWith('apply_app_config', { p_key: 'settings', p_expected_version: 3, p_value: DEFAULTS.settings, p_reason: 'Lý do' })
  })
  it('deletes the picture file before clearing the profile', async () => {
    const id = '00000000-0000-4000-8000-000000000001', path = `${id}/00000000-0000-4000-8000-000000000002.jpg`
    remove.mockImplementation(async () => { expect(rpc).not.toHaveBeenCalled(); return { data: [], error: null } })
    answer(null); await admin.removeAvatar(id, 'upload:' + path, 'Lý do')
    expect(remove).toHaveBeenCalledWith([path])
    expect(rpc).toHaveBeenLastCalledWith('remove_account_avatar', { p_target: id, p_expected: 'upload:' + path, p_reason: 'Lý do' })
    remove.mockReset()
    await expect(admin.removeAvatar(id, 'avatar:tuong-murad', 'Lý do')).rejects.toMatchObject({ code: 'invalid_input' })
    expect(remove).not.toHaveBeenCalled()
  })
  it('rebuilds the base heroes from the visible list and the catalogue', async () => {
    heroes.push('Krixi', 'Tướng Khác')
    answer(null, { value: { ...DEFAULTS.catalog, off: ['Violet', 'Tướng Mới'], add: [{ name: 'Tướng Mới', role: 'Xạ thủ' }, { name: 'Tướng Khác', role: 'Xạ thủ' }] } })
    expect(await admin.baseHeroes()).toEqual(['Krixi', 'Violet'])
  })
  it.each([
    [{ code: 'PGRST202' }, 404, 'not_ready'], [{ code: 'PGRST301' }, 401, 'not_authenticated'], [{ message: 'x' }, 401, 'not_authenticated'], [{ message: 'TypeError: Failed to fetch' }, 0, 'network'], [{ code: 'P0001', message: 'role_changed' }, 400, 'role_changed'],
  ])('maps %o to a known code', async (error, status, code) => {
    answer(error, null, status)
    await expect(admin.overview()).rejects.toMatchObject({ code })
  })
  it('treats a thrown request as a lost connection, never as success', async () => {
    rpc.mockRejectedValueOnce(new Error('offline'))
    await expect(admin.closeRoom('r', 'Lý do')).rejects.toMatchObject({ code: 'network' })
  })
  it('tells the page when the role or the second factor is gone', async () => {
    const heard: string[] = [], hear = (e: Event) => heard.push(e.type)
    for (const name of ['customaov:permission-denied', 'customaov:mfa-required']) window.addEventListener(name, hear, { once: true })
    answer({ code: '42501', message: 'not_super_admin' }); await expect(admin.overview()).rejects.toThrow()
    answer({ code: '42501', message: 'mfa_required' }); await expect(admin.overview()).rejects.toThrow()
    expect(heard).toEqual(['customaov:permission-denied', 'customaov:mfa-required'])
  })
  it('never shows a raw server message', () => {
    expect(adminErrorText(new Error('duplicate key value violates unique constraint'))).toBe('Không thực hiện được. Hãy thử lại.')
    expect(adminErrorText(new Error('constructor'))).toBe('Không thực hiện được. Hãy thử lại.')
    expect(adminErrorText(new Error('maintenance'))).toContain('bảo trì')
  })
})

describe('public reads', () => {
  it('stays quiet while the server has no platform migrations', async () => {
    answer({ code: 'PGRST202' }); expect(await readInbox()).toBeNull()
    answer({ code: 'PGRST202' }); expect(await readCommunityLock('c')).toBeNull()
    answer({ code: 'PGRST202' }); await expect(reportContent('comment', 'c', 'x')).rejects.toThrow('not_ready')
  })
  it('reads the published configuration without a session and refuses other image types', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.invalid'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public')
    const fetch = vi.fn().mockImplementation(async () => Response.json({ settings: { version: 2, value: DEFAULTS.settings } }))
    vi.stubGlobal('fetch', fetch)
    expect(await readPublicConfig()).toEqual({ settings: DEFAULTS.settings })
    expect(fetch.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
    fetch.mockImplementation(async () => Response.json({ mime: 'image/svg+xml', base64: 'PHN2Zz4=' }))
    expect(await readPublicAsset('x')).toBeNull()
    fetch.mockImplementation(async () => new Response('', { status: 500 }))
    await expect(readPublicConfig()).rejects.toThrow()
  })
})
