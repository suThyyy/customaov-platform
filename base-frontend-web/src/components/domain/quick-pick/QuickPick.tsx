import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { ArrowLeftRight, LayoutGrid, X } from 'lucide-react'
import type { GameLane } from '../../../api/supabase/series'
import { LANE_BY_KEY, LANES } from '../../../broadcast/v2/control/lineup/lanes'
import { getHeroPortrait, getHeroStage } from '../../../broadcast/v2/lineup/heroArt'
import { buildHeroRoleMap, normalizeHeroKey } from '../../../broadcast/v2/lineup/heroSearch'
import { lineupDraftReducer } from '../../../broadcast/v2/lineup/lineupDraft'
import type { HeroRole } from '../../../game-data'
import {
  findGlobalBanConflicts,
  formatUndeclaredGamesNotice,
  formatUsedGamesLabel,
  GLOBAL_BAN_GAME7_LABEL,
  type GlobalBanResult,
  usedHeroesByGame,
  type UsedHeroEntry,
} from './globalBan'
import { findMirrorConflicts, opponentHeroKeys } from './mirrorPick'
import {
  applyClearSlot,
  applyPickHero,
  applyPickLane,
  applySwapHeroes,
  applyUndo,
  completeCount,
  createDraftFromRows,
  filterQuickPickHeroes,
  initialActivePlayerId,
  rowsSignature,
  slotsToQuickPickRows,
  sortQuickPickPlayers,
  teammateLaneHolders,
  teammateUsedHeroMap,
  toControlMembers,
  type QuickPickPlayer,
  type QuickPickRow,
} from './quickPickLogic'
import { GiveHeroMenu } from './GiveHero'
import { useHeroDrag } from './useHeroDrag'
import './quickPick.css'

export type { QuickPickPlayer, QuickPickRow }

export interface QuickPickProps {
  players: QuickPickPlayer[]
  value: QuickPickRow[]
  heroes: string[]
  previousLanes?: Record<string, GameLane>
  sideLabels?: { a: string; b: string }
  readOnly?: boolean
  saveState?: 'saved' | 'saving' | 'error'
  onRetry?: () => void
  onChange?: (rows: QuickPickRow[]) => void
  resetKey: string
  actions?: ReactNode
  globalBan?: GlobalBanResult | null
  globalBanEnabled?: boolean
  onGlobalBanChange?: (enabled: boolean) => void
  /** Tướng một đội đã chọn thì đội kia không chọn được. */
  uniqueAcrossTeams?: boolean
  /** Đội ở bên xanh: đứng cột trái và được chọn tướng trước. */
  blueSide?: 'a' | 'b'
  /** Đội có nhãn Chọn trước, mặc định là bên xanh. */
  firstSide?: 'a' | 'b'
  showFirstPick?: boolean
  /** Báo khi chủ phòng chốt hoặc mở lại đội hình. Chỉ là bước kiểm tra trên màn hình, tướng vẫn tự lưu từng lượt. */
  onLockedChange?: (locked: boolean) => void
  /** Đủ 10 tướng ngay lúc mở vẫn chờ host bấm chốt, dùng khi vừa cấm chọn theo lượt xong. */
  startOpen?: boolean
  /** Tướng đã bị cấm trong ván này, hai đội đều không chọn được. */
  bannedHeroes?: readonly string[]
}

function LaneSvg({ lane }: { lane: GameLane }) {
  return (
    <svg className="qp-lane-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d={LANE_BY_KEY[lane].path} />
    </svg>
  )
}

