import { describe, expect, it } from 'vitest'
import { SCHEMA_VERSION, type OutputEnvelope, type Presentation } from './contract'
import {
  createInitialOutputState,
  getNextPollDelayMs,
  getOutputAck,
  getPresentationTiming,
  getRequestKnownRevision,
  reduceOutputState,
} from './outputMachine'

function makeLineup(
  presentationId: string,
  startsAt: string,
  expiresAt: string | null,
  introSkipped = false,
): Presentation {
  return {
    scene: 'LINEUP',
    presentationId,
    startsAt,
    expiresAt,
    payload: {
      eventLabel: 'Giải A',
      roundLabel: 'Chung kết',
      gameNumber: 1,
      bestOf: 3,
      blue: { label: 'Xanh', wins: 0, logoKey: null },
      red: { label: 'Đỏ', wins: 0, logoKey: null },
      slots: [],
      durationSeconds: expiresAt ? 10 : null,
      showCountdown: true,
      introSkipped,
    },
  }
}

function makeDraftFrame(presentationId: string): Presentation {
  return {
    scene: 'DRAFT_FRAME',
    presentationId,
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: null,
    payload: {
      eventLabel: 'Giải A',
      roundLabel: 'Vòng 1',
      gameNumber: 1,
      bestOf: 3,
      blue: { label: 'Xanh', wins: 0, logoKey: null },
      red: { label: 'Đỏ', wins: 0, logoKey: null },
      layoutProfile: 'safe-16x9',
    },
  }
}

