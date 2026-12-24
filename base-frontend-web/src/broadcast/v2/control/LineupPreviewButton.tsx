import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, X } from 'lucide-react'
import type { DisplaySide, Lane, LineupSlot, Presentation, TeamView } from '../contract'
import { mapDisplaySide, useOptionalBroadcastControl } from './broadcastControlContext'
import './control.css'

const SceneFrame = lazy(() =>
  import('./SceneFrame').then(
    (m) => ({ default: m.SceneFrame }),
    () => ({ default: () => <p role="alert">Không tải được cảnh đội hình. Tải lại trang để thử lại.</p> }),
  ),
)

const PREVIEW_DURATION_SECONDS = 30 as const
const PREVIEW_DURATION_MS = PREVIEW_DURATION_SECONDS * 1000

export interface LineupPreviewPlayer {
  name: string
  side: 'a' | 'b' | DisplaySide
  lane: Lane | null
  hero: string | null
}

export interface LineupPreviewTeam {
  label: string
  wins?: number | null
  logoKey?: string | null
}

export interface LineupPreviewButtonProps {
  players?: readonly LineupPreviewPlayer[]
  slots?: readonly LineupSlot[]
  teams?:
    | { blue: LineupPreviewTeam; red: LineupPreviewTeam }
    | { a: LineupPreviewTeam; b: LineupPreviewTeam }
  blueLabel?: string
  redLabel?: string
  blueWins?: number | null
  redWins?: number | null
  gameNumber?: number | null
  bestOf?: number | null
  eventLabel?: string
  roundLabel?: string | null
  className?: string
  disabled?: boolean
}

function toDisplaySide(side: LineupPreviewPlayer['side'], swapSides: boolean): DisplaySide {
  return side === 'a' || side === 'b' ? mapDisplaySide(side, swapSides) : side
}

