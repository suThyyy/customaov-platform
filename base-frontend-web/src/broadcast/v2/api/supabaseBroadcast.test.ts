import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setSupabaseClientForUnitTests } from '../../../api/supabase/client'
import { SCHEMA_VERSION } from '../contract'
import { BroadcastApiError } from '../errors'
import { createSupabaseBroadcast } from './supabaseBroadcast'

function sampleControlState() {
  return {
    serverNow: '2026-12-24T00:00:00.000Z',
    channel: {
      id: 'ch-sb',
      kind: 'room',
      label: 'Phòng Supabase',
      status: 'active',
      revision: 1,
      grant: null,
    },
    editing: null,
    matches: [],
    published: null,
    outputs: [],
  }
}

describe('supabaseBroadcast', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key')
  })

  afterEach(() => {
    setSupabaseClientForUnitTests(null)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('calls the 5 control RPCs and maps RPC errors to BroadcastApiError', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: sampleControlState(), error: null })
    setSupabaseClientForUnitTests({ rpc } as never)

    const api = createSupabaseBroadcast()
    await api.open({ roomId: 'room-1' })
    expect(rpc).toHaveBeenCalledWith('open_broadcast_v2', { p_room: 'room-1', p_tournament: null })

    await api.readControl('ch-sb', 'room-2')
    expect(rpc).toHaveBeenCalledWith('read_broadcast_control_v2', { p_channel: 'ch-sb', p_room: 'room-2' })

    rpc.mockResolvedValueOnce({
      data: { sourceVersion: 'sv-1', content: null, errors: [], warnings: [] },
      error: null,
    })
    const previewReq = {
      context: { roomId: 'room-2', gameRef: 's-1:1' },
      scene: 'WAITING' as const,
      swapSides: false,
      layoutProfile: 'safe-16x9' as const,
      durationSeconds: null,
      showCountdown: false,
    }
    await api.preview('ch-sb', previewReq)
    expect(rpc).toHaveBeenCalledWith('preview_broadcast_v2', { p_channel: 'ch-sb', p_request: previewReq })

    rpc.mockResolvedValueOnce({
      data: { gameRef: 's-1:1', version: 1, slots: [], updatedAt: '2026-12-24T00:00:00.000Z' },
      error: null,
    })
    await api.saveDraft('ch-sb', { gameRef: 's-1:1', version: 0, slots: [] })
    expect(rpc).toHaveBeenCalledWith('save_broadcast_draft_v2', {
      p_channel: 'ch-sb',
      p_draft: { gameRef: 's-1:1', version: 0, slots: [] },
    })

    rpc.mockResolvedValueOnce({ data: sampleControlState(), error: null })
    await api.command('ch-sb', { action: 'HIDE', commandId: 'c0', expectedRevision: 0 })
    expect(rpc).toHaveBeenCalledWith('command_broadcast_v2', {
      p_channel: 'ch-sb',
      p_command: { action: 'HIDE', commandId: 'c0', expectedRevision: 0 },
    })

    rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'REVISION_CONFLICT', details: '{"revision":7}' },
    })
    await expect(
      api.command('ch-sb', { action: 'HIDE', commandId: 'c1', expectedRevision: 1 }),
    ).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
      detail: { revision: 7 },
    } satisfies Partial<BroadcastApiError>)
  })

  it('reads output via anonymous fetch with no-store, credentials omit, and no auth header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'unchanged',
        schemaVersion: SCHEMA_VERSION,
        revision: 3,
        serverNow: '2026-12-24T00:00:01.000Z',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const api = createSupabaseBroadcast()
    const env = await api.read(
      '11111111-1111-4111-8111-111111111111',
      3,
      { clientId: 'c-1', renderedRevision: 3, state: 'rendered' },
      new AbortController().signal,
    )

    expect(env.status).toBe('unchanged')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://example.supabase.co/rest/v1/rpc/read_broadcast_output_v2')
    expect(init.cache).toBe('no-store')
    expect(init.credentials).toBe('omit')
    expect(init.referrerPolicy).toBe('no-referrer')
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
    expect((init.headers as Record<string, string>).apikey).toBe('anon-test-key')
  })
})
