import type { Graph, Source } from './types'
export const sourceLabel = (s: Source) =>
  s.kind === 'INITIAL'
    ? 'Vị trí ' + s.slot
    : s.kind === 'BYE'
      ? 'Miễn đấu'
      : s.kind === 'GROUP_RANK'
        ? (s.rank === 1 ? 'Nhất' : 'Nhì') + ' bảng ' + s.group
        : (s.kind === 'WINNER' ? 'Thắng ' : 'Thua ') + s.match.split(':').pop()
export function layout(graph: Graph) {
  const nodes = graph.nodes.filter((n) => n.stage !== 'GROUP')
  const depth = new Map<string, number>(),
    counts = new Map<string, number>()
  const cols = nodes.map((n) => {
    const d = Math.max(0, ...n.sources.map((s) => ('match' in s ? (depth.get(s.match) ?? -1) + 1 : 0)))
    depth.set(n.id, d)
    const key = n.stage + d,
      index = counts.get(key) ?? 0
    counts.set(key, index + 1)
    return { n, d, index, key }
  })
  const top = Math.max(1, ...cols.filter((c) => c.n.stage !== 'L').map((c) => c.index + 1)) * 208
  const bottom = Math.max(0, ...cols.filter((c) => c.n.stage === 'L').map((c) => c.index + 1)) * 208
  const cards = cols.map(({ n, d, index, key }) => {
    const lower = n.stage === 'L'
    const y = (lower ? top + 56 : 0) + ((index + 0.5) * (lower ? bottom : top)) / counts.get(key)! - 64
    return { n, x: d * 328 + 8, y }
  })
  const byId = new Map(cards.map((p) => [p.n.id, p]))
  const edges = cards.flatMap((p) =>
    p.n.sources.flatMap((s, i) => {
      if (!('match' in s)) return []
      const from = byId.get(s.match)
      if (!from) return []
      const x = from.x + 264,
        y = from.y + 80,
        end = p.y + 60 + i * 40,
        loss = s.kind === 'LOSER'
      const path =
        loss && p.x - x > 80
          ? 'M' + x + ' ' + y + 'h20V' + (top + 44) + 'H' + (p.x - 20) + 'V' + end + 'H' + p.x
          : 'M' + x + ' ' + y + 'H' + (x + (loss ? 16 : 32)) + 'V' + end + 'H' + p.x
      return [{ path, loss }]
    }),
  )
  return { cards, edges, width: Math.max(...cards.map((p) => p.x)) + 280, height: top + bottom + 64, top }
}
