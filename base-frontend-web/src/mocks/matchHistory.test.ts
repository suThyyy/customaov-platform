import { afterEach, describe, expect, it, vi } from 'vitest'
import { MOCK_TODAY } from './clock'
import {
  MATCH_HISTORY_FIXTURE,
  asProviderError,
  createMockMatchHistoryAdapter,
  customMatchesOnly,
  fetchRecentSlow,
  mockMatchHistoryAdapter,
  rebaseMatchHistoryPayload,
  rebaseToMockToday,
  resolveAnchorEpoch,
  withConflict,
  withDuplicateCandidate,
  withMissingUid,
} from './matchHistory'

describe('match history mock fixture', () => {
  it('has 10 matches with 2 custom 5v5 (game_type=6) and 10 players each', () => {
    expect(MATCH_HISTORY_FIXTURE.match_count).toBe(10)
    expect(MATCH_HISTORY_FIXTURE.matches).toHaveLength(10)
    expect(MATCH_HISTORY_FIXTURE.matches.filter((m) => m.game_type === 6)).toHaveLength(2)
    for (const m of MATCH_HISTORY_FIXTURE.matches) {
      expect(m.player_count).toBe(10)
      expect(m.team_blue).toHaveLength(5)
      expect(m.team_red).toHaveLength(5)
      expect(m.is_bot_match).toBe(false)
      expect(m.is_ai_mode).toBe(false)
      expect(m.is_warm_battle).toBe(false)
    }
  })

  it('uses anonymized numeric UIDs and keeps target player present', () => {
    expect(MATCH_HISTORY_FIXTURE.target_uid).toMatch(/^\d+$/)
    const allUids = MATCH_HISTORY_FIXTURE.matches.flatMap((m) => [
      ...m.team_blue.map((p) => p.uid),
      ...m.team_red.map((p) => p.uid),
    ])
    expect(allUids.every((uid) => /^\d+$/.test(uid))).toBe(true)
    expect(allUids).toContain(MATCH_HISTORY_FIXTURE.target_uid)
  })

  it('keeps the two custom matches as the same 10-player roster swapped across camps', () => {
    const custom = MATCH_HISTORY_FIXTURE.matches.filter((m) => m.game_type === 6)
    const roster = (m: (typeof custom)[number]) =>
      [...m.team_blue, ...m.team_red].map((p) => p.uid).sort().join(',')
    expect(roster(custom[0])).toBe(roster(custom[1]))
    const blue0 = custom[0].team_blue.map((p) => p.uid).sort().join(',')
    const blue1 = custom[1].team_blue.map((p) => p.uid).sort().join(',')
    expect(blue0).not.toBe(blue1)
  })
})

describe('rebaseMatchHistoryPayload', () => {
  it('defaults anchor to MOCK_TODAY and preserves relative gaps', () => {
    const rebased = rebaseMatchHistoryPayload(MATCH_HISTORY_FIXTURE)
    const originalGap =
      MATCH_HISTORY_FIXTURE.matches[0].start_time -
      MATCH_HISTORY_FIXTURE.matches[MATCH_HISTORY_FIXTURE.matches.length - 1].start_time
    const rebasedGap =
      rebased.matches[0].start_time - rebased.matches[rebased.matches.length - 1].start_time
    expect(rebasedGap).toBe(originalGap)

    const latest = Math.max(...rebased.matches.map((m) => m.start_time))
    expect(latest).toBe(resolveAnchorEpoch(MOCK_TODAY))
  })

  it('accepts a custom anchor date', () => {
    const rebased = rebaseToMockToday(MATCH_HISTORY_FIXTURE, '2026-12-01')
    const latest = Math.max(...rebased.matches.map((m) => m.start_time))
    expect(latest).toBe(resolveAnchorEpoch('2026-12-01'))
    expect(rebased.matches[0].start_time_vn).toContain('2026-12-01')
  })

  it('throws for invalid anchor date', () => {
    expect(() => resolveAnchorEpoch('not-a-date')).toThrow(/Invalid anchorDate/)
  })
})

