import type { DraftView } from '../live-draft/state'
import type { Frame } from './model'

export interface DraftStageProps {
  /** a luôn là đội bên xanh, b là đội bên đỏ. */
  frame: Frame
  view: DraftView
  /** Cửa sổ trình chiếu, không phải cửa sổ của host. */
  win: Window
  reduced: boolean
}

export function DraftStage({ frame, view }: DraftStageProps) {
  return <section data-turn={view.turn?.tone}>{frame.a.name} – {frame.b.name}</section>
}
