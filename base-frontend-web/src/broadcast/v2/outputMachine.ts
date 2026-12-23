import type { OutputAck, OutputEnvelope, OutputState, Presentation, Scene } from './contract'

export const POLL_INTERVAL_MS = 700
export const ACK_HEARTBEAT_MS = 3000
export const WEAK_SIGNAL_MS = 6000
export const LOST_SIGNAL_MS = 9000
export const REVOKED_RETRY_MS = 15_000
export const REVOKED_MAX_RETRIES = 10
export const BACKOFF_STEPS_MS = [1000, 2000, 4000, 8000, 15_000] as const

export type OutputVisibility = 'idle' | 'visible' | 'hidden' | 'suppressed' | 'revoked' | 'ended' | 'error'
export type ConnectionHealth = 'ok' | 'weak' | 'lost'

export interface ClockSync {
  serverTimeMs: number
  perfNowMs: number
}

export interface OutputMachineState {
  knownRevision: number
  presentation: Presentation | null
  visibility: OutputVisibility
  connection: ConnectionHealth
  suppressedPresentationId: string | null
  lastFullscreenPresentationId: string | null
  clockSync: ClockSync | null
  lastServerNowMs: number | null
  lastClockMs: number
  lastSuccessAtMs: number | null
  startedAtMs: number
  consecutiveFailures: number
  revokedPollCount: number
  pollStopped: boolean
  errorRevision: number | null
  needsFullSync: boolean
  committedRevision: number | null
  committedPresentationId: string | null
}

export type OutputEvent =
  | { type: 'ENVELOPE'; envelope: OutputEnvelope; nowMs: number }
  | { type: 'CONFIRM_RENDERED'; revision: number; presentationId: string }
  | { type: 'REQUEST_ERROR'; nowMs: number }
  | { type: 'PARSE_ERROR'; nowMs: number }
  | { type: 'RENDER_ERROR'; nowMs: number }
  | { type: 'TICK'; nowMs: number }
  | { type: 'EXPIRE'; presentationId: string; nowMs: number }
  | { type: 'DROP_MEMORY' }

export function isFullscreenScene(scene: Scene): boolean {
  return scene === 'WAITING' || scene === 'LINEUP'
}

export function createInitialOutputState(nowMs: number): OutputMachineState {
  return {
    knownRevision: -1,
    presentation: null,
    visibility: 'idle',
    connection: 'ok',
    suppressedPresentationId: null,
    lastFullscreenPresentationId: null,
    clockSync: null,
    lastServerNowMs: null,
    lastClockMs: nowMs,
    lastSuccessAtMs: null,
    startedAtMs: nowMs,
    consecutiveFailures: 0,
    revokedPollCount: 0,
    pollStopped: false,
    errorRevision: null,
    needsFullSync: false,
    committedRevision: null,
    committedPresentationId: null,
  }
}

function advanceMonotonicNow(state: OutputMachineState, rawNowMs: number): number {
  return Math.max(state.lastClockMs, rawNowMs)
}

export function estimateServerNowMs(state: OutputMachineState, nowMs: number): number | null {
  if (!state.clockSync) return state.lastServerNowMs
  const clampedNow = Math.max(state.lastClockMs, nowMs)
  const projected = state.clockSync.serverTimeMs + (clampedNow - state.clockSync.perfNowMs)
  if (state.lastServerNowMs !== null) {
    return Math.max(state.lastServerNowMs, projected)
  }
  return projected
}

export function isPresentationExpired(
  presentation: Presentation | null,
  serverNowMs: number | null,
): boolean {
  if (!presentation || presentation.expiresAt === null || serverNowMs === null) return false
  return serverNowMs >= Date.parse(presentation.expiresAt)
}

export function getPresentationTiming(
  state: OutputMachineState,
  nowMs: number,
): { elapsedMs: number; remainingMs: number | null } {
  const pres = state.presentation
  if (!pres) return { elapsedMs: 0, remainingMs: null }
  const serverNow = estimateServerNowMs(state, nowMs) ?? Date.parse(pres.startsAt)
  const startsAt = Date.parse(pres.startsAt)
  const elapsedMs = Math.max(0, serverNow - startsAt)
  const remainingMs = pres.expiresAt === null ? null : Math.max(0, Date.parse(pres.expiresAt) - serverNow)
  return { elapsedMs, remainingMs }
}

