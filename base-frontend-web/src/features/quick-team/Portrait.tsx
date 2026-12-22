import {useState} from 'react'
import {localArtReview} from '../../lib/localArtReview'
import {rankGroupOf,type QuickPlayer} from './model'
export function Portrait({player}:{player:QuickPlayer}){
  const [failed,setFailed]=useState(false)
  const n=Number(player.id.split('-')[1])
  return localArtReview && !failed ? <img className="duelist" alt="" onError={()=>setFailed(true)}
    src={'/asset/avatar/chi-'+String(2+(n*7)%40).padStart(2,'0')+'.jpg'}/> :
    <b className="duelist">{player.name.trim()[0]}</b>
}

// Original rank SVG files reference an external sprite, which img cannot load.
const sprites=import.meta.glob('../../../asset/rank/*.svg',{query:'?raw',import:'default',eager:true}) as Record<string,string>
export function RankIcon({id}:{id:string}){
  const svg=sprites['../../../asset/rank/'+(rankGroupOf(id)||id)+'.svg']
  const xy=svg?.match(/<image.*? x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/)
  return localArtReview && xy ? <svg aria-hidden width="24" height="24" viewBox="0 0 64 64" style={{clipPath:'polygon(50% 0,80% 19%,100% 19%,80% 60%,50% 100%,20% 60%,0 19%,20% 19%)'}}>
    <image href="/asset/identity/it13.jpg" x={xy[1]} y={xy[2]} width={xy[3]} height={xy[4]}/>
  </svg>:null
}
