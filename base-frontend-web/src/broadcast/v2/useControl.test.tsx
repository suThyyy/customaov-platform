import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BroadcastApi, Command, ControlState, PreviewRequest } from './contract'
import { BroadcastApiError, ERROR_MESSAGES } from './errors'
import { useControl } from './useControl'

function makeControlState(revision: number, grant: string | null = 'g-1'): ControlState {
  return {
    serverNow: '2026-12-24T00:00:00.000Z',
    channel: {
      id: 'ch-1',
      kind: 'room',
      label: 'Phòng 1',
      status: 'active',
      revision,
      grant,
    },
    editing: {
      context: { roomId: 'r-1', gameRef: 's-1:1' },
      roundLabel: 'Vòng 1',
      mode: 'COMPETITIVE',
      bestOf: 3,
      gameNumber: 1,
      teams: {
        a: { label: 'Xanh', wins: 0 },
        b: { label: 'Đỏ', wins: 0 },
      },
      members: [],
      waiting: [],
      result: { context: { roomId: 'r-1', gameRef: 's-1:1' }, gameNumber: 1, status: 'pending' },
      draft: { gameRef: 's-1:1', version: 0, slots: [], updatedAt: null },
    },
    matches: [],
    published: null,
    outputs: [],
  }
}

const samplePublishRequest: PreviewRequest & { sourceVersion: string } = {
  context: { roomId: 'r-1', gameRef: 's-1:1' },
  scene: 'WAITING',
  swapSides: false,
  layoutProfile: 'safe-16x9',
  durationSeconds: null,
  showCountdown: false,
  sourceVersion: 'sv-1',
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('useControl', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('prevents concurrent duplicate publish clicks and retries lost response once with same commandId', async () => {
    const sentCommands: Command[] = []
    let failCount = 0
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1)),
      readControl: vi.fn(async () => makeControlState(1)),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(async (_ch, cmd) => {
        sentCommands.push(cmd)
        if (failCount === 0) {
          failCount++
          throw new Error('network timeout')
        }
        return makeControlState(2)
      }),
    }

    let idSeq = 0
    const { result } = renderHook(() =>
      useControl({ api, target: { roomId: 'r-1' }, uuid: () => `cmd-${++idSeq}` }),
    )
    await flush()

    let p1!: Promise<ControlState | null>
    let p2!: Promise<ControlState | null>
    await act(async () => {
      p1 = result.current.publish(samplePublishRequest)
      // Second click while first is still pending -> ignored
      p2 = result.current.publish(samplePublishRequest)
      await Promise.all([p1, p2])
    })

    expect(sentCommands).toHaveLength(2)
    expect(sentCommands[0].commandId).toBe('cmd-1')
    expect(sentCommands[1].commandId).toBe('cmd-1')
    expect(result.current.state?.channel.revision).toBe(2)
  })

  it('sends HIDE immediately while PUBLISH is pending, cancels PUBLISH retry, and blocks stale response', async () => {
    let rejectPublish!: (err: Error) => void
    const commands: Command[] = []
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1)),
      readControl: vi.fn(async () => makeControlState(1)),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn((_ch, cmd) => {
        commands.push(cmd)
        if (cmd.action === 'PUBLISH') {
          return new Promise<ControlState>((_res, rej) => {
            rejectPublish = rej
          })
        }
        return Promise.resolve(makeControlState(3))
      }),
    }

    let seq = 0
    const { result } = renderHook(() =>
      useControl({ api, target: { roomId: 'r-1' }, uuid: () => `id-${++seq}` }),
    )
    await flush()

    let pubPromise!: Promise<ControlState | null>
    act(() => {
      pubPromise = result.current.publish(samplePublishRequest)
    })

    await act(async () => {
      const hideRes = await result.current.hide()
      expect(hideRes?.channel.revision).toBe(3)
    })

    // Pending PUBLISH fails later -> must NOT retry because HIDE intervened
    await act(async () => {
      rejectPublish(new Error('lost'))
      await pubPromise
    })

    expect(commands.map((c) => c.action)).toEqual(['PUBLISH', 'HIDE'])
    expect(result.current.state?.channel.revision).toBe(3)
  })

  it('ignores stale readControl responses and maps domain error codes to Vietnamese', async () => {
    let resolveSlowRead!: (s: ControlState) => void
    let readCount = 0
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(2)),
      readControl: vi.fn(() => {
        readCount += 1
        if (readCount === 1) {
          return new Promise<ControlState>((r) => {
            resolveSlowRead = r
          })
        }
        return Promise.resolve(makeControlState(4))
      }),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(async () => makeControlState(4)),
    }

    const { result } = renderHook(() => useControl({ api, target: { roomId: 'r-1' } }))
    await flush()

    let slowPromise!: Promise<ControlState | null>
    act(() => {
      slowPromise = result.current.refresh()
    })

    await act(async () => {
      await result.current.hide()
    })
    expect(result.current.state?.channel.revision).toBe(4)

    await act(async () => {
      resolveSlowRead(makeControlState(2))
      await slowPromise
    })
    expect(result.current.state?.channel.revision).toBe(4)

    // Domain error mapping
    vi.mocked(api.command).mockRejectedValueOnce(new BroadcastApiError('SOURCE_CHANGED'))
    await act(async () => {
      await result.current.publish(samplePublishRequest)
    })
    expect(result.current.errorCode).toBe('SOURCE_CHANGED')
    expect(result.current.error).toBe(ERROR_MESSAGES.SOURCE_CHANGED)
  })

  it('polls every 3s only when visible and pauses when hidden', async () => {
    let visible: DocumentVisibilityState = 'visible'
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visible,
    })

    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1)),
      readControl: vi.fn(async () => makeControlState(1)),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(),
    }

    const { unmount } = renderHook(() => useControl({ api, target: { roomId: 'r-1' } }))
    await flush()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(api.readControl).toHaveBeenCalledTimes(1)

    visible = 'hidden'
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(9000)
    })
    expect(api.readControl).toHaveBeenCalledTimes(1)

    unmount()
  })
})
