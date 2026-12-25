import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MonitorPlay } from 'lucide-react'
import { autoTransition, capture, initialScene, intro, laneDuration, lastResult, pairs, type Feed, type Scene, type StepMemory, type Take } from './model'
import type { DraftView } from '../live-draft/state'
import { getHeroStage } from '../broadcast/v2/lineup/heroArt'
import { BreakStage } from './BreakStage'
import { readBreakLines, readIntroMode, StageDock, writeIntroMode, type BreakState, type IntroMode, type StageKey } from './control'
import { DraftStage } from './DraftStage'
import { StageRemote } from './StageRemote'
import { pickPair } from './stage/artPool'
import { ChampionScene } from './stage/ChampionScene'
import { DuelScene } from './stage/DuelScene'
import { StageCanvas, StageStyle } from './stage/kit'
import { LineupBoard } from './stage/LineupBoard'
import { OpeningScene } from './stage/OpeningScene'
import { ResultScene } from './stage/ResultScene'
import { useStageSound } from './stageSound'
import styles from './stage.css?inline'

const url = '/presentation.html'
const AUTO_KEY = 'customaov.stage.auto'

function readAuto() {
  try {
    const raw = localStorage.getItem(AUTO_KEY)
    return raw !== 'off' && raw !== '0' && raw !== 'false'
  } catch { return true }
}

function writeAuto(on: boolean) {
  try { localStorage.setItem(AUTO_KEY, on ? 'on' : 'off') } catch { /* blocked storage */ }
}

function preload(src: string) {
  const image = new Image()
  image.referrerPolicy = 'no-referrer'
  image.src = src
}

function windowName(room: string) {
  const key = 'customaov.stage.' + room
  try {
    const id = sessionStorage.getItem(key) || crypto.randomUUID()
    sessionStorage.setItem(key, id)
    return 'stage-' + id
  } catch { return 'stage-' + Math.random().toString(36).slice(2) }
}

export function Presentation({room, feed, draft, locked}: {room: string; feed: Feed; draft?: DraftView | null; locked?: boolean}) {
  const [name] = useState(() => windowName(room))
  const popup = useRef<Window | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [stage, setStage] = useState<{ root: HTMLElement; load: number } | null>(null)
  const root = stage?.root
  useLayoutEffect(() => {
    function ready(event: MessageEvent) {
      if (event.origin !== location.origin || event.data !== 'customaov:stage-ready') return
      const child = event.source as Window | null
      // A ready message can be delivered after navigation or after a popup was closed.
      try {
        if (!child || child.closed || child.opener !== window || child.name !== name || child.location.pathname !== url) return
      } catch { return }
      if (popup.current && !popup.current.closed && popup.current !== child) return
      popup.current = child
      setBlocked(false)
      const next = child.document.getElementById('stage')
      // Tải lại popup giữ nguyên window nhưng mất hết listener, nên mỗi document cần một Stage mới.
      setStage(prev => !next ? null : prev?.root === next ? prev : { root: next, load: (prev?.load ?? 0) + 1 })
    }
    function detach() {
      const child = popup.current
      if (child && !child.closed) {
        try { child.document.getElementById('stage')?.replaceChildren() } catch { /* navigated away */ }
      }
    }
    window.addEventListener('message', ready)
    window.addEventListener('pagehide', detach)
    return () => {
      window.removeEventListener('message', ready)
      window.removeEventListener('pagehide', detach)
    }
  }, [name])
  useEffect(() => {
    if (!root) return
    const timer = window.setInterval(() => {
      try {
        if (!popup.current?.closed && popup.current?.document === root.ownerDocument) return
      } catch { /* cross-origin navigation */ }
      if (popup.current?.closed) popup.current = null
      setStage(null)
    }, 500)
    return () => clearInterval(timer)
  }, [root])
  function launch() {
    if (popup.current && !popup.current.closed) {
      popup.current.focus()
      return
    }
    setStage(null)
    try {
      popup.current = window.open(url, name, 'popup,width=1280,height=720')
    } catch { popup.current = null }
    setBlocked(!popup.current)
  }
  return <div className="v3-launch">
    <button type="button" title="Trình chiếu" aria-label="Trình chiếu" onClick={launch}><MonitorPlay size={18}/> Trình chiếu</button>
    {blocked && <a href={url} target={name}>Mở tab riêng</a>}
    {stage && <Stage key={stage.load} root={stage.root} feed={feed} draft={draft} locked={locked}/>}
  </div>
}

