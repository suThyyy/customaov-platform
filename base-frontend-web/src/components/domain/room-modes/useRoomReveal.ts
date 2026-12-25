import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RoomV2State } from '../../../api/roomModesTypes'
import { stageOf } from './roomFlow'

type Reveal = 'split' | 'again' | 'victory' | 'final'
const duration = { split: 2100, again: 1200, victory: 2300, final: 2700 }

export function useRoomReveal(state: RoomV2State | null, connected: boolean) {
  const board = useRef<HTMLDivElement>(null)
  const swap = useRef(new Map<string, DOMRect>())
  function captureSwap(first: string, second: string) {
    swap.current.clear()
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    board.current?.querySelectorAll<HTMLElement>('[data-player]').forEach(node => {
      const id = node.dataset.player
      if (id === first || id === second) swap.current.set(id, node.getBoundingClientRect())
    })
  }
  const previous = useRef<RoomV2State | null>(null)
  const requested = useRef<'split' | 'again' | null>(null)
  const [motion, setMotion] = useState<{ type: Reveal; version: number } | null>(null)

  useLayoutEffect(() => {
    const before = previous.current
    previous.current = state
    if (!connected || !state || !before || before.room.id !== state.room.id) {
      requested.current = null
      swap.current.clear()
      setMotion(null)
      return
    }
    if (before.version === state.version) return
    const stage = stageOf(state)
    const prior = stageOf(before)
    const rosterChanged = state.currentPlayers.length !== before.currentPlayers.length ||
      state.currentPlayers.some((p,i) => p.member_id !== before.currentPlayers[i]?.member_id || p.team !== before.currentPlayers[i]?.team || p.slot !== before.currentPlayers[i]?.slot)
    if (stage === 'split' && prior === 'split' && rosterChanged && swap.current.size) {
      board.current?.querySelectorAll<HTMLElement>('[data-player]').forEach(node => {
        const old = swap.current.get(node.dataset.player ?? '')
        if (!old) return
        const next = node.getBoundingClientRect()
        node.animate?.([
          { transform: `translate(${old.left-next.left}px,${old.top-next.top}px)` },
          { transform: 'none' },
        ], { duration: 250, easing: 'ease-out' })
      })
      swap.current.clear()
    }
    const game = state.games.at(-1)
    let type: Reveal | undefined
    if (stage === 'split' && state.currentPlayers.length === 10 && state.currentPlayers.every(p => p.team)) {
      if (requested.current || prior === 'gather') {
        type = requested.current ?? (state.preparation?.rotation === 'requeue' ? 'again' : 'split')
        requested.current = null
      }
    }
    if (stage === 'result' && prior === 'ingame' && game?.id === before.games.at(-1)?.id &&
      game?.winner && game.ended_at && !game.cancelled_at && !state.series?.aborted) {
      type = state.room.room_mode === 'COMPETITIVE' && state.series?.complete ? 'final' : 'victory'
    }
    if (stage === 'result' && (prior === 'split' || prior === 'gather') && state.series?.complete &&
        state.series.forfeit_loser && state.series.id === before.preparation?.series_id) type = 'final'
    if (type && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setMotion({type, version:state.version})
    } else if (stage !== prior || state.series?.aborted || (stage === 'split' && rosterChanged)) {
      setMotion(null)
    }
  }, [state, connected])

  useEffect(() => {
    if (!motion) return
    const timer = window.setTimeout(() => setMotion(null), duration[motion.type])
    return () => window.clearTimeout(timer)
  }, [motion])

  return { board, captureSwap, clearSwap: () => swap.current.clear(), motion, requested, skip: () => setMotion(null) }
}
