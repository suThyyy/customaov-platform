import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { heroesRoomV2 } from '../../../../api/roomModes'
import { Insignia } from '../../../../components/domain/RoomStage'
import type { HeroRole } from '../../../../game-data'
import type {
  ControlMember,
  ControlState,
  DisplaySide,
  DraftSlot,
  Lane,
  LineupDraft,
  SourceSide,
} from '../../contract'
import { BroadcastApiError } from '../../errors'
import { buildHeroRoleMap, normalizeHeroKey } from '../../lineup/heroSearch'
import {
  countMissingByTeam,
  createLineupDraftState,
  lineupDraftReducer,
  nextEmptySlot,
  reconcile,
  validateLineupDraft,
} from '../../lineup/lineupDraft'
import { HeroFace, HeroPicker, LaneIcon } from './HeroPicker'
import { LANE_BY_KEY } from './lanes'
import './lineup.css'

export interface LineupEditorProps {
  editing: NonNullable<ControlState['editing']>
  swapSides: boolean
  saving: boolean
  onSave(draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft>
  onDirtyChange(dirty: boolean): void
  focusRequest?: { memberId: string | null; seq: number } | null
}

type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict'

const AUTOSAVE_DELAY_MS = 300

function isRevisionConflict(err: unknown): boolean {
  if (err instanceof BroadcastApiError) return err.code === 'REVISION_CONFLICT'
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return (err as { code?: unknown }).code === 'REVISION_CONFLICT'
  }
  return err instanceof Error && err.message.includes('REVISION_CONFLICT')
}