export function getOutputAck(state: OutputMachineState, clientId: string): OutputAck | null {
  if (state.visibility === 'idle') return null
  let ackState: OutputState
  switch (state.visibility) {
    case 'visible': {
      const committed =
        state.committedRevision === state.knownRevision &&
        state.committedPresentationId !== null &&
        state.committedPresentationId === state.presentation?.presentationId
      if (!committed) return null
      ackState = 'rendered'
      break
    }
    case 'suppressed':
      ackState = 'suppressed'
      break
    case 'error':
      ackState = 'error'
      break
    default:
      ackState = 'hidden'
      break
  }
  return {
    clientId,
    renderedRevision: Math.max(0, state.knownRevision),
    state: ackState,
  }
}

export function getRequestKnownRevision(state: OutputMachineState): number {
  if (state.needsFullSync) return -1
  return state.knownRevision
}

export function getNextPollDelayMs(
  state: OutputMachineState,
  random: () => number = Math.random,
): number | null {
  if (state.pollStopped) return null
  if (state.visibility === 'revoked' || state.visibility === 'ended') {
    return REVOKED_RETRY_MS
  }
  if (state.consecutiveFailures > 0) {
    const idx = Math.min(state.consecutiveFailures - 1, BACKOFF_STEPS_MS.length - 1)
    const base = BACKOFF_STEPS_MS[idx]
    const jitter = 0.85 + Math.min(1, Math.max(0, random())) * 0.3
    return Math.max(100, Math.round(base * jitter))
  }
  return POLL_INTERVAL_MS
}

function applySignalHealth(state: OutputMachineState, nowMs: number): OutputMachineState {
  if (state.visibility === 'revoked' || state.visibility === 'ended') {
    return state
  }
  const ref = state.lastSuccessAtMs ?? state.startedAtMs
  const outageMs = Math.max(0, nowMs - ref)

  if (outageMs >= LOST_SIGNAL_MS) {
    const pres = state.presentation
    const fullscreenId =
      (pres && isFullscreenScene(pres.scene) ? pres.presentationId : null) ??
      state.lastFullscreenPresentationId
    if (fullscreenId) {
      return {
        ...state,
        connection: 'lost',
        visibility: state.visibility === 'error' ? 'error' : 'suppressed',
        suppressedPresentationId: fullscreenId,
        committedRevision: null,
        committedPresentationId: null,
      }
    }
    return {
      ...state,
      connection: 'lost',
      visibility: state.visibility === 'error' ? 'error' : 'hidden',
      committedRevision: null,
      committedPresentationId: null,
    }
  }

  if (outageMs >= WEAK_SIGNAL_MS && state.connection === 'ok') {
    return { ...state, connection: 'weak' }
  }

  return state
}

function checkExpiryOnState(state: OutputMachineState, nowMs: number): OutputMachineState {
  if (state.visibility !== 'visible' || !state.presentation) return state
  const serverNow = estimateServerNowMs(state, nowMs)
  if (isPresentationExpired(state.presentation, serverNow)) {
    return {
      ...state,
      presentation: null,
      visibility: 'hidden',
      suppressedPresentationId: null,
      lastFullscreenPresentationId: null,
      committedRevision: null,
      committedPresentationId: null,
    }
  }
  return state
}

function computeNextServerClock(
  prevState: OutputMachineState,
  envelopeServerNow: string,
  nowMs: number,
): { clockSync: ClockSync; lastServerNowMs: number } {
  const parsed = Date.parse(envelopeServerNow)
  const prevProjected = estimateServerNowMs(prevState, nowMs)
  const serverTimeMs = prevProjected !== null ? Math.max(prevProjected, parsed) : parsed
  return {
    clockSync: { serverTimeMs, perfNowMs: nowMs },
    lastServerNowMs: serverTimeMs,
  }
}

