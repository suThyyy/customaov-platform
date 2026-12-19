import type { EventData, Graph, Source, Node, Row } from './types'

export function graphSize(format: EventData['format'], count: number) {
  if (!Number.isSafeInteger(count)) throw Error('INVALID_INPUT')
  if (count < 2) throw Error('MATCH_NOT_READY')
  const groups = format === 'GROUP_KNOCKOUT' ? Math.max(1, Math.round(count / 4)) : 0
  const width = 2 ** Math.ceil(Math.log2(groups * 2 || count))
  const sizePerGroup = groups ? Math.floor(count / groups) : 0
  const fixtures = groups ? groups * sizePerGroup * (sizePerGroup - 1) / 2 + (count % groups) * sizePerGroup : 0
  if ((width - 1) * (format === 'DE' ? 2 : 1) + fixtures > 2048) throw Error('GRAPH_RESOURCE_LIMIT')
  return { groups, width }
}

export function compile(format: EventData['format'], count: number, version: number): Graph {
  const { groups, width } = graphSize(format, count)
  const initial: Graph['initial'] = [],
    nodes: Node[] = []
  const add = (stage: string, key: string, sources: Source[], group?: number): Source => {
    const id = 'v' + version + ':' + key
    nodes.push({ id, stage, sources, group })
    return { kind: 'WINNER', match: id }
  }
  const leaves: Source[] = []
  if (groups) {
    for (let g = 1; g <= groups; g++) {
      const pool = Array.from({ length: Math.floor(count / groups) + Number(g <= count % groups) }, (_, i) => ({
        kind: 'INITIAL' as const,
        slot: initial.length + i + 1,
        group: g,
      }))
      initial.push(...pool)
      pool.forEach((a, i) =>
        pool.slice(i + 1).forEach((b, j) => add('GROUP', 'G' + g + '-' + (i + 1) + '-' + (i + j + 2), [a, b], g)),
      )
      leaves.push(
        { kind: 'GROUP_RANK', group: g, rank: 1 },
        { kind: 'GROUP_RANK', group: g % 2 ? Math.min(g + 1, groups) : g - 1, rank: 2 },
      )
    }
  } else {
    for (let slot = 1; slot <= count; slot++) initial.push({ kind: 'INITIAL', slot })
    leaves.push(...initial)
  }
  const size = leaves.length
  let upper: Source[] = [],
    lower: Source[] = [],
    round = 0,
    lr = 0
  for (let i = 0; i < width / 2; i++)
    upper.push(leaves.shift()!, i < width - size ? { kind: 'BYE' } : leaves.shift()!)
  function pair(xs: Source[], stage: string, r: number) {
    return Array.from({ length: xs.length / 2 }, (_, i) =>
      add(stage, stage + r + '-' + (i + 1), xs.slice(i * 2, i * 2 + 2)),
    )
  }
  while (upper.length > 1) {
    upper = pair(upper, groups ? 'K' : 'W', ++round)
    if (format === 'DE') {
      const lost: Source[] = upper.map((x) => ({ ...x, kind: 'LOSER', match: 'match' in x ? x.match : '' }))
      if (round === 1) lower = lost
      else {
        lr++
        lower = lower.map((x, i) => add('L', 'L' + lr + '-' + (i + 1), [x, lost[lost.length - i - 1]]))
      }
      if (lower.length > 1) lower = pair(lower, 'L', ++lr)
    }
  }
  if (lower.length) add('FINAL', 'GF', [upper[0], lower[0]])
  return { initial, nodes, final: nodes[nodes.length - 1].id, count }
}
export const tied = (a: Row, b: Row) => a.points === b.points && a.difference === b.difference && a.h2h === b.h2h
export function resolve(t: EventData, orders: Record<number, string[]> = {}) {
  const graph = t.graph!
  const map = new Map(t.matches.map((m) => [m.node_id, m]))
  const groups = new Set(graph.initial.map((s) => s.group).filter((n): n is number => !!n))
  t.standings = Array.from(groups, (group) => {
    const ids = graph.initial.filter((s) => s.group === group).map((s) => t.placements[s.slot])
    const games = graph.nodes.filter((n) => n.group === group).map((n) => map.get(n.id)!)
    const rows = ids.filter(Boolean).map((team_id) => {
      const played = games.filter((m) => m.finalized_at && [m.team_a, m.team_b].includes(team_id))
      const wins = played.filter((m) => m.winner_id === team_id).length
      return {
        team_id,
        played: played.length,
        wins,
        losses: played.length - wins,
        points: wins * (t.points_per_win ?? 0),
        difference: played.reduce((v, m) => v + (m.team_a === team_id ? 1 : -1) * (m.score_a - m.score_b), 0),
        h2h: 0,
        tied: 0,
      }
    })
    for (const r of rows)
      r.h2h = games.filter(
        (m) =>
          m.winner_id === r.team_id &&
          rows.some((o) => o.team_id === m.loser_id && o.points === r.points && o.difference === r.difference),
      ).length
    for (const r of rows) r.tied = rows.filter((o) => tied(o, r)).length
    const order = orders[group] || []
    rows.sort(
      (a, b) =>
        b.points - a.points ||
        b.difference - a.difference ||
        b.h2h - a.h2h ||
        order.indexOf(a.team_id) - order.indexOf(b.team_id),
    )
    return {
      group,
      standing: {
        complete: ids.every(Boolean) && games.every((m) => m.finalized_at),
        unresolved: !order.length && rows.some((r) => r.tied > 1),
        rows,
      },
    }
  })
  // undefined means pending, null means a structurally empty branch.
  function source(s: Source) {
    if (s.kind === 'INITIAL') return t.placements[s.slot]
    if (s.kind === 'BYE') return null
    if (s.kind === 'GROUP_RANK') {
      const rank = t.standings.find((v) => v.group === s.group)?.standing
      return rank?.complete && !rank.unresolved ? rank.rows[s.rank - 1]?.team_id : undefined
    }
    const prev = map.get(s.match)!
    return prev.finalized_at ? ((s.kind === 'WINNER' ? prev.winner_id : prev.loser_id) ?? null) : undefined
  }
  for (const node of graph.nodes) {
    const m = map.get(node.id)!
    if (m.finalized_at && t.locked_at) continue
    const [a, b] = node.sources.map(source)
    Object.assign(m, { team_a: a, team_b: b, winner_id: null, result_type: null, finalized_at: null })
    if (a !== undefined && b !== undefined && (!a || !b))
      Object.assign(m, { winner_id: a || b, result_type: 'BYE', finalized_at: new Date().toISOString() })
  }
}
export function generate(t: EventData) {
  t.graph = compile(t.format, t.registrations.filter((r) => r.status === 'approved').length, ++t.graph_version)
  t.placements = {}
  t.state = 'READY'
  t.matches = t.graph.nodes.map((n) => ({
    node_id: n.id,
    tournament_id: t.id,
    best_of: 1,
    score_a: 0,
    score_b: 0,
  }))
  resolve(t)
}
