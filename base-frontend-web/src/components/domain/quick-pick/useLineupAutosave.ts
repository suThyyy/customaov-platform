import { useCallback, useEffect, useRef, useState } from 'react'
import type { QuickPickRow } from './QuickPick'

export type LineupSaveResult = 'ok' | 'conflict' | 'error'
export type LineupSaveState = 'saved' | 'saving' | 'error'

export interface LineupAutosaveOptions {
  gameId: string
  serverRows: QuickPickRow[]
  /** Trả 'conflict' sau khi đã tải lại phiên bản mới; hook sẽ gửi lại đúng một lần. */
  save: (gameId: string, rows: QuickPickRow[]) => Promise<LineupSaveResult>
  delayMs?: number
}

export const lineupKey = (rows: readonly QuickPickRow[]) =>
  rows
    .filter(row => row.hero || row.lane)
    .map(row => `${row.member_id}|${row.hero ?? ''}|${row.lane ?? ''}`)
    .sort()
    .join('\n')

export function useLineupAutosave({ gameId, serverRows, save, delayMs = 400 }: LineupAutosaveOptions) {
  const [local, setLocal] = useState<{ gameId: string; rows: QuickPickRow[] } | null>(null)
  const [saveState, setSaveState] = useState<LineupSaveState>('saved')
  const saveRef = useRef(save)
  const gameRef = useRef(gameId)
  const pendingRef = useRef<QuickPickRow[] | null>(null)
  const runningRef = useRef<Promise<boolean> | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const staleKeysRef = useRef(new Set<string>())
  const mountedRef = useRef(true)
  const serverKey = lineupKey(serverRows)
  const serverKeyRef = useRef(serverKey)

  useEffect(() => {
    saveRef.current = save
    serverKeyRef.current = serverKey
  })

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
  }

  const flush = useCallback((): Promise<boolean> => {
    clearTimer()
    if (runningRef.current) return runningRef.current
    if (!pendingRef.current) return Promise.resolve(true)
    const forGame = gameRef.current
    const current = () => gameRef.current === forGame
    const run = async () => {
      while (pendingRef.current && current()) {
        let rows = pendingRef.current
        pendingRef.current = null
        staleKeysRef.current.add(serverKeyRef.current)
        let result: LineupSaveResult = 'error'
        try {
          result = await saveRef.current(forGame, rows)
          if (result === 'conflict' && current()) {
            staleKeysRef.current.add(serverKeyRef.current)
            rows = pendingRef.current ?? rows
            pendingRef.current = null
            result = await saveRef.current(forGame, rows)
          }
        } catch {
          result = 'error'
        }
        if (!current()) return false
        if (result !== 'ok') {
          pendingRef.current ??= rows
          if (mountedRef.current) setSaveState('error')
          return false
        }
        staleKeysRef.current.add(lineupKey(rows))
      }
      if (current() && mountedRef.current) setSaveState('saved')
      return current()
    }
    const running = run().finally(() => {
      if (runningRef.current === running) runningRef.current = null
    })
    runningRef.current = running
    return running
  }, [])

  const onChange = useCallback((rows: QuickPickRow[]) => {
    pendingRef.current = rows
    setLocal({ gameId: gameRef.current, rows })
    setSaveState('saving')
    clearTimer()
    timerRef.current = setTimeout(() => void flush(), delayMs)
  }, [delayMs, flush])

  const retry = useCallback(() => {
    if (!pendingRef.current) return
    setSaveState('saving')
    void flush()
  }, [flush])

  useEffect(() => {
    if (gameRef.current === gameId) return
    gameRef.current = gameId
    clearTimer()
    pendingRef.current = null
    runningRef.current = null
    staleKeysRef.current.clear()
    setLocal(null)
    setSaveState('saved')
  }, [gameId])

  // Máy chủ có thể trả các bản mình đã gửi trước đó về muộn; chỉ nhận bản cuối hoặc bản của người khác.
  useEffect(() => {
    if (!local || saveState !== 'saved') return
    if (serverKey !== lineupKey(local.rows) && staleKeysRef.current.has(serverKey)) return
    staleKeysRef.current.clear()
    setLocal(null)
  }, [local, saveState, serverKey])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      void flush()
    }
  }, [flush])

  return { value: local?.gameId === gameId ? local.rows : serverRows, saveState, onChange, retry, flush }
}
