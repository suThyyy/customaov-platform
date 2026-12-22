import type { Graph, Source } from './types'
// Shared bounds keep the SVG connection points aligned with the two team rows.
export const cardWidth = 222
export const cardHeight = 110
const rowPitch = cardHeight + 16
const columnPitch = cardWidth + 52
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
  const top = Math.max(1, ...cols.filter((c) => c.n.stage !== 'L').map((c) => c.index + 1)) * rowPitch
  const bottom = Math.max(0, ...cols.filter((c) => c.n.stage === 'L').map((c) => c.index + 1)) * rowPitch
  const cards = cols.map(({ n, d, index, key }) => {
    const lower = n.stage === 'L'
    const y = (lower ? top + 48 : 0) + ((index + 0.5) * (lower ? bottom : top)) / counts.get(key)! - cardHeight / 2
    return { n, x: d * columnPitch + 8, y }
  })
  const byId = new Map(cards.map((p) => [p.n.id, p]))
  const edges = cards.flatMap((p) =>
    p.n.sources.flatMap((s, i) => {
      if (!('match' in s)) return []
      const from = byId.get(s.match)
      if (!from) return []
      const x = from.x + cardWidth,
        y = from.y + cardHeight / 2,
        end = p.y + cardHeight / 2 + (i ? 15 : -15),
        loss = s.kind === 'LOSER'
      const path =
        loss && p.x - x > 80
          ? 'M' + x + ' ' + y + 'h20V' + (top + 44) + 'H' + (p.x - 20) + 'V' + end + 'H' + p.x
          : 'M' + x + ' ' + y + 'H' + (x + (loss ? 16 : 32)) + 'V' + end + 'H' + p.x
      return [{ path, loss, from:s.match, to:p.n.id }]
    }),
  )
  return { cards, edges, width: Math.max(0,...cards.map((p) => p.x)) + cardWidth + 8, height: top + bottom + (bottom ? 48 : 0), top }
}
