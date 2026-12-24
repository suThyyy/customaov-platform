import { useEffect, useRef, useState, type ReactNode } from 'react'
import { chibi } from '../../../presentation/model'
import { Avatar } from '../../ui/primitives'
import type { Stage } from './roomFlow'
import './roomV3.css'

function visibleCount(width:number, total:number) {
  return Math.min(total, Math.max(1, Math.floor((width - 56) / 84)))
}

export function Bench({ids, name, rank, phase, add, manage, drag, drop, avatar}: {
  ids:string[]; name:(id:string)=>string; rank:(id:string)=>string; phase:Stage
  add:ReactNode; manage?:(id:string)=>void; drag?:(id:string|null)=>void; drop?:(id:string)=>void
  avatar:(id:string)=>string|undefined
}) {
  const [expanded, expand] = useState(phase==='gather')
  const [query, search] = useState('')
  const strip = useRef<HTMLDivElement>(null)
  const [width, resize] = useState(480)
  useEffect(()=>{
    const node = strip.current
    if (!node || !window.ResizeObserver) return
    const observer = new ResizeObserver(([entry])=>resize(entry.contentRect.width))
    observer.observe(node)
    return ()=>observer.disconnect()
  },[])
  const count = visibleCount(width,ids.length)
  const more = ids.length-count
  const rows = (expanded ? ids : ids.slice(0,count)).map((id,index)=>({id,index}))
    .filter(({id})=>!expanded || name(id).toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="v3-bench" aria-label="Hàng chờ">
    <div className="v3-strip">
      <h2>Hàng chờ · {ids.length}</h2>
      <div ref={strip} className="min-w-0 flex-1">
        {!expanded && !!ids.length && <div className="v3-faces">
          {rows.map(({id,index})=><button type="button" key={id} title={name(id)}
            onClick={()=>expand(true)}><Avatar alt="" name={name(id)} src={avatar(id)||chibi(id)} size={44}/>
            <span>{index+1}. {name(id)}</span></button>)}
          {more>0 && <button type="button" onClick={()=>expand(true)}>+{more}</button>}
        </div>}
      </div>
      {add && <details className="v3-add"><summary>+ Thêm</summary><div>{add}</div></details>}
      {!!ids.length && <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Thu gọn':'Mở rộng'}</button>}
    </div>
    {expanded && !!ids.length && <>
      <input type="search" aria-label="Tìm người chờ" placeholder="Tìm người chờ" value={query} onChange={e=>search(e.target.value)}/>
      <ol aria-label="Danh sách hàng chờ">{rows.map(({id,index})=>
        <li key={id} value={index+1} draggable={!!drag} onDragStart={e=>{ e.dataTransfer.setData('text/plain','bench');drag?.(id) }}
          onDragEnd={()=>drag?.(null)} onDragOver={e=>{if(drop)e.preventDefault()}} onDrop={e=>{e.preventDefault();drop?.(id)}}>
          <span>#{index+1}</span><Avatar alt="" name={name(id)} src={avatar(id)||chibi(id)} size={44}/>
          <div className="min-w-0 flex-1"><b>{name(id)}</b>{rank(id) && <small className="block">{rank(id)}</small>}</div>
          {manage && <button type="button" aria-label={'Quản lý '+name(id)} onClick={()=>manage(id)}>•••</button>}
        </li>)}</ol>
      {!rows.length && <p>Không tìm thấy người chơi.</p>}
    </>}
  </section>
}