export function LineupEditor({
  editing,
  swapSides,
  saving,
  onSave,
  onDirtyChange,
  focusRequest = null,
}: LineupEditorProps) {
  const [state, dispatch] = useReducer(lineupDraftReducer, editing.draft, createLineupDraftState)
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null)
  const [swapMode, setSwapMode] = useState(false)
  const [swapFirstId, setSwapFirstId] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [catalog, setCatalog] = useState<readonly string[]>([])
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [roleMap, setRoleMap] = useState<Map<string, HeroRole> | undefined>(undefined)

  const slotButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const catalogReqRef = useRef(0)
  const draftRef = useRef<LineupDraft>(state.draft)
  const serverVersionRef = useRef<number>(editing.draft.version)
  const dirtyRef = useRef(false)
  const changeSeqRef = useRef(0)
  const saveInFlightRef = useRef(false)
  const pendingResaveRef = useRef(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const onSaveRef = useRef(onSave)
  const onDirtyChangeRef = useRef(onDirtyChange)

  useEffect(() => {
    draftRef.current = state.draft
  }, [state.draft])

  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])

  useEffect(() => {
    onDirtyChangeRef.current = onDirtyChange
  }, [onDirtyChange])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  // Nạp danh mục tướng của phòng (không rơi về Mock khi lỗi) và bản đồ vai gợi ý.
  const loadCatalog = useCallback(() => {
    const reqId = ++catalogReqRef.current
    setCatalogStatus('loading')
    void heroesRoomV2()
      .then(list => {
        if (!mountedRef.current || reqId !== catalogReqRef.current) return
        setCatalog(list)
        setCatalogStatus('ready')
      })
      .catch(() => {
        if (!mountedRef.current || reqId !== catalogReqRef.current) return
        setCatalog([])
        setCatalogStatus('error')
      })
  }, [])

  useEffect(() => {
    let active = true
    loadCatalog()
    void import('../../../../game-data')
      .then(mod => {
        if (active) setRoleMap(buildHeroRoleMap(mod.HEROES))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [loadCatalog])

  const setDirty = useCallback((nextDirty: boolean) => {
    if (dirtyRef.current === nextDirty) return
    dirtyRef.current = nextDirty
    onDirtyChangeRef.current(nextDirty)
  }, [])

  const flushSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    if (saveInFlightRef.current) {
      pendingResaveRef.current = true
      return
    }

    const currentDraft = draftRef.current
    const seqAtStart = changeSeqRef.current
    saveInFlightRef.current = true
    setSaveStatus('saving')

    try {
      const saved = await onSaveRef.current({
        gameRef: currentDraft.gameRef,
        version: serverVersionRef.current,
        slots: currentDraft.slots,
      })
      if (!mountedRef.current) return
      saveInFlightRef.current = false

      if (draftRef.current.gameRef !== currentDraft.gameRef) {
        if (pendingResaveRef.current) {
          pendingResaveRef.current = false
          void flushSave()
        }
        return
      }
      serverVersionRef.current = saved.version

      if (changeSeqRef.current > seqAtStart || pendingResaveRef.current) {
        pendingResaveRef.current = false
        void flushSave()
      } else {
        setSaveStatus('saved')
        setDirty(false)
      }
    } catch (err) {
      if (!mountedRef.current) return
      saveInFlightRef.current = false
      if (draftRef.current.gameRef !== currentDraft.gameRef) {
        if (pendingResaveRef.current) {
          pendingResaveRef.current = false
          void flushSave()
        }
        return
      }
      pendingResaveRef.current = false
      setSaveStatus(isRevisionConflict(err) ? 'conflict' : 'error')
    }
  }, [setDirty])

  const scheduleAutoSave = useCallback(() => {
    changeSeqRef.current += 1
    setDirty(true)
    setSaveStatus('saving')
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null
      void flushSave()
    }, AUTOSAVE_DELAY_MS)
  }, [flushSave, setDirty])

  // Đồng bộ khi đổi ván/trận hoặc khi đội hình trong phòng thay đổi giữa lúc soạn.
  useEffect(() => {
    if (editing.context.gameRef !== draftRef.current.gameRef) {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      pendingResaveRef.current = false
      dispatch({ type: 'RESET', draft: editing.draft })
      serverVersionRef.current = editing.draft.version
      setActiveMemberId(null)
      setSwapMode(false)
      setSwapFirstId(null)
      setSaveStatus('saved')
      setDirty(false)
      return
    }

    const rosterChanged = reconcile(draftRef.current, editing.members).hasChanges
    dispatch({ type: 'RECONCILE', members: editing.members })

    if (!dirtyRef.current && editing.draft.version > serverVersionRef.current) {
      serverVersionRef.current = editing.draft.version
      if (!rosterChanged) {
        dispatch({ type: 'RESET', draft: editing.draft })
        setSaveStatus('saved')
      }
    }
  }, [editing, setDirty])

  const lastFocusSeqRef = useRef(0)
  useEffect(() => {
    if (!focusRequest || focusRequest.seq === lastFocusSeqRef.current) return
    lastFocusSeqRef.current = focusRequest.seq
    if (editing.members.length === 0) return
    const targetId =
      focusRequest.memberId ??
      nextEmptySlot(draftRef.current.slots) ??
      editing.members[0]?.memberId ??
      null
    if (!targetId) return
    setSwapMode(false)
    setSwapFirstId(null)
    setActiveMemberId(targetId)
    queueMicrotask(() => {
      slotButtonRefs.current.get(targetId)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    })
  }, [focusRequest, editing.members])

  const effectiveCatalog = useMemo(() => {
    const merged = [...catalog]
    const seen = new Set(merged.map(normalizeHeroKey))
    for (const slot of state.draft.slots) {
      if (slot.hero && !seen.has(normalizeHeroKey(slot.hero))) {
        seen.add(normalizeHeroKey(slot.hero))
        merged.push(slot.hero)
      }
    }
    return merged
  }, [catalog, state.draft.slots])

  const memberById = useMemo(
    () => new Map<string, ControlMember>(editing.members.map(m => [m.memberId, m])),
    [editing.members],
  )

  const slotByMemberId = useMemo(
    () => new Map<string, DraftSlot>(state.draft.slots.map(s => [s.memberId, s])),
    [state.draft.slots],
  )

  const missingByTeam = useMemo(
    () => countMissingByTeam(state.draft, editing.members),
    [state.draft, editing.members],
  )

  const validation = useMemo(
    () => validateLineupDraft(state.draft, editing.members),
    [state.draft, editing.members],
  )

  const dupHeroKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const item of validation.duplicateHeroes) {
      keys.add(normalizeHeroKey(item.hero))
    }
    return keys
  }, [validation.duplicateHeroes])

  const dupLaneKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const item of validation.duplicateLanes) {
      keys.add(`${item.side}:${item.lane}`)
    }
    return keys
  }, [validation.duplicateLanes])

  const replacedSet = useMemo(() => new Set(state.replacedMemberIds), [state.replacedMemberIds])

  const totalMissingSlots =
    missingByTeam.a.incompleteSlots +
    missingByTeam.b.incompleteSlots +
    missingByTeam.a.missingMembers +
    missingByTeam.b.missingMembers

  const resolvedActiveMemberId =
    activeMemberId && memberById.has(activeMemberId) ? activeMemberId : null
  const activeMember = resolvedActiveMemberId ? memberById.get(resolvedActiveMemberId) ?? null : null
  const activeSlot = resolvedActiveMemberId
    ? slotByMemberId.get(resolvedActiveMemberId) ?? {
        memberId: resolvedActiveMemberId,
        lane: null,
        hero: null,
      }
    : null

  const usedHeroes = useMemo(() => {
    const map = new Map<string, string>()
    for (const member of editing.members) {
      if (member.memberId === resolvedActiveMemberId) continue
      const hero = slotByMemberId.get(member.memberId)?.hero
      if (hero) map.set(normalizeHeroKey(hero), member.name)
    }
    return map
  }, [editing.members, resolvedActiveMemberId, slotByMemberId])

  const displaySideOf = (side: SourceSide): DisplaySide =>
    (side === 'a') !== swapSides ? 'blue' : 'red'

  const closePickerAndReturnFocus = useCallback((returnToId: string | null) => {
    setActiveMemberId(null)
    if (returnToId) {
      queueMicrotask(() => {
        slotButtonRefs.current.get(returnToId)?.focus()
      })
    }
  }, [])

  const handleSlotClick = (memberId: string) => {
    if (swapMode) {
      if (!swapFirstId) {
        setSwapFirstId(memberId)
        return
      }
      if (swapFirstId !== memberId) {
        dispatch({ type: 'SWAP_HEROES', memberIdA: swapFirstId, memberIdB: memberId })
        scheduleAutoSave()
      }
      setSwapMode(false)
      setSwapFirstId(null)
      return
    }
    setActiveMemberId(prev => (prev === memberId ? null : memberId))
  }

  const handleSelectHero = (hero: string) => {
    if (!resolvedActiveMemberId) return
    const nextSlots = state.draft.slots.map(s =>
      s.memberId === resolvedActiveMemberId ? { ...s, hero } : s,
    )
    const updatedCurrent = nextSlots.find(s => s.memberId === resolvedActiveMemberId)
    dispatch({ type: 'ASSIGN_HERO', memberId: resolvedActiveMemberId, hero })
    scheduleAutoSave()

    if (updatedCurrent?.lane) {
      const nextId = nextEmptySlot(nextSlots, resolvedActiveMemberId)
      if (nextId) {
        setActiveMemberId(nextId)
      } else {
        closePickerAndReturnFocus(resolvedActiveMemberId)
      }
    }
  }

  const teamMembersBySide = useMemo<Record<SourceSide, ControlMember[]>>(
    () => ({
      a: editing.members.filter(m => m.side === 'a').sort((x, y) => x.slot - y.slot),
      b: editing.members.filter(m => m.side === 'b').sort((x, y) => x.slot - y.slot),
    }),
    [editing.members],
  )

  const teamSlotNumberByMemberId = useMemo(() => {
    const map = new Map<string, number>()
    for (const side of ['a', 'b'] as const) {
      teamMembersBySide[side].forEach((member, idx) => {
        map.set(member.memberId, idx + 1)
      })
    }
    return map
  }, [teamMembersBySide])

  const handleSelectLane = (lane: Lane) => {
    if (!resolvedActiveMemberId) return
    dispatch({
      type: 'ASSIGN_LANE',
      memberId: resolvedActiveMemberId,
      lane,
      members: editing.members,
    })
    scheduleAutoSave()
  }

  const handleUndo = () => {
    if (state.history.length === 0) return
    dispatch({ type: 'UNDO' })
    scheduleAutoSave()
  }

  const handleTakeLatest = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    dispatch({ type: 'RESET', draft: editing.draft })
    serverVersionRef.current = editing.draft.version
    setSaveStatus('saved')
    setDirty(false)
  }

  const effectiveSaveStatus: SaveStatus =
    saving && saveStatus !== 'conflict' ? 'saving' : saveStatus

  const orderedSides: readonly SourceSide[] = swapSides ? ['b', 'a'] : ['a', 'b']
  const swapFirstMember = swapFirstId ? memberById.get(swapFirstId) : null

  return (
    <section className="obsl-editor" aria-labelledby="obsl-ed-title">
      <div className="obsl-head">
        <h2 className="obsl-title" id="obsl-ed-title">
          Đội hình xuất trận
        </h2>
        {editing.members.length > 0 && (
          <span
            className={`obsl-status ${totalMissingSlots > 0 ? 'obsl-status--warn' : 'obsl-status--ok'}`}
          >
            {totalMissingSlots > 0 ? `Còn thiếu ${totalMissingSlots} ô` : 'Đủ 10 ô'}
          </span>
        )}
        <span
          className={`obsl-save${effectiveSaveStatus === 'error' || effectiveSaveStatus === 'conflict' ? ' obsl-save--error' : ''}`}
          aria-live="polite"
        >
          {effectiveSaveStatus === 'saving' && 'Đang lưu…'}
          {effectiveSaveStatus === 'saved' && 'Đã lưu'}
          {effectiveSaveStatus === 'error' && (
            <>
              <span>Chưa lưu được</span>
              <button
                type="button"
                className="obsl-btn"
                onClick={() => {
                  void flushSave()
                }}
              >
                Thử lại
              </button>
            </>
          )}
          {effectiveSaveStatus === 'conflict' && 'Có bản mới từ thiết bị khác'}
        </span>
        <span className="obsl-grow" />
        <div className="obsl-actions">
          <button
            type="button"
            className="obsl-btn"
            aria-pressed={swapMode}
            disabled={editing.members.length < 2}
            onClick={() => {
              setSwapMode(prev => !prev)
              setSwapFirstId(null)
              setActiveMemberId(null)
            }}
          >
            <svg className="obsl-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4 3 8l4 4" />
              <path d="M3 8h14" />
              <path d="m17 20 4-4-4-4" />
              <path d="M21 16H7" />
            </svg>
            {swapMode ? 'Chọn ô thứ hai' : 'Đổi hai ô'}
          </button>
          <button
            type="button"
            className="obsl-btn"
            disabled={state.history.length === 0}
            onClick={handleUndo}
          >
            <svg className="obsl-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
            </svg>
            Hoàn tác
          </button>
        </div>
      </div>

      <p className="obsl-help">
        {swapMode
          ? swapFirstMember
            ? `Chọn ô để đổi tướng với ${swapFirstMember.name}.`
            : 'Chọn ô đầu tiên cần đổi tướng.'
          : 'Chọn một người để xếp đường và tướng. Chọn tướng xong, bảng tự chuyển sang ô còn thiếu kế tiếp.'}
      </p>

      {effectiveSaveStatus === 'conflict' && (
        <div className="obsl-banner obsl-banner--bad" role="alert">
          <div className="obsl-banner-text">
            <b>Bản nháp đã được sửa từ thiết bị khác</b>
            <p>Phần bạn đang soạn vẫn được giữ. Bạn có muốn lấy bản mới nhất không?</p>
          </div>
          <div className="obsl-banner-actions">
            <button type="button" className="obsl-btn" onClick={handleTakeLatest}>
              Lấy bản mới
            </button>
          </div>
        </div>
      )}

      {state.replacedMemberIds.length > 0 && (
        <div className="obsl-banner" role="status">
          <div className="obsl-banner-text">
            <b>Đội hình trong phòng vừa đổi</b>
            <p>Có {state.replacedMemberIds.length} ô mới cần xếp đường và tướng.</p>
          </div>
          <div className="obsl-banner-actions">
            <button
              type="button"
              className="obsl-btn"
              onClick={() => {
                setSwapMode(false)
                setSwapFirstId(null)
                setActiveMemberId(state.replacedMemberIds[0])
              }}
            >
              Xem ô cần sửa
            </button>
          </div>
        </div>
      )}

      {validation.warnings.length > 0 && (
        <div className="obsl-warnings" role="status">
          {validation.warnings.includes('DUPLICATE_HERO') && (
            <p className="obsl-note">
              Có tướng bị chọn hai lần. Vẫn phát được nếu luật phòng cho phép.
            </p>
          )}
          {validation.warnings.includes('DUPLICATE_LANE') && (
            <p className="obsl-note">Có đường bị trùng trong một đội. Vẫn phát được.</p>
          )}
        </div>
      )}

      {editing.members.length === 0 ? (
        <p className="obsl-empty">Chưa chia đội nên chưa xếp đội hình xuất trận.</p>
      ) : (
        <div className="obsl-teams">
          {orderedSides.map(sourceSide => {
            const displaySide = displaySideOf(sourceSide)
            const teamInfo = editing.teams[sourceSide]
            const teamMembers = teamMembersBySide[sourceSide]
            const doneCount = teamMembers.length - missingByTeam[sourceSide].incompleteSlots
            return (
              <section
                key={sourceSide}
                className={`obsl-team obsl-team--${displaySide}`}
                aria-label={teamInfo.label}
              >
                <h3 className="obsl-team-head">
                  <Insignia red={displaySide === 'red'} />
                  <span className="obsl-tname">{teamInfo.label}</span>
                  <small className="obsl-tside">
                    {displaySide === 'blue' ? 'Bên xanh' : 'Bên đỏ'}
                  </small>
                  <b className="obsl-tcount">
                    {doneCount}
                    <i>/</i>
                    {teamMembers.length}
                  </b>
                </h3>
                <ol className="obsl-rows">
                  {teamMembers.map((member, index) => {
                    const slot = slotByMemberId.get(member.memberId)
                    const hero = slot?.hero ?? null
                    const lane = slot?.lane ?? null
                    const laneMeta = lane ? LANE_BY_KEY[lane] : null
                    const isDupHero = Boolean(hero && dupHeroKeys.has(normalizeHeroKey(hero)))
                    const isDupLane = Boolean(lane && dupLaneKeys.has(`${member.side}:${lane}`))
                    const isChanged = replacedSet.has(member.memberId)
                    const isSwapFirst = swapFirstId === member.memberId
                    const isActive = resolvedActiveMemberId === member.memberId
                    const ariaLabel = `${member.name}, ${laneMeta ? `đường ${laneMeta.short}` : 'chưa chọn đường'}, ${hero || 'chưa chọn tướng'}`
                    return (
                      <li key={member.memberId}>
                        <button
                          ref={el => {
                            if (el) slotButtonRefs.current.set(member.memberId, el)
                            else slotButtonRefs.current.delete(member.memberId)
                          }}
                          type="button"
                          className={`obsl-row${isChanged ? ' obsl-row--changed' : ''}${isSwapFirst ? ' obsl-row--swap' : ''}`}
                          aria-pressed={isActive}
                          aria-label={ariaLabel}
                          onClick={() => handleSlotClick(member.memberId)}
                        >
                          <span className="obsl-no">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <HeroFace hero={hero} />
                          <span className="obsl-who">
                            <b>{member.name}</b>
                            {hero ? (
                              <span className={isDupHero ? 'obsl-dup' : undefined}>
                                {hero}
                                {isDupHero ? ', trùng tướng' : ''}
                              </span>
                            ) : (
                              <span className="obsl-miss">Chưa chọn tướng</span>
                            )}
                          </span>
                          {laneMeta ? (
                            <span
                              className={`obsl-lane${isDupLane ? ' obsl-lane--miss' : ''}`}
                            >
                              <LaneIcon lane={laneMeta.key} />
                              <span className="obsl-lane-text">{laneMeta.short}</span>
                            </span>
                          ) : (
                            <span className="obsl-lane obsl-lane--miss">
                              <span>
                                <span className="obsl-lane-long">Chưa có </span>đường
                              </span>
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </section>
            )
          })}
        </div>
      )}

      {activeMember && activeSlot && (
        <HeroPicker
          member={activeMember}
          teamSlotNumber={teamSlotNumberByMemberId.get(activeMember.memberId) ?? 1}
          slot={activeSlot}
          teamLabel={editing.teams[activeMember.side].label}
          displaySide={displaySideOf(activeMember.side)}
          gameNumber={editing.gameNumber}
          catalog={effectiveCatalog}
          catalogStatus={catalogStatus}
          onRetryCatalog={loadCatalog}
          roleMap={roleMap}
          usedHeroes={usedHeroes}
          onSelectLane={handleSelectLane}
          onSelectHero={handleSelectHero}
          onClose={() => closePickerAndReturnFocus(activeMember.memberId)}
        />
      )}
    </section>
  )
}
