import { useCallback, useEffect, useRef, useState } from 'react'
import type { OutputAck, OutputTransport } from './contract'
import {
  ACK_HEARTBEAT_MS,
  LOST_SIGNAL_MS,
  WEAK_SIGNAL_MS,
  createInitialOutputState,
  getNextPollDelayMs,
  getOutputAck,
  getPresentationTiming,
  getRequestKnownRevision,
  reduceOutputState,
  type OutputEvent,
  type OutputMachineState,
} from './outputMachine'
import { BroadcastParseError, parseOutputEnvelope } from './parse'

export interface UseOutputOptions {
  grant: string
  transport: OutputTransport
  now?: () => number
  random?: () => number
}

export interface UseOutputResult {
  state: OutputMachineState
  timing: { elapsedMs: number; remainingMs: number | null }
  confirmRendered: (revision: number, presentationId: string) => void
  reportRenderError: () => void
  dropMemory: () => void
}

function defaultNow(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

export function useOutput({
  grant,
  transport,
  now = defaultNow,
  random = Math.random,
}: UseOutputOptions): UseOutputResult {
  const clientIdRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `client-${Math.random().toString(36).slice(2)}`,
  )
  const [state, setState] = useState<OutputMachineState>(() => createInitialOutputState(now()))
  const [displayNowMs, setDisplayNowMs] = useState<number>(() => now())
  const machineRef = useRef<OutputMachineState>(state)

  const sessionRef = useRef(0)
  const inFlightRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const pollTimerRef = useRef<number | null>(null)
  const expiryTimerRef = useRef<number | null>(null)
  const healthTimerRef = useRef<number | null>(null)
  const lastAckSentRef = useRef<{ ack: OutputAck; atMs: number } | null>(null)

  const nowRef = useRef(now)
  nowRef.current = now
  const randomRef = useRef(random)
  randomRef.current = random

  const clearTimer = (ref: { current: number | null }) => {
    if (ref.current !== null) {
      window.clearTimeout(ref.current)
      ref.current = null
    }
  }

  const clearAllTimers = useCallback(() => {
    clearTimer(pollTimerRef)
    clearTimer(expiryTimerRef)
    clearTimer(healthTimerRef)
  }, [])

  const dispatch = useCallback((event: OutputEvent) => {
    const next = reduceOutputState(machineRef.current, event)
    machineRef.current = next
    setState(next)
    return next
  }, [])

  const syncAuxiliaryTimers = useCallback(
    (current: OutputMachineState, session: number) => {
      clearTimer(expiryTimerRef)
      clearTimer(healthTimerRef)
      if (session !== sessionRef.current) return

      const currentNow = nowRef.current()

      if (current.visibility === 'visible' && current.presentation?.expiresAt) {
        const { remainingMs } = getPresentationTiming(current, currentNow)
        if (remainingMs !== null) {
          const presId = current.presentation.presentationId
          expiryTimerRef.current = window.setTimeout(() => {
            if (session !== sessionRef.current) return
            const after = dispatch({ type: 'EXPIRE', presentationId: presId, nowMs: nowRef.current() })
            syncAuxiliaryTimers(after, session)
          }, Math.max(0, remainingMs))
        }
      }

      if (
        current.visibility !== 'revoked' &&
        current.visibility !== 'ended' &&
        current.connection !== 'lost'
      ) {
        const refTime = current.lastSuccessAtMs ?? current.startedAtMs
        const elapsed = Math.max(0, currentNow - refTime)
        const targetOffset = current.connection === 'ok' ? WEAK_SIGNAL_MS : LOST_SIGNAL_MS
        const delay = Math.max(0, targetOffset - elapsed)
        healthTimerRef.current = window.setTimeout(() => {
          if (session !== sessionRef.current) return
          const after = dispatch({ type: 'TICK', nowMs: nowRef.current() })
          syncAuxiliaryTimers(after, session)
        }, delay)
      }
    },
    [dispatch],
  )

  useEffect(() => {
    sessionRef.current += 1
    const session = sessionRef.current

    clearAllTimers()
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    inFlightRef.current = false
    lastAckSentRef.current = null

    const initial = createInitialOutputState(nowRef.current())
    machineRef.current = initial
    setState(initial)

    if (!grant) {
      return () => {
        sessionRef.current += 1
        clearAllTimers()
      }
    }

    const scheduleNextPoll = (current: OutputMachineState) => {
      clearTimer(pollTimerRef)
      if (session !== sessionRef.current) return
      const delay = getNextPollDelayMs(current, randomRef.current)
      if (delay === null) return
      pollTimerRef.current = window.setTimeout(() => {
        void runPoll()
      }, delay)
    }

    const runPoll = async () => {
      if (session !== sessionRef.current || inFlightRef.current) return
      clearTimer(pollTimerRef)
      inFlightRef.current = true

      const controller = new AbortController()
      abortRef.current = controller

      const currentState = machineRef.current
      const currentNow = nowRef.current()
      const candidateAck = getOutputAck(currentState, clientIdRef.current)
      const prevAck = lastAckSentRef.current
      let ackToSend: OutputAck | null = null

      if (candidateAck) {
        if (
          !prevAck ||
          prevAck.ack.state !== candidateAck.state ||
          prevAck.ack.renderedRevision !== candidateAck.renderedRevision ||
          currentNow - prevAck.atMs >= ACK_HEARTBEAT_MS
        ) {
          ackToSend = candidateAck
        }
      }

      let nextState = currentState
      try {
        const rawEnvelope = await transport.read(
          grant,
          getRequestKnownRevision(currentState),
          ackToSend,
          controller.signal,
        )
        if (session !== sessionRef.current || controller.signal.aborted) return
        if (ackToSend) {
          lastAckSentRef.current = { ack: ackToSend, atMs: nowRef.current() }
        }
        const envelope = parseOutputEnvelope(rawEnvelope)
        nextState = dispatch({ type: 'ENVELOPE', envelope, nowMs: nowRef.current() })
      } catch (err) {
        if (session !== sessionRef.current || controller.signal.aborted) return
        if (err instanceof BroadcastParseError) {
          nextState = dispatch({ type: 'PARSE_ERROR', nowMs: nowRef.current() })
        } else {
          nextState = dispatch({ type: 'REQUEST_ERROR', nowMs: nowRef.current() })
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        if (session === sessionRef.current) {
          inFlightRef.current = false
          syncAuxiliaryTimers(nextState, session)
          scheduleNextPoll(nextState)
        }
      }
    }

    syncAuxiliaryTimers(initial, session)
    void runPoll()

    return () => {
      sessionRef.current += 1
      clearAllTimers()
      if (abortRef.current) {
        abortRef.current.abort()
        abortRef.current = null
      }
      inFlightRef.current = false
    }
  }, [grant, transport, clearAllTimers, dispatch, syncAuxiliaryTimers])

  const isLineupActive =
    state.visibility === 'visible' && state.presentation?.scene === 'LINEUP'
  const activeLineupId = isLineupActive ? state.presentation?.presentationId ?? null : null

  useEffect(() => {
    if (!isLineupActive) return
    let rafId: number | null = null
    let timeoutId: number | null = null
    let active = true

    const step = () => {
      if (!active) return
      setDisplayNowMs(nowRef.current())
      if (typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(step)
      } else {
        timeoutId = window.setTimeout(step, 50)
      }
    }

    setDisplayNowMs(nowRef.current())
    if (typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(step)
    } else {
      timeoutId = window.setTimeout(step, 50)
    }

    return () => {
      active = false
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
    }
  }, [isLineupActive, activeLineupId])

  const confirmRendered = useCallback(
    (revision: number, presentationId: string) => {
      const after = dispatch({ type: 'CONFIRM_RENDERED', revision, presentationId })
      syncAuxiliaryTimers(after, sessionRef.current)
    },
    [dispatch, syncAuxiliaryTimers],
  )

  const reportRenderError = useCallback(() => {
    const after = dispatch({ type: 'RENDER_ERROR', nowMs: nowRef.current() })
    syncAuxiliaryTimers(after, sessionRef.current)
  }, [dispatch, syncAuxiliaryTimers])

  const dropMemory = useCallback(() => {
    const after = dispatch({ type: 'DROP_MEMORY' })
    syncAuxiliaryTimers(after, sessionRef.current)
  }, [dispatch, syncAuxiliaryTimers])

  const timing = getPresentationTiming(
    state,
    isLineupActive ? displayNowMs : nowRef.current(),
  )

  return { state, timing, confirmRendered, reportRenderError, dropMemory }
}
