import { useEffect, useState } from 'react'
import { control, readSignal, scenes, type Op, type Scene, type Frame, type Signal, type Input } from '../api/broadcast'
import { Button } from '../components/ui/Button'
import { Insignia } from '../components/domain/RoomStage'
import { ArtBackdrop, type ArtPlacement } from '../components/domain/ArtBackdrop'
import { useAppConfig } from '../platform/store'

const sceneArt: Partial<Record<Scene, ArtPlacement>> = {
  wait: 'obs-wait',
  break: 'obs-break',
  champion: 'obs-champion',
}

const lanes: Record<string, string> = { top: 'Caesar', jungle: 'Rừng', mid: 'Giữa', adc: 'Rồng', support: 'Trợ thủ' }

const portraits: Record<string, string> = {
  airi: 'airi.jpg', alice: 'alice.png', allain: 'allain.jpg', aoi: 'aoi.jpg',
  bright: 'bright.jpg', butterfly: 'butterfly.jpg', dieuthuyen: 'dieu-thuyen.jpg',
  florentino: 'florentino.jpg', grakk: 'grakk.png', hayate: 'hayate.jpg', ignis: 'ignis.jpg',
  krixi: 'krixi.png', lauriel: 'lauriel.jpg', laville: 'laville.jpg', liliana: 'liliana.jpg',
  maloch: 'maloch.jpg', murad: 'murad.jpg', nakroth: 'nakroth.jpg', telannas: 'telannas.jpg',
  thane: 'thane.png', tulen: 'tulen.jpg', valhein: 'valhein.jpg', veres: 'veres.jpg',
  violet: 'violet.jpg', yena: 'yena.jpg', zata: 'zata.jpg', zip: 'zip.jpg',
}

const portraitUrls = import.meta.glob<string>([
  '../../asset/reference/*.{jpg,png}',
  '!../../asset/reference/*-splash.*',
  '!../../asset/reference/gear*.png',
], { eager: true, query: '?url', import: 'default' })

function HeroPortrait({ hero }: { hero?: string }) {
  const [failed, setFailed] = useState('')
  const key = hero?.normalize('NFD').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '')
  const src = key ? portraitUrls[`../../asset/reference/${portraits[key]}`] : undefined
  return src && src !== failed
    ? <img className="obs-portrait" alt="" src={src} onError={() => setFailed(src)} />
    : null
}

function OnAirTeams({ frame }: { frame: Frame }) {
  return <>
    <div className="broadcast-score">
      <b><Insignia red={false}/>{frame.a}</b>
      <strong key={frame.blue+'-'+frame.red}>{frame.blue} – {frame.red}</strong>
      <b>{frame.b}<Insignia red/></b>
    </div>
    {['lineup','live','win'].includes(frame.scene) &&
      <div className="broadcast-players">
        {['a','b'].map(side => <div key={side}>
          {frame.players.filter(p => p.side === side).map((p,i) =>
            <p key={i}>
              <HeroPortrait hero={p.hero} />
              <span>{p.name}</span>
              <small>{[p.lane && (lanes[p.lane] ?? p.lane), p.hero || 'Chưa chọn tướng'].filter(Boolean).join(' · ')}</small>
            </p>
          )}
        </div>)}
      </div>}
  </>
}