describe('mockMatchHistoryAdapter', () => {
  it('returns rebased fixture by default', async () => {
    const res = await mockMatchHistoryAdapter.fetchRecent('any-uid', 1011)
    expect(res.ok).toBe(true)
    expect(res.match_count).toBe(10)
    expect(Math.max(...res.matches.map((m) => m.start_time))).toBe(resolveAnchorEpoch(MOCK_TODAY))
  })

  it('supports custom anchor time', async () => {
    const adapter = createMockMatchHistoryAdapter({ anchorDate: '2026-11-20' })
    const res = await adapter.fetchRecent('any-uid', 1011)
    expect(Math.max(...res.matches.map((m) => m.start_time))).toBe(resolveAnchorEpoch('2026-11-20'))
  })
})

describe('match history scenarios', () => {
  it('filters only custom matches (game_type=6)', () => {
    const onlyCustom = customMatchesOnly(MATCH_HISTORY_FIXTURE)
    expect(onlyCustom.match_count).toBe(2)
    expect(onlyCustom.matches.every((m) => m.game_type === 6)).toBe(true)
  })

  it('builds provider error response', () => {
    const err = asProviderError('timeout')
    expect(err).toEqual({
      ok: false,
      target_uid: MATCH_HISTORY_FIXTURE.target_uid,
      logic_world_id: MATCH_HISTORY_FIXTURE.logic_world_id,
      match_count: 0,
      matches: [],
      error: 'timeout',
    })
  })

  it('marks a UID as missing/unlinked', () => {
    const uid = MATCH_HISTORY_FIXTURE.target_uid
    const next = withMissingUid(MATCH_HISTORY_FIXTURE, uid)
    const originalHits = MATCH_HISTORY_FIXTURE.matches.flatMap((m) => [...m.team_blue, ...m.team_red]).filter(
      (p) => p.uid === uid,
    ).length
    const missingHits = next.matches.flatMap((m) => [...m.team_blue, ...m.team_red]).filter(
      (p) => p.uid === `missing-${uid}`,
    ).length
    expect(originalHits).toBeGreaterThan(0)
    expect(missingHits).toBe(originalHits)
  })

  it('creates a conflict by flipping winner and player results', () => {
    const matchId = MATCH_HISTORY_FIXTURE.matches.find((m) => m.game_type === 6)!.match_id
    const base = MATCH_HISTORY_FIXTURE.matches.find((m) => m.match_id === matchId)!
    const conflicted = withConflict(MATCH_HISTORY_FIXTURE, matchId)
    const next = conflicted.matches.find((m) => m.match_id === matchId)!
    expect(next.win_camp).not.toBe(base.win_camp)
    expect(next.team_blue.every((p) => p.win === (next.win_camp === 1))).toBe(true)
    expect(next.team_red.every((p) => p.win === (next.win_camp === 2))).toBe(true)
  })

  it('creates duplicate candidate for needs_review', () => {
    const matchId = MATCH_HISTORY_FIXTURE.matches.find((m) => m.game_type === 6)!.match_id
    const next = withDuplicateCandidate(MATCH_HISTORY_FIXTURE, matchId)
    const matches = next.matches.filter((m) => m.match_id === matchId || m.match_id === `${matchId}_DUP`)
    expect(matches).toHaveLength(2)
    expect(next.match_count).toBe(MATCH_HISTORY_FIXTURE.match_count + 1)
  })

  it('simulates slow provider', async () => {
    vi.useFakeTimers()
    const adapter = createMockMatchHistoryAdapter()
    const promise = fetchRecentSlow(adapter, 'u1', 1011, 500)
    await vi.advanceTimersByTimeAsync(500)
    await expect(promise).resolves.toMatchObject({ ok: true, match_count: 10 })
    vi.useRealTimers()
  })
})

afterEach(() => {
  vi.useRealTimers()
})