describe('outputMachine', () => {
  it('computes remaining 3s when reloading at 7/10s via serverNow + performance.now()', () => {
    let state = createInitialOutputState(100)
    const pres = makeLineup('p1', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:10.000Z')
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 100,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 5,
        serverNow: '2026-12-24T00:00:07.000Z',
        presentation: pres,
      },
    })

    expect(state.visibility).toBe('visible')
    expect(getPresentationTiming(state, 100)).toEqual({ elapsedMs: 7000, remainingMs: 3000 })

    state = reduceOutputState(state, { type: 'TICK', nowMs: 3100 })
    expect(state.visibility).toBe('hidden')
    expect(state.presentation).toBeNull()
  })

  it('prevents an old presentationId EXPIRE timer from hiding a newer scene', () => {
    let state = createInitialOutputState(0)
    const p1 = makeLineup('p1', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:10.000Z')
    const p2 = makeLineup('p2', '2026-12-24T00:00:04.000Z', '2026-12-24T00:00:14.000Z')

    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: p1,
      },
    })
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 4000,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:04.000Z',
        presentation: p2,
      },
    })

    state = reduceOutputState(state, { type: 'EXPIRE', presentationId: 'p1', nowMs: 10000 })
    expect(state.visibility).toBe('visible')
    expect(state.presentation?.presentationId).toBe('p2')

    state = reduceOutputState(state, { type: 'EXPIRE', presentationId: 'p2', nowMs: 14000 })
    expect(state.visibility).toBe('hidden')
  })

  it('ignores lower revision, ignores duplicate non-null at same revision, and accepts HIDDEN at same revision', () => {
    let state = createInitialOutputState(0)
    const p2 = makeDraftFrame('p2')
    const pOld = makeDraftFrame('p1')

    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 5,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: p2,
      },
    })

    // Out-of-order lower revision
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 500,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 4,
        serverNow: '2026-12-24T00:00:00.500Z',
        presentation: pOld,
      },
    })
    expect(state.knownRevision).toBe(5)
    expect(state.presentation?.presentationId).toBe('p2')

    // Same revision with another presentation -> ignored
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 600,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 5,
        serverNow: '2026-12-24T00:00:00.600Z',
        presentation: pOld,
      },
    })
    expect(state.presentation?.presentationId).toBe('p2')

    // Same revision with HIDDEN (null) -> accepted
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 700,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 5,
        serverNow: '2026-12-24T00:00:00.700Z',
        presentation: null,
      },
    })
    expect(state.visibility).toBe('hidden')
    expect(state.presentation).toBeNull()
  })

  it('handles 6s weak, 9s lost: suppresses fullscreen (even across SKIP_INTRO) until new presentationId', () => {
    let state = createInitialOutputState(0)
    const lineup = makeLineup('p-lineup', '2026-12-24T00:00:00.000Z', null, false)
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: lineup,
      },
    })

    state = reduceOutputState(state, { type: 'REQUEST_ERROR', nowMs: 6000 })
    expect(state.connection).toBe('weak')
    expect(state.visibility).toBe('visible')

    state = reduceOutputState(state, { type: 'REQUEST_ERROR', nowMs: 9000 })
    expect(state.connection).toBe('lost')
    expect(state.visibility).toBe('suppressed')
    expect(getOutputAck(state, 'c1')?.state).toBe('suppressed')

    // Reconnect with unchanged -> stays suppressed
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 10000,
      envelope: {
        status: 'unchanged',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:10.000Z',
      },
    })
    expect(state.visibility).toBe('suppressed')

    // SKIP_INTRO bumps revision but keeps same presentationId -> stays suppressed
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 11000,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:11.000Z',
        presentation: makeLineup('p-lineup', '2026-12-24T00:00:00.000Z', null, true),
      },
    })
    expect(state.visibility).toBe('suppressed')

    // Host publishes new presentationId -> visible again, ACK waits for CONFIRM_RENDERED
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 12000,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 3,
        serverNow: '2026-12-24T00:00:12.000Z',
        presentation: makeLineup('p-new', '2026-12-24T00:00:12.000Z', null, false),
      },
    })
    expect(state.visibility).toBe('visible')
    expect(getOutputAck(state, 'c1')).toBeNull()
    state = reduceOutputState(state, {
      type: 'CONFIRM_RENDERED',
      revision: 3,
      presentationId: 'p-new',
    })
    expect(getOutputAck(state, 'c1')?.state).toBe('rendered')
  })

  it('restores transparent frame on unchanged after 9s outage, and sends knownRevision -1 if memory missing', () => {
    let state = createInitialOutputState(0)
    const draft = makeDraftFrame('p-draft')
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: draft,
      },
    })

    state = reduceOutputState(state, { type: 'REQUEST_ERROR', nowMs: 9000 })
    expect(state.connection).toBe('lost')
    expect(state.visibility).toBe('hidden')

    // Reconnect with unchanged -> restored from memory
    const restored = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 10000,
      envelope: {
        status: 'unchanged',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:10.000Z',
      },
    })
    expect(restored.visibility).toBe('visible')
    expect(restored.presentation?.presentationId).toBe('p-draft')

    // If memory was lost, request knownRevision becomes -1 and accepts same revision ok
    let dropped = reduceOutputState(state, { type: 'DROP_MEMORY' })
    expect(getRequestKnownRevision(dropped)).toBe(-1)
    dropped = reduceOutputState(dropped, {
      type: 'ENVELOPE',
      nowMs: 10500,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:10.500Z',
        presentation: draft,
      },
    })
    expect(dropped.visibility).toBe('visible')
    expect(getRequestKnownRevision(dropped)).toBe(2)
  })

  it('clears content on revoked/ended and stops after 10 retries at 15s', () => {
    let state = createInitialOutputState(0)
    const revokedEnv: OutputEnvelope = { status: 'revoked' }
    state = reduceOutputState(state, { type: 'ENVELOPE', nowMs: 0, envelope: revokedEnv })
    expect(state.visibility).toBe('revoked')
    expect(state.presentation).toBeNull()
    expect(getNextPollDelayMs(state, () => 0.5)).toBe(15_000)

    for (let i = 1; i <= 10; i++) {
      state = reduceOutputState(state, { type: 'ENVELOPE', nowMs: i * 15_000, envelope: revokedEnv })
    }
    expect(state.pollStopped).toBe(true)
    expect(getNextPollDelayMs(state, () => 0.5)).toBeNull()
  })

  it('never moves clock backwards on out-of-order timestamps', () => {
    let state = createInitialOutputState(1000)
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 1000,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:05.000Z',
        presentation: makeDraftFrame('p1'),
      },
    })
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 900,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:04.000Z',
        presentation: makeDraftFrame('p2'),
      },
    })
    expect(state.lastClockMs).toBe(1000)
    expect(state.lastServerNowMs).toBe(Date.parse('2026-12-24T00:00:05.000Z'))
  })

  it('recovers from PARSE_ERROR on unchanged via needsFullSync (-1) while keeping presentationId suppression', () => {
    let state = createInitialOutputState(0)
    const lineup = makeLineup('p-sup', '2026-12-24T00:00:00.000Z', null, false)
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: lineup,
      },
    })

    // 9s outage suppresses p-sup
    state = reduceOutputState(state, { type: 'REQUEST_ERROR', nowMs: 9000 })
    expect(state.visibility).toBe('suppressed')

    // Invalid unchanged response triggers PARSE_ERROR -> must set needsFullSync = true
    state = reduceOutputState(state, { type: 'PARSE_ERROR', nowMs: 9700 })
    expect(state.visibility).toBe('error')
    expect(getRequestKnownRevision(state)).toBe(-1)

    // Server returns valid ok at same revision 2 -> recovers from error, keeps p-sup suppressed
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 10_400,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:10.400Z',
        presentation: lineup,
      },
    })
    expect(state.visibility).toBe('suppressed')
    expect(getRequestKnownRevision(state)).toBe(2)

    // Frame scene recovers to visible after PARSE_ERROR via -1 full sync
    let frameState = createInitialOutputState(0)
    const draft = makeDraftFrame('p-df')
    frameState = reduceOutputState(frameState, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 5,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: draft,
      },
    })
    frameState = reduceOutputState(frameState, { type: 'PARSE_ERROR', nowMs: 700 })
    expect(getRequestKnownRevision(frameState)).toBe(-1)
    frameState = reduceOutputState(frameState, {
      type: 'ENVELOPE',
      nowMs: 1400,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 5,
        serverNow: '2026-12-24T00:00:01.400Z',
        presentation: draft,
      },
    })
    expect(frameState.visibility).toBe('visible')
  })

  it('suppresses fullscreen presentationId after 9s outage even when PARSE_ERROR cleared presentation earlier', () => {
    let state = createInitialOutputState(0)
    const waiting: Presentation = {
      scene: 'WAITING',
      presentationId: 'w-parse-sup',
      startsAt: '2026-12-24T00:00:00.000Z',
      expiresAt: null,
      payload: {
        eventLabel: 'Giải',
        roundLabel: null,
        gameNumber: 1,
        bestOf: 3,
        blue: { label: 'A', wins: 0, logoKey: null },
        red: { label: 'B', wins: 0, logoKey: null },
        mode: 'neutral',
        capacity: 10,
        slots: [],
        reserveCount: 0,
      },
    }

    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 0,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 4,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: waiting,
      },
    })
    expect(state.visibility).toBe('visible')

    // PARSE_ERROR clears presentation before 9s outage completes
    state = reduceOutputState(state, { type: 'PARSE_ERROR', nowMs: 1000 })
    expect(state.presentation).toBeNull()
    expect(state.visibility).toBe('error')

    // 9s outage passes -> must record w-parse-sup as suppressed
    state = reduceOutputState(state, { type: 'REQUEST_ERROR', nowMs: 9000 })
    expect(state.connection).toBe('lost')
    expect(state.suppressedPresentationId).toBe('w-parse-sup')

    // Reconnect full sync (-1) brings back w-parse-sup -> must stay suppressed, NOT visible!
    state = reduceOutputState(state, {
      type: 'ENVELOPE',
      nowMs: 10_000,
      envelope: {
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 4,
        serverNow: '2026-12-24T00:00:10.000Z',
        presentation: waiting,
      },
    })
    expect(state.visibility).toBe('suppressed')
  })
})
