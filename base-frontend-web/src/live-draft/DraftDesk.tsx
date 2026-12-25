import { useEffect, useMemo, useRef } from 'react'
import { QuickPick, type QuickPickProps } from '../components/domain/quick-pick'
import { normalizeHeroKey } from '../broadcast/v2/lineup/heroSearch'
import { DraftSetup } from './DraftSetup'
import { LiveDraft } from './LiveDraft'
import type { LiveDraftSession } from './useLiveDraft'

interface DraftDeskProps extends QuickPickProps {
  session: LiveDraftSession
}

/** Khai đội hình của một ván: cấm chọn theo lượt nếu host bật, còn lại là Quick Pick. */
export function DraftDesk({ session, ...pick }: DraftDeskProps) {
  const { running, draft } = session
  const { readOnly = false, onLockedChange, value, players, heroes, saveState, onRetry } = pick
  const draftedHere = useRef(false)
  useEffect(() => {
    if (!running) return
    draftedHere.current = true
    onLockedChange?.(false)
  }, [running, onLockedChange])

  const finished = Boolean(draft) && !running
  const byTurns = finished && session.config.mode !== 'quick'
  const bannedHeroes = useMemo(() => (byTurns ? draft?.entries.flatMap(entry => (entry.kind === 'ban' && entry.hero ? [entry.hero] : [])) : undefined),
    [byTurns, draft])
  // Host đã sửa ở Quick Pick thì không cho lùi lượt nữa, vì lùi sẽ xóa phần vừa sửa.
  const untouched = finished && draft!.entries.every(entry => !entry.playerId || !entry.hero
    || normalizeHeroKey(value.find(row => row.member_id === entry.playerId)?.hero ?? '') === normalizeHeroKey(entry.hero))

  if (readOnly) return <QuickPick {...pick} />
  return <div className="grid min-w-0 gap-3">
    <DraftSetup session={session} hasHeroes={value.some(row => row.hero)} />
    {running ? <>
      <LiveDraft session={session} players={players} heroes={heroes} sideLabels={pick.sideLabels} blueSide={pick.blueSide}
        globalBan={pick.globalBan} globalBanEnabled={pick.globalBanEnabled} />
      {saveState === 'error' && <p role="alert" className="ld-save-error">Chưa lưu được đội hình. {onRetry &&
        <button type="button" className="ld-btn" onClick={onRetry}>Thử lại</button>}</p>}
      {pick.actions && <div className="flex flex-wrap items-center justify-end gap-2">{pick.actions}</div>}
    </> : <>
      {untouched && byTurns && <div className="ld-finished">
        <span>Đã xong lượt cấm chọn. Kiểm tra đường đi rồi bấm Chốt đội hình.</span>
        <button type="button" className="ld-btn" onClick={session.undo}>Hoàn tác lượt cuối</button>
      </div>}
      <QuickPick {...pick} startOpen={draftedHere.current} bannedHeroes={bannedHeroes} uniqueAcrossTeams={pick.uniqueAcrossTeams || byTurns} />
    </>}
  </div>
}
