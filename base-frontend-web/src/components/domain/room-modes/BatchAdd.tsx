import { useState } from 'react'
import { listCommunities, readCommunity } from '../../../api/community'
import type { CommunitySummary, CommunityMember } from '../../../api/communityTypes'
import type { RoomV2Action, RoomV2Actor } from '../../../api/roomModesTypes'
import { Button } from '../../ui/Button'

type People=Extract<RoomV2Action,{kind:'batch'}>['people']
export function BatchAdd({actor,event,disabled,submit}:{actor:RoomV2Actor;event?:string|null;disabled:boolean;submit:(people:People)=>Promise<boolean|undefined>}) {
  const [groups,setGroups]=useState<CommunitySummary[]>([])
  const [group,setGroup]=useState('')
  const [members,setMembers]=useState<CommunityMember[]>([])
  const [picked,pick]=useState<CommunityMember[]>([])
  const [query,search]=useState(''), [names,edit]=useState(''), [error,fail]=useState('')
  const [loading,load]=useState(false)
  const who={...actor,name:''}
  async function browse(id:string){
    setGroup(id); pick([]); setMembers([]); fail(''); load(true)
    try{
      if(!id){
        const mine=(await listCommunities(who)).filter(c=>c.my_role)
        setGroups(mine)
        if(!mine.length) fail('Bạn chưa tham gia cộng đồng nào.')
      }else{
        const c=await readCommunity(who,id)
        if(event&&!c.events.some(e=>e.id===event)) throw Error('Chọn cộng đồng tổ chức kèo này.')
        setMembers(c.members)
      }
    }catch(e){fail(e instanceof Error?e.message:'Không tải được thành viên.')}
    finally{load(false)}
  }
  const people:People=names.trim()?names.split(/\r?\n/).map(name=>({name:name.trim()})):[]
  people.push(...picked.map(m=>({name:m.display_name,userId:m.user_id,communityId:group})))
  return <details onToggle={e=>{if(e.currentTarget.open)void browse('')}}>
    <summary className="cursor-pointer py-3 text-sm text-team-blue-fg">Thêm nhiều khách hoặc thành viên</summary>
    <fieldset disabled={disabled||loading} className="grid gap-2 text-sm">
      <label className="grid gap-2">Khách nhập nhanh
        <textarea className="rounded-btn bg-surface-2 p-3" aria-label="Danh sách khách" placeholder="Mỗi dòng một khách" value={names} onChange={e=>edit(e.target.value)}/>
      </label>
      <strong className="mt-2">Tài khoản thành viên</strong>
      <select className="bg-surface-2 p-3" value={group} aria-label="Cộng đồng" onChange={e=>void browse(e.target.value)}>
        <option value="">Chọn cộng đồng</option>{groups.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {loading&&<p>Đang tải…</p>}{error&&<p role="alert">{error}</p>}
      {!!members.length&&<><input className="bg-surface-2 p-3" placeholder="Tìm tên hoặc biệt danh" aria-label="Tìm thành viên" value={query} onChange={e=>search(e.target.value)}/>
      <div className="max-h-56 overflow-auto">{members.filter(m=>(m.display_name+' '+m.handle).toLowerCase().includes(query.trim().toLowerCase())).map(m=>
        <label key={m.user_id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={picked.includes(m)} onChange={e=>pick(e.target.checked?[...picked,m]:picked.filter(x=>x!==m))}/>{m.display_name} · @{m.handle}</label>)}</div></>}
      <Button disabled={!people.length} onClick={async()=>{if(await submit(people)){edit('');pick([])}}}>Thêm trực tiếp ({people.length})</Button>
    </fieldset>
  </details>
}
