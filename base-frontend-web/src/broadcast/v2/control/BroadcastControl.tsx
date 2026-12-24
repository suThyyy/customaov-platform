import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAppConfig } from '../../../platform/store'
import { createMockBroadcast, type BroadcastSource } from '../api/mockBroadcast'
import { createSupabaseBroadcast } from '../api/supabaseBroadcast'
import type { BroadcastApi, ControlState, ErrorCode, PreviewRequest } from '../contract'
import { BROADCAST_V2_ENABLED } from '../flags'
import { useControl, type ControlTarget } from '../useControl'
import {
  BroadcastControlContext,
  computeLineupSignatureFromSlots,
  getAutoSceneStorageKey,
  readAutoSceneSetting,
  writeAutoSceneSetting,
  type BroadcastControlContextValue,
  type ResultProfile,
  type RoomStep,
} from './broadcastControlContext'
import './control.css'

export type {
  BroadcastControlContextValue,
  ResultProfile,
  RoomStep,
} from './broadcastControlContext'
export { LineupAirButton, type LineupAirButtonProps } from './LineupAirButton'
export {
  LineupPreviewButton,
  type LineupPreviewButtonProps,
  type LineupPreviewPlayer,
  type LineupPreviewTeam,
} from './LineupPreviewButton'

export interface BroadcastControlProviderProps {
  target: ControlTarget
  initialRoomId?: string | null
  mockSource?: BroadcastSource | null
  api?: BroadcastApi
  step?: RoomStep
  /** Đổi giá trị sau khi phòng lưu khai báo để đọc lại kênh ngay, không chờ nhịp kế tiếp. */
  refreshKey?: string
  enabled?: boolean
  children: ReactNode
}

type AutoSceneTarget = 'WAITING' | 'DRAFT_FRAME' | 'RESULT_FRAME'

type AutoIntent =
  | { kind: 'publish'; step: RoomStep; scene: AutoSceneTarget; gen: number }
  | { kind: 'hide-auto-result'; gen: number }

const RETRYABLE_AUTO_ERRORS = new Set<ErrorCode>([
  'CONTEXT_CHANGED',
  'SOURCE_CHANGED',
  'REVISION_CONFLICT',
])

const AUTO_SCENE_LABEL: Record<AutoSceneTarget, string> = {
  WAITING: 'Phòng chờ',
  DRAFT_FRAME: 'Khung thi đấu',
  RESULT_FRAME: 'Kết quả',
}

const NOOP_API: BroadcastApi = {
  async open() {
    throw new Error('OBS v2 đang tắt.')
  },
  async readControl() {
    throw new Error('OBS v2 đang tắt.')
  },
  async preview() {
    throw new Error('OBS v2 đang tắt.')
  },
  async saveDraft() {
    throw new Error('OBS v2 đang tắt.')
  },
  async command() {
    throw new Error('OBS v2 đang tắt.')
  },
}

const INVALID_SOURCE_API: BroadcastApi = {
  async open() {
    throw new Error('Nguồn dữ liệu không hợp lệ.')
  },
  async readControl() {
    throw new Error('Nguồn dữ liệu không hợp lệ.')
  },
  async preview() {
    throw new Error('Nguồn dữ liệu không hợp lệ.')
  },
  async saveDraft() {
    throw new Error('Nguồn dữ liệu không hợp lệ.')
  },
  async command() {
    throw new Error('Nguồn dữ liệu không hợp lệ.')
  },
}

function isStartGameRefShift(prevGameRef: string, nextGameRef: string): boolean {
  return /^[^:]+:r\d+:1$/.test(prevGameRef) && /^[^:]+:1$/.test(nextGameRef)
}

/** Kênh giải: chỉ trận của trang này được tự đổi cảnh, và chỉ khi trận khác chưa giữ sóng. */
function canAutoPublish(state: ControlState, tournamentPageRoomId: string | null | undefined): boolean {
  if (tournamentPageRoomId === undefined) return true
  if (!tournamentPageRoomId || state.editing?.context.roomId !== tournamentPageRoomId) return false
  return !state.published || state.published.context.roomId === tournamentPageRoomId
}

function lineupOrDraftOnAir(state: ControlState): boolean {
  const published = state.published
  if (!published?.presentation || published.context.gameRef !== state.editing?.context.gameRef) return false
  const { scene, expiresAt } = published.presentation
  if (scene === 'DRAFT_FRAME') return true
  return scene === 'LINEUP' && (!expiresAt || Date.parse(expiresAt) > Date.parse(state.serverNow))
}