function PlusSvg() {
  return (
    <svg className="qp-plus-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

let cachedRoleMap: Map<string, HeroRole> | undefined

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function QuickPick({
  players,
  value,
  heroes,
  previousLanes,
  sideLabels,
  readOnly = false,
  saveState = 'saved',
  onRetry,
  onChange,
  resetKey,
  actions,
  globalBan,
  globalBanEnabled,
  onGlobalBanChange,
  uniqueAcrossTeams = false,
  blueSide = 'a',
  firstSide = blueSide,
  showFirstPick = false,
  onLockedChange,
  startOpen = false,
  bannedHeroes,
}: QuickPickProps) {
  const searchId = useId()
  const autoId = useId()
  const globalBanId = useId()
  const [localGlobalBan, setLocalGlobalBan] = useState(false)

  const redSide = blueSide === 'a' ? 'b' : 'a'
  const toneOf = (side: 'a' | 'b') => (side === blueSide ? 'a' : 'b')
  const orderedPlayers = useMemo(() => sortQuickPickPlayers(players, blueSide), [players, blueSide])
  const bluePlayers = useMemo(() => orderedPlayers.filter(p => p.side === blueSide), [orderedPlayers, blueSide])
  const redPlayers = useMemo(() => orderedPlayers.filter(p => p.side !== blueSide), [orderedPlayers, blueSide])
  const teamLabels = useMemo(
    () => ({
      a: sideLabels?.a ?? 'Đội Xanh',
      b: sideLabels?.b ?? 'Đội Đỏ',
    }),
    [sideLabels?.a, sideLabels?.b],
  )

  const [state, dispatch] = useReducer(
    lineupDraftReducer,
    { players: orderedPlayers, value, resetKey },
    init => createDraftFromRows(init.players, init.value, init.resetKey),
  )

  const [activeId, setActiveId] = useState<string | null>(() =>
    initialActivePlayerId(state.draft.slots, orderedPlayers, blueSide),
  )
  const [activeHistory, setActiveHistory] = useState<(string | null)[]>([])
  const [swapId, setSwapId] = useState<string | null>(null)
  const [autoAdvance, setAutoAdvance] = useState(true)
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(true)
  const [roleMap, setRoleMap] = useState<Map<string, HeroRole> | undefined>(() => cachedRoleMap)
  const [announcement, setAnnouncement] = useState('')
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})

  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const heroGridRef = useRef<HTMLDivElement | null>(null)
  const resetKeyRef = useRef(resetKey)
  const adoptedValueSigRef = useRef<string>(rowsSignature(value))
  const lastEmittedSigRef = useRef<string | null>(null)

  useEffect(() => {
    if (cachedRoleMap) return
    let active = true
    void import('../../../game-data')
      .then(mod => {
        const built = buildHeroRoleMap(mod.HEROES)
        cachedRoleMap = built
        if (active) setRoleMap(built)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  // Reset local draft, active selection, and undo history when resetKey changes;
  // otherwise adopt incoming server value only when saved and distinct from last emitted draft.
  useEffect(() => {
    const incomingSig = rowsSignature(value)
    if (resetKeyRef.current !== resetKey) {
      resetKeyRef.current = resetKey
      adoptedValueSigRef.current = incomingSig
      lastEmittedSigRef.current = null
      const fresh = createDraftFromRows(orderedPlayers, value, resetKey)
      dispatch({ type: 'RESET', draft: fresh.draft })
      setActiveId(initialActivePlayerId(fresh.draft.slots, orderedPlayers, blueSide))
      setActiveHistory([])
      setQuery('')
      setShowAll(true)
      setAnnouncement('')
      return
    }

    if (saveState !== 'saved') return

    if (lastEmittedSigRef.current !== null && incomingSig === lastEmittedSigRef.current) {
      adoptedValueSigRef.current = incomingSig
      return
    }

    if (incomingSig !== adoptedValueSigRef.current) {
      adoptedValueSigRef.current = incomingSig
      lastEmittedSigRef.current = null
      const fresh = createDraftFromRows(orderedPlayers, value, resetKey)
      dispatch({ type: 'RESET', draft: fresh.draft })
      setActiveHistory([])
      setAnnouncement('')
    }
  }, [resetKey, value, saveState, orderedPlayers, blueSide])

  // Đổi bên khi chưa ai chọn gì thì lượt đầu chuyển sang đội vừa lên bên xanh.
  const blueSideRef = useRef(blueSide)
  useEffect(() => {
    if (blueSideRef.current === blueSide) return
    blueSideRef.current = blueSide
    if (state.draft.slots.every(slot => !slot.hero && !slot.lane)) {
      setActiveId(initialActivePlayerId(state.draft.slots, orderedPlayers, blueSide))
    }
  }, [blueSide, orderedPlayers, state.draft.slots])

  useEffect(() => {
    dispatch({ type: 'RECONCILE', members: toControlMembers(orderedPlayers) })
  }, [orderedPlayers])

  useEffect(() => {
    if (readOnly) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (isEditableElement(event.target)) return
      event.preventDefault()
      searchInputRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [readOnly])

  const slotById = useMemo(
    () => new Map(state.draft.slots.map(slot => [slot.memberId, slot])),
    [state.draft.slots],
  )

  const swapping = readOnly ? null : orderedPlayers.find(p => p.id === swapId && slotById.get(p.id)?.hero) ?? null
  useEffect(() => {
    if (!swapping) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSwapId(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [swapping])

  const resolvedActiveId = useMemo(() => {
    if (activeId && orderedPlayers.some(p => p.id === activeId)) return activeId
    return initialActivePlayerId(state.draft.slots, orderedPlayers, blueSide)
  }, [activeId, orderedPlayers, state.draft.slots, blueSide])

  const activePlayer = useMemo(
    () => orderedPlayers.find(p => p.id === resolvedActiveId) ?? null,
    [orderedPlayers, resolvedActiveId],
  )

  const activeSlot = resolvedActiveId
    ? slotById.get(resolvedActiveId) ?? { memberId: resolvedActiveId, lane: null, hero: null }
    : null

  const activeTeamIndex = useMemo(() => {
    if (!activePlayer) return 1
    const team = activePlayer.side === blueSide ? bluePlayers : redPlayers
    const idx = team.findIndex(p => p.id === activePlayer.id)
    return idx >= 0 ? idx + 1 : 1
  }, [activePlayer, bluePlayers, redPlayers, blueSide])

  const teammateUsedHeroes = useMemo(
    () => teammateUsedHeroMap(state.draft.slots, orderedPlayers, resolvedActiveId),
    [state.draft.slots, orderedPlayers, resolvedActiveId],
  )

  const laneHolders = useMemo(
    () => teammateLaneHolders(state.draft.slots, orderedPlayers, resolvedActiveId),
    [state.draft.slots, orderedPlayers, resolvedActiveId],
  )

  const filtered = useMemo(
    () =>
      filterQuickPickHeroes({
        catalog: heroes,
        query,
        lane: activeSlot?.lane ?? null,
        showAll,
        roleMap,
      }),
    [heroes, query, activeSlot?.lane, showAll, roleMap],
  )

  // Chỉ về đầu khi danh sách đổi; chọn tướng xong mà vẫn danh sách cũ thì giữ chỗ đang xem.
  const heroListKey = filtered.heroes.join('|')
  useLayoutEffect(() => {
    if (heroGridRef.current) heroGridRef.current.scrollTop = 0
  }, [heroListKey])

  const showGlobalBanBar = !readOnly && Boolean(globalBan?.supported)
  const globalBanOn = showGlobalBanBar && (globalBanEnabled ?? localGlobalBan)
  const globalBanActive = globalBanOn && !globalBan?.isGame7Normal

  const handleToggleGlobalBan = (next: boolean) => {
    if (globalBanEnabled === undefined) setLocalGlobalBan(next)
    onGlobalBanChange?.(next)
  }

  const activeGlobalUsedHeroes = useMemo<ReadonlyMap<string, UsedHeroEntry>>(() => {
    if (!globalBanActive || !globalBan || !activePlayer) return new Map()
    return globalBan.usedBySide[activePlayer.side]
  }, [globalBanActive, globalBan, activePlayer])

  const opponentHeroes = useMemo(
    () => opponentHeroKeys(state.draft.slots, orderedPlayers, uniqueAcrossTeams ? activePlayer?.side : null),
    [state.draft.slots, orderedPlayers, uniqueAcrossTeams, activePlayer?.side],
  )
  const opponentLabel = activePlayer ? teamLabels[activePlayer.side === 'a' ? 'b' : 'a'] : ''

  const bannedKeys = useMemo(() => new Set(bannedHeroes?.map(normalizeHeroKey)), [bannedHeroes])
  const activeBlockedHeroKeys = useMemo(
    () => new Set([...activeGlobalUsedHeroes.keys(), ...opponentHeroes, ...bannedKeys]),
    [activeGlobalUsedHeroes, opponentHeroes, bannedKeys],
  )

  const currentRows = useMemo(
    () => slotsToQuickPickRows(state.draft.slots, orderedPlayers),
    [state.draft.slots, orderedPlayers],
  )
  const globalBanConflicts = useMemo(
    () => findGlobalBanConflicts(orderedPlayers, currentRows, globalBan, globalBanOn),
    [orderedPlayers, currentRows, globalBan, globalBanOn],
  )
  const mirrorConflicts = useMemo(
    () => (uniqueAcrossTeams ? findMirrorConflicts(orderedPlayers, currentRows) : new Set<string>()),
    [uniqueAcrossTeams, orderedPlayers, currentRows],
  )
  const warningOf = (playerId: string) => {
    const used = globalBanConflicts.get(playerId)
    const side = orderedPlayers.find(p => p.id === playerId)?.side
    return [
      used && formatUsedGamesLabel(used.gameNos),
      mirrorConflicts.has(playerId) && `${teamLabels[side === 'a' ? 'b' : 'a']} cũng chọn`,
    ].filter(Boolean).join(' · ')
  }
  const undeclaredNotice =
    globalBanActive && globalBan ? formatUndeclaredGamesNotice(globalBan.undeclaredGameNos) : null
  const activeWarning = resolvedActiveId ? warningOf(resolvedActiveId) : ''
  const doneCount = useMemo(
    () => completeCount(orderedPlayers, currentRows),
    [orderedPlayers, currentRows],
  )
  const complete = doneCount === 10 && orderedPlayers.length === 10
  // Mở lại trang khi đã khai đủ thì coi như đã chốt.
  const [locked, setLocked] = useState(complete && !startOpen)
  const [folded, setFolded] = useState(false)
  if (locked && !complete) {
    setLocked(false)
    setFolded(false)
  }
  const collapsed = readOnly ? complete : locked || folded
  const toggle = useRef<HTMLButtonElement>(null)
  const lockedHere = useRef(false)
  useEffect(() => {
    if (locked && lockedHere.current) toggle.current?.focus({ preventScroll: true })
    lockedHere.current = false
    onLockedChange?.(locked)
  }, [locked, onLockedChange])
  const reopen = () => {
    setLocked(false)
    setFolded(false)
    setAnnouncement('')
  }
  const blueDone = useMemo(
    () => completeCount(bluePlayers, currentRows),
    [bluePlayers, currentRows],
  )
  const redDone = useMemo(
    () => completeCount(redPlayers, currentRows),
    [redPlayers, currentRows],
  )

  const emitSlots = (nextSlots: typeof state.draft.slots) => {
    const rows = slotsToQuickPickRows(nextSlots, orderedPlayers)
    lastEmittedSigRef.current = rowsSignature(rows)
    onChange?.(rows)
  }

  const handleSelectPlayer = (playerId: string) => {
    if (readOnly) return
    setSwapId(null)
    reopen()
    setActiveId(playerId)
    setQuery('')
    const target = orderedPlayers.find(p => p.id === playerId)
    if (target) setAnnouncement(`Đang chọn cho ${target.name}`)
  }

  const handlePickLane = (lane: GameLane) => {
    if (readOnly || !resolvedActiveId || !activePlayer) return
    setQuery('')
    setShowAll(false)
    const result = applyPickLane({
      state,
      memberId: resolvedActiveId,
      lane,
      players: orderedPlayers,
    })
    if (!result.changed) return
    dispatch({
      type: 'ASSIGN_LANE',
      memberId: resolvedActiveId,
      lane,
      members: toControlMembers(orderedPlayers),
    })
    setActiveHistory(prev => [...prev.slice(-49), resolvedActiveId])
    emitSlots(result.state.draft.slots)
    const swappedWith = laneHolders.get(lane)
    setAnnouncement(
      swappedWith
        ? `Đổi đường ${LANE_BY_KEY[lane].short} giữa ${activePlayer.name} và ${swappedWith}`
        : `${activePlayer.name} · ${LANE_BY_KEY[lane].short}`,
    )
  }

  const handlePickHero = (heroName: string) => {
    if (readOnly || !resolvedActiveId || !activePlayer) return
    const result = applyPickHero({
      state,
      memberId: resolvedActiveId,
      hero: heroName,
      players: orderedPlayers,
      previousLanes,
      roleMap,
      blockedHeroes: activeBlockedHeroKeys,
      autoAdvance,
    })
    if (!result.changed) return
    dispatch({
      type: 'ASSIGN_SLOT',
      memberId: resolvedActiveId,
      hero: heroName,
      lane: result.assignedLane,
    })
    setActiveHistory(prev => [...prev.slice(-49), resolvedActiveId])
    emitSlots(result.state.draft.slots)
    if (result.nextActiveId && result.nextActiveId !== resolvedActiveId) {
      setActiveId(result.nextActiveId)
    }
    setQuery('')
    // Chọn tướng tự gán đường; không để danh sách đang xem đầy đủ tự thu về gợi ý của đường đó.
    if (!activeSlot?.lane) setShowAll(true)
    const laneText = result.assignedLane ? ` · ${LANE_BY_KEY[result.assignedLane].short}` : ''
    setAnnouncement(`${activePlayer.name} · ${heroName}${laneText}`)
  }

  const handleClear = (player: QuickPickPlayer, byKeyboard = false) => {
    if (readOnly) return
    const result = applyClearSlot(state, player.id)
    if (!result.changed) return
    dispatch({ type: 'CLEAR_SLOT', memberId: player.id })
    setActiveHistory(prev => [...prev.slice(-49), resolvedActiveId])
    setActiveId(player.id)
    setSwapId(null)
    emitSlots(result.state.draft.slots)
    setQuery('')
    setAnnouncement(`Đã xóa tướng của ${player.name}`)
    if (byKeyboard) searchInputRef.current?.focus()
  }

  const giveHero = (from: QuickPickPlayer, mate: QuickPickPlayer) => {
    setSwapId(null)
    if (readOnly || from.id === mate.id || from.side !== mate.side) return
    const result = applySwapHeroes({ state, memberIdA: from.id, memberIdB: mate.id, players: orderedPlayers, previousLanes })
    if (!result.changed) return
    dispatch({ type: 'SWAP_HEROES', memberIdA: from.id, memberIdB: mate.id, carryLanes: result.carryLanes })
    setActiveHistory(prev => [...prev.slice(-49), resolvedActiveId])
    emitSlots(result.state.draft.slots)
    setAnnouncement(`${mate.name} cầm ${slotById.get(from.id)?.hero}`)
  }
  const drag = useHeroDrag<QuickPickPlayer>(giveHero, () => setSwapId(null))

  const handleUndo = () => {
    if (readOnly || state.history.length === 0) return
    const result = applyUndo(state)
    if (!result.changed) return
    dispatch({ type: 'UNDO' })
    setSwapId(null)
    const previousActive = activeHistory[activeHistory.length - 1]
    setActiveHistory(prev => prev.slice(0, -1))
    if (previousActive && orderedPlayers.some(p => p.id === previousActive)) {
      setActiveId(previousActive)
    }
    emitSlots(result.state.draft.slots)
    setQuery('')
    setAnnouncement('Đã hoàn tác')
  }

  const renderTeamColumn = (side: 'a' | 'b', teamPlayers: QuickPickPlayer[]) => {
    const label = teamLabels[side]
    const teamDone = side === blueSide ? blueDone : redDone
    return (
      <section className={`qp-team qp-team--${toneOf(side)}`} aria-label={label}>
        <div className="qp-team-head">
          <h3 className="qp-team-title">{label}</h3>
          {showFirstPick && side === firstSide && <span className="qp-first-pick">Chọn trước</span>}
          <span className="qp-team-count">
            {teamDone}/{teamPlayers.length}
          </span>
        </div>
        <ol className="qp-team-list">
          {teamPlayers.map((player, index) => {
            const slot = slotById.get(player.id)
            const hero = slot?.hero ?? null
            const lane = slot?.lane ?? null
            const laneMeta = lane ? LANE_BY_KEY[lane] : null
            const stage = getHeroStage(hero)
            const isActive = !readOnly && resolvedActiveId === player.id
            const conflict = !readOnly ? warningOf(player.id) : ''
            const warnId = conflict ? `${globalBanId}-warn-${player.id}` : undefined
            const isSwapSource = swapping?.id === player.id
            const isSwapMate = Boolean(swapping && !isSwapSource && swapping.side === player.side) || drag.isTarget(player)
            const slotNumber = String(index + 1).padStart(2, '0')
            const heroText = hero ?? (isActive ? 'Chọn tướng' : 'Chưa xếp')
            const cardAriaLabel = `${player.name}, ${label}, ${laneMeta ? laneMeta.short : 'chưa chọn đường'}, ${hero ?? 'chưa chọn tướng'}`

            const inner = (
              <>
                {stage ? (
                  <>
                    <img
                      className="qp-card-art"
                      src={stage.src}
                      onError={e=>{e.currentTarget.hidden=true}}
                      onLoad={e=>{e.currentTarget.hidden=false}}
                      alt=""
                      style={{ objectPosition: stage.position }}
                    />
                    <span className="qp-card-scrim" aria-hidden="true" />
                  </>
                ) : (
                  <span className="qp-card-ghost" aria-hidden="true">
                    {slotNumber}
                  </span>
                )}
                <div className="qp-card-desc">
                  <strong className="qp-card-name" title={player.name}>
                    {player.name}
                  </strong>
                  <span
                    className={`qp-card-hero${!hero && !isActive ? ' qp-card-hero--empty' : ''}`}
                    title={hero && laneMeta ? `${hero} · ${laneMeta.short}` : hero ?? undefined}
                  >
                    {heroText}
                    {laneMeta && <span className="qp-card-lane-name"> · {laneMeta.short}</span>}
                  </span>
                  {conflict && (
                    <span id={warnId} className="qp-card-warn">
                      {conflict}
                    </span>
                  )}
                </div>
                <span
                  className="qp-card-lane"
                  title={laneMeta ? laneMeta.short : 'Chưa chọn đường'}
                  aria-hidden="true"
                >
                  {laneMeta ? <LaneSvg lane={laneMeta.key} /> : <PlusSvg />}
                </span>
              </>
            )

            return (
              <li key={player.id} className="qp-team-item" {...drag.targetProps(player)}>
                {readOnly ? (
                  <div className="qp-card" role="group" aria-label={cardAriaLabel}>
                    {inner}
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`qp-card${hero ? ' qp-card--filled' : ''}${isActive ? ' qp-card--active' : ''}${conflict ? ' qp-card--warn' : ''}${isSwapMate ? ' qp-card--swap-target' : ''}${drag.isOver(player) ? ' hero-drop-over' : ''}`}
                    {...drag.sourceProps(player, Boolean(hero))}
                    aria-pressed={isActive}
                    aria-label={cardAriaLabel}
                    aria-describedby={warnId}
                    onClick={() => (swapping ? giveHero(swapping, player) : handleSelectPlayer(player.id))}
                  >
                    {inner}
                  </button>
                )}
                {!readOnly && hero && (
                  <div className="qp-card-tools">
                    <button
                      type="button"
                      className="qp-tool"
                      aria-pressed={isSwapSource}
                      aria-label={`Đổi tướng của ${player.name}`}
                      title={`Đổi người cầm ${hero}`}
                      onClick={() => setSwapId(isSwapSource ? null : player.id)}
                    >
                      <ArrowLeftRight aria-hidden="true" />
                    </button>
                    {!collapsed && (
                      <button
                        type="button"
                        className="qp-tool qp-tool--remove"
                        aria-label={`Xóa tướng của ${player.name}`}
                        title={`Xóa ${hero}, chọn lại`}
                        onClick={event => handleClear(player, event.detail === 0)}
                      >
                        <X aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
                {isSwapSource && hero && (
                  <GiveHeroMenu
                    hero={hero}
                    mates={teamPlayers
                      .filter(mate => mate.id !== player.id)
                      .map(mate => ({ id: mate.id, name: mate.name, hero: slotById.get(mate.id)?.hero ?? null, lane: slotById.get(mate.id)?.lane }))}
                    onGive={mateId => giveHero(player, teamPlayers.find(mate => mate.id === mateId)!)}
                    onClose={() => setSwapId(null)}
                  />
                )}
              </li>
            )
          })}
        </ol>
      </section>
    )
  }

  const activeAvatar = getHeroPortrait(activeSlot?.hero) ?? activePlayer?.avatar
  const activeHasAssignment = Boolean(activeSlot?.hero || activeSlot?.lane)
  const activeLaneMeta = activeSlot?.lane ? LANE_BY_KEY[activeSlot.lane] : null
  const stripLabel = filtered.isSearching
    ? `Kết quả tìm kiếm (${filtered.heroes.length})`
    : filtered.isSuggestedView && activeLaneMeta
      ? `Gợi ý · ${activeLaneMeta.short}`
      : `Tất cả tướng (${filtered.totalCount})`

  const statusText =
    saveState === 'saving'
      ? 'Đang lưu…'
      : saveState === 'error'
        ? 'Chưa lưu được'
        : complete && !readOnly
          ? locked
            ? 'Đã chốt đội hình'
            : [announcement, 'Đã đủ 10 người, kiểm tra rồi bấm Chốt đội hình'].filter(Boolean).join('. ')
          : announcement ||
            (complete
              ? 'Đã xếp đủ đội hình'
              : activePlayer && !readOnly
                ? `Chọn tướng cho ${activePlayer.name}`
                : '')

  const statusTone =
    saveState === 'saving'
      ? ' qp-status--saving'
      : saveState === 'error'
        ? ' qp-status--error'
        : complete && !readOnly
          ? ' qp-status--ok'
          : ''

  const hasGlobalUsedHeroes = Boolean(
    globalBan && (globalBan.usedListBySide.a.length > 0 || globalBan.usedListBySide.b.length > 0),
  )

  return (
    <div data-collapsed={collapsed} className={`qp${readOnly ? ' qp--readonly' : ''}`}>
      {showGlobalBanBar && globalBan && (
        <section className="qp-gb" aria-label="Cấm chọn quốc tế">
          <div className="qp-gb-head">
            <label className="qp-switch" htmlFor={globalBanId}>
              <span>Cấm chọn quốc tế</span>
              <input
                id={globalBanId}
                type="checkbox"
                role="switch"
                checked={globalBanOn}
                onChange={event => handleToggleGlobalBan(event.target.checked)}
              />
            </label>
            {globalBanOn && globalBan.isGame7Normal && (
              <span className="qp-gb-badge" role="status">
                {GLOBAL_BAN_GAME7_LABEL}
              </span>
            )}
          </div>

          {globalBanActive && (
            <div className="qp-gb-body">
              {undeclaredNotice && (
                <p className="qp-gb-notice" role="status">
                  {undeclaredNotice}
                </p>
              )}
              {hasGlobalUsedHeroes ? (
                <div className="qp-gb-games">
                  <div className="qp-gb-row qp-gb-row--head">
                    {([blueSide, redSide] as const).map(side => (
                      <span key={side} className={`qp-gb-team-name qp-gb-team-name--${toneOf(side)}`}>
                        {teamLabels[side]} ({globalBan.usedListBySide[side].length})
                      </span>
                    ))}
                  </div>
                  {usedHeroesByGame(globalBan).map(({ gameNo, heroes: used }) => (
                    <div key={gameNo} className="qp-gb-row">
                      <span className="qp-gb-game">Ván {gameNo}</span>
                      {([blueSide, redSide] as const).map(side => (
                        <ul
                          key={side}
                          className={`qp-gb-list qp-gb-list--${toneOf(side)}`}
                          aria-label={`Tướng đã dùng của ${teamLabels[side]} ở ván ${gameNo}`}
                        >
                          {used[side].map(item => {
                            const portrait = getHeroPortrait(item.hero) ?? getHeroStage(item.hero)?.src
                            return (
                              <li key={item.key} className="qp-gb-hero" title={item.hero}>
                                <span className="qp-gb-face" aria-hidden="true">
                                  {initialsOf(item.hero)}
                                  {portrait && (
                                    <img
                                      src={portrait}
                                      alt=""
                                      onError={event => {
                                        event.currentTarget.style.display = 'none'
                                      }}
                                    />
                                  )}
                                </span>
                                <span className="qp-gb-hero-name">{item.hero}</span>
                              </li>
                            )
                          })}
                        </ul>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                !undeclaredNotice && (
                  <p className="qp-gb-hint">Chưa có tướng nào bị khóa từ các ván trước.</p>
                )
              )}
            </div>
          )}
        </section>
      )}

      {uniqueAcrossTeams && !readOnly && !collapsed && (
        <p className="qp-rule">Hai đội không được chọn trùng tướng.</p>
      )}

      <div className="qp-board">
        {renderTeamColumn(blueSide, bluePlayers)}

        {!readOnly && !collapsed && activePlayer && (
          <nav className="qp-mobile-strip" aria-label="Chuyển nhanh người chơi">
            {([[blueSide, bluePlayers], [redSide, redPlayers]] as const).map(([side, list]) => (
              <div key={side} className={`qp-strip-row qp-strip-row--${toneOf(side)}`}>
                {list.map(player => {
                  const slot = slotById.get(player.id)
                  const done = Boolean(slot?.hero && slot?.lane)
                  const active = resolvedActiveId === player.id
                  const hasWarn = Boolean(warningOf(player.id))
                  return (
                    <button
                      key={player.id}
                      type="button"
                      className={`qp-strip-btn${done ? ' qp-strip-btn--done' : ''}${hasWarn ? ' qp-strip-btn--warn' : ''}${swapping && swapping.id !== player.id && swapping.side === side ? ' qp-strip-btn--swap' : ''}`}
                      aria-pressed={active}
                      aria-label={`Chọn nhanh ${player.name}${done ? ', đã xếp' : ''}`}
                      title={player.name}
                      onClick={() => (swapping ? giveHero(swapping, player) : handleSelectPlayer(player.id))}
                    >
                      <span className="qp-strip-name">{player.name}</span>
                      <span className="qp-strip-dot" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
        )}

        {!readOnly && !collapsed && activePlayer && (
          <section className="qp-picker" aria-label={`Chọn tướng cho ${activePlayer.name}`}>
            <div className="qp-picker-head">
              <div className="qp-who">
                <span className="qp-avatar" aria-hidden="true">
                  {activeAvatar && !failedAvatars[activeAvatar] ? (
                    <img
                      src={activeAvatar}
                      alt=""
                      onError={() =>
                        setFailedAvatars(prev => ({ ...prev, [activeAvatar]: true }))
                      }
                    />
                  ) : (
                    initialsOf(activePlayer.name)
                  )}
                </span>
                <div className="qp-who-meta">
                  <div className="qp-eyebrow">
                    {teamLabels[activePlayer.side]} / {String(activeTeamIndex).padStart(2, '0')}
                  </div>
                  <p className="qp-who-name" title={activePlayer.name}>
                    {activePlayer.name}
                  </p>
                </div>
              </div>

              <label className="qp-auto" htmlFor={autoId}>
                <input
                  id={autoId}
                  type="checkbox"
                  checked={autoAdvance}
                  onChange={event => setAutoAdvance(event.target.checked)}
                />
                <span>Tự chuyển</span>
              </label>
            </div>

            <div className="qp-sub">
              <button
                type="button"
                className="qp-sub-btn qp-sub-btn--edit"
                disabled={!activeSlot?.hero}
                onClick={() => setSwapId(swapping ? null : activePlayer.id)}
              >
                <ArrowLeftRight className="qp-sub-ic" aria-hidden="true" />
                <span>Đổi tướng</span>
              </button>
              <button
                type="button"
                className="qp-sub-btn qp-sub-btn--edit"
                disabled={!activeHasAssignment}
                onClick={event => handleClear(activePlayer, event.detail === 0)}
              >
                <X className="qp-sub-ic" aria-hidden="true" />
                <span>Xóa tướng</span>
              </button>
              <button
                type="button"
                className="qp-sub-btn qp-sub-btn--edit"
                disabled={state.history.length === 0}
                onClick={handleUndo}
              >
                <svg className="qp-undo-ic" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 14 4 9l5-5" />
                  <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
                </svg>
                <span>Hoàn tác</span>
              </button>
            </div>

            {activeWarning && activeSlot?.hero && (
              <p className="qp-picker-warn" role="status">
                {activePlayer.name} đang dùng {activeSlot.hero} ({activeWarning}).
              </p>
            )}

            <div className="qp-lanes" role="group" aria-label={`Chọn đường cho ${activePlayer.name}`}>
              <button
                type="button"
                className="qp-lane-btn qp-lane-btn--view"
                aria-pressed={!filtered.isSearching && !filtered.isSuggestedView}
                title="Xem tất cả tướng"
                onClick={() => {
                  setQuery('')
                  setShowAll(true)
                }}
              >
                <LayoutGrid className="qp-lane-all" aria-hidden="true" />
                <span>Tất cả</span>
              </button>
              {LANES.map(lane => {
                const holder = laneHolders.get(lane.key)
                const isSelected = activeSlot?.lane === lane.key
                return (
                  <button
                    key={lane.key}
                    type="button"
                    className={`qp-lane-btn${filtered.isSuggestedView ? ' qp-lane-btn--view' : ''}`}
                    aria-pressed={isSelected}
                    title={holder ? `Đổi đường với ${holder}` : lane.long}
                    onClick={() => handlePickLane(lane.key)}
                  >
                    <LaneSvg lane={lane.key} />
                    <span>{lane.short}</span>
                  </button>
                )
              })}
            </div>

            <div className="qp-search">
              <svg className="qp-search-ic" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <label className="qp-sr-only" htmlFor={searchId}>
                Tìm tướng
              </label>
              <input
                ref={searchInputRef}
                id={searchId}
                type="search"
                autoComplete="off"
                spellCheck={false}
                placeholder="Tìm tướng…"
                value={query}
                onChange={event => setQuery(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    if (query) {
                      event.preventDefault()
                      setQuery('')
                    }
                    return
                  }
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    // Giữ phím hoặc bấm đúp Enter không được chọn luôn cho người kế tiếp.
                    if (event.repeat || !query.trim()) return
                    const firstEnabled = filtered.heroes.find(heroName => {
                      const key = normalizeHeroKey(heroName)
                      return !teammateUsedHeroes.has(key) && !activeBlockedHeroKeys.has(key)
                    })
                    if (firstEnabled) {
                      event.preventDefault()
                      handlePickHero(firstEnabled)
                    }
                  }
                }}
              />
              {query ? (
                <button
                  type="button"
                  className="qp-search-clear"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => {
                    setQuery('')
                    searchInputRef.current?.focus()
                  }}
                >
                  ✕
                </button>
              ) : (
                <kbd className="qp-search-kbd" aria-hidden="true">
                  /
                </kbd>
              )}
            </div>

            <div className="qp-strip">
              <span className="qp-strip-label">{stripLabel}</span>
            </div>

            <div
              ref={heroGridRef}
              className="qp-grid"
              role="group"
              aria-label="Danh sách tướng"
            >
              {filtered.heroes.length === 0 ? (
                <div className="qp-empty">
                  <span>Không tìm thấy tướng phù hợp.</span>
                  {query && (
                    <button
                      type="button"
                      className="qp-strip-toggle"
                      onClick={() => {
                        setQuery('')
                        searchInputRef.current?.focus()
                      }}
                    >
                      Xóa tìm kiếm
                    </button>
                  )}
                </div>
              ) : (
                filtered.heroes.map(heroName => {
                  const key = normalizeHeroKey(heroName)
                  const heldBy = teammateUsedHeroes.get(key)
                  const globalUsed = globalBanActive ? activeGlobalUsedHeroes.get(key) : undefined
                  const globalLabel = globalUsed ? formatUsedGamesLabel(globalUsed.gameNos) : null
                  const opponentHolds = opponentHeroes.has(key)
                  const banned = bannedKeys.has(key) && 'Đã bị cấm'
                  const isDisabled = Boolean(heldBy || globalLabel || opponentHolds || banned)
                  const badgeText = [banned, heldBy, opponentHolds && opponentLabel, globalLabel].filter(Boolean).join(' · ')
                  const reasons = [
                    banned,
                    heldBy && `${heldBy} đã chọn`,
                    opponentHolds && `${opponentLabel} đã chọn`,
                    globalLabel,
                  ].filter(Boolean)
                  const heroAriaLabel = [heroName, ...reasons].join(', ')
                  const heroTitle = [heroName, ...reasons].join(' · ')
                  const isSelected = Boolean(
                    activeSlot?.hero && normalizeHeroKey(activeSlot.hero) === key,
                  )
                  const portrait = getHeroPortrait(heroName)
                  const stage = portrait ? null : getHeroStage(heroName)
                  const imgSrc = portrait ?? stage?.src ?? null
                  const role = roleMap?.get(heroName) ?? roleMap?.get(key) ?? null
                  return (
                    <button
                      key={heroName}
                      type="button"
                      className={`qp-hero${!imgSrc ? ' qp-hero--text' : ''}`}
                      disabled={isDisabled}
                      aria-pressed={isSelected}
                      aria-label={heroAriaLabel}
                      title={heroTitle}
                      onClick={event => {
                        handlePickHero(heroName)
                        // Bấm bằng phím: tướng vừa chọn sẽ mờ với đồng đội kế tiếp nên mất focus.
                        if (event.detail === 0) searchInputRef.current?.focus()
                      }}
                    >
                      {!imgSrc && <span aria-hidden="true">◇</span>}
                      {imgSrc && (
                        <img
                          src={imgSrc}
                          alt=""
                          onError={e=>{e.currentTarget.style.display="none"}}
                          loading="lazy"
                          decoding="async"
                          style={stage ? { objectPosition: stage.position } : undefined}
                        />
                      )}
                      {badgeText && (
                        <span
                          className={`qp-hero-holder${globalLabel ? ' qp-hero-holder--ban' : ''}`}
                        >
                          {badgeText}
                        </span>
                      )}
                      <span className="qp-hero-name">{heroName}</span>
                      {!imgSrc && role && <span className="qp-hero-role">{role}</span>}
                    </button>
                  )
                })
              )}
            </div>
          </section>
        )}

        {renderTeamColumn(redSide, redPlayers)}
      </div>

      <footer className="qp-footer">
        <div className="qp-progress">
          <strong className="qp-count">
            {doneCount}/{orderedPlayers.length} đã xếp
          </strong>
          <div className="qp-ticks" aria-hidden="true">
            {orderedPlayers.map(player => {
              const slot = slotById.get(player.id)
              const done = Boolean(slot?.hero && slot?.lane)
              return (
                <span
                  key={player.id}
                  className={`qp-tick${done ? ` qp-tick--${toneOf(player.side)}` : ''}`}
                />
              )
            })}
          </div>
        </div>

        <div className={`qp-status${statusTone}`} role="status" aria-live="polite">
          {statusText && <span>{statusText}</span>}
          {!readOnly && saveState === 'error' && onRetry && (
            <button type="button" className="qp-retry-btn" onClick={onRetry}>
              Thử lại
            </button>
          )}
        </div>

        {!readOnly && <button ref={toggle} type="button" className={`qp-sub-btn${locked ? ' qp-sub-btn--edit' : ''}`} aria-expanded={!collapsed}
          onClick={() => (locked ? reopen() : setFolded(!folded))}>{locked ? 'Sửa đội hình' : folded ? 'Mở Quick Pick' : 'Thu gọn Quick Pick'}</button>}
        {!readOnly && !locked && (
          <button
            type="button"
            className="qp-lock-btn"
            disabled={!complete || saveState === 'error'}
            onClick={() => {
              lockedHere.current = true
              setLocked(true)
            }}
          >
            Chốt đội hình
          </button>
        )}
        {actions && <div className="qp-actions">{actions}</div>}
      </footer>
    </div>
  )
}
