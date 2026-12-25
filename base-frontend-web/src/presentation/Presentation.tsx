import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MonitorPlay } from 'lucide-react'
import { capture, intro, type Feed, type Take, type Player } from './model'
import { Insignia } from '../components/domain/RoomStage'
import { getHeroPortrait, getHeroStage } from '../broadcast/v2/lineup/heroArt'
import { LANES } from '../broadcast/v2/control/lineup/lanes'
import { SCENE_ART } from '../broadcast/v2/scenes/assets'
import { LineupVideo } from './LineupVideo'
import styles from './stage.css?inline'

const url = '/presentation.html'
function windowName(room: string) {
  const key = 'customaov.stage.' + room
  try {
    const id = sessionStorage.getItem(key) || crypto.randomUUID()
    sessionStorage.setItem(key, id)
    return 'stage-' + id
  } catch { return 'stage-' + Math.random().toString(36).slice(2) }
}

export function Presentation({room, feed}: {room: string; feed: Feed}) {
  const [name] = useState(() => windowName(room))
  const popup = useRef<Window | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [root, setRoot] = useState<HTMLElement | null>(null)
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
      setRoot(child.document.getElementById('stage'))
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
      setRoot(null)
    }, 500)
    return () => clearInterval(timer)
  }, [root])
  function launch() {
    if (popup.current && !popup.current.closed) {
      popup.current.focus()
      return
    }
    setRoot(null)
    try {
      popup.current = window.open(url, name, 'popup,width=1280,height=720')
    } catch { popup.current = null }
    setBlocked(!popup.current)
  }
  return <div className="v3-launch">
    <button type="button" title="Trình chiếu" aria-label="Trình chiếu" onClick={launch}><MonitorPlay size={18}/> Trình chiếu</button>
    {blocked && <a href={url} target={name}>Mở tab riêng</a>}
    {root && <Stage root={root} feed={feed}/>}
  </div>
}

function Portrait({player}: {player: Player}) {
  const art = getHeroStage(player.hero)
  const [failed, fail] = useState<string[]>([])
  const src = [art?.src, getHeroPortrait(player.hero), player.avatar].find(v => v && !failed.includes(v))
  const lane = LANES.find(l => l.key === player.lane)
  return <article data-side={player.side}>
    {src ? <img referrerPolicy="no-referrer" src={src} alt="" style={{objectPosition:art?.position}} onError={()=>fail(list=>[...list,src])}/>
      : <i>{player.name.slice(0,2)}</i>}
    <div><b>{player.name}</b><span>{lane && <svg viewBox="0 0 24 24"><path fill="currentColor" d={lane.path}/></svg>}
      {[lane?.short, player.hero].filter(Boolean).join(' · ') || 'Chưa khai báo'}</span></div>
  </article>
}

export function Stage({root, feed}: {root: HTMLElement; feed: Feed}) {
  const doc = root.ownerDocument
  const win = doc.defaultView!
  const [accepted, setAccepted] = useState(feed)
  if (feed.revision > accepted.revision) setAccepted(feed)
  const source = feed.revision < accepted.revision ? accepted : feed
  const [take, setTake] = useState<Take | null>(null)
  const result = take && source.results.get(take.game)
  if (take && !take.result && result) setTake({...take, result})
  const frame = take?.frame ?? source.current
  const scene = take?.scene ?? 1
  const [start, setStart] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [hidden, hide] = useState(false)
  const [idle, setIdle] = useState(false)
  const last = useRef(-Infinity)
  const reduced = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const phase = scene === 2 ? intro(frame.players, reduced ? END_OF_INTRO : elapsed) : 'team'
  const finished = phase === 'team'
  const available = capture(source, take, 3)?.scene === 3

  useEffect(() => {
    for (const p of frame.players) {
      const src = getHeroStage(p.hero)?.src ?? p.avatar
      if (src) { const image = new Image(); image.referrerPolicy = 'no-referrer'; image.src = src }
    }
  }, [frame.players])
  useEffect(() => {
    if (scene !== 2 || reduced || finished) return
    const timer = win.setInterval(() => setElapsed(performance.now() - start), 100)
    return () => win.clearInterval(timer)
  }, [win, start, scene, reduced, finished])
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
  function act(key:string) {
    const now = performance.now()
    if (now - last.current < 300) return
    last.current = now
    if (key === 'h') return hide(v=>!v)
    if (key === 'f') {
      const task = doc.fullscreenElement ? doc.exitFullscreen?.() : doc.documentElement.requestFullscreen?.()
      void task?.catch(()=>{})
      return
    }
    if (key === 'ArrowRight' || key === ' ') {
      if (scene === 2 && phase !== 'team') return setElapsed(END_OF_INTRO)
      key = scene === 1 ? '2' : scene === 2 ? '3' : '1'
    }
    if (key === 'ArrowLeft') key = scene === 3 ? '2' : '1'
    if (key !== 'r') {
      const next = capture(source, take, Number(key) as 1|2|3)
      if (next === take) return
      setTake(next)
    }
    setStart(now)
    setElapsed(0)
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && doc.fullscreenElement) {
      void doc.exitFullscreen?.().catch(()=>{})
      return
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (e.altKey || e.ctrlKey || e.metaKey || !['1','2','3','ArrowLeft','ArrowRight',' ','f','r','h'].includes(key)) return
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
  const players = frame.players.filter(p => p.side === winner)
  return createPortal(<>
    <style>{styles}</style>
    <main data-scene={scene} data-hide={hidden || idle} onClick={e=>{if(e.detail<2) act('ArrowRight')}}>
      {scene === 2 ? <LineupVideo key={start} frame={frame} elapsed={elapsed} finished={finished} win={win}/> :
      <section key={start} className={winner ? 'victory' : ''}>
        <img className="bg" src={SCENE_ART.ice.src} alt=""/><img className="bg fire" src={SCENE_ART.fire.src} alt=""/>
        <header>CustomAOV  /  {frame.format}  •  Ván {frame.number}</header>
        {winner ? <div className="crown" data-side={winner}>
          <Insignia red={winner==='b'} logo={frame[winner].logo}/>
          <h1>{frame.title === 'NHÀ VÔ ĐỊCH' && '🏆 '}{frame.title}</h1>
          <strong>{frame[winner].name} {frame.score}</strong>
        </div> : <div className="teams">
          {(['a','b'] as const).map(side=><div key={side} data-side={side}>
            <Insignia red={side==='b'} logo={frame[side].logo}/><b>{frame[side].name}</b>
          </div>)}
          <strong>VS<small>{frame.score}</small></strong>
        </div>}
        {scene === 1 ? <h1>SẮP BẮT ĐẦU</h1> :
          <div className="cards">
            {players.map((p,i)=><Portrait key={i} player={p}/>)}
          </div>}
      </section>}
      {!hidden && <nav onClick={e=>e.stopPropagation()}>
        {([['ArrowLeft','‹'],['1','01'],['2','02'],['3','03'],['ArrowRight','›'],['r','Phát lại · R'],['f','Toàn màn hình · F'],['h','Ẩn / hiện · H']]).map(([key,label])=>
          <button key={key} type="button" disabled={key==='3' && !available || key==='2' && !take && !source.game}
            aria-pressed={key===String(scene)} onClick={e=>{if(e.detail<2) act(key); e.currentTarget.blur()}}>{label}</button>)}
        {!available && <small>03 cần kết quả đã xác nhận</small>}
        {winner && players.length < 5 && <small>Thiếu dữ liệu đội hình đã lưu</small>}
      </nav>}
    </main>
  </>, root)
}
const END_OF_INTRO = 30000
