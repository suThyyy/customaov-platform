import type { ControlState, LineupDraft } from '../../contract'

export interface LineupEditorProps {
  editing: NonNullable<ControlState['editing']>
  swapSides: boolean
  saving: boolean
  onSave(draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft>
  onDirtyChange(dirty: boolean): void
}

export function LineupEditor(props: LineupEditorProps) {
  void props
  return null
}
