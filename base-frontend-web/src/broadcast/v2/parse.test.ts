import { describe, expect, it } from 'vitest'
import { SCHEMA_VERSION } from './contract'
import { BroadcastParseError, PARSE_LIMITS, parseControlState, parseOutputEnvelope } from './parse'

function validLineupPresentation() {
  return {
    scene: 'LINEUP',
    presentationId: 'pres-1',
    startsAt: '2026-12-24T00:00:00.000Z',
    expiresAt: '2026-12-24T00:00:10.000Z',
    payload: {
      eventLabel: 'Giải Mùa Đông',
      roundLabel: 'Bán kết',
      gameNumber: 1,
      bestOf: 3,
      blue: { label: 'Xanh', wins: 1, logoKey: null },
      red: { label: 'Đỏ', wins: 0, logoKey: 'red-logo' },
      slots: Array.from({ length: 10 }, (_, idx) => ({
        key: `slot-${idx}`,
        side: idx < 5 ? 'blue' : 'red',
        name: `Player ${idx + 1}`,
        lane: (['top', 'jungle', 'mid', 'adc', 'support'] as const)[idx % 5],
        hero: `Hero ${idx + 1}`,
      })),
      durationSeconds: 10,
      showCountdown: true,
      introSkipped: false,
    },
  }
}

describe('parseOutputEnvelope', () => {
  it('parses valid ok, unchanged, revoked, ended, and null bestOf envelopes', () => {
    const ok = parseOutputEnvelope({
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 3,
      serverNow: '2026-12-24T00:00:02.000Z',
      presentation: validLineupPresentation(),
    })
    expect(ok.status).toBe('ok')

    const normalWaiting = parseOutputEnvelope({
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 4,
      serverNow: '2026-12-24T00:00:02.000Z',
      presentation: {
        scene: 'WAITING',
        presentationId: 'pres-w',
        startsAt: '2026-12-24T00:00:00.000Z',
        expiresAt: null,
        payload: {
          eventLabel: 'Phòng thường',
          roundLabel: null,
          gameNumber: null,
          bestOf: null,
          blue: { label: 'Đội A', wins: null, logoKey: null },
          red: { label: 'Đội B', wins: null, logoKey: null },
          mode: 'neutral',
          capacity: 10,
          slots: [],
          reserveCount: 0,
        },
      },
    })
    expect(normalWaiting.status).toBe('ok')

    expect(parseOutputEnvelope({ status: 'revoked' })).toEqual({ status: 'revoked' })
    expect(parseOutputEnvelope({ status: 'ended' })).toEqual({ status: 'ended' })
    expect(
      parseOutputEnvelope({
        status: 'unchanged',
        schemaVersion: SCHEMA_VERSION,
        revision: 4,
        serverNow: '2026-12-24T00:00:03.000Z',
      }),
    ).toEqual({
      status: 'unchanged',
      schemaVersion: SCHEMA_VERSION,
      revision: 4,
      serverNow: '2026-12-24T00:00:03.000Z',
    })
  })

  it('rejects unknown schemaVersion with typed error', () => {
    try {
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: 99,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: null,
      })
      expect.unreachable()
    } catch (err) {
      expect(err).toBeInstanceOf(BroadcastParseError)
      expect((err as BroadcastParseError).code).toBe('UNSUPPORTED_SCHEMA')
    }
  })

  it('rejects wrong types and excessive string or slot limits', () => {
    expect(() => parseOutputEnvelope('bad')).toThrowError(BroadcastParseError)
    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: -1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: null,
      }),
    ).toThrowError(BroadcastParseError)

    const tooLong = validLineupPresentation()
    tooLong.payload.eventLabel = 'x'.repeat(PARSE_LIMITS.maxTextLength + 1)
    try {
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: tooLong,
      })
      expect.unreachable()
    } catch (err) {
      expect((err as BroadcastParseError).code).toBe('LIMIT_EXCEEDED')
    }

    const tooManySlots = validLineupPresentation()
    tooManySlots.payload.slots.push(tooManySlots.payload.slots[0])
    try {
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: tooManySlots,
      })
      expect.unreachable()
    } catch (err) {
      expect((err as BroadcastParseError).code).toBe('LIMIT_EXCEEDED')
    }
  })

  it('rejects LINEUP with wrong slot count, duplicate keys, wrong side split, or mismatched expiresAt', () => {
    // Missing slot (9 slots instead of 5+5)
    const missingSlot = validLineupPresentation()
    missingSlot.payload.slots.pop()
    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: missingSlot,
      }),
    ).toThrowError(BroadcastParseError)

    // Duplicate key
    const dupKey = validLineupPresentation()
    dupKey.payload.slots[1].key = dupKey.payload.slots[0].key
    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: dupKey,
      }),
    ).toThrowError(BroadcastParseError)

    // Wrong side split (6 blue + 4 red)
    const wrongSides = validLineupPresentation()
    wrongSides.payload.slots[5].side = 'blue'
    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: wrongSides,
      }),
    ).toThrowError(BroadcastParseError)

    // Mismatched expiresAt vs durationSeconds
    const badExpiry = validLineupPresentation()
    badExpiry.expiresAt = '2026-12-24T00:00:20.000Z'
    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: badExpiry,
      }),
    ).toThrowError(BroadcastParseError)

    // durationSeconds: null must have expiresAt: null
    const nullDurWithExp = validLineupPresentation()
    nullDurWithExp.payload.durationSeconds = null as unknown as 10
    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 1,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: nullDurWithExp,
      }),
    ).toThrowError(BroadcastParseError)
  })

  it('accepts cutout-16x9 for DRAFT_FRAME and rejects it for RESULT_FRAME', () => {
    const base = {
      eventLabel: 'Giải Mùa Đông',
      roundLabel: 'Tứ kết',
      gameNumber: 1,
      bestOf: 3,
      blue: { label: 'Xanh', wins: 0, logoKey: null },
      red: { label: 'Đỏ', wins: 0, logoKey: null },
    }
    const draft = parseOutputEnvelope({
      status: 'ok',
      schemaVersion: SCHEMA_VERSION,
      revision: 1,
      serverNow: '2026-12-24T00:00:00.000Z',
      presentation: {
        scene: 'DRAFT_FRAME',
        presentationId: 'df-cut',
        startsAt: '2026-12-24T00:00:00.000Z',
        expiresAt: null,
        payload: { ...base, layoutProfile: 'cutout-16x9' },
      },
    })
    expect(draft.status).toBe('ok')

    expect(() =>
      parseOutputEnvelope({
        status: 'ok',
        schemaVersion: SCHEMA_VERSION,
        revision: 2,
        serverNow: '2026-12-24T00:00:00.000Z',
        presentation: {
          scene: 'RESULT_FRAME',
          presentationId: 'rf-cut',
          startsAt: '2026-12-24T00:00:00.000Z',
          expiresAt: null,
          payload: { ...base, layoutProfile: 'cutout-16x9', result: { status: 'pending' } },
        },
      }),
    ).toThrowError(BroadcastParseError)
  })
})

