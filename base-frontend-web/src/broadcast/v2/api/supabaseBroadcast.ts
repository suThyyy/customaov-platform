import { getSupabaseClient } from '../../../api/supabase/client'
import type {
  BroadcastApi,
  OutputAck,
  OutputEnvelope,
  OutputTransport,
} from '../contract'
import { parseSupabaseBroadcastError } from '../errors'
import {
  parseControlState,
  parseLineupDraft,
  parseOutputEnvelope,
  parsePreviewResult,
} from '../parse'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const OUTPUT_FETCH_TIMEOUT_MS = 4000

function createCombinedSignal(parent: AbortSignal, timeoutMs: number): {
  signal: AbortSignal
  cleanup: () => void
} {
  const controller = new AbortController()
  const onAbort = () => controller.abort(parent.reason)
  if (parent.aborted) {
    controller.abort(parent.reason)
    return { signal: controller.signal, cleanup: () => {} }
  }
  parent.addEventListener('abort', onAbort, { once: true })
  const timer = globalThis.setTimeout(() => {
    controller.abort(new DOMException('Timeout', 'TimeoutError'))
  }, timeoutMs)
  return {
    signal: controller.signal,
    cleanup: () => {
      globalThis.clearTimeout(timer)
      parent.removeEventListener('abort', onAbort)
    },
  }
}

export function createSupabaseBroadcast(): BroadcastApi & OutputTransport {
  async function callRpc<T>(
    fnName: string,
    params: Record<string, unknown>,
    parse: (raw: unknown) => T,
  ): Promise<T> {
    const { data, error } = await getSupabaseClient().rpc(fnName, params)
    if (error) throw parseSupabaseBroadcastError(error)
    return parse(data)
  }

  return {
    open(target) {
      return callRpc(
        'open_broadcast_v2',
        {
          p_room: 'roomId' in target ? target.roomId : null,
          p_tournament: 'tournamentId' in target ? target.tournamentId : null,
        },
        parseControlState,
      )
    },

    readControl(channelId, roomId) {
      return callRpc(
        'read_broadcast_control_v2',
        { p_channel: channelId, p_room: roomId },
        parseControlState,
      )
    },

    preview(channelId, request) {
      return callRpc(
        'preview_broadcast_v2',
        { p_channel: channelId, p_request: request },
        parsePreviewResult,
      )
    },

    saveDraft(channelId, draft) {
      return callRpc(
        'save_broadcast_draft_v2',
        { p_channel: channelId, p_draft: draft },
        parseLineupDraft,
      )
    },

    command(channelId, command) {
      return callRpc(
        'command_broadcast_v2',
        { p_channel: channelId, p_command: command },
        parseControlState,
      )
    },

    async read(
      grant: string,
      knownRevision: number,
      ack: OutputAck | null,
      signal: AbortSignal,
    ): Promise<OutputEnvelope> {
      if (signal.aborted) {
        throw new DOMException('Aborted', 'AbortError')
      }
      if (!UUID_RE.test(grant)) {
        return { status: 'revoked' }
      }
      const url = import.meta.env.VITE_SUPABASE_URL?.trim()
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
      if (!url || !anonKey) {
        throw new Error('Thiếu cấu hình Supabase.')
      }

      const { signal: combinedSignal, cleanup } = createCombinedSignal(signal, OUTPUT_FETCH_TIMEOUT_MS)
      try {
        const res = await fetch(`${url}/rest/v1/rpc/read_broadcast_output_v2`, {
          method: 'POST',
          cache: 'no-store',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: combinedSignal,
          headers: {
            apikey: anonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_grant: grant,
            p_known_revision: knownRevision,
            p_ack: ack,
          }),
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const json: unknown = await res.json()
        return parseOutputEnvelope(json)
      } finally {
        cleanup()
      }
    },
  }
}