export function reduceOutputState(state: OutputMachineState, event: OutputEvent): OutputMachineState {
  switch (event.type) {
    case 'CONFIRM_RENDERED': {
      if (
        state.visibility !== 'visible' ||
        state.knownRevision !== event.revision ||
        state.presentation?.presentationId !== event.presentationId
      ) {
        return state
      }
      if (
        state.committedRevision === event.revision &&
        state.committedPresentationId === event.presentationId
      ) {
        return state
      }
      return {
        ...state,
        committedRevision: event.revision,
        committedPresentationId: event.presentationId,
      }
    }

    case 'DROP_MEMORY': {
      if (!state.presentation) return state
      return {
        ...state,
        presentation: null,
        visibility: state.visibility === 'visible' ? 'hidden' : state.visibility,
        needsFullSync: true,
        committedRevision: null,
        committedPresentationId: null,
      }
    }

    case 'TICK': {
      const nowMs = advanceMonotonicNow(state, event.nowMs)
      const afterClock: OutputMachineState = {
        ...state,
        lastClockMs: nowMs,
        lastServerNowMs: estimateServerNowMs(state, nowMs),
      }
      const afterExpiry = checkExpiryOnState(afterClock, nowMs)
      return applySignalHealth(afterExpiry, nowMs)
    }

    case 'EXPIRE': {
      const nowMs = advanceMonotonicNow(state, event.nowMs)
      const nextBase: OutputMachineState = {
        ...state,
        lastClockMs: nowMs,
        lastServerNowMs: estimateServerNowMs(state, nowMs),
      }
      if (!nextBase.presentation || nextBase.presentation.presentationId !== event.presentationId) {
        return nextBase
      }
      if (nextBase.presentation.expiresAt === null) return nextBase
      const serverNow = nextBase.lastServerNowMs
      if (serverNow !== null && serverNow < Date.parse(nextBase.presentation.expiresAt)) {
        return nextBase
      }
      return {
        ...nextBase,
        presentation: null,
        visibility: nextBase.visibility === 'suppressed' ? 'suppressed' : 'hidden',
        lastFullscreenPresentationId:
          nextBase.visibility === 'suppressed' ? nextBase.lastFullscreenPresentationId : null,
        committedRevision: null,
        committedPresentationId: null,
      }
    }

    case 'PARSE_ERROR': {
      const nowMs = advanceMonotonicNow(state, event.nowMs)
      return {
        ...state,
        lastClockMs: nowMs,
        lastServerNowMs: estimateServerNowMs(state, nowMs),
        presentation: null,
        visibility: 'error',
        errorRevision: state.knownRevision >= 0 ? state.knownRevision : null,
        needsFullSync: true,
        consecutiveFailures: 0,
        committedRevision: null,
        committedPresentationId: null,
      }
    }

    case 'RENDER_ERROR': {
      const nowMs = advanceMonotonicNow(state, event.nowMs)
      return {
        ...state,
        lastClockMs: nowMs,
        lastServerNowMs: estimateServerNowMs(state, nowMs),
        presentation: null,
        visibility: 'error',
        errorRevision: state.knownRevision >= 0 ? state.knownRevision : null,
        consecutiveFailures: 0,
        committedRevision: null,
        committedPresentationId: null,
      }
    }

    case 'REQUEST_ERROR': {
      const nowMs = advanceMonotonicNow(state, event.nowMs)
      const nextFailures = state.consecutiveFailures + 1
      if (state.visibility === 'revoked' || state.visibility === 'ended') {
        const nextCount = state.revokedPollCount + 1
        return {
          ...state,
          lastClockMs: nowMs,
          lastServerNowMs: estimateServerNowMs(state, nowMs),
          consecutiveFailures: nextFailures,
          revokedPollCount: nextCount,
          pollStopped: nextCount >= REVOKED_MAX_RETRIES,
        }
      }
      return applySignalHealth(
        {
          ...state,
          lastClockMs: nowMs,
          lastServerNowMs: estimateServerNowMs(state, nowMs),
          consecutiveFailures: nextFailures,
        },
        nowMs,
      )
    }

    case 'ENVELOPE': {
      const nowMs = advanceMonotonicNow(state, event.nowMs)
      const envelope = event.envelope

      if (envelope.status !== 'ok' && envelope.status !== 'unchanged') {
        const alreadyRevoked = state.visibility === 'revoked' || state.visibility === 'ended'
        const nextCount = alreadyRevoked ? state.revokedPollCount + 1 : 0
        return {
          ...state,
          lastClockMs: nowMs,
          lastServerNowMs: estimateServerNowMs(state, nowMs),
          presentation: null,
          visibility: envelope.status,
          connection: 'ok',
          suppressedPresentationId: null,
          lastFullscreenPresentationId: null,
          lastSuccessAtMs: nowMs,
          consecutiveFailures: 0,
          revokedPollCount: nextCount,
          pollStopped: nextCount >= REVOKED_MAX_RETRIES,
          needsFullSync: false,
          committedRevision: null,
          committedPresentationId: null,
        }
      }

      // Stale revision: ignore completely unless we had dropped memory and requested -1.
      if (envelope.revision < state.knownRevision) {
        return {
          ...state,
          lastClockMs: nowMs,
        }
      }

      const { clockSync, lastServerNowMs } = computeNextServerClock(state, envelope.serverNow, nowMs)
      const baseHealthy: OutputMachineState = {
        ...state,
        lastClockMs: nowMs,
        clockSync,
        lastServerNowMs,
        lastSuccessAtMs: nowMs,
        consecutiveFailures: 0,
        revokedPollCount: 0,
        pollStopped: false,
      }

      if (envelope.status === 'unchanged') {
        // Need full sync because memory copy was lost; next request will ask knownRevision = -1.
        if (!baseHealthy.presentation && baseHealthy.visibility === 'hidden' && baseHealthy.connection === 'lost') {
          return {
            ...baseHealthy,
            connection: 'ok',
            needsFullSync: true,
          }
        }

        const pres = baseHealthy.presentation
        if (!pres) {
          return {
            ...baseHealthy,
            connection: 'ok',
            visibility: baseHealthy.visibility === 'error' ? 'error' : 'hidden',
            needsFullSync: state.needsFullSync,
          }
        }

        if (isPresentationExpired(pres, lastServerNowMs)) {
          return {
            ...baseHealthy,
            connection: 'ok',
            presentation: null,
            visibility: 'hidden',
            suppressedPresentationId: null,
            lastFullscreenPresentationId: null,
            needsFullSync: false,
            committedRevision: null,
            committedPresentationId: null,
          }
        }

        if (baseHealthy.errorRevision === envelope.revision && baseHealthy.visibility === 'error') {
          return { ...baseHealthy, connection: 'ok', needsFullSync: false }
        }

        const isSuppressed =
          isFullscreenScene(pres.scene) &&
          baseHealthy.suppressedPresentationId === pres.presentationId

        return {
          ...baseHealthy,
          connection: 'ok',
          visibility: isSuppressed ? 'suppressed' : 'visible',
          needsFullSync: false,
          committedRevision: isSuppressed ? null : baseHealthy.committedRevision,
          committedPresentationId: isSuppressed ? null : baseHealthy.committedPresentationId,
        }
      }

      // status === 'ok'
      const sameRevision = envelope.revision === state.knownRevision && !state.needsFullSync

      if (sameRevision) {
        // Rule 6.1: At the same revision, only accept HIDDEN (presentation === null).
        if (envelope.presentation === null) {
          return {
            ...baseHealthy,
            connection: 'ok',
            presentation: null,
            visibility: 'hidden',
            suppressedPresentationId: null,
            lastFullscreenPresentationId: null,
            errorRevision: null,
            needsFullSync: false,
            committedRevision: null,
            committedPresentationId: null,
          }
        }
        return {
          ...baseHealthy,
          connection: 'ok',
          needsFullSync: false,
        }
      }

      // Higher revision (or recovering missing copy via knownRevision = -1)
      const nextBase: OutputMachineState = {
        ...baseHealthy,
        knownRevision: envelope.revision,
        connection: 'ok',
        errorRevision: null,
        needsFullSync: false,
      }

      if (envelope.presentation === null) {
        return {
          ...nextBase,
          presentation: null,
          visibility: 'hidden',
          suppressedPresentationId: null,
          lastFullscreenPresentationId: null,
          committedRevision: null,
          committedPresentationId: null,
        }
      }

      if (isPresentationExpired(envelope.presentation, lastServerNowMs)) {
        return {
          ...nextBase,
          presentation: null,
          visibility: 'hidden',
          suppressedPresentationId: null,
          lastFullscreenPresentationId: null,
          committedRevision: null,
          committedPresentationId: null,
        }
      }

      // Suppressed fullscreen scene stays suppressed across SKIP_INTRO (same presentationId).
      const fullscreen = isFullscreenScene(envelope.presentation.scene)
      const staysSuppressed =
        fullscreen &&
        nextBase.suppressedPresentationId === envelope.presentation.presentationId

      const keepsCommit =
        !staysSuppressed &&
        nextBase.committedRevision === envelope.revision &&
        nextBase.committedPresentationId === envelope.presentation.presentationId

      return {
        ...nextBase,
        presentation: envelope.presentation,
        visibility: staysSuppressed ? 'suppressed' : 'visible',
        suppressedPresentationId: staysSuppressed ? nextBase.suppressedPresentationId : null,
        lastFullscreenPresentationId: fullscreen ? envelope.presentation.presentationId : null,
        committedRevision: keepsCommit ? nextBase.committedRevision : null,
        committedPresentationId: keepsCommit ? nextBase.committedPresentationId : null,
      }
    }
  }
}
