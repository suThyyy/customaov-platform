import { useState, type DragEvent } from 'react'

/** Kéo thẻ tướng thả sang thẻ đồng đội. */
export function useHeroDrag<P extends { id: string; side: 'a' | 'b' }>(onGive: (from: P, to: P) => void, onStart?: () => void) {
  const [dragged, setDragged] = useState<P | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const end = () => {
    setDragged(null)
    setOverId(null)
  }
  const isTarget = (player: P) => Boolean(dragged && dragged.id !== player.id && dragged.side === player.side)
  return {
    isTarget,
    isOver: (player: P) => overId === player.id && isTarget(player),
    sourceProps: (player: P, enabled: boolean) =>
      enabled
        ? {
            draggable: true,
            onDragStart: (event: DragEvent) => {
              event.dataTransfer.setData('application/x-hero-owner', player.id)
              event.dataTransfer.effectAllowed = 'move'
              onStart?.()
              setDragged(player)
            },
            onDragEnd: end,
          }
        : {},
    targetProps: (player: P) =>
      isTarget(player)
        ? {
            onDragOver: (event: DragEvent) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setOverId(player.id)
            },
            onDragLeave: () => setOverId(null),
            onDrop: (event: DragEvent) => {
              event.preventDefault()
              if (dragged) onGive(dragged, player)
              end()
            },
          }
        : {},
  }
}
