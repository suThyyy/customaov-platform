import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, LayoutGrid, X } from 'lucide-react'
import type { GameLane, Side } from '../api/supabase/series'
import { LANE_BY_KEY, LANES } from '../broadcast/v2/control/lineup/lanes'
import { getHeroPortrait, getHeroStage } from '../broadcast/v2/lineup/heroArt'
import { normalizeHeroKey } from '../broadcast/v2/lineup/heroSearch'
import type { GlobalBanResult } from '../components/domain/quick-pick/globalBan'
import { GiveHeroMenu } from '../components/domain/quick-pick/GiveHero'
import { useHeroDrag } from '../components/domain/quick-pick/useHeroDrag'
import {
  filterQuickPickHeroes,
  sortQuickPickPlayers,
  type QuickPickPlayer,
} from '../components/domain/quick-pick/quickPickLogic'
import { rulesOf, type Tone, type TurnKind } from './order'
import {
  canAct,
  currentGroupSize,
  currentTurn,
  heroBlock,
  nextOpenPlayer,
  toneOf,
  turnLabel,
  type DraftView,
} from './state'
import { useHeroRoleMap, type LiveDraftSession } from './useLiveDraft'
import './liveDraft.css'

export interface LiveDraftProps {
  session: LiveDraftSession
  players: QuickPickPlayer[]
  heroes: string[]
  sideLabels?: { a: string; b: string }
  blueSide?: Side
  globalBan?: GlobalBanResult | null
  globalBanEnabled?: boolean
}

