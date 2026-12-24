import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCHEMA_VERSION, type OutputAck, type OutputEnvelope, type OutputTransport, type Presentation } from './contract'
import { Output } from './Output'

function makeLineupSlots() {
  return Array.from({ length: 10 }, (_, idx) => ({
    key: `slot-${idx}`,
    side: idx < 5 ? ('blue' as const) : ('red' as const),
    name: `Player ${idx + 1}`,
    lane: (['top', 'jungle', 'mid', 'adc', 'support'] as const)[idx % 5],
    hero: `Hero ${idx + 1}`,
  }))
}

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
    const startsAt = new Date(Date.now() - 9000).toISOString()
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
        slots: makeLineupSlots(),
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

  it('does not send rendered ACK while images are still loading until View commits', async () => {
    const acks: (OutputAck | null)[] = []
    const transport: OutputTransport = {
      async read(_g, knownRevision, ack) {
        acks.push(ack)
        if (knownRevision < 1) {
          return {
            status: 'ok',
            schemaVersion: SCHEMA_VERSION,
            revision: 1,
            serverNow: new Date().toISOString(),
            presentation: makeWaiting('w-img'),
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
    render(
      <Output
        grant="44444444-4444-4444-8444-444444444444"
        transport={transport}
        collectImageUrls={() => ['/hero/a.png']}
        preloadImage={() => new Promise<void>((r) => { resolveImage = r })}
        imageTimeoutMs={5000}
        now={() => Date.now()}
      />,
    )

    await flushMicrotasks()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1400)
    })
    // Still loading images: rendered ACK MUST NOT have been sent
    expect(acks.some((a) => a?.state === 'rendered')).toBe(false)

    resolveImage()
    await flushMicrotasks()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks.some((a) => a?.state === 'rendered' && a.renderedRevision === 1)).toBe(true)
  })

  it('keeps the scene on air while a new revision of the same presentation loads its images', async () => {
    const at = (revision: number, presentation: Presentation | null): OutputEnvelope => ({
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision,
      serverNow: new Date().toISOString(),
      presentation,
    })
    let envelope = at(1, makeWaiting('same'))
    const pending: (() => void)[] = []
    const { container } = render(
      <Output
        grant="66666666-6666-4666-8666-666666666666"
        transport={{ read: async () => envelope }}
        sceneView={({ presentation }) => <p data-scene>{presentation.presentationId}</p>}
        collectImageUrls={() => ['/hero/a.png']}
        preloadImage={() => new Promise<void>((r) => { pending.push(r) })}
        imageTimeoutMs={5000}
        now={() => Date.now()}
      />,
    )
    const scene = () => container.querySelector('[data-scene]')?.textContent ?? null
    const poll = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(700) }) }
    await flushMicrotasks()
    pending.forEach((done) => done())
    await flushMicrotasks()
    expect(scene()).toBe('same')

    envelope = at(2, makeWaiting('same'))
    const loads = pending.length
    await poll()
    expect(pending.length).toBeGreaterThan(loads)
    expect(scene()).toBe('same')

    envelope = at(3, null)
    await poll()
    expect(scene()).toBeNull()
  })

  it('sends error ACK when LINEUP payload violates 5+5 slots or expiry contract', async () => {
    const acks: (OutputAck | null)[] = []
    const invalidLineup = {
      scene: 'LINEUP',
      presentationId: 'l-bad',
      startsAt: new Date().toISOString(),
      expiresAt: null,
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
      async read(_g, _k, ack) {
        acks.push(ack)
        return {
          status: 'ok',
          schemaVersion: SCHEMA_VERSION,
          revision: 1,
          serverNow: new Date().toISOString(),
          presentation: invalidLineup,
        } as unknown as OutputEnvelope
      },
    }

    const { container } = render(
      <Output
        grant="55555555-5555-4555-8555-555555555555"
        transport={transport}
        now={() => Date.now()}
      />,
    )
    await flushMicrotasks()
    expect(container.textContent).toBe('')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(acks.some((a) => a?.state === 'error')).toBe(true)
  })

  it('applies transparent background rule in index.html head only for /overlay', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
    expect(html).toContain("location.pathname === '/overlay'")
    expect(html).toContain('data-obs-overlay')
    expect(html).toContain('background: transparent !important')

    // Verify normal route does not match the /overlay head selector
    document.documentElement.removeAttribute('data-obs-overlay')
    const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/)
    expect(styleMatch).not.toBeNull()
    const styleEl = document.createElement('style')
    styleEl.textContent = styleMatch![1]
    document.head.appendChild(styleEl)
    try {
      expect(document.documentElement.matches('html[data-obs-overlay="1"]')).toBe(false)
      document.documentElement.dataset.obsOverlay = '1'
      expect(document.documentElement.matches('html[data-obs-overlay="1"]')).toBe(true)
    } finally {
      styleEl.remove()
      document.documentElement.removeAttribute('data-obs-overlay')
    }
  })
})
