import { useEffect, useState } from 'react'
import { SCENE_ART } from '../broadcast/v2/scenes/assets'
import { Insignia } from '../components/domain/RoomStage'
import { SKINS, SKIN_VIDEOS } from '../platform/skins'
import { DEFAULT_LINES, type BreakState } from './control'
import type { Frame } from './model'
import css from './breakStage.css?inline'

export interface BreakStageProps {
  state: BreakState
  /** a luôn là đội bên xanh, b là đội bên đỏ. */
  frame: Frame
  /** Cửa sổ trình chiếu, không phải cửa sổ của host. */
  win: Window
  reduced: boolean
}

const LINE_MS = 6_000
const CLIP_MS = 20_000
const LONG_LINE = 44

const CALM_ART = { src: SKINS['05-Tranh-dong/37-Violet-Than-Long-Ty-Ty.webp'] ?? SCENE_ART.ice.src, focus: '50% 20%' }

const CLIPS = [
  { path: '05-Tranh-dong/37-Violet-Than-Long-Ty-Ty.webp', focus: '50% 20%' },
  { path: '05-Tranh-dong/38-Nakroth-Thu-Nguyen-Ve-Than.webp', focus: '50% 20%' },
  { path: '05-Tranh-dong/41-Tel-Annas-Lan-Quang-Thanh-Dieu.webp', focus: '50% 20%' },
  { path: '05-Tranh-dong/40-Hayate-Tu-Than-Vu-Tru.webp', focus: '50% 30%' },
  { path: '05-Tranh-dong/44-Dieu-Thuyen-Nhat-Nguyet-Thanh-Linh.webp', focus: '50% 20%' },
].filter((clip) => SKINS[clip.path])

function useTurn(win: Window, ms: number) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const id = win.setInterval(() => setTurn((n) => n + 1), ms)
    return () => win.clearInterval(id)
  }, [win, ms])
  return turn
}

const secondsUntil = (endsAt: number) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))

/** Số giây còn lại; null khi không đếm ngược. */
function useCountdown(win: Window, endsAt: number | null) {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (endsAt === null || secondsUntil(endsAt) === 0) return
    const id = win.setInterval(() => {
      setTick((n) => n + 1)
      if (secondsUntil(endsAt) === 0) win.clearInterval(id)
    }, 200)
    return () => win.clearInterval(id)
  }, [win, endsAt])
  return endsAt === null ? null : secondsUntil(endsAt)
}

function Clock({ seconds }: { seconds: number }) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return <p className="bk-clock" role="timer" aria-label="Thời gian nghỉ còn lại">{mm}:{ss}</p>
}

function Teams({ frame }: { frame: Frame }) {
  return (
    <div className="bk-teams">
      <div className="bk-team" data-tone="blue">
        <Insignia red={false} logo={frame.a.logo} />
        <span className="bk-name">{frame.a.name}</span>
      </div>
      <span className="bk-score">{frame.score ?? 'VS'}</span>
      <div className="bk-team" data-tone="red">
        <Insignia red logo={frame.b.logo} />
        <span className="bk-name">{frame.b.name}</span>
      </div>
    </div>
  )
}

function Fun({ lines, win, reduced }: { lines: readonly string[]; win: Window; reduced: boolean }) {
  const lineTurn = useTurn(win, LINE_MS)
  const clipTurn = useTurn(win, CLIP_MS)
  const [failed, setFailed] = useState<string[]>([])

  const pool = lines.length ? lines : DEFAULT_LINES
  const line = pool[lineTurn % pool.length]
  const clip = CLIPS.length ? CLIPS[clipTurn % CLIPS.length] : null
  const video = clip && !reduced && !failed.includes(clip.path) ? SKIN_VIDEOS[clip.path] : undefined

  return (
    <>
      {clip && (
        <div className="bk-art" key={clip.path} aria-hidden="true">
          <img src={SKINS[clip.path]} alt="" style={{ objectPosition: clip.focus }} />
          {video && (
            <video
              src={video}
              poster={SKINS[clip.path]}
              style={{ objectPosition: clip.focus }}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setFailed((prev) => [...prev, clip.path])}
            />
          )}
        </div>
      )}
      <div className="bk-scrim" aria-hidden="true" />
      <div className="bk-fun">
        <h1 className="bk-label">TẠM NGHỈ</h1>
        <p className="bk-line" key={line} data-long={line.length > LONG_LINE ? 'true' : undefined}>{line}</p>
      </div>
    </>
  )
}

function Still({ art }: { art: { src: string; focus: string } }) {
  return (
    <>
      <div className="bk-art" aria-hidden="true">
        <img src={art.src} alt="" style={{ objectPosition: art.focus }} />
      </div>
      <div className="bk-scrim" aria-hidden="true" />
    </>
  )
}

function Rest({ endsAt, frame, win }: { endsAt: number | null; frame: Frame; win: Window }) {
  const seconds = useCountdown(win, endsAt)
  return (
    <>
      <Still art={SCENE_ART.ice} />
      <div className="bk-panel">
        <div className="bk-head">
          <h1 className="bk-title">NGHỈ GIỮA VÁN</h1>
          <p className="bk-meta">{frame.format} · Ván {frame.number}</p>
        </div>
        {seconds ? <Clock seconds={seconds} /> : <p className="bk-soon">SẮP TRỞ LẠI</p>}
        <Teams frame={frame} />
      </div>
    </>
  )
}

function Issue({ endsAt, frame, win }: { endsAt: number | null; frame: Frame; win: Window }) {
  const seconds = useCountdown(win, endsAt)
  return (
    <>
      <Still art={CALM_ART} />
      <div className="bk-panel">
        <div className="bk-head">
          <h1 className="bk-title">TẠM DỪNG</h1>
          <p className="bk-note">Trận đấu sẽ tiếp tục ngay.</p>
        </div>
        {seconds ? <Clock seconds={seconds} /> : null}
        <Teams frame={frame} />
      </div>
    </>
  )
}

export function BreakStage({ state, frame, win, reduced }: BreakStageProps) {
  return (
    <>
      <style>{css}</style>
      <section className="bk-stage" data-kind={state.kind} data-reduced={reduced ? 'true' : undefined}>
        {state.kind === 'fun' ? <Fun lines={state.lines} win={win} reduced={reduced} />
          : state.kind === 'rest' ? <Rest endsAt={state.endsAt} frame={frame} win={win} />
            : <Issue endsAt={state.endsAt} frame={frame} win={win} />}
      </section>
    </>
  )
}