function LaneSvg({ lane }: { lane: GameLane }) {
  return (
    <svg className="ld-lane-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d={LANE_BY_KEY[lane].path} />
    </svg>
  )
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function LiveDraft({
  session,
  players,
  heroes,
  sideLabels,
  blueSide = 'a',
  globalBan = null,
  globalBanEnabled = false,
}: LiveDraftProps) {
  const searchId = useId()
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const heroGridRef = useRef<HTMLDivElement | null>(null)
  const roleMap = useHeroRoleMap()

  const [selectedLane, setSelectedLane] = useState<GameLane | null>(null)
  const [query, setQuery] = useState('')
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null)
  const [freeTarget, setFreeTarget] = useState<{ kind: TurnKind; tone: Tone } | null>(null)
  const [holdingSwapId, setHoldingSwapId] = useState<string | null>(null)
  const [confirmingRestart, setConfirmingRestart] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const giveHero = (from: QuickPickPlayer, mate: QuickPickPlayer) => {
    session.swap(from.id, mate.id)
    setHoldingSwapId(null)
  }
  const drag = useHeroDrag<QuickPickPlayer>(giveHero, () => setHoldingSwapId(null))

  const draft = session.draft
  const draftGameId = draft?.gameId ?? null
  const prevGameIdRef = useRef(draftGameId)
  useEffect(() => {
    if (prevGameIdRef.current === draftGameId) return
    prevGameIdRef.current = draftGameId
    setQuery('')
    setSelectedPlayerId(null)
    setFreeTarget(null)
    setHoldingSwapId(null)
    setConfirmingRestart(false)
  }, [draftGameId])

  const redSide: Side = blueSide === 'a' ? 'b' : 'a'
  const toneLabels = useMemo<Record<Tone, string>>(
    () => ({
      blue: sideLabels?.[blueSide] ?? 'Đội Xanh',
      red: sideLabels?.[redSide] ?? 'Đội Đỏ',
    }),
    [sideLabels, blueSide, redSide],
  )

  const orderedPlayers = useMemo(() => sortQuickPickPlayers(players, blueSide), [players, blueSide])
  const bluePlayers = useMemo(
    () => orderedPlayers.filter(p => toneOf(p.side, blueSide) === 'blue'),
    [orderedPlayers, blueSide],
  )
  const redPlayers = useMemo(
    () => orderedPlayers.filter(p => toneOf(p.side, blueSide) === 'red'),
    [orderedPlayers, blueSide],
  )

  const scheduledTurn = useMemo(() => (draft ? currentTurn(draft) : null), [draft])
  const groupSize = useMemo(() => (draft ? currentGroupSize(draft) : 0), [draft])
  const rules = useMemo(() => (draft ? rulesOf(draft.config) : { bans: 0, phases: 1 as const }), [draft])

  const heroByPlayer = useMemo(() => {
    const map = new Map<string, string>()
    if (!draft) return map
    for (const entry of draft.entries) {
      if (entry.playerId && entry.hero) map.set(entry.playerId, entry.hero)
    }
    return map
  }, [draft])

  const activeAction = useMemo<{ kind: TurnKind; tone: Tone; phase: 1 | 2; count: number } | null>(() => {
    if (!draft || !scheduledTurn) return null
    if (draft.config.freeOrder && freeTarget && canAct(draft, freeTarget.kind, freeTarget.tone)) {
      const sameAsScheduled =
        freeTarget.kind === scheduledTurn.kind && freeTarget.tone === scheduledTurn.tone
      return {
        kind: freeTarget.kind,
        tone: freeTarget.tone,
        phase: scheduledTurn.phase,
        count: sameAsScheduled ? groupSize : 1,
      }
    }
    return {
      kind: scheduledTurn.kind,
      tone: scheduledTurn.tone,
      phase: scheduledTurn.phase,
      count: groupSize,
    }
  }, [draft, scheduledTurn, freeTarget, groupSize])

  const resolvedSwapId = useMemo(
    () => (holdingSwapId && heroByPlayer.has(holdingSwapId) ? holdingSwapId : null),
    [holdingSwapId, heroByPlayer],
  )

  const targetPlayerId = useMemo(() => {
    if (!draft || activeAction?.kind !== 'pick') return null
    if (selectedPlayerId) {
      const chosen = orderedPlayers.find(p => p.id === selectedPlayerId)
      if (chosen && toneOf(chosen.side, blueSide) === activeAction.tone && !heroByPlayer.has(chosen.id)) {
        return chosen.id
      }
    }
    return nextOpenPlayer(draft, orderedPlayers, activeAction.tone, blueSide)
  }, [draft, activeAction, selectedPlayerId, orderedPlayers, blueSide, heroByPlayer])

  const timerSeconds = draft && activeAction ? draft.config.seconds : 0
  const turnStartedAt = draft?.turnStartedAt ?? 0

  useEffect(() => {
    if (timerSeconds <= 0) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [timerSeconds, turnStartedAt])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && resolvedSwapId) {
        event.preventDefault()
        setHoldingSwapId(null)
        return
      }
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (isEditableElement(event.target)) return
      event.preventDefault()
      searchInputRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [resolvedSwapId])

  const filtered = useMemo(
    () =>
      filterQuickPickHeroes({
        catalog: heroes,
        query,
        lane: selectedLane,
        showAll: selectedLane === null,
        roleMap,
      }),
    [heroes, query, selectedLane, roleMap],
  )

  // Chỉ cuộn về đầu khi danh sách đổi; chọn tướng xong ở cùng tab thì giữ nguyên vị trí cuộn.
  const heroListKey = filtered.heroes.join('|')
  useLayoutEffect(() => {
    if (heroGridRef.current) heroGridRef.current.scrollTop = 0
  }, [heroListKey])

  if (!draft) return null

  const activeGlobalBan = globalBanEnabled ? globalBan : null
  const blockOptions = { labels: toneLabels, used: activeGlobalBan, blueSide }

  const remainingSeconds =
    timerSeconds > 0
      ? Math.max(0, Math.ceil((turnStartedAt + timerSeconds * 1000 - Math.max(now, turnStartedAt)) / 1000))
      : null

  const bannerTurn: DraftView['turn'] = activeAction
    ? { kind: activeAction.kind, tone: activeAction.tone, count: activeAction.count, phase: activeAction.phase }
    : null
  const bannerLabel = turnLabel(bannerTurn, toneLabels)

  const swapPlayer = resolvedSwapId ? orderedPlayers.find(p => p.id === resolvedSwapId) ?? null : null

  const bansByTone = (tone: Tone): ({ hero: string | null; at: number } | undefined)[] => {
    const list = draft.entries
      .map((entry, at) => ({ ...entry, at }))
      .filter(entry => entry.kind === 'ban' && entry.tone === tone)
    return Array.from({ length: rules.bans }, (_, i) => list[i])
  }

  const handleHeroAction = (heroName: string) => {
    if (!activeAction) return
    session.act(
      activeAction.kind,
      activeAction.tone,
      heroName,
      activeAction.kind === 'pick' ? targetPlayerId : undefined,
    )
    setQuery('')
    setSelectedPlayerId(null)
    setFreeTarget(null)
    setHoldingSwapId(null)
    setConfirmingRestart(false)
  }

  const handleSkipBan = () => {
    if (!activeAction || activeAction.kind !== 'ban') return
    session.act('ban', activeAction.tone, null)
    setFreeTarget(null)
    setHoldingSwapId(null)
    setConfirmingRestart(false)
  }

  const handleUndo = () => {
    session.undo()
    setSelectedPlayerId(null)
    setFreeTarget(null)
    setHoldingSwapId(null)
    setConfirmingRestart(false)
  }

  const handleRemove = (at: number, byKeyboard: boolean) => {
    const entry = draft.entries[at]
    if (!entry) return
    session.remove(at)
    setSelectedPlayerId(entry.playerId ?? null)
    setFreeTarget({ kind: entry.kind, tone: entry.tone })
    setHoldingSwapId(null)
    setConfirmingRestart(false)
    // Nút vừa bấm biến mất; chỉ đưa focus đi khi dùng phím để điện thoại không bật bàn phím.
    if (byKeyboard) searchInputRef.current?.focus()
  }

  const handleRestartConfirm = () => {
    session.restart()
    setQuery('')
    setSelectedPlayerId(null)
    setFreeTarget(null)
    setHoldingSwapId(null)
    setConfirmingRestart(false)
  }

  const handlePlayerClick = (player: QuickPickPlayer, tone: Tone) => {
    const playerHero = heroByPlayer.get(player.id) ?? null

    if (resolvedSwapId) {
      if (resolvedSwapId === player.id) {
        setHoldingSwapId(null)
        return
      }
      const held = orderedPlayers.find(p => p.id === resolvedSwapId)
      if (held && held.side === player.side) {
        giveHero(held, player)
        return
      }
      setHoldingSwapId(null)
      if (playerHero) return
    }

    if (playerHero) {
      setHoldingSwapId(player.id)
      return
    }

    if (activeAction?.kind === 'pick' && activeAction.tone === tone) {
      setSelectedPlayerId(player.id)
      return
    }

    if (draft.config.freeOrder && canAct(draft, 'pick', tone)) {
      setFreeTarget({ kind: 'pick', tone })
      setSelectedPlayerId(player.id)
    }
  }

  const handleBanSlotClick = (tone: Tone) => {
    setHoldingSwapId(null)
    if (!draft.config.freeOrder || !canAct(draft, 'ban', tone)) return
    setFreeTarget({ kind: 'ban', tone })
    setSelectedPlayerId(null)
  }

  const renderTeamColumn = (tone: Tone, teamPlayers: QuickPickPlayer[]) => {
    const label = toneLabels[tone]
    const bans = bansByTone(tone)
    const firstOpenBanIndex = bans.findIndex(item => item === undefined)
    const isTeamBanning = activeAction?.kind === 'ban' && activeAction.tone === tone
    const canPickFreeBan = draft.config.freeOrder && canAct(draft, 'ban', tone)
    const pickedCount = teamPlayers.filter(p => heroByPlayer.has(p.id)).length

    const activePickIds = new Set<string>()
    if (activeAction?.kind === 'pick' && activeAction.tone === tone) {
      if (targetPlayerId) activePickIds.add(targetPlayerId)
      if (!selectedPlayerId && activeAction.count > 1) {
        let left = activeAction.count - activePickIds.size
        for (const p of teamPlayers) {
          if (left <= 0) break
          if (!heroByPlayer.has(p.id) && !activePickIds.has(p.id)) {
            activePickIds.add(p.id)
            left--
          }
        }
      }
    }

    return (
      <section className={`ld-team ld-team--${tone}`} aria-label={label}>
        <div className="ld-team-head">
          <h3 className="ld-team-title">{label}</h3>
          <span className="ld-team-count">
            {pickedCount}/{teamPlayers.length}
          </span>
        </div>

        {rules.bans > 0 && (
          <div
            className="ld-bans"
            style={{ ['--ld-ban-cols' as string]: String(rules.bans) }}
            aria-label={`Tướng bị cấm bởi ${label}`}
          >
            {bans.map((ban, index) => {
              const bannedHero = ban?.hero
              const isOpen = bannedHero === undefined
              const isActiveBan = isTeamBanning && index === firstOpenBanIndex
              const clickableBan = isOpen && canPickFreeBan
              const portrait = bannedHero ? getHeroPortrait(bannedHero) ?? getHeroStage(bannedHero)?.src : null
              const slotClass = `ld-ban${isActiveBan ? ' ld-ban--active' : ''}${bannedHero === null ? ' ld-ban--skip' : ''}${bannedHero ? ' ld-ban--filled' : ''}`

              const content = (
                <>
                  {portrait && (
                    <img
                      className="ld-ban-img"
                      src={portrait}
                      alt=""
                      onError={e => {
                        e.currentTarget.hidden = true
                      }}
                    />
                  )}
                  <span className="ld-ban-label">
                    {bannedHero === undefined ? (isActiveBan ? 'Cấm' : `C${index + 1}`) : bannedHero === null ? 'Bỏ cấm' : bannedHero}
                  </span>
                </>
              )

              if (clickableBan) {
                return (
                  <button
                    key={index}
                    type="button"
                    className={slotClass}
                    aria-pressed={isActiveBan}
                    aria-label={`Ô cấm ${index + 1} của ${label}`}
                    onClick={() => handleBanSlotClick(tone)}
                  >
                    {content}
                  </button>
                )
              }

              if (ban) {
                return (
                  <button
                    key={index}
                    type="button"
                    className={slotClass}
                    title={`${ban.hero ?? 'Bỏ lượt cấm'} · bấm để cấm lại`}
                    aria-label={`Cấm lại ô ${index + 1} của ${label}, đang là ${ban.hero ?? 'bỏ lượt cấm'}`}
                    onClick={event => handleRemove(ban.at, event.detail === 0)}
                  >
                    {content}
                    <X className="ld-ban-x" aria-hidden="true" />
                  </button>
                )
              }

              return (
                <div
                  key={index}
                  className={slotClass}
                  title={`Ô cấm ${index + 1}`}
                >
                  {content}
                </div>
              )
            })}
          </div>
        )}

        <ol className="ld-team-list">
          {teamPlayers.map((player, index) => {
            const hero = heroByPlayer.get(player.id) ?? null
            const stage = getHeroStage(hero)
            const isTarget = targetPlayerId === player.id
            const isUpcoming = !isTarget && activePickIds.has(player.id)
            const isSwapSource = resolvedSwapId === player.id
            const isSwapTeammate = Boolean(
              swapPlayer && swapPlayer.side === player.side && swapPlayer.id !== player.id,
            ) || drag.isTarget(player)
            const canClick =
              Boolean(hero) ||
              isSwapTeammate ||
              (activeAction?.kind === 'pick' && activeAction.tone === tone) ||
              (draft.config.freeOrder && canAct(draft, 'pick', tone))

            const slotNumber = String(index + 1).padStart(2, '0')
            const entryAt = hero ? draft.entries.findIndex(entry => entry.playerId === player.id) : -1
            const heroText = hero ?? (isTarget ? 'Đang chọn' : isUpcoming ? 'Sắp chọn' : 'Chưa chọn')
            const cardAriaLabel = `${player.name}, ${label}, ${hero ?? 'chưa chọn tướng'}`

            return (
              <li key={player.id} className="ld-team-item" {...drag.targetProps(player)}>
                <button
                  type="button"
                  className={`ld-card${hero ? ' ld-card--filled' : ''}${isTarget ? ' ld-card--active' : ''}${isUpcoming ? ' ld-card--upcoming' : ''}${isSwapSource ? ' ld-card--swap' : ''}${isSwapTeammate ? ' ld-card--swap-target' : ''}${drag.isOver(player) ? ' hero-drop-over' : ''}`}
                  {...drag.sourceProps(player, Boolean(hero))}
                  disabled={!canClick}
                  aria-pressed={isTarget || isSwapSource}
                  aria-label={cardAriaLabel}
                  onClick={() => handlePlayerClick(player, tone)}
                >
                  {stage ? (
                    <>
                      <img
                        className="ld-card-art"
                        src={stage.src}
                        alt=""
                        style={{ objectPosition: stage.position }}
                        onError={e => {
                          e.currentTarget.hidden = true
                        }}
                      />
                      <span className="ld-card-scrim" aria-hidden="true" />
                    </>
                  ) : (
                    <span className="ld-card-ghost" aria-hidden="true">
                      {slotNumber}
                    </span>
                  )}
                  <div className="ld-card-desc">
                    <strong className="ld-card-name" title={player.name}>
                      {player.name}
                    </strong>
                    <span
                      className={`ld-card-hero${!hero && !isTarget && !isUpcoming ? ' ld-card-hero--empty' : ''}`}
                      title={hero ?? undefined}
                    >
                      {heroText}
                    </span>
                  </div>
                </button>
                {hero && (
                  <div className="ld-card-tools">
                    <button
                      type="button"
                      className="ld-tool"
                      aria-pressed={isSwapSource}
                      aria-label={`Đổi tướng của ${player.name}`}
                      title={`Đổi người cầm ${hero}`}
                      onClick={() => setHoldingSwapId(isSwapSource ? null : player.id)}
                    >
                      <ArrowLeftRight aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ld-tool ld-tool--remove"
                      aria-label={`Xóa tướng của ${player.name}`}
                      title={`Xóa ${hero}, chọn lại`}
                      onClick={event => handleRemove(entryAt, event.detail === 0)}
                    >
                      <X aria-hidden="true" />
                    </button>
                  </div>
                )}
                {isSwapSource && hero && (
                  <GiveHeroMenu
                    hero={hero}
                    mates={teamPlayers
                      .filter(mate => mate.id !== player.id)
                      .map(mate => ({ id: mate.id, name: mate.name, hero: heroByPlayer.get(mate.id) ?? null }))}
                    onGive={mateId => giveHero(player, teamPlayers.find(mate => mate.id === mateId)!)}
                    onClose={() => setHoldingSwapId(null)}
                  />
                )}
              </li>
            )
          })}
        </ol>
      </section>
    )
  }

  const selectedLaneMeta = selectedLane ? LANE_BY_KEY[selectedLane] : null
  const stripLabel = filtered.isSearching
    ? `Kết quả tìm kiếm (${filtered.heroes.length})`
    : selectedLaneMeta
      ? `${selectedLaneMeta.short} (${filtered.heroes.length})`
      : `Tất cả tướng (${filtered.totalCount})`

  return (
    <div className="ld">
      <header className={`ld-banner ld-banner--${activeAction?.tone ?? 'done'}`}>
        <div className="ld-banner-meta">
          {activeAction && <span className="ld-phase">Giai đoạn {activeAction.phase}</span>}
          {draft.config.freeOrder && activeAction && <span className="ld-free-tag">Đi tự do</span>}
        </div>

        <div className="ld-turn-text" role="status" aria-live="polite">
          {bannerLabel}
        </div>

        {remainingSeconds !== null && (
          <div
            className={`ld-timer${remainingSeconds === 0 ? ' ld-timer--expired' : remainingSeconds <= 5 ? ' ld-timer--low' : ''}`}
            aria-live="off"
          >
            {remainingSeconds === 0 ? 'Hết giờ' : `${remainingSeconds}s`}
          </div>
        )}
      </header>

      <div className="ld-board">
        {renderTeamColumn('blue', bluePlayers)}

        <section className="ld-picker" aria-label="Chọn tướng theo lượt">
          <div className="ld-lanes" role="group" aria-label="Lọc tướng theo đường">
            <button
              type="button"
              className="ld-lane-btn"
              aria-pressed={selectedLane === null && !filtered.isSearching}
              onClick={() => {
                setQuery('')
                setSelectedLane(null)
              }}
            >
              <LayoutGrid className="ld-lane-all" aria-hidden="true" />
              <span>Tất cả</span>
            </button>
            {LANES.map(lane => (
              <button
                key={lane.key}
                type="button"
                className="ld-lane-btn"
                aria-pressed={selectedLane === lane.key && !filtered.isSearching}
                title={lane.long}
                onClick={() => {
                  setQuery('')
                  setSelectedLane(lane.key)
                }}
              >
                <LaneSvg lane={lane.key} />
                <span>{lane.short}</span>
              </button>
            ))}
          </div>

          <div className="ld-search">
            <svg className="ld-search-ic" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <label className="ld-sr-only" htmlFor={searchId}>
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
                  if (event.repeat || !query.trim() || !activeAction) return
                  const firstEnabled = filtered.heroes.find(
                    heroName => !heroBlock(draft, heroName, activeAction, blockOptions),
                  )
                  if (firstEnabled) {
                    event.preventDefault()
                    handleHeroAction(firstEnabled)
                  }
                }
              }}
            />
            {query ? (
              <button
                type="button"
                className="ld-search-clear"
                aria-label="Xóa tìm kiếm"
                onClick={() => {
                  setQuery('')
                  searchInputRef.current?.focus()
                }}
              >
                ✕
              </button>
            ) : (
              <kbd className="ld-search-kbd" aria-hidden="true">
                /
              </kbd>
            )}
          </div>

          <div className="ld-strip">
            <span className="ld-strip-label">{stripLabel}</span>
          </div>

          <div ref={heroGridRef} className="ld-grid" role="group" aria-label="Danh sách tướng">
            {filtered.heroes.length === 0 ? (
              <div className="ld-empty">
                <span>Không tìm thấy tướng phù hợp.</span>
                {query && (
                  <button
                    type="button"
                    className="ld-btn ld-btn--sm"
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
                const block = activeAction ? heroBlock(draft, heroName, activeAction, blockOptions) : null
                const isDisabled = !activeAction || Boolean(block)
                const portrait = getHeroPortrait(heroName)
                const stage = portrait ? null : getHeroStage(heroName)
                const imgSrc = portrait ?? stage?.src ?? null
                const key = normalizeHeroKey(heroName)
                const role = roleMap?.get(heroName) ?? roleMap?.get(key) ?? null
                const heroAriaLabel = block ? `${heroName}, ${block.label}` : heroName
                const heroTitle = block ? `${heroName} · ${block.label}` : heroName

                return (
                  <button
                    key={heroName}
                    type="button"
                    className={`ld-hero${!imgSrc ? ' ld-hero--text' : ''}`}
                    disabled={isDisabled}
                    aria-label={heroAriaLabel}
                    title={heroTitle}
                    onClick={event => {
                      handleHeroAction(heroName)
                      if (event.detail === 0) searchInputRef.current?.focus()
                    }}
                  >
                    {!imgSrc && <span aria-hidden="true">◇</span>}
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        style={stage ? { objectPosition: stage.position } : undefined}
                        onError={e => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    )}
                    {block && (
                      <span className={`ld-hero-block ld-hero-block--${block.reason}`}>
                        {block.label}
                      </span>
                    )}
                    <span className="ld-hero-name">{heroName}</span>
                    {!imgSrc && role && <span className="ld-hero-role">{role}</span>}
                  </button>
                )
              })
            )}
          </div>

          <div className="ld-controls">
            <div className="ld-controls-left">
              {activeAction?.kind === 'ban' && (
                <button type="button" className="ld-btn" onClick={handleSkipBan}>
                  Bỏ lượt cấm
                </button>
              )}
              <button
                type="button"
                className="ld-btn"
                disabled={draft.entries.length === 0}
                onClick={handleUndo}
              >
                Hoàn tác
              </button>
            </div>

            {!confirmingRestart && (
              <button
                type="button"
                className="ld-btn ld-btn--danger"
                onClick={() => setConfirmingRestart(true)}
              >
                Làm lại từ đầu
              </button>
            )}
          </div>

          {confirmingRestart && (
            <div className="ld-confirm" role="alert">
              <p className="ld-confirm-text">Xóa toàn bộ lượt cấm chọn của ván này?</p>
              <div className="ld-confirm-actions">
                <button
                  type="button"
                  className="ld-btn ld-btn--danger-solid"
                  onClick={handleRestartConfirm}
                >
                  Xác nhận làm lại
                </button>
                <button
                  type="button"
                  className="ld-btn"
                  onClick={() => setConfirmingRestart(false)}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}
        </section>

        {renderTeamColumn('red', redPlayers)}
      </div>
    </div>
  )
}
