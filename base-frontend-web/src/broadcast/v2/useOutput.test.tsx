import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCHEMA_VERSION, type OutputAck, type OutputEnvelope, type OutputTransport, type Presentation } from './contract'
import { useOutput } from './useOutput'

function makeLineup(id: string, startsAt: string, expiresAt: string | null): Presentation {
  return {
    scene: 'LINEUP',
    presentationId: id,
    startsAt,
    expiresAt,
    payload: {
      eventLabel: 'Giải',
      roundLabel: null,
      gameNumber: 1,
      bestOf: 3,
      blue: { label: 'A', wins: 0, logoKey: null },
      red: { label: 'B', wins: 0, logoKey: null },
      slots: Array.from({ length: 10 }, (_, idx) => ({
        key: `slot-${idx}`,
        side: idx < 5 ? 'blue' : 'red',
        name: `P${idx + 1}`,
        lane: (['top', 'jungle', 'mid', 'adc', 'support'] as const)[idx % 5],
        hero: `H${idx + 1}`,
      })),
      durationSeconds: expiresAt ? 10 : null,
      showCountdown: true,
      introSkipped: false,
    },
  }
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('useOutput', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T00:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('polls every 700ms, sends ACK on state change and every 3s, and clears timers on unmount', async () => {
    const acks: (OutputAck | null)[] = []
    const rev = 1
    const transport: OutputTransport = {
      async read(_grant, knownRevision, ack) {
        acks.push(ack)
        if (knownRevision < rev) {
          return {
            status: 'ok',
            schemaVersion: SCHEMA_VERSION,
            revision: rev,
            serverNow: new Date().toISOString(),
            presentation: makeLineup(`p-${rev}`, new Date().toISOString(), null),
          }
        }
        return {
          status: 'unchanged',
          schemaVersion: SCHEMA_VERSION,
          revision: rev,
          serverNow: new Date().toISOString(),
        }
      },
    }

    const now = () => Date.now()
    const { result, unmount } = renderHook(() =>
      useOutput({ grant: 'g-1', transport, now, random: () => 0.5 }),
    )

    await flushMicrotasks()
    expect(result.current.state.visibility).toBe('visible')
    expect(acks[0]).toBeNull()

    // Before View confirms render, ACK is NOT rendered
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks[1]).toBeNull()

    // View commits -> confirmRendered -> next poll sends rendered ACK
    act(() => {
      result.current.confirmRendered(1, 'p-1')
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks[2]?.state).toBe('rendered')
    expect(acks[2]?.renderedRevision).toBe(1)

    // Next 4 polls (< 3000ms) -> no ACK
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(700)
      })
    }
    expect(acks.slice(3, 7)).toEqual([null, null, null, null])

    // >= 3000ms since last ACK -> heartbeat ACK sent
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks[7]?.state).toBe('rendered')

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not overlap slow requests and does not leak timers across 100 scene changes', async () => {
    let rev = 1
    let inFlight = 0
    let maxConcurrent = 0
    const transport: OutputTransport = {
      async read(_g, _k, _a, signal) {
        inFlight += 1
        maxConcurrent = Math.max(maxConcurrent, inFlight)
        await new Promise<void>((resolve, reject) => {
          const id = setTimeout(() => {
            signal.removeEventListener('abort', onAbort)
            resolve()
          }, 1200)
          const onAbort = () => {
            clearTimeout(id)
            inFlight = Math.max(0, inFlight - 1)
            reject(new DOMException('Aborted', 'AbortError'))
          }
          if (signal.aborted) {
            onAbort()
            return
          }
          signal.addEventListener('abort', onAbort, { once: true })
        })
        inFlight -= 1
        const current = rev++
        return {
          status: 'ok',
          schemaVersion: SCHEMA_VERSION,
          revision: current,
          serverNow: new Date().toISOString(),
          presentation: makeLineup(
            `p-${current}`,
            new Date().toISOString(),
            new Date(Date.now() + 10_000).toISOString(),
          ),
        }
      },
    }

    const { result, unmount } = renderHook(() =>
      useOutput({ grant: 'g-100', transport, now: () => Date.now(), random: () => 0.5 }),
    )

    for (let i = 0; i < 100; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1900)
      })
    }

    expect(maxConcurrent).toBe(1)
    expect(result.current.state.knownRevision).toBeGreaterThanOrEqual(100)
    expect(vi.getTimerCount()).toBeLessThanOrEqual(4)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('applies backoff with jitter, weak at 6s, hidden at 9s, and recovers frame on reconnect', async () => {
    let fail = false
    const frame: Presentation = {
      scene: 'DRAFT_FRAME',
      presentationId: 'df-1',
      startsAt: '2026-12-24T00:00:00.000Z',
      expiresAt: null,
      payload: {
        eventLabel: 'Giải',
        roundLabel: null,
        gameNumber: 1,
        bestOf: 3,
        blue: { label: 'A', wins: 0, logoKey: null },
        red: { label: 'B', wins: 0, logoKey: null },
        layoutProfile: 'safe-16x9',
      },
    }
    const transport: OutputTransport = {
      async read(_g, knownRevision): Promise<OutputEnvelope> {
        if (fail) throw new Error('network down')
        if (knownRevision < 1) {
          return {
            status: 'ok',
            schemaVersion: SCHEMA_VERSION,
            revision: 1,
            serverNow: new Date().toISOString(),
            presentation: frame,
          }
        }
        return {
          status: 'unchanged',
          schemaVersion: SCHEMA_VERSION,
          revision: 1,
          serverNow: new Date().toISOString(),
        }
      },
    }

    const { result, unmount } = renderHook(() =>
      useOutput({ grant: 'g-net', transport, now: () => Date.now(), random: () => 0.5 }),
    )
    await flushMicrotasks()
    expect(result.current.state.visibility).toBe('visible')

    fail = true
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000)
    })
    expect(result.current.state.connection).toBe('weak')
    expect(result.current.state.visibility).toBe('visible')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(result.current.state.connection).toBe('lost')
    expect(result.current.state.visibility).toBe('hidden')

    fail = false
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000)
    })
    expect(result.current.state.connection).toBe('ok')
    expect(result.current.state.visibility).toBe('visible')

    unmount()
  })

  it('stops polling after 10 revoked retries at 15s', async () => {
    let calls = 0
    const transport: OutputTransport = {
      async read() {
        calls += 1
        return { status: 'revoked' }
      },
    }

    const { result, unmount } = renderHook(() =>
      useOutput({ grant: 'g-rev', transport, now: () => Date.now() }),
    )
    await flushMicrotasks()
    expect(result.current.state.visibility).toBe('revoked')
    expect(calls).toBe(1)

    for (let i = 0; i < 15; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000)
      })
    }
    expect(calls).toBe(11)
    expect(result.current.state.pollStopped).toBe(true)
    unmount()
  })

  it('advances LINEUP elapsedMs via performance.now independently of 700ms polling and cancels on hide or unmount', async () => {
    let envelope: OutputEnvelope = {
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 1,
      serverNow: '2026-12-24T00:00:00.000Z',
      presentation: makeLineup('p-live', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:10.000Z'),
    }

    const transport: OutputTransport = {
      async read(_g, knownRevision) {
        if (knownRevision === 1 && envelope.status === 'ok' && envelope.revision === 1) {
          return {
            status: 'unchanged',
            schemaVersion: SCHEMA_VERSION,
            revision: 1,
            serverNow: new Date().toISOString(),
          }
        }
        return envelope
      },
    }

    const { result, unmount } = renderHook(() =>
      useOutput({ grant: 'g-lineup-raf', transport, now: () => Date.now() }),
    )
    await flushMicrotasks()
    expect(result.current.timing.elapsedMs).toBe(0)

    // Advance 350ms (< 700ms poll interval) -> display tick updates elapsedMs without a poll
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350)
    })
    expect(result.current.timing.elapsedMs).toBeGreaterThanOrEqual(300)
    expect(result.current.timing.elapsedMs).toBeLessThan(700)

    // HIDE -> display loop stops; unmount clears all timers
    envelope = {
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 2,
      serverNow: new Date().toISOString(),
      presentation: null,
    }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(result.current.state.visibility).toBe('hidden')
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
