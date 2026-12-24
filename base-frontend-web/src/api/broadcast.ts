import { DATA_SOURCE } from './source'
import { getSupabaseClient } from './supabase/client'
import { teamName, type EventData } from '../competition/types'
import { platformMessage } from '../platform/errors'
export const scenes={wait:'Sắp bắt đầu',lineup:'Đội hình',live:'LIVE',win:'Thắng ván',bracket:'Nhánh đấu',ranking:'Bảng xếp hạng',champion:'Vô địch',break:'Tạm nghỉ',overlay:'Tỷ số trong suốt'}
export type Scene=keyof typeof scenes
type Side={name:string;players:{name:string;hero?:string|null;lane?:string|null}[]}
export type Input={room:string;title:string;bo:number;game:number;blue:number;red:number;a:Side;b:Side;winner?:string|null;playing:boolean;cup?:EventData}
type Player={name:string;side:string;hero?:string;lane?:string}
export type Frame=Pick<Input,'title'|'bo'|'game'|'blue'|'red'|'winner'>&{a:string;b:string;players:Player[];lines:string[];scene:Scene}
export type Signal={preview:Frame|null;live:Frame|null;revision:number;link:string|null}
export type Op='preview'|'rotate'|'revoke'|'off'|'publish'
export function project(input:Input,scene:Scene):Frame|null{
  const {title,bo,game,blue,red,winner,cup}=input
  const players=(['a','b'] as const).flatMap(side=>input[side].players.map(p=>({name:p.name,side,hero:p.hero??undefined,lane:p.lane??undefined})))
  let lines:string[]=[]
  if(scene==='live'&&!input.playing||scene==='win'&&!winner||scene==='lineup'&&!players.length)return null
  if(scene==='bracket'||scene==='ranking'||scene==='champion'){
    if(!cup)return null
    if(scene==='bracket')lines=cup.matches.map(m=>[m.node_id,teamName(cup,m.team_a),m.score_a+' – '+m.score_b,teamName(cup,m.team_b)].join(' · '))
    if(scene==='ranking')lines=cup.standings.flatMap(g=>g.standing.rows.map(r=>'Bảng '+g.group+' · '+teamName(cup,r.team_id)+' · '+r.points+' điểm'))
    if(scene==='champion'&&cup.champion_team_id)lines=[teamName(cup,cup.champion_team_id)]
    if(!lines.length)return null
  }
  return {scene,title,bo,game,blue,red,winner,a:input.a.name,b:input.b.name,
    players:['lineup','live','win'].includes(scene)?players:[],lines}
}
const prefix='customaov.broadcast.'
export async function control(input:Input,scene:Scene,op:Op,previous?:Signal):Promise<Signal>{
  if(DATA_SOURCE==='supabase'){
    const {data,error}=await getSupabaseClient().rpc('control_broadcast',{p_room:input.room,p_scene:scene,p_op:op,p_revision:previous?.revision??0,p_expected:previous?.preview??null})
    if(error)throw Error(platformMessage(error)??'Không cập nhật được nguồn.Kiểm tra quyền, phiên bản máy chủ và tải lại xem trước.')
    return data
  }
  if(DATA_SOURCE!=='mock')throw Error('Nguồn dữ liệu không hợp lệ.')
  if(op==='publish'&&!(await import('../mocks/platformAdmin')).broadcastOnDemo())throw Error(platformMessage('feature_off')!)
  function apply(){
    const key=prefix+input.room
    const state:Signal=JSON.parse(localStorage.getItem(key)??'null')??{revision:0,link:null,live:null}
    state.preview=project(input,scene)
    if(op==='preview')return state
    if(previous?.revision!==state.revision||op==='publish'&&(!state.preview||JSON.stringify(previous.preview)!==JSON.stringify(state.preview)))throw Error('Dữ liệu đã đổi. Cần xem trước lại.')
    state.revision++
    state.live=op==='publish'?state.preview:null
    if(op==='revoke')state.link=null
    if(op==='rotate'||op==='publish'&&!state.link)state.link=crypto.randomUUID()
    localStorage.setItem(key,JSON.stringify({...state,preview:null}))
    return state
  }
  return navigator.locks?navigator.locks.request(prefix+input.room,apply):apply()
}
export async function readSignal(link:string):Promise<Frame|null>{
  if(!/^[0-9a-f-]{36}$/i.test(link))return null
  if(DATA_SOURCE==='mock'){
    if(!(await import('../mocks/platformAdmin')).broadcastOnDemo())return null
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
      const s:Signal=JSON.parse(localStorage.getItem(key)!)
      if(s.link===link)return s.live
    }
    return null
  }
  if(DATA_SOURCE!=='supabase')return null
  // Anonymous RPC, independent of the Host's Supabase auth storage.
  const key=import.meta.env.VITE_SUPABASE_ANON_KEY
  if(!key||!import.meta.env.VITE_SUPABASE_URL)return null
  const res=await fetch(import.meta.env.VITE_SUPABASE_URL+'/rest/v1/rpc/read_broadcast',{
    method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000),
    headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_link:link})})
  if(!res.ok)throw Error('Mất kết nối')
  return res.json()
}
