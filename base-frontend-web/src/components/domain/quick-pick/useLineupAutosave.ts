import { useCallback, useEffect, useRef, useState } from 'react'
import { lineupKey, mergeLineup, type LineupPlayer } from './mergeLineup'
import type { QuickPickRow } from './quickPickLogic'

export { lineupKey }

/** conflict: khai báo của ván này đọc lại từ máy chủ sau khi lệch phiên bản. */
export type LineupSaveResult = 'ok' | 'error' | { conflict: QuickPickRow[] }
export type LineupSaveState = 'saved' | 'saving' | 'error'

export interface LineupAutosaveOptions {
  gameId: string
  players: readonly LineupPlayer[]
  serverRows: QuickPickRow[]
  save: (gameId: string, rows: QuickPickRow[]) => Promise<LineupSaveResult>
  delayMs?: number
}

export function useLineupAutosave({ gameId, players, serverRows, save, delayMs = 400 }: LineupAutosaveOptions) {
  const [local, setLocal] = useState<{ gameId: string; rows: QuickPickRow[] } | null>(null)
  const [saveState, setSaveState] = useState<LineupSaveState>('saved')
  const saveRef = useRef(save)
  const playersRef = useRef(players)
  const serverRowsRef = useRef(serverRows)
  const gameRef = useRef(gameId)
  const localRef = useRef<QuickPickRow[] | null>(null)
  /** Bản mà màn khai đang hiện; chậm hơn localRef từ lúc ghép với máy khác tới khi lưu xong. */
  const shownRef = useRef<QuickPickRow[] | null>(null)
  const baseRef = useRef<QuickPickRow[]>(serverRows)
  const pendingRef = useRef<QuickPickRow[] | null>(null)
  const runningRef = useRef<Promise<boolean> | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const staleKeysRef = useRef(new Set<string>())
  const mountedRef = useRef(true)
  const serverKey = lineupKey(serverRows)

  useEffect(() => {
    saveRef.current = save
    playersRef.current = players
    serverRowsRef.current = serverRows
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
    const absorb = (mine: QuickPickRow[], fresh: QuickPickRow[]) => {
      const merged = mergeLineup(baseRef.current, mine, fresh, playersRef.current)
      staleKeysRef.current.add(lineupKey(fresh))
      baseRef.current = fresh
      pendingRef.current = null
      localRef.current = merged
      if (mountedRef.current) setLocal({ gameId: forGame, rows: merged })
      return merged
    }
    const run = async () => {
      while (pendingRef.current && current()) {
        let rows = pendingRef.current
        pendingRef.current = null
        const serverNow = serverRowsRef.current
        if (lineupKey(serverNow) !== lineupKey(baseRef.current) && !staleKeysRef.current.has(lineupKey(serverNow))) {
          rows = absorb(rows, serverNow)
        }
        staleKeysRef.current.add(lineupKey(serverNow))
        let result: LineupSaveResult = 'error'
        try {
          result = await saveRef.current(forGame, rows)
          if (typeof result === 'object' && current()) {
            rows = absorb(pendingRef.current ?? rows, result.conflict)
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
        baseRef.current = rows
        staleKeysRef.current.add(lineupKey(rows))
      }
      if (!current()) return false
      shownRef.current = localRef.current
      if (mountedRef.current) setSaveState('saved')
      return true
    }
    const running = run().finally(() => {
      if (runningRef.current === running) runningRef.current = null
    })
    runningRef.current = running
    return running
  }, [])

  const onChange = useCallback((edited: QuickPickRow[]) => {
    if (!localRef.current) baseRef.current = serverRowsRef.current
    const latest = localRef.current ?? serverRowsRef.current
    const shown = shownRef.current ?? latest
    const rows = lineupKey(shown) === lineupKey(latest) ? edited : mergeLineup(shown, edited, latest, playersRef.current)
    shownRef.current = edited
    localRef.current = rows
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

  const dropLocal = () => {
    staleKeysRef.current.clear()
    localRef.current = null
    shownRef.current = null
    setLocal(null)
  }

  useEffect(() => {
    if (gameRef.current === gameId) return
    gameRef.current = gameId
    clearTimer()
    pendingRef.current = null
    runningRef.current = null
    dropLocal()
    setSaveState('saved')
  }, [gameId])

  // Máy chủ có thể trả các bản mình đã gửi trước đó về muộn; chỉ nhận bản cuối hoặc bản của người khác.
  useEffect(() => {
    if (!local || saveState !== 'saved') return
    if (serverKey !== lineupKey(local.rows) && staleKeysRef.current.has(serverKey)) return
    dropLocal()
  }, [local, saveState, serverKey])

  useEffect(() => {
    mountedRef.current = true
    // React không dọn dẹp khi tải lại hoặc đóng tab.
    const onHide = () => { if (document.visibilityState === 'hidden') void flush() }
    const onPageHide = () => void flush()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
      mountedRef.current = false
      void flush()
    }
  }, [flush])

  return { value: local?.gameId === gameId ? local.rows : serverRows, saveState, onChange, retry, flush }
}
