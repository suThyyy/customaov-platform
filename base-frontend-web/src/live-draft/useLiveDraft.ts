import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GameLane, Side } from '../api/supabase/series'
import { buildHeroRoleMap } from '../broadcast/v2/lineup/heroSearch'
import type { GlobalBanResult } from '../components/domain/quick-pick/globalBan'
import type { QuickPickPlayer, QuickPickRow } from '../components/domain/quick-pick/quickPickLogic'
import type { HeroRole } from '../game-data'
import type { DraftConfig, Tone, TurnKind } from './order'
import {
  act as applyDraftAct,
  createLiveDraft,
  isDone,
  removeEntry,
  rowsOfDraft,
  swapPlayers,
  undoLast,
  viewOfDraft,
  withRows,
  type DraftView,
  type LiveDraft,
} from './state'
import { readDraftConfig, readLiveDraft, writeDraftConfig, writeLiveDraft } from './storage'

export interface UseLiveDraftInput {
  roomId: string
  gameId: string | null
  players: QuickPickPlayer[]
  rows: QuickPickRow[]
  onRows: (rows: QuickPickRow[]) => void
  blueSide?: Side
  globalBan?: GlobalBanResult | null
  globalBanEnabled?: boolean
  previousLanes?: Record<string, GameLane>
  enabled: boolean
}

export interface LiveDraftSession {
  config: DraftConfig
  setConfig: (next: DraftConfig | ((prev: DraftConfig) => DraftConfig)) => void
  draft: LiveDraft | null
  start: () => void
  restart: () => void
  act: (kind: TurnKind, tone: Tone, hero: string | null, playerId?: string | null) => void
  undo: () => void
  /** Bỏ một lượt đã đi để làm lại, kể cả khi đã đi hết lượt. */
  remove: (index: number) => void
  swap: (idA: string, idB: string) => void
  view: DraftView | null
  running: boolean
}

let cachedRoleMap: Map<string, HeroRole> | undefined