function mockSourceFingerprint(source: BroadcastSource | null | undefined): string | null {
  if (!source?.editing) return null
  const e = source.editing
  return JSON.stringify({
    gameRef: e.context.gameRef,
    roomId: e.context.roomId,
    gameNumber: e.gameNumber,
    bestOf: e.bestOf,
    teams: e.teams,
    members: e.members.map((m) => [m.memberId, m.side, m.slot, m.name, m.lane ?? null, m.hero ?? null]),
    waiting: e.waiting.map((w) => w.name),
    result: e.result,
    initialDraftSlots: e.initialDraftSlots ?? null,
  })
}

export function BroadcastControlProvider({
  target,
  initialRoomId = null,
  mockSource = null,
  api: apiProp,
  step,
  refreshKey = '',
  enabled = BROADCAST_V2_ENABLED,
  children,
}: BroadcastControlProviderProps) {
  const mockSourceRef = useRef<BroadcastSource | null>(mockSource)
  mockSourceRef.current = mockSource

  const api = useMemo<BroadcastApi>(() => {
    if (!enabled) return NOOP_API
    if (apiProp) return apiProp
    const mode = import.meta.env.VITE_DATA_SOURCE
    if (mode === 'supabase') return createSupabaseBroadcast()
    if (mode === 'mock') {
      return createMockBroadcast({ getSource: () => mockSourceRef.current })
    }
    return INVALID_SOURCE_API
  }, [apiProp, enabled])

  const effectiveTarget = enabled ? target : null
  const control = useControl({ api, target: effectiveTarget, initialRoomId })
  const { obs: obsOn } = useAppConfig().settings
  const pageRoomId = target && 'roomId' in target ? target.roomId : initialRoomId
  const tournamentPageRoomId = target && 'tournamentId' in target ? initialRoomId : undefined
  const tournamentPageRoomIdRef = useRef(tournamentPageRoomId)
  tournamentPageRoomIdRef.current = tournamentPageRoomId

  const [swapSides, setSwapSides] = useState(false)
  const [resultProfile, setResultProfile] = useState<ResultProfile>('safe-16x9')
  const storageKey = getAutoSceneStorageKey(target)
  const [autoScene, setAutoSceneState] = useState<boolean>(() => readAutoSceneSetting(storageKey))
  const [autoSceneNotice, setAutoSceneNotice] = useState<string | null>(null)
  const [airedLineupByGame, setAiredLineupByGame] = useState<Record<string, string>>({})

  useEffect(() => {
    setAutoSceneState(readAutoSceneSetting(storageKey))
  }, [storageKey])

  const autoGenRef = useRef(0)
  const inFlightRef = useRef(false)
  const pendingIntentRef = useRef<AutoIntent | null>(null)
  const autoResultPresentationIdRef = useRef<string | null>(null)
  const mountedRef = useRef(true)

  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const autoSceneRef = useRef(autoScene)
  autoSceneRef.current = autoScene
  const obsOnRef = useRef(obsOn)
  obsOnRef.current = obsOn
  const swapSidesRef = useRef(swapSides)
  swapSidesRef.current = swapSides
  const resultProfileRef = useRef(resultProfile)
  resultProfileRef.current = resultProfile

  const panelOpenerRef = useRef<((options?: { tab?: 'control' | 'settings' }) => void) | null>(
    null,
  )

  const registerPanelOpener = useCallback(
    (opener: ((options?: { tab?: 'control' | 'settings' }) => void) | null) => {
      panelOpenerRef.current = opener
    },
    [],
  )

  const openPanel = useCallback((options?: { tab?: 'control' | 'settings' }) => {
    panelOpenerRef.current?.(options)
  }, [])

  const setAutoScene = useCallback(
    (next: boolean) => {
      setAutoSceneState(next)
      writeAutoSceneSetting(storageKey, next)
      if (!next) {
        autoGenRef.current += 1
        pendingIntentRef.current = null
      }
    },
    [storageKey],
  )

  const dismissAutoSceneNotice = useCallback(() => {
    setAutoSceneNotice(null)
  }, [])

  const recordLineupAired = useCallback((gameRef: string, signature: string) => {
    setAiredLineupByGame((prev) =>
      prev[gameRef] === signature ? prev : { ...prev, [gameRef]: signature },
    )
  }, [])

  // Keep airedLineupByGame in sync even if LINEUP was published from ControlPanel directly.
  const publishedPres = control.state?.published?.presentation ?? null
  const publishedGameRef = control.state?.published?.context.gameRef ?? null
  const seenLineupPresIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (
      publishedPres?.scene === 'LINEUP' &&
      publishedGameRef &&
      seenLineupPresIdRef.current !== publishedPres.presentationId
    ) {
      seenLineupPresIdRef.current = publishedPres.presentationId
      recordLineupAired(
        publishedGameRef,
        computeLineupSignatureFromSlots(publishedPres.payload.slots),
      )
    }
  }, [publishedPres, publishedGameRef, recordLineupAired])

  // In mock mode, refresh immediately when room mockSource content changes after initial open.
  const { refreshQuiet } = control
  const sourceKey = enabled ? `${mockSourceFingerprint(mockSource) ?? ''}|${refreshKey}` : null
  const lastSourceKeyRef = useRef<string | null>(sourceKey)
  const hasChannel = Boolean(control.state?.channel.id)
  useEffect(() => {
    if (!enabled || !hasChannel || !sourceKey) {
      lastSourceKeyRef.current = sourceKey
      return
    }
    if (lastSourceKeyRef.current !== null && lastSourceKeyRef.current !== sourceKey) {
      lastSourceKeyRef.current = sourceKey
      void refreshQuiet()
    } else {
      lastSourceKeyRef.current = sourceKey
    }
  }, [enabled, hasChannel, sourceKey, refreshQuiet])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      autoGenRef.current += 1
      pendingIntentRef.current = null
    }
  }, [])

  const drainAutoQueue = useCallback(async () => {
    if (inFlightRef.current) return
    while (pendingIntentRef.current !== null) {
      const job = pendingIntentRef.current
      pendingIntentRef.current = null
      if (!mountedRef.current || job.gen !== autoGenRef.current) continue
      if (!enabledRef.current || !autoSceneRef.current || !obsOnRef.current) continue

      const latestBefore = control.getLatestState()
      if (
        !latestBefore ||
        latestBefore.channel.status !== 'active' ||
        !latestBefore.channel.grant ||
        latestBefore.outputs.length === 0
      ) {
        continue
      }

      inFlightRef.current = true
      try {
        if (!canAutoPublish(latestBefore, tournamentPageRoomIdRef.current)) continue
        if (job.kind === 'hide-auto-result') {
          const pres = latestBefore.published?.presentation
          if (
            autoResultPresentationIdRef.current &&
            pres?.scene === 'RESULT_FRAME' &&
            pres.presentationId === autoResultPresentationIdRef.current
          ) {
            autoResultPresentationIdRef.current = null
            await control.hide()
          }
          continue
        }

        // Refresh first (START/save-result may have just updated gameRef/result); retry once on conflict.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          if (!mountedRef.current || job.gen !== autoGenRef.current) break
          if (!enabledRef.current || !autoSceneRef.current || !obsOnRef.current) break

          const refreshed = await control.refreshQuiet()
          if (!mountedRef.current || job.gen !== autoGenRef.current) break

          const current = refreshed ?? control.getLatestState()
          if (
            !current ||
            current.channel.status !== 'active' ||
            !current.channel.grant ||
            current.outputs.length === 0 ||
            !current.editing
          ) {
            break
          }
          if (!canAutoPublish(current, tournamentPageRoomIdRef.current)) break
          if (job.scene === 'DRAFT_FRAME' && lineupOrDraftOnAir(current)) break

          const context =
            job.scene === 'RESULT_FRAME'
              ? (current.editing.result?.context ?? null)
              : current.editing.context
          if (!context) break

          const req: PreviewRequest = {
            context,
            scene: job.scene,
            swapSides: swapSidesRef.current,
            layoutProfile:
              job.scene === 'DRAFT_FRAME'
                ? 'cutout-16x9'
                : job.scene === 'RESULT_FRAME'
                  ? resultProfileRef.current
                  : 'safe-16x9',
            durationSeconds: null,
            showCountdown: false,
          }

          const prev = await control.previewQuiet(req)
          if (!mountedRef.current || job.gen !== autoGenRef.current) break

          if (prev.errorCode && RETRYABLE_AUTO_ERRORS.has(prev.errorCode)) {
            if (attempt === 0) continue
            setAutoSceneNotice(
              `Tự đổi cảnh chưa phát được ${AUTO_SCENE_LABEL[job.scene]} do dữ liệu vừa đổi.`,
            )
            break
          }
          if (!prev.result || prev.result.errors.length > 0 || !prev.result.sourceVersion) {
            if (attempt === 1 || prev.errorCode) {
              setAutoSceneNotice(`Tự đổi cảnh chưa phát được ${AUTO_SCENE_LABEL[job.scene]}.`)
            }
            break
          }

          const pub = await control.publishQuiet({
            ...req,
            sourceVersion: prev.result.sourceVersion,
          })

          if (pub.state) {
            if (job.step === 'entering-result') {
              autoResultPresentationIdRef.current =
                pub.state.published?.presentation?.presentationId ?? null
            } else {
              autoResultPresentationIdRef.current = null
            }
            if (mountedRef.current) {
              setAutoSceneNotice(null)
            }
            break
          }

          if (!mountedRef.current || job.gen !== autoGenRef.current) break

          if (pub.errorCode && RETRYABLE_AUTO_ERRORS.has(pub.errorCode)) {
            if (attempt === 0) continue
            setAutoSceneNotice(
              `Tự đổi cảnh chưa phát được ${AUTO_SCENE_LABEL[job.scene]} do trạng thái kênh vừa đổi.`,
            )
            break
          }

          if (!pub.busy) {
            setAutoSceneNotice(`Tự đổi cảnh chưa phát được ${AUTO_SCENE_LABEL[job.scene]}.`)
          }
          break
        }
      } catch {
        // Automatic scenes must never throw into or block the room UI.
      } finally {
        inFlightRef.current = false
      }
    }
  }, [control])

  const enqueueAutoIntent = useCallback(
    (intent: { kind: 'publish'; step: RoomStep; scene: AutoSceneTarget } | { kind: 'hide-auto-result' }) => {
      const gen = ++autoGenRef.current
      pendingIntentRef.current =
        intent.kind === 'hide-auto-result'
          ? { kind: 'hide-auto-result', gen }
          : { kind: 'publish', step: intent.step, scene: intent.scene, gen }
      void drainAutoQueue()
    },
    [drainAutoQueue],
  )

  const currentChannelId = control.state?.channel.id ?? null
  const currentGameRef = control.state?.editing?.context.gameRef ?? null
  const currentRoomId = control.state?.editing?.context.roomId ?? null

  const prevStepRef = useRef<RoomStep | undefined>(step)
  const prevChannelIdRef = useRef<string | null>(null)
  const prevGameRefRef = useRef<string | null>(null)
  const prevRoomIdRef = useRef<string | null>(null)

  useEffect(() => {
    const prevStep = prevStepRef.current
    const prevChannelId = prevChannelIdRef.current
    const prevGameRef = prevGameRefRef.current

    const prevRoomId = prevRoomIdRef.current

    prevStepRef.current = step
    if (currentRoomId !== null) prevRoomIdRef.current = currentRoomId

    // Initialize or reset tracking on channel mount/switch without publishing.
    if (currentChannelId !== prevChannelId) {
      prevChannelIdRef.current = currentChannelId
      prevGameRefRef.current = currentGameRef
      return
    }

    if (currentGameRef !== null && prevGameRef === null) {
      prevGameRefRef.current = currentGameRef
      if (step === prevStep) return
    } else if (currentGameRef !== null) {
      prevGameRefRef.current = currentGameRef
    }

    const stepChanged = prevStep !== undefined && step !== undefined && step !== prevStep
    const gameChanged =
      prevGameRef !== null &&
      currentGameRef !== null &&
      prevGameRef !== currentGameRef &&
      prevRoomId === currentRoomId &&
      !isStartGameRefShift(prevGameRef, currentGameRef)

    if (!stepChanged && !gameChanged) return
    if (!step || !enabled || !autoScene || !obsOn) return

    if (stepChanged && prevStep === 'entering-result' && step === 'playing' && !gameChanged) {
      enqueueAutoIntent({ kind: 'hide-auto-result' })
      return
    }

    if (step === 'waiting') {
      enqueueAutoIntent({ kind: 'publish', step, scene: 'WAITING' })
    } else if (step === 'playing') {
      enqueueAutoIntent({ kind: 'publish', step, scene: 'DRAFT_FRAME' })
    } else if (step === 'entering-result' || step === 'result-saved') {
      enqueueAutoIntent({ kind: 'publish', step, scene: 'RESULT_FRAME' })
    }
  }, [step, currentChannelId, currentGameRef, currentRoomId, enabled, autoScene, obsOn, enqueueAutoIntent])

  const value = useMemo<BroadcastControlContextValue>(
    () => ({
      enabled,
      target,
      pageRoomId,
      control,
      swapSides,
      setSwapSides,
      resultProfile,
      setResultProfile,
      autoScene,
      setAutoScene,
      autoSceneNotice,
      dismissAutoSceneNotice,
      airedLineupByGame,
      recordLineupAired,
      openPanel,
      registerPanelOpener,
    }),
    [
      enabled,
      target,
      pageRoomId,
      control,
      swapSides,
      resultProfile,
      autoScene,
      setAutoScene,
      autoSceneNotice,
      dismissAutoSceneNotice,
      airedLineupByGame,
      recordLineupAired,
      openPanel,
      registerPanelOpener,
    ],
  )

  return (
    <BroadcastControlContext.Provider value={value}>{children}</BroadcastControlContext.Provider>
  )
}
