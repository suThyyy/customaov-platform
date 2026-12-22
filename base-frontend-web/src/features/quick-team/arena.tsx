import {useRef,useState,useLayoutEffect} from 'react'
import {Volume2,VolumeX} from 'lucide-react'
import butterfly from '../../../asset/skins/03-Anh-trang/20-Butterfly-Ninh-Tan.jpg'
import tulen from '../../../asset/skins/03-Anh-trang/23-Tulen-Chi-Ton-Kiem-Tien.jpg'
import {animateArena} from './timeline'

const DEFAULT_ANIMATION_SPEED = 0.5
const BASE_DURATION_MS = 2850
const EFFECTIVE_DURATION_MS = BASE_DURATION_MS / DEFAULT_ANIMATION_SPEED

function usePreference(key:string,fallback:string){
  const [value,set]=useState(()=>{try{return localStorage.getItem(key)??fallback}catch{return fallback}})
  return [value,(next:string)=>{set(next);try{localStorage.setItem(key,next)}catch{/* private browsing */}}] as const
}

function sound(){
  try{
    const ctx=new AudioContext()
    return {
      close:()=>void ctx.close(),
      cue:(frequency:number,end:number,duration:number)=>{
        const osc=ctx.createOscillator(), gain=ctx.createGain(), now=ctx.currentTime
        osc.frequency.setValueAtTime(frequency,now)
        osc.frequency.exponentialRampToValueAtTime(end,now+duration)
        gain.gain.setValueAtTime(.045,now)
        gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
        osc.connect(gain).connect(ctx.destination)
        osc.start()
        osc.stop(now+duration)
      }
    }
  }catch{return null}
}

export function useReveal(){
  const root=useRef<HTMLDivElement>(null)
  const audio=useRef<ReturnType<typeof sound>>(null)
  const [speed,setSpeed]=usePreference('quick.speed',String(DEFAULT_ANIMATION_SPEED))
  const [volume,setVolume]=usePreference('quick.audio','off')
  const [running,setRunning]=useState(false)
  const skip=()=>setRunning(false)
  function start(){
    if(window.scrollY) window.scrollTo(0,0)
    if(running || !['1','0.5'].includes(speed) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !window.requestAnimationFrame) return
    if(volume==='on') audio.current=sound()
    setRunning(true)
  }
  useLayoutEffect(()=>{
    if(!running || !root.current)return
    const duration=BASE_DURATION_MS/Number(speed)
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')skip()}
    document.addEventListener('keydown',escape)
    const timer=setTimeout(skip,duration+100)
    let stop:(()=>void)|undefined
    try{stop=animateArena(root.current,duration,EFFECTIVE_DURATION_MS,skip,audio.current?.cue)}
    catch{skip()}
    return ()=>{
      stop?.()
      clearTimeout(timer)
      document.removeEventListener('keydown',escape)
      audio.current?.close()
      audio.current=null
    }
  },[running,speed])
  return {root,running,start,
    art:<div className="wall" aria-hidden>
      <img alt="" src={butterfly}/>
      <img alt="" src={tulen}/>
    </div>,
    settings:<div className="pace">
      <select aria-label="Tốc độ công bố" value={speed} onChange={e=>setSpeed(e.target.value)}>
        <option value="0.5">0.5×</option><option value="1">1×</option><option value="0">Tức thì</option>
      </select>
      <button aria-label="Âm thanh" aria-pressed={volume==='on'} onClick={()=>setVolume(volume==='on'?'off':'on')}>{volume==='on'?<Volume2/>:<VolumeX/>}</button>
    </div>,
    overlay:running && <><canvas aria-hidden/><button className="pace" onClick={skip}>Bỏ qua</button></>
  }
}