type StageView = { scene: 1 | 'b' } | Take

export function Stage({root, feed, draft, locked}: {root: HTMLElement; feed: Feed; draft?: DraftView | null; locked?: boolean}) {
  const dock = useContext(StageDock)
  const doc = root.ownerDocument
  // Đóng popup là defaultView thành null ngay, trong khi Stage còn vẽ lại tới lượt kiểm tra kế tiếp.
  const [win] = useState(() => doc.defaultView!)
  const [accepted, setAccepted] = useState(feed)
  if (feed.revision > accepted.revision) setAccepted(feed)
  const source = feed.revision < accepted.revision ? accepted : feed
  const autoCapable = draft !== undefined || locked !== undefined
  const [auto, setAuto] = useState(readAuto)
  const autoActive = autoCapable && auto
  const [view, setView] = useState<StageView>(() => {
    if (!autoActive) return { scene: 1 }
    const first = initialScene(feed, draft, locked)
    if (first === 2 || first === 3) return capture(feed, null, first) ?? { scene: 1 }
    return { scene: first }
  })
  const take = view.scene === 2 || view.scene === 3 ? view : null
  const result = take && source.results.get(take.game)
  const activeGame = take?.game ?? source.game
  const liveLineup = Boolean(take && take.scene === 2 && take.game === source.game && !take.result && !result)
  const frame = liveLineup ? source.current : (take?.frame ?? source.current)
  const scene: Scene = view.scene === 'b' && !draft ? 1 : view.scene
  const [introMode, setIntroMode] = useState(readIntroMode)
  const [play, setPlay] = useState(() => ({ key: 0, start: performance.now(), mode: introMode }))
  const [paused, setPaused] = useState<{ state: BreakState; playKey: number } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [hidden, hide] = useState(false)
  const [idle, setIdle] = useState(false)
  const last = useRef(-Infinity)
  const memoryRef = useRef<StepMemory>({
    game: source.game,
    hasDraft: Boolean(draft),
    hasTurn: Boolean(draft?.turn),
    locked: Boolean(locked),
    results: source.results,
  })
  const reduced = Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
  const timing = intro(frame.players, elapsed, scene === 2 && !reduced ? play.mode : 'off')
  const { muted, toggleSound } = useStageSound(win, timing, scene === 3, !!paused, play.key)
  const finished = timing.phase === 'team'
  const ended = Boolean(source.game && source.results.has(source.game))
  const canLineup = Boolean(source.game) && !source.upNext
  const oldTake = Boolean(take && take.game !== source.game)
  const resultBase = ended && oldTake ? null : take ?? lastResult(source)
  const available = capture(source, resultBase, 3)?.scene === 3
  const art = useMemo(() => pickPair(source.artSeed, source.artTurn), [source.artSeed, source.artTurn])
  const duels = useMemo(() => pairs(frame.players), [frame.players])

  useLayoutEffect(() => {
    const prev = memoryRef.current
    const nextScene = autoActive ? autoTransition(prev, source, draft, locked, activeGame) : null
    memoryRef.current = {
      game: source.game ?? prev.game,
      hasDraft: Boolean(draft),
      hasTurn: Boolean(draft?.turn),
      locked: Boolean(locked),
      results: source.results,
    }
    if (nextScene !== null) {
      const replay = () => {
        setPlay(p => ({ key: p.key + 1, start: performance.now(), mode: introMode }))
        setElapsed(0)
      }
      if (nextScene === 1) {
        if (view.scene !== 1) {
          setView({ scene: 1 })
          replay()
        }
      } else if (nextScene === 'b') {
        if (draft && view.scene !== 'b') {
          setView({ scene: 'b' })
          replay()
        }
      } else {
        const base = nextScene === 2 && source.game && take?.game !== source.game ? null : take
        const next = capture(source, base, nextScene)
        if (next) {
          setView(next)
          replay()
        }
      }
      return
    }
    // Ván trên màn đã bị hủy hoặc đã qua mà chưa có ván mới thì đội hình đó không còn đúng.
    if ((view.scene === 'b' && !draft) || (view.scene === 2 && oldTake && !canLineup)) {
      setView({ scene: 1 })
      return
    }
    if (take) {
      if (!take.result && result) {
        setView({ ...take, result })
      } else if (liveLineup && take.frame !== source.current) {
        setView({ ...take, frame: source.current })
      }
    }
  }, [activeGame, autoActive, canLineup, draft, introMode, liveLineup, locked, oldTake, result, source, take, view.scene])

  useEffect(() => {
    for (const p of frame.players) {
      const src = p.photo ?? getHeroStage(p.hero)?.src ?? p.avatar
      if (src) preload(src)
    }
  }, [frame.players])
  useEffect(() => {
    preload(art.a.src)
    preload(art.b.src)
  }, [art])
  useEffect(() => {
    if (scene !== 2 || reduced || finished || paused) return
    const timer = win.setInterval(() => setElapsed(performance.now() - play.start), 100)
    return () => win.clearInterval(timer)
  }, [win, play.start, scene, reduced, finished, paused])
  useEffect(() => {
    let timer: number
    function wake() {
      setIdle(false)
      win.clearTimeout(timer)
      timer = win.setTimeout(() => setIdle(true), 2000)
    }
    wake()
    win.addEventListener('pointermove', wake)
    win.addEventListener('keydown', wake)
    return () => {
      win.clearTimeout(timer)
      win.removeEventListener('pointermove', wake)
      win.removeEventListener('keydown', wake)
    }
  }, [win])
  function replay() {
    setPlay(p => ({ key: p.key + 1, start: performance.now(), mode: introMode }))
    setElapsed(0)
  }
  function changePause(next: BreakState | null) {
    if (next) return setPaused(p => ({ state: next, playKey: p?.playKey ?? play.key }))
    if (!paused) return
    setPaused(null)
    // Cảnh mới tới trong lúc nghỉ thì chiếu từ đầu, còn cảnh cũ chạy tiếp đúng chỗ đã dừng.
    if (paused.playKey !== play.key) replay()
    else setPlay(p => ({ ...p, start: performance.now() - elapsed }))
  }
  function changeIntro(next: IntroMode) {
    writeIntroMode(next)
    setIntroMode(next)
    if (next === 'off' && !finished) {
      setPlay(p => ({ ...p, mode: next }))
      setElapsed(END_OF_INTRO)
    }
  }
  /** Bấm lại cảnh đang chiếu thì không làm gì, trừ khi cảnh trên màn là của ván cũ. */
  function showing(key: string) {
    return key === String(scene) && !(oldTake && (key === '2' ? canLineup : key === '3' && ended))
  }
  function unavailable(key: string) {
    return key === '2' ? !canLineup : key === '3' ? !available : key === 'b' && !draft
  }
  function remote(key: StageKey) {
    if (!showing(key)) run(key)
  }
  function act(key:string) {
    const now = performance.now()
    if (now - last.current < 300) return
    last.current = now
    run(key)
  }
  function run(key:string) {
    if (key === 'm') return toggleSound()
    if (key === 'h') return hide(v=>!v)
    if (key === 'a') {
      if (!autoCapable) return
      const next = !auto
      writeAuto(next)
      setAuto(next)
      return
    }
    if (key === 'f') {
      const task = doc.fullscreenElement ? doc.exitFullscreen?.() : doc.documentElement.requestFullscreen?.()
      void task?.catch(()=>{})
      return
    }
    if (key === 'p') return changePause(paused ? null : { kind: 'fun', endsAt: null, lines: readBreakLines() })
    if (paused) {
      // Bấm nhầm vào màn hình không được làm mất màn nghỉ; chỉ phím chọn cảnh mới thoát.
      if (!['1','b','2','3'].includes(key) || unavailable(key)) return
      changePause(null)
      if (showing(key)) return
    }
    if (key === 'skip') return finished ? undefined : setElapsed(END_OF_INTRO)
    if (key === 'ArrowRight' || key === ' ' || key === '>') {
      if (scene === 2 && !finished) return setElapsed(END_OF_INTRO)
      key = scene === 1 ? (draft ? 'b' : '2') : scene === 'b' ? '2' : scene === 2 ? '3' : '1'
    }
    if (key === 'ArrowLeft') {
      const beforeLineup = draft ? 'b' : '1'
      key = scene === 3 ? (canLineup ? '2' : beforeLineup) : scene === 2 ? beforeLineup : scene === 'b' ? '1' : '3'
    }
    if (key !== 'r') {
      if (showing(key) || unavailable(key)) return
      if (key === '1' || key === 'b') setView({ scene: key === 'b' ? key : 1 })
      else {
        const lineup = key === '2'
        const base = lineup ? (take?.game === source.game ? take : null) : resultBase
        const next = capture(source, base, lineup ? 2 : 3)
        if (!next || next === take) return
        setView(next)
      }
    }
    replay()
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && doc.fullscreenElement) {
      void doc.exitFullscreen?.().catch(()=>{})
      return
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    const allowed = ['1','2','3','ArrowLeft','ArrowRight','>',' ','f','r','h','p','m']
    if (draft) allowed.push('b')
    if (autoCapable) allowed.push('a')
    if (e.altKey || e.ctrlKey || e.metaKey || !allowed.includes(key)) return
    e.preventDefault()
    if (!e.repeat) act(key)
  }
  const latestKey = useRef(onKey)
  useLayoutEffect(() => { latestKey.current = onKey })
  // Gắn một lần: wake() vẽ lại ngay giữa lúc phím đang được xử lý, gỡ rồi gắn lại ở đó làm mất chính phím này.
  useEffect(() => {
    const press = (e: KeyboardEvent) => latestKey.current(e)
    win.addEventListener('keydown', press)
    return () => win.removeEventListener('keydown', press)
  }, [win])
  const winner = scene === 3 ? frame.winner : undefined
  const thinRoster = winner && frame.players.filter(p => p.side === winner).length < 5
  const opening = scene === 1 ? 'wait' : scene !== 2 ? null : timing.phase === 'ready' ? 'open' : timing.leaving ? 'leave' : null
  const buttons: [string, string][] = [
    ['ArrowLeft', '‹'],
    ['1', 'Chờ · 1'],
    ...(draft ? [['b', 'Cấm chọn · B'] as [string, string]] : []),
    ['2', 'Mở trận · 2'],
    ['3', 'Kết quả · 3'],
    ['m', muted ? 'Bật âm · M' : 'Tắt âm · M'],
    ['ArrowRight', '›'],
    ['r', 'Phát lại · R'],
    ...(autoCapable ? [['a', 'Tự chuyển · A'] as [string, string]] : []),
    ['p', 'Tạm nghỉ · P'],
    ['f', 'Toàn màn hình · F'],
    ['h', 'Ẩn / hiện · H'],
  ]
  return <>
    {dock && createPortal(<StageRemote
      status={{ scene, auto, autoCapable, introRunning: scene === 2 && !finished, hasDraft: Boolean(draft),
        canLineup, canResult: available }}
      muted={muted} onKey={remote} introMode={introMode} onIntroMode={changeIntro} pause={paused?.state ?? null} onPause={changePause}/>, dock)}
    {createPortal(<>
    <style>{styles}</style>
    <main data-scene={scene} data-paused={!!paused} data-hide={hidden || idle} onClick={e=>{if(e.detail<2) act('ArrowRight')}}>
      <StageStyle/>
      {scene === 'b' && draft ? <DraftStage key={play.key} frame={source.current} view={draft} win={win} reduced={reduced}/> :
      <StageCanvas win={win}>
        {scene === 2 && timing.phase === 'pair' && <DuelScene key={`duel-${play.key}`} frame={frame} duels={duels}
          index={timing.pairIndex ?? 0} durationMs={laneDuration(play.mode)}/>}
        {scene === 2 && (timing.phase === 'assembly' || finished) && <LineupBoard key={`lineup-${play.key}`} frame={frame}
          still={reduced || play.mode === 'off'}/>}
        {scene === 3 && (frame.title === 'NHÀ VÔ ĐỊCH'
          ? <ChampionScene key={`champion-${play.key}`} frame={frame} seed={source.artSeed}/>
          : <ResultScene key={`result-${play.key}`} frame={frame}/>)}
        {opening && <OpeningScene key={`opening-${play.key}`} frame={frame} art={art} mode={opening}/>}
      </StageCanvas>}
      {paused && <div className="pause"><BreakStage state={paused.state} frame={source.current} win={win} reduced={reduced}/></div>}
      {!hidden && <nav onClick={e=>e.stopPropagation()}>
        {buttons.map(([key,label])=>
          <button key={key} type="button" data-auto={key==='a' ? '' : undefined}
            disabled={unavailable(key)}
            aria-pressed={key==='a' ? auto : key==='p' ? Boolean(paused) : !paused && key===String(scene)}
            onClick={e=>{if(e.detail<2) act(key); e.currentTarget.blur()}}>{label}</button>)}
        {!available && <small>Kết quả cần được xác nhận trước</small>}
        {thinRoster && <small>Thiếu dữ liệu đội hình đã lưu</small>}
      </nav>}
    </main>
    </>, root)}
  </>
}
const END_OF_INTRO = 30000
