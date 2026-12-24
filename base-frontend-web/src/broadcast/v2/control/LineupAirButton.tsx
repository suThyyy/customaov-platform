import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Eye, Play, RotateCcw } from 'lucide-react'
import { useAppConfig } from '../../../platform/store'
import type { PreviewRequest } from '../contract'
import { ERROR_MESSAGES } from '../errors'
import {
  computeLineupSignature,
  countMissingLineupPlayers,
  otherMatchReason,
  useOptionalBroadcastControl,
} from './broadcastControlContext'
import './control.css'

const AIR_DURATION_SECONDS = 30 as const

export interface LineupAirButtonProps {
  className?: string
  onOpenObsPanel?: () => void
  /** Chỉ chặn Phát và Phát lại, vd khi phòng còn đang lưu khai báo; Hiện game luôn bấm được. */
  disabledReason?: string | null
}

export function LineupAirButton({
  className,
  onOpenObsPanel,
  disabledReason = null,
}: LineupAirButtonProps) {
  const provider = useOptionalBroadcastControl()
  const { obs: obsOn } = useAppConfig().settings
  const reasonId = useId()
  const [airingBusy, setAiringBusy] = useState(false)
  const [airError, setAirError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const state = provider?.control.state ?? null
  const channel = state?.channel ?? null
  const editing = state?.editing ?? null
  const published = state?.published ?? null
  const outputs = state?.outputs ?? []

  const pageRoomId = provider?.pageRoomId ?? null
  const publishedLineup =
    published?.presentation?.scene === 'LINEUP' &&
    (!pageRoomId || published.context.roomId === pageRoomId)
      ? published.presentation
      : null

  const expiresAtMs = publishedLineup?.expiresAt ? Date.parse(publishedLineup.expiresAt) : null
  const lineupPresId = publishedLineup?.presentationId ?? null

  // Capture server clock offset once per presentation so later poll RTT doesn't skew countdown.
  const clockOffsetRef = useRef<{ presId: string | null; offsetMs: number }>({
    presId: null,
    offsetMs: 0,
  })
  if (lineupPresId !== clockOffsetRef.current.presId) {
    const parsed = state?.serverNow ? Date.parse(state.serverNow) : Number.NaN
    clockOffsetRef.current = {
      presId: lineupPresId,
      offsetMs: Number.isFinite(parsed) ? parsed - Date.now() : 0,
    }
  }
  const clockOffsetMs = clockOffsetRef.current.offsetMs

  const estimatedServerNow = nowMs + clockOffsetMs
  const remainingMs =
    publishedLineup && expiresAtMs !== null
      ? Math.max(0, expiresAtMs - estimatedServerNow)
      : null

  const isAiringLineup = Boolean(
    publishedLineup && (remainingMs === null || remainingMs > 0),
  )
  const remainingSec = remainingMs !== null ? Math.ceil(remainingMs / 1000) : null

  useEffect(() => {
    if (!isAiringLineup || expiresAtMs === null) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 250)
    return () => window.clearInterval(timer)
  }, [isAiringLineup, expiresAtMs, publishedLineup?.presentationId])

  const missingCount = useMemo(() => countMissingLineupPlayers(editing), [editing])

  const currentSignature = useMemo(() => {
    if (!editing || !provider) return null
    return computeLineupSignature(editing, provider.swapSides)
  }, [editing, provider])

  const airedSignature =
    editing && provider ? provider.airedLineupByGame[editing.context.gameRef] ?? null : null

  const lineupChangedAfterAir = Boolean(
    airedSignature && currentSignature && airedSignature !== currentSignature,
  )

  const handleOpenPanel = useCallback(() => {
    if (onOpenObsPanel) {
      onOpenObsPanel()
      return
    }
    provider?.openPanel({ tab: !channel?.grant ? 'settings' : 'control' })
  }, [onOpenObsPanel, provider, channel?.grant])

  const handleAir = useCallback(async () => {
    if (!provider || airingBusy || provider.control.pendingCommand !== null) return
    setAirError(null)
    setAiringBusy(true)
    try {
      // Refresh first because room assignments may just have been saved.
      const fresh = await provider.control.refresh()
      const current = fresh ?? provider.control.getLatestState()
      if (!current?.editing) {
        setAirError('Chưa có dữ liệu đội hình của phòng.')
        return
      }
      const blocked = otherMatchReason(current, provider.pageRoomId, Date.parse(current.serverNow))
      if (blocked) {
        setAirError(`${blocked}.`)
        return
      }
      if (!current.channel.grant) {
        setAirError('Chưa có link OBS.')
        return
      }
      if (current.outputs.length === 0) {
        setAirError('Chưa có đầu ra OBS kết nối.')
        return
      }
      const req: PreviewRequest = {
        context: current.editing.context,
        scene: 'LINEUP',
        swapSides: provider.swapSides,
        layoutProfile: 'safe-16x9',
        durationSeconds: AIR_DURATION_SECONDS,
        showCountdown: true,
      }
      const prev = await provider.control.previewQuiet(req)
      if (prev.errorCode) {
        setAirError(ERROR_MESSAGES[prev.errorCode])
        return
      }
      if (!prev.result || prev.result.errors.length > 0 || !prev.result.sourceVersion) {
        const missing = prev.result?.errors.filter((e) => e.code === 'INCOMPLETE_LINEUP').length ?? 0
        setAirError(
          missing > 0
            ? `Còn ${missing} người chưa đủ đường và tướng.`
            : 'Dữ liệu đội hình chưa hợp lệ.',
        )
        return
      }
      const sent = await provider.control.publishQuiet({
        ...req,
        sourceVersion: prev.result.sourceVersion,
      })
      if (!sent.state && !sent.cancelled) {
        setAirError(
          sent.busy
            ? 'Kênh đang gửi lệnh khác. Hãy bấm lại sau vài giây.'
            : sent.errorCode
              ? ERROR_MESSAGES[sent.errorCode]
              : 'Chưa phát được đội hình. Kiểm tra mạng rồi bấm lại.',
        )
        return
      }
      const res = sent.state
      if (res?.editing) {
        provider.recordLineupAired(
          res.editing.context.gameRef,
          computeLineupSignature(res.editing, provider.swapSides),
        )
        setNowMs(Date.now())
      }
    } finally {
      setAiringBusy(false)
    }
  }, [provider, airingBusy])

  const handleHide = useCallback(async () => {
    if (!provider) return
    setAirError(null)
    await provider.control.hide()
  }, [provider])

  if (!provider || !provider.enabled) return null

  const noLink = Boolean(state && channel && !channel.grant)
  const noOutput = Boolean(state && channel?.grant && outputs.length === 0)

  // nowMs chỉ chạy khi phòng này đang phát, nên xét trận khác theo giờ máy chủ của lần đọc gần nhất.
  const otherMatch = otherMatchReason(state, pageRoomId, state ? Date.parse(state.serverNow) : 0)
  let reason: string | null = null
  if (!obsOn) {
    reason = ERROR_MESSAGES.FEATURE_OFF
  } else if (!state || !channel) {
    reason = 'Đang tải kênh OBS…'
  } else if (channel.status === 'ended') {
    reason = 'Kênh phát đã kết thúc.'
  } else if (otherMatch) {
    reason = otherMatch
  } else if (missingCount > 0 && noLink) {
    reason = `Còn ${missingCount} người · Chưa có link OBS`
  } else if (missingCount > 0) {
    reason = `Còn ${missingCount} người`
  } else if (noLink) {
    reason = 'Chưa có link OBS'
  } else if (noOutput) {
    reason = 'Chưa có đầu ra OBS kết nối'
  } else if (disabledReason) {
    reason = disabledReason
  }

  // Khung thi đấu tự lên sóng khi bắt đầu trận và nằm đó tới khi có cảnh khác, nên phải tắt được ngay ở đây.
  const otherSceneOnAir = Boolean(
    published?.presentation &&
      published.presentation.scene !== 'LINEUP' &&
      (!pageRoomId || published.context.roomId === pageRoomId),
  )
  const canPublish = !reason && !airingBusy && provider.control.pendingCommand === null

  return (
    <div className={className ? `obs-air ${className}` : 'obs-air'}>
      {isAiringLineup ? (
        <div className="obs-air-row">
          <span className="obs-pill obs-pill--air">
            <span aria-hidden="true">
              {remainingSec !== null
                ? `Đang phát · ${remainingSec} giây`
                : 'Đang phát đội hình'}
            </span>
            <span className="obs-sr-only" role="status">Đội hình đang lên sóng</span>
          </span>
          <button
            type="button"
            className="obs-btn obs-btn--sm obs-btn--cut"
            onClick={() => void handleHide()}
          >
            <Eye size={16} aria-hidden />
            <span>Hiện game</span>
          </button>
          {lineupChangedAfterAir && (
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-air-btn"
              disabled={!canPublish}
              onClick={() => void handleAir()}
            >
              <RotateCcw size={16} aria-hidden />
              <span>Phát lại</span>
            </button>
          )}
        </div>
      ) : (
        <div className="obs-air-row">
          <button
            type="button"
            className="obs-btn obs-btn--sm obs-air-btn"
            disabled={!canPublish}
            aria-describedby={reason ? reasonId : undefined}
            onClick={() => void handleAir()}
          >
            {lineupChangedAfterAir ? (
              <>
                <RotateCcw size={16} aria-hidden />
                <span>Phát lại</span>
              </>
            ) : (
              <>
                <Play size={16} aria-hidden />
                <span>Phát đội hình</span>
              </>
            )}
          </button>
          {otherSceneOnAir && (
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--cut"
              onClick={() => void handleHide()}
            >
              <Eye size={16} aria-hidden />
              <span>Hiện game</span>
            </button>
          )}
          {reason && (
            <span className="obs-air-reason" id={reasonId}>
              {reason}
              {(noLink || otherMatch) && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="obs-link-btn obs-air-open"
                    onClick={handleOpenPanel}
                  >
                    Mở bảng OBS
                  </button>
                </>
              )}
            </span>
          )}
        </div>
      )}
      {airError && (
        <p className="obs-air-error" role="alert">
          {airError}
        </p>
      )}
    </div>
  )
}
