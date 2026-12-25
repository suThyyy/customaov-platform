import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MonitorPlay, RotateCcw, X, Crown } from 'lucide-react'
import { StageDock } from '../../presentation/control'
import { SideMark } from '../../brand/TeamCrest'
import './roomStage.css'

type Player = { name: string; avatar?: string; detail?: string; captain?: boolean }
type Squad = { name: string; logo?: string; players: Player[] }
type Props = {
  presentation?: ReactNode
  title: string
  phase: string
  live: boolean
  waiting?: string[]
  score?: string
  seriesLabel?: string
  blue: Squad
  red: Squad
}

export function Insignia({ red, logo }: { red: boolean; logo?: string }) {
  const [failed, setFailed] = useState('')
  if (logo && logo !== failed && /^https?:\/\//i.test(logo))
    return <img className="arena-mark" alt="" referrerPolicy="no-referrer" src={logo} onError={() => setFailed(logo)} />
  return <SideMark side={red ? 'red' : 'blue'} className="arena-mark" />
}

export function RoomStage({ presentation, title, phase, score, live, blue, red, waiting, seriesLabel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [take, setTake] = useState(0)
  const [dock, setDock] = useState<HTMLElement | null>(null)
  function show() {
    const node = dialog.current!
    node.showModal()
    setTake(n => n + 1)
    void node.requestFullscreen?.().catch(() => {}) // The modal also works on mobile Safari.
  }
  function duel(expanded: boolean) {
    return <div className="arena-duel">
      {[blue, red].map((s, i) => <div className="arena-side" key={i}>
        <div className="arena-identity"><Insignia red={i === 1} logo={s.logo} />
          <div><span>{i ? 'Bên đỏ' : 'Bên xanh'}</span><strong>{s.name}</strong></div>
        </div>
        {expanded && !waiting && <ol>{s.players.map((p, index) =>
          <li key={index} style={{ '--slot': index } as CSSProperties}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            {p.avatar ? <img src={p.avatar} alt="" /> : <i aria-hidden>{p.name.slice(0, 2)}</i>}
            <b>{p.name}</b>{p.captain && <Crown size={18} aria-label="Đội trưởng" />}
            {p.detail && <em>{p.detail}</em>}
          </li>)}
          {!s.players.length && <li>Chờ xếp đội</li>}
        </ol>}
      </div>)}
      <div className="arena-center"><span data-live={live}>{phase}</span><b key={score}>{score ?? 'VS'}</b>
        {seriesLabel && <small>{seriesLabel}</small>}
        {!expanded && presentation}
      </div>
    </div>
  }
  return <StageDock value={dock}>
    <div className="room-arena arena-preview" data-playing={live}>
      {duel(false)}
      {presentation === undefined ? <button type="button" onClick={show} aria-label="Trình chiếu tại chỗ" title="Trình chiếu tại chỗ"><MonitorPlay size={16}/></button> : null}
    </div>
    <div ref={setDock} className="col-span-full min-w-0 empty:hidden" />
    {presentation === undefined && <dialog ref={dialog} aria-label="Trình chiếu đội hình" className="room-arena arena-screen"
      onClose={() => { if (document.fullscreenElement === dialog.current) void document.exitFullscreen() }}>
      {take > 0 && <div className="arena-show" key={take}>
        <div className="arena-heading"><span>CUSTOMAOV / 5V5</span><h2>{title}</h2></div>
        {duel(true)}
        {waiting && <div className="arena-queue">
          <strong>Chờ chia đội · {waiting.length}/10</strong>
          <ol>{waiting.map((name, i) => <li key={i}>{name}</li>)}</ol>
        </div>}
        <div className="arena-actions">
          <button type="button" onClick={() => setTake(n => n + 1)}><RotateCcw size={16}/> Phát lại</button>
          <button type="button" onClick={() => dialog.current?.close()}><X size={16}/> Thoát</button>
        </div>
      </div>}
    </dialog>}
  </StageDock>
}
