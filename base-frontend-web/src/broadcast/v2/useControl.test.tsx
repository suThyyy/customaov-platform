import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BroadcastApi, Command, ControlState, PreviewRequest } from './contract'
import { BroadcastApiError, ERROR_MESSAGES } from './errors'
import { useControl } from './useControl'

function makeControlState(
  revision: number,
  grant: string | null = 'g-1',
  roomId = 'r-1',
  draftVersion = 0,
): ControlState {
  return {
    serverNow: '2026-12-24T00:00:00.000Z',
    channel: {
      id: 'ch-1',
      kind: 'tournament',
      label: 'Giải 1',
      status: 'active',
      revision,
      grant,
    },
    editing: {
      context: { roomId, gameRef: `${roomId}:s-1:1` },
      roundLabel: 'Vòng 1',
      mode: 'COMPETITIVE',
      bestOf: 3,
      gameNumber: 1,
      teams: {
        a: { label: `Xanh ${roomId}`, wins: 0 },
        b: { label: `Đỏ ${roomId}`, wins: 0 },
      },
      members: [],
      waiting: [],
      result: { context: { roomId, gameRef: `${roomId}:s-1:1` }, gameNumber: 1, status: 'pending' },
      draft: { gameRef: `${roomId}:s-1:1`, version: draftVersion, slots: [], updatedAt: null },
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

  it('does not overwrite editing with room A when late room A response arrives after switching to room B', async () => {
    let resolvePublishA!: (s: ControlState) => void
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1, 'g-1', 'room-A')),
      readControl: vi.fn(async (_ch, roomId) =>
        makeControlState(2, 'g-1', roomId ?? 'room-B'),
      ),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(
        () =>
          new Promise<ControlState>((resolve) => {
            resolvePublishA = resolve
          }),
      ),
    }

    const { result } = renderHook(() =>
      useControl({ api, target: { tournamentId: 't-1' }, initialRoomId: 'room-A' }),
    )
    await flush()
    expect(result.current.state?.editing?.context.roomId).toBe('room-A')

    // Start publish on room A (slow)
    let pubPromise!: Promise<ControlState | null>
    act(() => {
      pubPromise = result.current.publish({
        ...samplePublishRequest,
        context: { roomId: 'room-A', gameRef: 'room-A:s-1:1' },
      })
    })

    // Switch to room B before publish A responds
    await act(async () => {
      await result.current.selectRoom('room-B')
    })
    expect(result.current.state?.editing?.context.roomId).toBe('room-B')

    // Late publish A resolves with higher revision (3) and editing=room-A
    await act(async () => {
      const pubAState = makeControlState(3, 'g-1', 'room-A')
      pubAState.published = {
        context: { roomId: 'room-A', gameRef: 'room-A:s-1:1' },
        presentation: null,
        replayPresentationId: null,
        stale: null,
      }
      resolvePublishA(pubAState)
      await pubPromise
    })

    // Channel revision updated to 3, but editing MUST stay room-B!
    expect(result.current.state?.channel.revision).toBe(3)
    expect(result.current.state?.published?.context.roomId).toBe('room-A')
    expect(result.current.state?.editing?.context.roomId).toBe('room-B')
  })

  it('preserves newer draft version and does not regress appliedSeqRef when older readControl resolves late', async () => {
    let resolvePoll!: (s: ControlState) => void
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1, 'g-1', 'r-1', 0)),
      readControl: vi.fn(
        () =>
          new Promise<ControlState>((resolve) => {
            resolvePoll = resolve
          }),
      ),
      preview: vi.fn(),
      saveDraft: vi.fn(async (_ch, draft) => ({
        gameRef: draft.gameRef,
        version: draft.version + 1,
        slots: draft.slots,
        updatedAt: '2026-12-24T00:00:01.000Z',
      })),
      command: vi.fn(),
    }

    const { result } = renderHook(() => useControl({ api, target: { roomId: 'r-1' } }))
    await flush()

    // Save draft starts (seq 1), meanwhile poll starts (seq 2) reading old version 0
    let savePromise!: Promise<unknown>
    act(() => {
      savePromise = result.current.saveDraft({
        gameRef: 'r-1:s-1:1',
        version: 0,
        slots: [{ memberId: 'm1', lane: 'mid', hero: 'Tulen' }],
      })
    })
    let pollPromise!: Promise<unknown>
    act(() => {
      pollPromise = result.current.refresh()
    })

    // saveDraft resolves first -> version 1
    await act(async () => {
      await savePromise
    })
    expect(result.current.state?.editing?.draft.version).toBe(1)

    // Older poll (seq 2, same revision 1, draft version 0) resolves later -> MUST NOT overwrite version 1
    await act(async () => {
      resolvePoll(makeControlState(1, 'g-1', 'r-1', 0))
      await pollPromise
    })
    expect(result.current.state?.editing?.draft.version).toBe(1)
  })

  it('discards out-of-order editing response for same room even across gameRef changes', async () => {
    let resolveFirst!: (s: ControlState) => void
    let resolveSecond!: (s: ControlState) => void
    let call = 0
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1, 'g-1', 'r-1')),
      readControl: vi.fn(() => {
        call += 1
        return new Promise<ControlState>((resolve) => {
          if (call === 1) resolveFirst = resolve
          else resolveSecond = resolve
        })
      }),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(),
    }

    const { result } = renderHook(() => useControl({ api, target: { roomId: 'r-1' } }))
    await flush()

    let p1!: Promise<ControlState | null>
    let p2!: Promise<ControlState | null>
    act(() => {
      p1 = result.current.refresh()
      p2 = result.current.refresh()
    })

    // Second read finishes first with game 2 (different gameRef, same revision 1)
    const game2 = makeControlState(1, 'g-1', 'r-1')
    game2.editing!.context.gameRef = 'r-1:s-1:2'
    game2.editing!.gameNumber = 2
    await act(async () => {
      resolveSecond(game2)
      await p2
    })
    expect(result.current.state?.editing?.gameNumber).toBe(2)

    // First read finishes late with game 1 -> must NOT pull game 2 back to game 1
    const game1 = makeControlState(1, 'g-1', 'r-1')
    game1.editing!.context.gameRef = 'r-1:s-1:1'
    game1.editing!.gameNumber = 1
    await act(async () => {
      resolveFirst(game1)
      await p1
    })
    expect(result.current.state?.editing?.context.gameRef).toBe('r-1:s-1:2')
    expect(result.current.state?.editing?.gameNumber).toBe(2)
  })

  it('does not loop refresh when current room selection returns editing null', async () => {
    const nullState = makeControlState(1, 'g-1', 'room-B')
    nullState.editing = null

    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1, 'g-1', 'room-A')),
      readControl: vi.fn(async () => nullState),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(),
    }

    const { result, unmount } = renderHook(() =>
      useControl({ api, target: { tournamentId: 't-1' }, initialRoomId: 'room-A' }),
    )
    await flush()

    await act(async () => {
      await result.current.selectRoom('room-B')
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(result.current.state?.editing).toBeNull()
    expect(api.readControl).toHaveBeenCalledTimes(1)

    unmount()
  })

  it('previewQuiet and publishQuiet return structured error codes without clobbering panel error or previewResult', async () => {
    const api: BroadcastApi = {
      open: vi.fn(async () => makeControlState(1)),
      readControl: vi.fn(async () => makeControlState(1)),
      preview: vi.fn(async (_ch, req: PreviewRequest) => {
        if (req.scene === 'DRAFT_FRAME') {
          throw new BroadcastApiError('CONTEXT_CHANGED')
        }
        return { sourceVersion: 'sv-panel', content: null, errors: [], warnings: [] }
      }),
      saveDraft: vi.fn(),
      command: vi.fn(async () => {
        throw new BroadcastApiError('REVISION_CONFLICT')
      }),
    }

    const { result } = renderHook(() => useControl({ api, target: { roomId: 'r-1' } }))
    await flush()

    // Panel preview sets previewResult
    await act(async () => {
      await result.current.preview(samplePublishRequest)
    })
    expect(result.current.previewResult?.sourceVersion).toBe('sv-panel')

    // previewQuiet fails with CONTEXT_CHANGED -> does not set control.error or overwrite previewResult
    let quietPrev!: Awaited<ReturnType<typeof result.current.previewQuiet>>
    await act(async () => {
      quietPrev = await result.current.previewQuiet({
        ...samplePublishRequest,
        scene: 'DRAFT_FRAME',
      })
    })
    expect(quietPrev).toEqual({ result: null, errorCode: 'CONTEXT_CHANGED' })
    expect(result.current.error).toBeNull()
    expect(result.current.previewResult?.sourceVersion).toBe('sv-panel')

    // publishQuiet fails with REVISION_CONFLICT -> returns code quietly without setting control.error
    let quietPub!: Awaited<ReturnType<typeof result.current.publishQuiet>>
    await act(async () => {
      quietPub = await result.current.publishQuiet(samplePublishRequest)
    })
    expect(quietPub).toEqual({ state: null, errorCode: 'REVISION_CONFLICT' })
    expect(result.current.error).toBeNull()
    expect(result.current.pendingCommand).toBeNull()
  })

  it('keeps the selected match and reads it again when open or HIDE replies with editing null', async () => {
    const full = makeControlState(1, 'g-1', 'room-A')
    const bare = (revision: number) => ({ ...makeControlState(revision, 'g-1', 'room-A'), editing: null })
    const api: BroadcastApi = {
      open: vi.fn(async () => bare(1)),
      readControl: vi.fn(async () => full),
      preview: vi.fn(),
      saveDraft: vi.fn(),
      command: vi.fn(async () => bare(2)),
    }
    const { result, unmount } = renderHook(() =>
      useControl({ api, target: { tournamentId: 't-1' }, initialRoomId: 'room-A' }),
    )
    await flush()
    expect(result.current.state?.editing?.context.roomId).toBe('room-A')
    expect(api.readControl).toHaveBeenCalledTimes(1)

    vi.mocked(api.readControl).mockImplementation(() => new Promise(() => {}))
    await act(async () => { await result.current.hide() })
    expect(result.current.state?.channel.revision).toBe(2)
    expect(result.current.state?.editing?.context.roomId).toBe('room-A')
    expect(api.readControl).toHaveBeenCalledTimes(2)
    unmount()
  })
})
