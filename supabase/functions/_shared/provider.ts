import fixture from './lienquan-recent-matches.json' with { type: 'json' }

export interface ProviderPayload {
  ok?: boolean
  target_uid?: string
  logic_world_id?: number
  match_count?: number
  matches: Array<Record<string, unknown>>
  [key: string]: unknown
}

type SeriesGameRow = { id: string; series_id: string; started_at: string; ended_at: string | null }

const typedFixture = fixture as ProviderPayload
const FIXTURE_LATEST_EPOCH = Math.max(...(typedFixture.matches ?? []).map((m) => Number(m.start_time ?? 0)))

function clone<T>(v: T): T { return JSON.parse(JSON.stringify(v)) as T }

export function rebasePayloadToAnchor(payload: ProviderPayload, anchorEpoch: number): ProviderPayload {
  const next = clone(payload)
  next.matches = (next.matches ?? []).map((m) => {
    const start = anchorEpoch - (FIXTURE_LATEST_EPOCH - Number(m.start_time ?? 0))
    const copy = { ...m, start_time: start }
    return copy
  })
  next.match_count = next.matches.length
  return next
}

export async function fetchMockProviderPayload(game: SeriesGameRow): Promise<ProviderPayload> {
  // Anchor to game start time (hour-of-match), per HUY-67 requirement.
  const anchorMs = Date.parse(game.started_at)
  if (Number.isNaN(anchorMs)) throw new Error('Invalid game.started_at for mock provider')
  const anchorEpoch = Math.floor(anchorMs / 1000)
  return rebasePayloadToAnchor(clone(typedFixture), anchorEpoch)
}

export function getFixturePayload(): ProviderPayload {
  return clone(typedFixture)
}
