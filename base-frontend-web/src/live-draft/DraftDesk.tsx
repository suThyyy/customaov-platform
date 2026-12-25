import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QuickPick, type QuickPickProps } from '../components/domain/quick-pick'
import { DraftSetup } from './DraftSetup'
import { FinishedDraft } from './FinishedDraft'
import { LiveDraft } from './LiveDraft'
import type { LiveDraftSession } from './useLiveDraft'

interface DraftDeskProps extends QuickPickProps {
  session: LiveDraftSession
  /** Phòng đã có nút Đổi bên thì bên xanh luôn đi trước. */
  fixedSides?: boolean
}

/** Khai đội hình của một ván: cấm chọn theo lượt nếu host bật, còn lại là Quick Pick. */
export function DraftDesk({ session, fixedSides = false, ...pick }: DraftDeskProps) {
  const { running, draft } = session
  const { readOnly = false, onLockedChange, value, players, heroes, saveState, onRetry } = pick
  const draftedHere = useRef(false)
  const [locked, setLocked] = useState(false)
  const [redoing, setRedoing] = useState(false)
  const reportLocked = useCallback((next: boolean) => {
    setLocked(next)
    onLockedChange?.(next)
  }, [onLockedChange])
  useEffect(() => {
    if (!running) return
    draftedHere.current = true
    setRedoing(false)
    reportLocked(false)
  }, [running, reportLocked])

  const byTurns = Boolean(draft) && !running && session.config.mode !== 'quick'
  const bannedHeroes = useMemo(() => (byTurns ? draft?.entries.flatMap(entry => (entry.kind === 'ban' && entry.hero ? [entry.hero] : [])) : undefined),
    [byTurns, draft])

  const blueSide = pick.blueSide ?? 'a'
  const redSide = blueSide === 'a' ? 'b' : 'a'
  const firstLabels = fixedSides ? undefined
    : { blue: pick.sideLabels?.[blueSide] ?? 'Đội Xanh', red: pick.sideLabels?.[redSide] ?? 'Đội Đỏ' }

  if (readOnly) return <QuickPick {...pick} />
  return <div className="grid min-w-0 gap-3">
    {byTurns && <FinishedDraft session={session} sideLabels={pick.sideLabels} blueSide={pick.blueSide} locked={locked}
      redoing={redoing} onRedo={() => setRedoing(open => !open)} />}
    {(!byTurns || redoing) && <DraftSetup session={session} hasHeroes={value.some(row => row.hero)} firstLabels={firstLabels} />}
    {running ? <>
      <LiveDraft session={session} players={players} heroes={heroes} sideLabels={pick.sideLabels} blueSide={pick.blueSide}
        globalBan={pick.globalBan} globalBanEnabled={pick.globalBanEnabled} />
      {saveState === 'error' && <p role="alert" className="ld-save-error">Chưa lưu được đội hình. {onRetry &&
        <button type="button" className="ld-btn" onClick={onRetry}>Thử lại</button>}</p>}
      {pick.actions && <div className="flex flex-wrap items-center justify-end gap-2">{pick.actions}</div>}
    </> : <QuickPick {...pick} onLockedChange={reportLocked} startOpen={draftedHere.current} bannedHeroes={bannedHeroes}
      firstSide={byTurns && draft?.config.first === 'red' ? redSide : blueSide}
      uniqueAcrossTeams={pick.uniqueAcrossTeams || byTurns} />}
  </div>
}