function Canvas({frame:f}:{frame:Frame}){
  const [page,setPage]=useState(0)
  const count=Math.max(1,Math.ceil(f.lines.length/8))
  const start=(page%count)*8
  useEffect(()=>{
    if(count===1)return
    const id=setInterval(()=>setPage(n=>(n+1)%count),8000)
    return ()=>clearInterval(id)
  },[count])
  const overlay=f.scene==='overlay'
  const art = sceneArt[f.scene]
  return <section className={'tq-signal tq-art-panel '+f.scene}>
    {art && <ArtBackdrop placement={art} />}
    {!overlay&&<header>{f.title} · BO{f.bo}{!!f.game&&' · Ván '+f.game}</header>}
    {!overlay&&<strong className="signal-title">{f.scene==='win'?(f.winner==='a'?f.a:f.b)+' thắng ván':scenes[f.scene]}</strong>}
    {f.lines.length
      ? <div className="broadcast-lines">{f.lines.slice(start,start+8).map((line,i)=><p key={i}>{line}</p>)}</div>
      : <OnAirTeams frame={f}/>}
  </section>
}
export function Source(){
  const [frame,set]=useState<Frame|null>(null)
  const {obs}=useAppConfig().settings
  useEffect(()=>{
    let generation=0,timer=0
    async function poll(version:number){
      const data=await readSignal(location.hash.slice(1)).catch(()=>null)
      if(version===generation){set(data);timer=window.setTimeout(()=>void poll(version),1500)}
    }
    function switchLink(){
      clearTimeout(timer)
      set(null)
      void poll(++generation)
    }
    switchLink()
    window.addEventListener('hashchange',switchLink)
    return ()=>{generation++;clearTimeout(timer);window.removeEventListener('hashchange',switchLink)}
  },[])
  if(!obs)return <main className="obs-source"><section className="tq-signal tq-art-panel wait"><ArtBackdrop placement="obs-wait"/><strong className="signal-title">Tạm dừng phát sóng</strong></section></main>
  return <main className="obs-source">{frame&&<Canvas key={frame.scene} frame={frame}/>}</main>
}
export function Studio({input}:{input:Input}){
  const [scene,choose]=useState<Scene>('wait'),[signal,set]=useState<Signal>()
  const [busy,lock]=useState(false),[error,fail]=useState('')
  async function run(op:Op,next=scene){
    if(busy)return
    if((op==='revoke'||op==='rotate')&&!confirm('Dừng phát và vô hiệu hóa liên kết cũ ngay?'))return
    lock(true);fail('');choose(next)
    try{set(await control(input,next,op,signal))}
    catch(e){set(undefined);fail(e instanceof Error?e.message:'Hãy tải lại.')}
    finally{lock(false)}
  }
  const url=signal?.link?location.origin+'/obs#'+signal.link:''
  return <details className="studio" onToggle={e=>{if(e.currentTarget.open)void run('preview')}}>
    <summary>Trình chiếu OBS · {signal?.live?scenes[signal.live.scene]:'Điều khiển'}</summary>
    <fieldset className="grid gap-3" disabled={busy}>
      <div className="flex flex-wrap gap-2">{(Object.keys(scenes) as Scene[]).filter(k=>input.cup||!['ranking','bracket','champion'].includes(k)).map(k=>
        <Button key={k} variant="outline" aria-pressed={k===scene} onClick={()=>void run('preview',k)}>{scenes[k]}</Button>)}</div>
      {error&&<p role="alert">{error}</p>}
      {signal&&<div className="grid gap-3 md:grid-cols-2">
        <div>Xem trước<div className="monitor">{signal.preview?<Canvas frame={signal.preview}/>: 'Chưa có dữ liệu phù hợp'}</div></div>
        <div>Đang phát<div className="monitor">{signal.live?<Canvas frame={signal.live}/>: 'Chưa phát'}</div></div>
      </div>}
      <p>Cảnh giữ nguyên cho tới khi bạn xác nhận phát bản mới. Nguồn dừng hiển thị khi tắt hoặc thu hồi.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={()=>void run('preview')}>Tải lại xem trước</Button>
        <Button disabled={!signal?.preview} onClick={()=>void run('publish')}>Xác nhận phát</Button>
        {url&&<>
          <Button variant="outline" onClick={()=>void run('off')}>Tắt sóng</Button>
          <Button variant="outline" onClick={()=>void run('rotate')}>Đổi liên kết</Button>
          <Button variant="outline" onClick={()=>void run('revoke')}>Thu hồi</Button>
          <a href={url} target="_blank" rel="noreferrer">Mở nguồn chỉ đọc</a>
          <input readOnly aria-label="URL nguồn OBS" value={url} onFocus={e=>e.target.select()}/>
        </>}
      </div>
    </fieldset>
  </details>
}