export function useHeroRoleMap(): Map<string, HeroRole> | undefined {
  const [roleMap, setRoleMap] = useState<Map<string, HeroRole> | undefined>(() => cachedRoleMap)

  useEffect(() => {
    if (cachedRoleMap) return
    let active = true
    void import('../game-data')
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

  return roleMap
}

function readDraftForScope(roomId: string, gameId: string | null, enabled: boolean): LiveDraft | null {
  if (!enabled || !gameId) return null
  return readLiveDraft(roomId, gameId)
}

export function useLiveDraft(input: UseLiveDraftInput): LiveDraftSession {
  const {
    roomId,
    gameId,
    players,
    rows,
    onRows,
    blueSide = 'a',
    globalBan = null,
    globalBanEnabled = false,
    previousLanes,
    enabled,
  } = input

  const roleMap = useHeroRoleMap()

  const [configBox, setConfigBox] = useState<{ roomId: string; config: DraftConfig }>(() => ({
    roomId,
    config: readDraftConfig(roomId),
  }))
  if (configBox.roomId !== roomId) {
    setConfigBox({ roomId, config: readDraftConfig(roomId) })
  }
  const config = configBox.roomId === roomId ? configBox.config : readDraftConfig(roomId)

  const scopeKey = enabled && gameId ? `${roomId}\0${gameId}` : ''
  const [draftBox, setDraftBox] = useState<{ key: string; draft: LiveDraft | null }>(() => ({
    key: scopeKey,
    draft: readDraftForScope(roomId, gameId, enabled),
  }))
  if (draftBox.key !== scopeKey) {
    setDraftBox({ key: scopeKey, draft: readDraftForScope(roomId, gameId, enabled) })
  }
  const draft = draftBox.key === scopeKey ? draftBox.draft : readDraftForScope(roomId, gameId, enabled)

  const latestRef = useRef({
    roomId,
    gameId,
    players,
    rows,
    onRows,
    blueSide,
    globalBan,
    globalBanEnabled,
    previousLanes,
    enabled,
    roleMap,
    scopeKey,
    config,
    draft,
  })
  latestRef.current = {
    roomId,
    gameId,
    players,
    rows,
    onRows,
    blueSide,
    globalBan,
    globalBanEnabled,
    previousLanes,
    enabled,
    roleMap,
    scopeKey,
    config,
    draft,
  }

  const commitDraft = useCallback((next: LiveDraft | null) => {
    const cur = latestRef.current
    cur.draft = next
    setDraftBox({ key: cur.scopeKey, draft: next })
    writeLiveDraft(cur.roomId, next)
  }, [])

  const setConfig = useCallback((nextOrUpdater: DraftConfig | ((prev: DraftConfig) => DraftConfig)) => {
    const cur = latestRef.current
    if (!cur.enabled) return
    const nextConfig = typeof nextOrUpdater === 'function' ? nextOrUpdater(cur.config) : nextOrUpdater
    cur.config = nextConfig
    setConfigBox({ roomId: cur.roomId, config: nextConfig })
    writeDraftConfig(cur.roomId, nextConfig)

    if (cur.draft && !isDone(cur.draft)) {
      const secondsChanged = cur.draft.config.seconds !== nextConfig.seconds
      const freeOrderChanged = cur.draft.config.freeOrder !== nextConfig.freeOrder
      const firstChanged = !cur.draft.entries.length && cur.draft.config.first !== nextConfig.first
      if (secondsChanged || freeOrderChanged || firstChanged) {
        commitDraft({
          ...cur.draft,
          // Các bước cũ đi theo thứ tự cũ, hoàn tác về đó sẽ lệch lượt.
          past: firstChanged ? [] : cur.draft.past,
          config: {
            ...cur.draft.config,
            seconds: nextConfig.seconds,
            freeOrder: nextConfig.freeOrder,
            first: firstChanged ? nextConfig.first : cur.draft.config.first,
          },
          turnStartedAt: secondsChanged ? Date.now() : cur.draft.turnStartedAt,
        })
      }
    }
  }, [commitDraft])

  const start = useCallback(() => {
    const cur = latestRef.current
    if (!cur.enabled || !cur.gameId || cur.config.mode === 'quick') return
    const next = createLiveDraft(cur.gameId, cur.config, Date.now())
    commitDraft(next)
    if (cur.rows.length > 0) {
      cur.onRows([])
    }
  }, [commitDraft])

  const restart = useCallback(() => {
    const cur = latestRef.current
    if (!cur.enabled || !cur.gameId) return
    const baseConfig = cur.draft ? cur.draft.config : cur.config
    if (baseConfig.mode === 'quick') return
    const next = createLiveDraft(cur.gameId, baseConfig, Date.now())
    commitDraft(next)
    cur.onRows([])
  }, [commitDraft])

  const act = useCallback(
    (kind: TurnKind, tone: Tone, hero: string | null, playerId?: string | null) => {
      const cur = latestRef.current
      if (!cur.enabled || !cur.draft) return
      const used = cur.globalBanEnabled ? cur.globalBan : null
      const next = applyDraftAct(
        cur.draft,
        { kind, tone, hero, playerId },
        { players: cur.players, blueSide: cur.blueSide, used, now: Date.now() },
      )
      if (next === cur.draft) return
      commitDraft(next)
      if (kind === 'pick') {
        cur.onRows(
          rowsOfDraft(next, cur.players, cur.rows, {
            previousLanes: cur.previousLanes,
            roleMap: cur.roleMap,
          }),
        )
      }
    },
    [commitDraft],
  )

  const replaceDraft = useCallback((next: LiveDraft) => {
    const cur = latestRef.current
    const picksOf = (draft: LiveDraft | null) =>
      JSON.stringify(draft?.entries.filter(entry => entry.kind === 'pick').map(entry => [entry.playerId, entry.hero]).sort())
    const picksChanged = picksOf(cur.draft) !== picksOf(next)
    commitDraft(next)
    if (picksChanged) {
      cur.onRows(rowsOfDraft(next, cur.players, cur.rows, { previousLanes: cur.previousLanes, roleMap: cur.roleMap }))
    }
  }, [commitDraft])

  const undo = useCallback(() => {
    const cur = latestRef.current
    if (!cur.enabled || !cur.draft) return
    const next = undoLast(cur.draft, Date.now())
    if (next !== cur.draft) replaceDraft(next)
  }, [replaceDraft])

  const remove = useCallback((index: number) => {
    const cur = latestRef.current
    if (!cur.enabled || !cur.draft?.entries[index]) return
    const target = cur.draft.entries[index]
    const base = isDone(cur.draft) ? withRows(cur.draft, cur.rows) : cur.draft
    const at = base.entries.findIndex(entry => entry.kind === target.kind && entry.tone === target.tone
      && (target.kind === 'pick' ? entry.playerId === target.playerId : entry.hero === target.hero))
    replaceDraft(at < 0 ? base : removeEntry(base, at, Date.now()))
  }, [replaceDraft])

  const swap = useCallback((idA: string, idB: string) => {
    const cur = latestRef.current
    if (!cur.enabled || !cur.draft) return
    const next = swapPlayers(cur.draft, idA, idB, cur.players)
    if (next !== cur.draft) replaceDraft(next)
  }, [replaceDraft])

  const running = Boolean(enabled && draft && !isDone(draft))
  const activeGlobalBan = globalBanEnabled ? globalBan : null

  const view = useMemo<DraftView | null>(() => {
    if (!draft || draft.config.mode === 'quick' || (!running && config.mode === 'quick')) {
      return null
    }
    return viewOfDraft(draft, players, rows, { blueSide, used: activeGlobalBan })
  }, [draft, running, config.mode, players, rows, blueSide, activeGlobalBan])

  return {
    config,
    setConfig,
    draft,
    start,
    restart,
    act,
    undo,
    remove,
    swap,
    view,
    running,
  }
}
