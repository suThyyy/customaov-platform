import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCHEMA_VERSION, type OutputAck, type OutputEnvelope, type OutputTransport, type Presentation } from './contract'
import { Output } from './Output'

function makeWaiting(id: string): Presentation {
  return {
    scene: 'WAITING',
    presentationId: id,
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: null,
    payload: {
      eventLabel: 'Giải Mùa Đông',
      roundLabel: null,
      gameNumber: 1,
      bestOf: null,
      blue: { label: 'Xanh', wins: null, logoKey: null },
      red: { label: 'Đỏ', wins: null, logoKey: null },
      mode: 'neutral',
      capacity: 10,
      slots: [],
      reserveCount: 0,
    },
  }
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('Output', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T00:00:00.000Z'))
    window.location.hash = ''
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('keeps background transparent and discards late image load after HIDE', async () => {
    let envelope: OutputEnvelope = {
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 1,
      serverNow: new Date().toISOString(),
      presentation: makeWaiting('w-1'),
    }

    const transport: OutputTransport = {
      async read() {
        return envelope
      },
    }

    let resolveImage!: () => void
    const preloadImage = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveImage = resolve
        }),
    )

    const { container } = render(
      <Output
        grant="11111111-1111-4111-8111-111111111111"
        transport={transport}
        collectImageUrls={() => ['/hero/a.png']}
        preloadImage={preloadImage}
        imageTimeoutMs={2000}
        now={() => Date.now()}
      />,
    )

    await flushMicrotasks()
    const main = container.querySelector('main.obs-source') as HTMLElement
    expect(main).not.toBeNull()
    expect(main.style.background).toBe('transparent')
    expect(container.textContent).toBe('')

    // HIDE arrives while image is still loading
    envelope = {
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 2,
      serverNow: new Date().toISOString(),
      presentation: null,
    }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })

    // Image finally resolves late -> must NOT render hidden presentation
    resolveImage()
    await flushMicrotasks()
    expect(container.textContent).toBe('')
  })

  it('re-checks presentation expiry after image wait', async () => {
    const startsAt = new Date().toISOString()
    const expiresAt = new Date(Date.now() + 1000).toISOString()
    const lineup: Presentation = {
      scene: 'LINEUP',
      presentationId: 'l-exp',
      startsAt,
      expiresAt,
      payload: {
        eventLabel: 'Giải',
        roundLabel: null,
        gameNumber: 1,
        bestOf: 3,
        blue: { label: 'A', wins: 0, logoKey: null },
        red: { label: 'B', wins: 0, logoKey: null },
        slots: [],
        durationSeconds: 10,
        showCountdown: true,
        introSkipped: false,
      },
    }

    const transport: OutputTransport = {
      async read(_g, knownRevision) {
        if (knownRevision < 1) {
          return {
            status: 'ok',
            schemaVersion: SCHEMA_VERSION,
            revision: 1,
            serverNow: new Date().toISOString(),
            presentation: lineup,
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

    let resolveImage!: () => void
    const { container } = render(
      <Output
        grant="22222222-2222-4222-8222-222222222222"
        transport={transport}
        collectImageUrls={() => ['/hero/slow.png']}
        preloadImage={() => new Promise((r) => { resolveImage = r })}
        imageTimeoutMs={2000}
        now={() => Date.now()}
      />,
    )

    await flushMicrotasks()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })

    resolveImage()
    await flushMicrotasks()
    expect(container.textContent).toBe('')
  })

  it('renders empty and sends ACK error on invalid schema or render crash', async () => {
    const acks: (OutputAck | null)[] = []
    let badSchema = true
    const transport: OutputTransport = {
      async read(_g, _k, ack) {
        acks.push(ack)
        if (badSchema) {
          return {
            status: 'ok',
            schemaVersion: 999,
            revision: 1,
            serverNow: new Date().toISOString(),
            presentation: null,
          } as unknown as OutputEnvelope
        }
        return {
          status: 'ok',
          schemaVersion: SCHEMA_VERSION,
          revision: 2,
          serverNow: new Date().toISOString(),
          presentation: makeWaiting('crash-me'),
        }
      },
    }

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const CrashingView = () => {
      throw new Error('render boom')
    }

    const { container } = render(
      <Output
        grant="33333333-3333-4333-8333-333333333333"
        transport={transport}
        sceneView={CrashingView}
        now={() => Date.now()}
      />,
    )

    await flushMicrotasks()
    expect(container.textContent).toBe('')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks[1]?.state).toBe('error')

    // Now return valid envelope at rev 2, which triggers ErrorBoundary
    badSchema = false
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(container.textContent).toBe('')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks.some((a) => a?.state === 'error' && a.renderedRevision === 2)).toBe(true)
    consoleSpy.mockRestore()
  })

  it('switches grant on hashchange', async () => {
    const seenGrants: string[] = []
    const transport: OutputTransport = {
      async read(grant) {
        seenGrants.push(grant)
        return {
          status: 'ok',
          schemaVersion: SCHEMA_VERSION,
          revision: 1,
          serverNow: new Date().toISOString(),
          presentation: makeWaiting(`w-${grant}`),
        }
      },
    }

    window.location.hash = '#aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    render(<Output transport={transport} now={() => Date.now()} />)
    await flushMicrotasks()
    expect(seenGrants).toContain('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')

    await act(async () => {
      window.location.hash = '#bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await Promise.resolve()
    })
    expect(seenGrants).toContain('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
  })
})
