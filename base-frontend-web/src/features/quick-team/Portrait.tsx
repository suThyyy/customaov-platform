import {useState} from 'react'
import rankSprite from '../../../asset/identity/it13.jpg'
import {rankGroupOf,type QuickPlayer} from './model'
const avatars = import.meta.glob<string>('../../../asset/avatar/chi-*.jpg', {
  eager: true, query: '?url', import: 'default',
})

export function Portrait({player}:{player:QuickPlayer}){
  const [failed,setFailed]=useState(false)
  const n=Number(player.id.split('-')[1])
  const id = String(2+(n*7)%40).padStart(2,'0')
  const src = avatars[`../../../asset/avatar/chi-${id}.jpg`]
  return src && !failed ? <img className="duelist" alt="" onError={()=>setFailed(true)} src={src}/> :
    <b className="duelist">{player.name.trim()[0]}</b>
}

// Original rank SVG files reference an external sprite, which img cannot load.
const sprites=import.meta.glob('../../../asset/rank/*.svg',{query:'?raw',import:'default',eager:true}) as Record<string,string>
export function RankIcon({id}:{id:string}){
  const svg=sprites['../../../asset/rank/'+(rankGroupOf(id)||id)+'.svg']
  const xy=svg?.match(/<image.*? x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/)
  return xy ? <svg aria-hidden width="24" height="24" viewBox="0 0 64 64" style={{clipPath:'polygon(50% 0,80% 19%,100% 19%,80% 60%,50% 100%,20% 60%,0 19%,20% 19%)'}}>
    <image href={rankSprite} x={xy[1]} y={xy[2]} width={xy[3]} height={xy[4]}/>
  </svg>:null
}
