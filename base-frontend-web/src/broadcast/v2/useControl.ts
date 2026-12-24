import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  BroadcastApi,
  Command,
  ControlState,
  ErrorCode,
  LineupDraft,
  PreviewRequest,
  PreviewResult,
} from './contract'
import { BroadcastApiError, getBroadcastErrorMessage } from './errors'

export const CONTROL_POLL_INTERVAL_MS = 3000

export type ControlTarget = { roomId: string } | { tournamentId: string } | null

export interface UseControlOptions {
  api: BroadcastApi
  target: ControlTarget
  initialRoomId?: string | null
  uuid?: () => string
}

type CommandPayload =
  | ({ action: 'PUBLISH'; sourceVersion: string } & PreviewRequest)
  | { action: 'SKIP_INTRO' | 'REPLAY'; presentationId: string }
  | { action: 'HIDE' | 'ISSUE_LINK' | 'REVOKE_LINK' | 'END' | 'REOPEN' }

function defaultUuid(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `cmd-${Math.random().toString(36).slice(2)}-${Date.now()}`
}

function isDomainError(error: unknown): error is BroadcastApiError {
  return error instanceof BroadcastApiError
}

export function useControl({
  api,
  target,
  initialRoomId = null,
  uuid = defaultUuid,
}: UseControlOptions) {
  const [state, setState] = useState<ControlState | null>(null)
  const [loading, setLoading] = useState<boolean>(target !== null)
  const [error, setError] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null)
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(initialRoomId)
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)
  const [pendingCommand, setPendingCommand] = useState<Command['action'] | null>(null)
  const [hiding, setHiding] = useState(false)

  const stateRef = useRef<ControlState | null>(null)
  const selectedRoomIdRef = useRef<string | null>(initialRoomId)
  const selectionSeqRef = useRef(0)
  const epochRef = useRef(0)
  const seqRef = useRef(0)
  const appliedSeqRef = useRef(0)
  const appliedEditingSeqRef = useRef(0)
  const catchupIssuedForSelectionRef = useRef(false)
  const previewSeqRef = useRef(0)
  const hideGenRef = useRef(0)
  const pendingRef = useRef<Command['action'] | null>(null)
  const uuidRef = useRef(uuid)
  uuidRef.current = uuid

  const setErrorFromUnknown = useCallback((err: unknown) => {
    setError(getBroadcastErrorMessage(err))
    setErrorCode(isDomainError(err) ? err.code : null)
  }, [])

  const applyState = useCallback(
    (
      next: ControlState,
      seq: number,
      epoch: number,
      capturedHideGen: number,
      capturedSelectionSeq: number,
      capturedRoomId: string | null,
      isHide = false,
      isCommandReply = false,
    ): { applied: boolean; needsEditingRefresh: boolean } => {
      if (epoch !== epochRef.current) return { applied: false, needsEditingRefresh: false }
      if (!isHide && hideGenRef.current !== capturedHideGen) {
        return { applied: false, needsEditingRefresh: false }
      }

      const current = stateRef.current
      const sameChannel = current && current.channel.id === next.channel.id
      const selectionMatches =
        capturedSelectionSeq === selectionSeqRef.current &&
        (selectedRoomIdRef.current === null
          ? capturedRoomId === null
          : next.editing === null || next.editing.context.roomId === selectedRoomIdRef.current)

      const channelIsStale = Boolean(
        sameChannel &&
          (next.channel.revision < current.channel.revision ||
            (next.channel.revision === current.channel.revision && seq < appliedSeqRef.current)),
      )

      // Kênh giải: open và mọi lệnh trừ PUBLISH trả editing null dù trang vẫn đang chọn trận.
      const editingMissing =
        isCommandReply && next.editing === null && selectedRoomIdRef.current !== null
      const editingIsStale =
        editingMissing || !selectionMatches || seq < appliedEditingSeqRef.current

      if (channelIsStale && editingIsStale) {
        return { applied: false, needsEditingRefresh: false }
      }

      let nextEditing = current?.editing ?? null
      if (!editingIsStale) {
        if (
          current?.editing &&
          next.editing &&
          current.editing.context.gameRef === next.editing.context.gameRef &&
          current.editing.draft.version > next.editing.draft.version
        ) {
          nextEditing = { ...next.editing, draft: current.editing.draft }
        } else {
          nextEditing = next.editing
        }
        appliedEditingSeqRef.current = Math.max(appliedEditingSeqRef.current, seq)
      } else if (
        !selectionMatches &&
        selectedRoomIdRef.current !== null &&
        nextEditing?.context.roomId !== selectedRoomIdRef.current
      ) {
        nextEditing = null
      }

      const merged: ControlState = channelIsStale && current
        ? {
            ...current,
            editing: nextEditing,
          }
        : {
            ...next,
            editing: nextEditing,
          }

      if (!channelIsStale) {
        appliedSeqRef.current = Math.max(appliedSeqRef.current, seq)
      }
      stateRef.current = merged
      setState(merged)

      const needsEditingRefresh = Boolean(
        !selectionMatches &&
          !catchupIssuedForSelectionRef.current &&
          selectedRoomIdRef.current !== null &&
          merged.editing?.context.roomId !== selectedRoomIdRef.current,
      )
      if (needsEditingRefresh) {
        catchupIssuedForSelectionRef.current = true
      }
      return { applied: true, needsEditingRefresh: needsEditingRefresh || editingMissing }
    },
    [],
  )

  const refreshWithMode = useCallback(
    async (silent: boolean): Promise<ControlState | null> => {
      const current = stateRef.current
      if (!current) return null
      const epoch = epochRef.current
      const seq = ++seqRef.current
      const hideGen = hideGenRef.current
      const selectionSeq = selectionSeqRef.current
      const roomId = selectedRoomIdRef.current
      try {
        const next = await api.readControl(current.channel.id, roomId)
        const outcome = applyState(next, seq, epoch, hideGen, selectionSeq, roomId)
        if (outcome.needsEditingRefresh && epoch === epochRef.current) {
          void refreshWithMode(silent)
        }
        return next
      } catch (err) {
        if (!silent && epoch === epochRef.current) {
          setErrorFromUnknown(err)
        }
        return null
      }
    },
    [api, applyState, setErrorFromUnknown],
  )

  const refresh = useCallback(() => refreshWithMode(false), [refreshWithMode])
  const refreshQuiet = useCallback(() => refreshWithMode(true), [refreshWithMode])

  const roomTargetId = target && 'roomId' in target ? target.roomId : null
  const tournamentTargetId = target && 'tournamentId' in target ? target.tournamentId : null

  useEffect(() => {
    epochRef.current += 1
    const epoch = epochRef.current
    seqRef.current = 0
    appliedSeqRef.current = 0
    appliedEditingSeqRef.current = 0
    selectionSeqRef.current = 0
    catchupIssuedForSelectionRef.current = false
    previewSeqRef.current += 1
    pendingRef.current = null
    stateRef.current = null
    selectedRoomIdRef.current = initialRoomId

    setState(null)
    setPreviewResult(null)
    setPendingCommand(null)
    setHiding(false)
    setError(null)
    setErrorCode(null)
    setSelectedRoomId(initialRoomId)

    if (!roomTargetId && !tournamentTargetId) {
      setLoading(false)
      return () => {
        epochRef.current += 1
      }
    }

    setLoading(true)
    const openTarget = roomTargetId
      ? { roomId: roomTargetId }
      : { tournamentId: tournamentTargetId! }
    const seq = ++seqRef.current
    const hideGen = hideGenRef.current
    const selectionSeq = selectionSeqRef.current
    const roomId = selectedRoomIdRef.current

    void api
      .open(openTarget)
      .then((opened) => {
        if (epoch !== epochRef.current) return
        const outcome = applyState(opened, seq, epoch, hideGen, selectionSeq, roomId, false, true)
        if (outcome.needsEditingRefresh) void refreshQuiet()
      })
      .catch((err) => {
        if (epoch !== epochRef.current) return
        setErrorFromUnknown(err)
      })
      .finally(() => {
        if (epoch === epochRef.current) {
          setLoading(false)
        }
      })

    return () => {
      epochRef.current += 1
    }
  }, [api, roomTargetId, tournamentTargetId, initialRoomId, applyState, refreshQuiet, setErrorFromUnknown])

  const channelId = state?.channel.id ?? null

  useEffect(() => {
    if (!channelId) return
    const epoch = epochRef.current
    let timer: number | null = null

    const clearPoll = () => {
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    const schedulePoll = () => {
      clearPoll()
      if (epoch !== epochRef.current) return
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      timer = window.setTimeout(() => {
        void refresh().finally(() => {
          if (epoch === epochRef.current) {
            schedulePoll()
          }
        })
      }, CONTROL_POLL_INTERVAL_MS)
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refresh().finally(() => {
          if (epoch === epochRef.current) {
            schedulePoll()
          }
        })
      } else {
        clearPoll()
      }
    }

    schedulePoll()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearPoll()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [channelId, refresh])

  const selectRoom = useCallback(
    async (roomId: string | null): Promise<ControlState | null> => {
      selectionSeqRef.current += 1
      appliedEditingSeqRef.current = 0
      catchupIssuedForSelectionRef.current = false
      selectedRoomIdRef.current = roomId
      setSelectedRoomId(roomId)
      previewSeqRef.current += 1
      setPreviewResult(null)
      return refresh()
    },
    [refresh],
  )

  const preview = useCallback(
    async (request: PreviewRequest): Promise<PreviewResult | null> => {
      const current = stateRef.current
      if (!current) return null
      const epoch = epochRef.current
      const pSeq = ++previewSeqRef.current
      setError(null)
      setErrorCode(null)
      try {
        const res = await api.preview(current.channel.id, request)
        if (epoch === epochRef.current && pSeq === previewSeqRef.current) {
          setPreviewResult(res)
        }
        return res
      } catch (err) {
        if (epoch === epochRef.current && pSeq === previewSeqRef.current) {
          setErrorFromUnknown(err)
        }
        return null
      }
    },
    [api, setErrorFromUnknown],
  )

  const saveDraft = useCallback(
    async (
      draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>,
    ): Promise<LineupDraft | null> => {
      const current = stateRef.current
      if (!current) return null
      const epoch = epochRef.current
      const seq = ++seqRef.current
      setError(null)
      setErrorCode(null)
      try {
        const saved = await api.saveDraft(current.channel.id, draft)
        if (epoch === epochRef.current) {
          const latest = stateRef.current
          if (
            latest?.editing &&
            latest.editing.context.gameRef === saved.gameRef &&
            saved.version >= latest.editing.draft.version
          ) {
            appliedSeqRef.current = Math.max(appliedSeqRef.current, seq)
            appliedEditingSeqRef.current = Math.max(appliedEditingSeqRef.current, seq)
            const updated: ControlState = {
              ...latest,
              editing: { ...latest.editing, draft: saved },
            }
            stateRef.current = updated
            setState(updated)
          }
        }
        return saved
      } catch (err) {
        if (epoch === epochRef.current && isDomainError(err) && err.code === 'REVISION_CONFLICT') {
          void refresh()
        }
        throw err
      }
    },
    [api, refresh],
  )

  const executeStandardCommand = useCallback(
    async (payload: CommandPayload): Promise<ControlState | null> => {
      const current = stateRef.current
      if (!current) return null
      if (pendingRef.current !== null) return null

      const epoch = epochRef.current
      const capturedHideGen = hideGenRef.current
      const capturedSelectionSeq = selectionSeqRef.current
      const capturedRoomId = selectedRoomIdRef.current
      const commandId = uuidRef.current()
      const cmd: Command = {
        ...payload,
        commandId,
        expectedRevision: current.channel.revision,
      }

      pendingRef.current = payload.action
      setPendingCommand(payload.action)
      setError(null)
      setErrorCode(null)

      const finishPending = () => {
        if (epoch === epochRef.current && hideGenRef.current === capturedHideGen) {
          pendingRef.current = null
          setPendingCommand(null)
        }
      }

      try {
        const seq = ++seqRef.current
        const next = await api.command(current.channel.id, cmd)
        const outcome = applyState(
          next,
          seq,
          epoch,
          capturedHideGen,
          capturedSelectionSeq,
          capturedRoomId,
          false,
          true,
        )
        finishPending()
        if (outcome.needsEditingRefresh && epoch === epochRef.current) {
          void refresh()
        }
        return next
      } catch (err) {
        if (epoch !== epochRef.current || hideGenRef.current !== capturedHideGen) {
          finishPending()
          return null
        }

        if (isDomainError(err)) {
          setErrorFromUnknown(err)
          finishPending()
          if (err.code === 'REVISION_CONFLICT') {
            void refresh()
          }
          return null
        }

        // Lost response: retry ONCE with the exact same commandId, unless HIDE intervened.
        try {
          const retrySeq = ++seqRef.current
          const next = await api.command(current.channel.id, cmd)
          const outcome = applyState(
            next,
            retrySeq,
            epoch,
            capturedHideGen,
            capturedSelectionSeq,
            capturedRoomId,
            false,
            true,
          )
          finishPending()
          if (outcome.needsEditingRefresh && epoch === epochRef.current) {
            void refresh()
          }
          return next
        } catch (retryErr) {
          if (epoch === epochRef.current && hideGenRef.current === capturedHideGen) {
            setErrorFromUnknown(retryErr)
            finishPending()
            await refresh()
          } else {
            finishPending()
          }
          return null
        }
      }
    },
    [api, applyState, refresh, setErrorFromUnknown],
  )

  const hide = useCallback(async (): Promise<ControlState | null> => {
    const current = stateRef.current
    if (!current) return null

    const epoch = epochRef.current
    const capturedSelectionSeq = selectionSeqRef.current
    const capturedRoomId = selectedRoomIdRef.current
    hideGenRef.current += 1
    const myHideGen = hideGenRef.current

    // Cancel pending non-HIDE UI lock immediately so HIDE is never blocked.
    pendingRef.current = null
    setPendingCommand(null)
    setHiding(true)
    setError(null)
    setErrorCode(null)

    const commandId = uuidRef.current()
    const cmd: Command = {
      action: 'HIDE',
      commandId,
      expectedRevision: current.channel.revision,
    }

    try {
      const seq = ++seqRef.current
      const next = await api.command(current.channel.id, cmd)
      const outcome = applyState(next, seq, epoch, myHideGen, capturedSelectionSeq, capturedRoomId, true, true)
      if (outcome.needsEditingRefresh) void refreshQuiet()
      return next
    } catch (err) {
      if (epoch !== epochRef.current) return null
      if (isDomainError(err)) {
        setErrorFromUnknown(err)
        return null
      }
      if (hideGenRef.current !== myHideGen) return null
      try {
        const retrySeq = ++seqRef.current
        const next = await api.command(current.channel.id, cmd)
        const outcome = applyState(next, retrySeq, epoch, myHideGen, capturedSelectionSeq, capturedRoomId, true, true)
        if (outcome.needsEditingRefresh) void refreshQuiet()
        return next
      } catch (retryErr) {
        if (epoch === epochRef.current && hideGenRef.current === myHideGen) {
          setErrorFromUnknown(retryErr)
          await refresh()
        }
        return null
      }
    } finally {
      if (epoch === epochRef.current && hideGenRef.current === myHideGen) {
        setHiding(false)
      }
    }
  }, [api, applyState, refresh, refreshQuiet, setErrorFromUnknown])

  const publish = useCallback(
    (request: PreviewRequest & { sourceVersion: string }) =>
      executeStandardCommand({ action: 'PUBLISH', ...request }),
    [executeStandardCommand],
  )

  const replay = useCallback(
    (presentationId: string) =>
      executeStandardCommand({ action: 'REPLAY', presentationId }),
    [executeStandardCommand],
  )

  const skip = useCallback(
    (presentationId: string) =>
      executeStandardCommand({ action: 'SKIP_INTRO', presentationId }),
    [executeStandardCommand],
  )

  const issueLink = useCallback(
    () => executeStandardCommand({ action: 'ISSUE_LINK' }),
    [executeStandardCommand],
  )

  const revokeLink = useCallback(
    () => executeStandardCommand({ action: 'REVOKE_LINK' }),
    [executeStandardCommand],
  )

  const end = useCallback(
    () => executeStandardCommand({ action: 'END' }),
    [executeStandardCommand],
  )

  const reopen = useCallback(
    () => executeStandardCommand({ action: 'REOPEN' }),
    [executeStandardCommand],
  )

  const previewQuiet = useCallback(
    async (
      request: PreviewRequest,
    ): Promise<{ result: PreviewResult | null; errorCode: ErrorCode | null }> => {
      const current = stateRef.current
      if (!current) return { result: null, errorCode: null }
      try {
        const res = await api.preview(current.channel.id, request)
        return { result: res, errorCode: null }
      } catch (err) {
        return { result: null, errorCode: isDomainError(err) ? err.code : null }
      }
    },
    [api],
  )

  const publishQuiet = useCallback(
    async (
      request: PreviewRequest & { sourceVersion: string },
    ): Promise<{ state: ControlState | null; errorCode: ErrorCode | null; busy?: boolean; cancelled?: boolean }> => {
      const current = stateRef.current
      if (!current) return { state: null, errorCode: null }
      if (pendingRef.current !== null) return { state: null, errorCode: null, busy: true }

      const epoch = epochRef.current
      const capturedHideGen = hideGenRef.current
      const capturedSelectionSeq = selectionSeqRef.current
      const capturedRoomId = selectedRoomIdRef.current
      const commandId = uuidRef.current()
      const cmd: Command = {
        action: 'PUBLISH',
        ...request,
        commandId,
        expectedRevision: current.channel.revision,
      }

      pendingRef.current = 'PUBLISH'
      setPendingCommand('PUBLISH')

      const finishPending = () => {
        if (epoch === epochRef.current && hideGenRef.current === capturedHideGen) {
          pendingRef.current = null
          setPendingCommand(null)
        }
      }

      try {
        const seq = ++seqRef.current
        const next = await api.command(current.channel.id, cmd)
        const outcome = applyState(
          next,
          seq,
          epoch,
          capturedHideGen,
          capturedSelectionSeq,
          capturedRoomId,
          false,
          true,
        )
        finishPending()
        if (outcome.needsEditingRefresh && epoch === epochRef.current) {
          void refreshQuiet()
        }
        return { state: next, errorCode: null }
      } catch (err) {
        if (epoch !== epochRef.current || hideGenRef.current !== capturedHideGen) {
          finishPending()
          return { state: null, errorCode: null, cancelled: true }
        }

        if (isDomainError(err)) {
          finishPending()
          return { state: null, errorCode: err.code }
        }

        try {
          const retrySeq = ++seqRef.current
          const next = await api.command(current.channel.id, cmd)
          const outcome = applyState(
            next,
            retrySeq,
            epoch,
            capturedHideGen,
            capturedSelectionSeq,
            capturedRoomId,
            false,
            true,
          )
          finishPending()
          if (outcome.needsEditingRefresh && epoch === epochRef.current) {
            void refreshQuiet()
          }
          return { state: next, errorCode: null }
        } catch (retryErr) {
          finishPending()
          if (epoch !== epochRef.current || hideGenRef.current !== capturedHideGen) {
            return { state: null, errorCode: null, cancelled: true }
          }
          return { state: null, errorCode: isDomainError(retryErr) ? retryErr.code : null }
        }
      }
    },
    [api, applyState, refreshQuiet],
  )

  const getLatestState = useCallback(() => stateRef.current, [])

  const clearError = useCallback(() => {
    setError(null)
    setErrorCode(null)
  }, [])

  return {
    state,
    loading,
    error,
    errorCode,
    selectedRoomId,
    previewResult,
    pendingCommand,
    hiding,
    getLatestState,
    refresh,
    refreshQuiet,
    selectRoom,
    preview,
    previewQuiet,
    saveDraft,
    publish,
    publishQuiet,
    hide,
    replay,
    skip,
    issueLink,
    revokeLink,
    end,
    reopen,
    clearError,
  }
}

export type UseControlReturn = ReturnType<typeof useControl>