describe('parseControlState', () => {
  it('parses v2 ControlState with NORMAL mode, null result, and replayPresentationId', () => {
    const parsed = parseControlState({
      serverNow: '2026-12-24T00:00:00.000Z',
      channel: {
        id: 'ch-1',
        kind: 'room',
        label: 'Phòng custom',
        status: 'active',
        revision: 2,
        grant: null,
      },
      editing: {
        context: { roomId: 'r-1', gameRef: 'r-1:r1:1' },
        roundLabel: null,
        mode: 'NORMAL',
        bestOf: null,
        gameNumber: 1,
        teams: {
          a: { label: 'Đội Xanh', wins: null },
          b: { label: 'Đội Đỏ', wins: null },
        },
        members: [],
        waiting: [{ name: 'Khách 1' }],
        result: {
          context: { roomId: 'r-1', gameRef: 's-1:1' },
          gameNumber: 1,
          status: 'game_won',
          winner: 'a',
        },
        draft: { gameRef: 'r-1:r1:1', version: 0, slots: [], updatedAt: null },
      },
      matches: [],
      published: {
        context: { roomId: 'r-1', gameRef: 'r-1:r1:1' },
        presentation: null,
        replayPresentationId: 'pres-1',
        stale: null,
      },
      outputs: [],
    })

    expect(parsed.editing?.mode).toBe('NORMAL')
    expect(parsed.editing?.bestOf).toBeNull()
    expect(parsed.editing?.result?.context.gameRef).toBe('s-1:1')
    expect(parsed.published?.replayPresentationId).toBe('pres-1')
  })

  it('rejects unknown schemaVersion or invalid mode in ControlState', () => {
    expect(() =>
      parseControlState({
        schemaVersion: 2,
        serverNow: '2026-12-24T00:00:00.000Z',
        channel: { id: 'c', kind: 'room', label: 'L', status: 'active', revision: 0, grant: null },
        editing: null,
        matches: [],
        published: null,
        outputs: [],
      }),
    ).toThrowError(BroadcastParseError)
  })
})
