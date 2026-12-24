import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createMockBroadcast } from './api/mockBroadcast'
import { createSupabaseBroadcast } from './api/supabaseBroadcast'
import type { OutputTransport, Presentation } from './contract'
import { estimateServerNowMs, isPresentationExpired } from './outputMachine'
import { getSceneView, type SceneViewComponent } from './sceneRegistry'
import { useOutput } from './useOutput'

const DEFAULT_IMAGE_TIMEOUT_MS = 1500

function createDefaultOutputTransport(): OutputTransport {
  const mode = import.meta.env.VITE_DATA_SOURCE
  if (mode === 'supabase') {
    return createSupabaseBroadcast()
  }
  if (mode === 'mock') {
    return createMockBroadcast({ getSource: () => null })
  }
  return {
    async read() {
      throw new Error('Invalid data source')
    },
  }
}

function defaultPreloadImage(url: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const img = new Image()
    const finish = () => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }
    const onAbort = () => {
      img.onload = null
      img.onerror = null
      finish()
    }
    signal.addEventListener('abort', onAbort, { once: true })
    img.onload = finish
    img.onerror = finish
    img.src = url
  })
}

interface ErrorBoundaryProps {
  resetKey: string
  onError: () => void
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  lastResetKey: string
}

class OutputErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, lastResetKey: '' }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.lastResetKey) {
      return { hasError: false, lastResetKey: props.resetKey }
    }
    return null
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true }
  }

  componentDidCatch(): void {
    this.props.onError()
  }

  render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}

interface CommitSignalProps {
  revision: number
  presentationId: string
  onCommit: (revision: number, presentationId: string) => void
}

function CommitSignal({ revision, presentationId, onCommit }: CommitSignalProps) {
  useEffect(() => {
    onCommit(revision, presentationId)
  }, [revision, presentationId, onCommit])
  return null
}

export interface OutputProps {
  grant?: string
  transport?: OutputTransport
  sceneView?: SceneViewComponent
  collectImageUrls?: (presentation: Presentation) => string[]
  preloadImage?: (url: string, signal: AbortSignal) => Promise<void>
  imageTimeoutMs?: number
  now?: () => number
  random?: () => number
}

interface CommittedPresentation {
  grant: string
  revision: number
  presentation: Presentation
}

export function Output({
  grant: grantProp,
  transport: transportProp,
  sceneView: sceneViewProp,
  collectImageUrls,
  preloadImage = defaultPreloadImage,
  imageTimeoutMs = DEFAULT_IMAGE_TIMEOUT_MS,
  now,
  random,
}: OutputProps = {}) {
  const [hashGrant, setHashGrant] = useState(() =>
    typeof location !== 'undefined' ? location.hash.slice(1).trim() : '',
  )

  useEffect(() => {
    if (grantProp !== undefined) return
    const onHashChange = () => {
      setHashGrant(location.hash.slice(1).trim())
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [grantProp])

  const grant = (grantProp ?? hashGrant).trim()
  const transport = useMemo(
    () => transportProp ?? createDefaultOutputTransport(),
    [transportProp],
  )

  const { state, timing, confirmRendered, reportRenderError } = useOutput({
    grant,
    transport,
    now,
    random,
  })

  const latestRef = useRef({ grant, state })
  latestRef.current = { grant, state }

  const [committed, setCommitted] = useState<CommittedPresentation | null>(null)

  const activePresentation = state.visibility === 'visible' ? state.presentation : null
  const activeRevision = state.knownRevision
  const activePresentationId = activePresentation?.presentationId ?? null

  useEffect(() => {
    if (!activePresentation || activePresentationId === null) {
      setCommitted(null)
      return
    }

    const urls = collectImageUrls ? collectImageUrls(activePresentation) : []
    if (urls.length === 0) {
      setCommitted({
        grant,
        revision: activeRevision,
        presentation: activePresentation,
      })
      return
    }

    const controller = new AbortController()
    let settled = false

    const finishCommit = () => {
      if (settled || controller.signal.aborted) return
      settled = true

      // Rule 6.1: re-check grant, revision, presentationId, expiry, and hidden state after wait.
      const latest = latestRef.current
      const latestNow = (now ?? (() => performance.now()))()
      const serverNow = estimateServerNowMs(latest.state, latestNow)
      if (
        latest.grant !== grant ||
        latest.state.visibility !== 'visible' ||
        latest.state.knownRevision !== activeRevision ||
        !latest.state.presentation ||
        latest.state.presentation.presentationId !== activePresentationId ||
        isPresentationExpired(latest.state.presentation, serverNow)
      ) {
        setCommitted(null)
        return
      }

      setCommitted({
        grant,
        revision: activeRevision,
        presentation: latest.state.presentation,
      })
    }

    const timer = window.setTimeout(() => {
      controller.abort()
      if (!settled) {
        settled = true
        const latest = latestRef.current
        const latestNow = (now ?? (() => performance.now()))()
        const serverNow = estimateServerNowMs(latest.state, latestNow)
        if (
          latest.grant === grant &&
          latest.state.visibility === 'visible' &&
          latest.state.knownRevision === activeRevision &&
          latest.state.presentation?.presentationId === activePresentationId &&
          !isPresentationExpired(latest.state.presentation, serverNow)
        ) {
          setCommitted({
            grant,
            revision: activeRevision,
            presentation: latest.state.presentation,
          })
        } else {
          setCommitted(null)
        }
      }
    }, Math.max(0, imageTimeoutMs))

    void Promise.allSettled(urls.map((url) => preloadImage(url, controller.signal))).then(() => {
      window.clearTimeout(timer)
      finishCommit()
    })

    return () => {
      settled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [
    grant,
    activeRevision,
    activePresentationId,
    activePresentation,
    collectImageUrls,
    preloadImage,
    imageTimeoutMs,
    now,
  ])

  const View = sceneViewProp ?? getSceneView()
  // SKIP_INTRO tăng revision nhưng giữ presentationId: giữ cảnh đang vẽ trong lúc bản mới tải ảnh.
  const displayPresentation =
    state.visibility === 'visible' &&
    committed &&
    committed.grant === grant &&
    committed.presentation.presentationId === state.presentation?.presentationId
      ? committed.presentation
      : null

  return (
    <main
      className="obs-source"
      data-connection={state.connection}
      style={{ background: 'transparent' }}
    >
      <OutputErrorBoundary
        resetKey={`${grant}:${state.knownRevision}:${displayPresentation?.presentationId ?? 'none'}`}
        onError={reportRenderError}
      >
        {displayPresentation ? (
          <>
            <View
              presentation={displayPresentation}
              elapsedMs={timing.elapsedMs}
              remainingMs={timing.remainingMs}
              signalWeak={state.connection === 'weak'}
            />
            <CommitSignal
              revision={committed!.revision}
              presentationId={displayPresentation.presentationId}
              onCommit={confirmRendered}
            />
          </>
        ) : null}
      </OutputErrorBoundary>
    </main>
  )
}