export function LineupPreviewButton({
  players,
  slots,
  teams,
  blueLabel,
  redLabel,
  blueWins,
  redWins,
  gameNumber,
  bestOf,
  eventLabel,
  roundLabel,
  className,
  disabled = false,
}: LineupPreviewButtonProps) {
  const provider = useOptionalBroadcastControl()
  const [open, setOpen] = useState(false)
  const [openSeq, setOpenSeq] = useState(0)
  const [startedAtMs, setStartedAtMs] = useState<number>(0)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  const resolvedData = useMemo(() => {
    const state = provider?.control.state ?? null
    const editing = state?.editing ?? null
    const swapSides = provider?.swapSides ?? false

    let lineupSlots: LineupSlot[] = []
    if (slots) {
      lineupSlots = slots.filter((s) => Boolean(s.lane && s.hero.trim()))
    } else if (players) {
      lineupSlots = players
        .map((p, idx): LineupSlot | null => {
          const hero = p.hero?.trim()
          if (!p.lane || !hero) return null
          const side = toDisplaySide(p.side, swapSides)
          return {
            key: `${side}-${idx}`,
            side,
            name: p.name,
            lane: p.lane,
            hero,
          }
        })
        .filter((x): x is LineupSlot => x !== null)
    } else if (editing) {
      const slotMap = new Map(editing.draft.slots.map((s) => [s.memberId, s]))
      lineupSlots = editing.members
        .map((m, idx): LineupSlot | null => {
          const ds = slotMap.get(m.memberId)
          const hero = ds?.hero?.trim()
          if (!ds?.lane || !hero) return null
          const side = mapDisplaySide(m.side, swapSides)
          return {
            key: `${side}-${idx}`,
            side,
            name: m.name,
            lane: ds.lane,
            hero,
          }
        })
        .filter((x): x is LineupSlot => x !== null)
    }

    const resolvedBestOf = bestOf !== undefined ? bestOf : (editing?.bestOf ?? null)
    const resolvedGameNumber =
      gameNumber !== undefined ? gameNumber : (editing?.gameNumber ?? 1)
    const resolvedEventLabel = eventLabel ?? state?.channel.label ?? 'CustomAOV'
    const resolvedRoundLabel =
      roundLabel !== undefined ? roundLabel : (editing?.roundLabel ?? null)

    const blueSourceTeam = editing ? editing.teams[swapSides ? 'b' : 'a'] : null
    const redSourceTeam = editing ? editing.teams[swapSides ? 'a' : 'b'] : null

    const blueFromTeams = teams ? ('blue' in teams ? teams.blue : swapSides ? teams.b : teams.a) : undefined
    const redFromTeams = teams ? ('red' in teams ? teams.red : swapSides ? teams.a : teams.b) : undefined

    const blue: TeamView = {
      label: blueLabel ?? blueFromTeams?.label ?? blueSourceTeam?.label ?? 'Đội Xanh',
      wins:
        resolvedBestOf === null
          ? null
          : blueWins !== undefined
            ? blueWins
            : (blueFromTeams?.wins ?? blueSourceTeam?.wins ?? null),
      logoKey: blueFromTeams?.logoKey ?? null,
    }
    const red: TeamView = {
      label: redLabel ?? redFromTeams?.label ?? redSourceTeam?.label ?? 'Đội Đỏ',
      wins:
        resolvedBestOf === null
          ? null
          : redWins !== undefined
            ? redWins
            : (redFromTeams?.wins ?? redSourceTeam?.wins ?? null),
      logoKey: redFromTeams?.logoKey ?? null,
    }

    return {
      slots: lineupSlots,
      blue,
      red,
      bestOf: resolvedBestOf,
      gameNumber: resolvedGameNumber,
      eventLabel: resolvedEventLabel,
      roundLabel: resolvedRoundLabel,
    }
  }, [
    provider?.control.state,
    provider?.swapSides,
    slots,
    players,
    teams,
    blueLabel,
    redLabel,
    blueWins,
    redWins,
    gameNumber,
    bestOf,
    eventLabel,
    roundLabel,
  ])

  const close = useCallback(() => {
    setOpen(false)
    const toFocus = previousFocusRef.current ?? triggerRef.current
    previousFocusRef.current = null
    window.setTimeout(() => {
      toFocus?.focus?.()
    }, 0)
  }, [])

  const handleOpen = useCallback(() => {
    previousFocusRef.current = (document.activeElement as HTMLElement | null) ?? triggerRef.current
    setStartedAtMs(Date.now())
    setOpenSeq((n) => n + 1)
    setOpen(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus()
    }, 0)
    const autoCloseTimer = window.setTimeout(() => {
      close()
    }, PREVIEW_DURATION_MS)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.clearTimeout(focusTimer)
      window.clearTimeout(autoCloseTimer)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  const presentation: Presentation | null = useMemo(() => {
    if (!open || resolvedData.slots.length === 0) return null
    return {
      scene: 'LINEUP',
      presentationId: `web-preview-${openSeq}`,
      startsAt: new Date(startedAtMs).toISOString(),
      expiresAt: new Date(startedAtMs + PREVIEW_DURATION_MS).toISOString(),
      payload: {
        eventLabel: resolvedData.eventLabel,
        roundLabel: resolvedData.roundLabel,
        gameNumber: resolvedData.gameNumber,
        bestOf: resolvedData.bestOf,
        blue: resolvedData.blue,
        red: resolvedData.red,
        slots: resolvedData.slots,
        durationSeconds: PREVIEW_DURATION_SECONDS,
        showCountdown: true,
        introSkipped: false,
      },
    }
  }, [open, openSeq, startedAtMs, resolvedData])

  const isDisabled = disabled || resolvedData.slots.length === 0

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={className ? `obs-btn obs-btn--sm obs-btn--outline ${className}` : 'obs-btn obs-btn--sm obs-btn--outline'}
        disabled={isDisabled}
        onClick={handleOpen}
      >
        <Eye size={16} aria-hidden />
        <span>Xem đội hình</span>
      </button>

      {open &&
        presentation &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="obs-fs-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Xem trước đội hình"
            onClick={(e) => {
              if (e.target === e.currentTarget) close()
            }}
          >
            <div className="obs-fs-topbar">
              <button
                ref={closeBtnRef}
                type="button"
                className="obs-btn obs-btn--sm obs-fs-close"
                aria-label="Đóng xem trước đội hình"
                onClick={close}
              >
                <X size={18} aria-hidden />
                <span>Đóng</span>
              </button>
            </div>
            <div className="obs-fs-viewport">
              <Suspense fallback={null}>
                <SceneFrame presentation={presentation} live className="obs-fs-stage" />
              </Suspense>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
