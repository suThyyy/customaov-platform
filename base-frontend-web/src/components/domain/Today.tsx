import { Link } from 'react-router-dom'
import { listCommunities, readCommunity } from '../../api/community'
import { useData } from '../../competition/useData'
import { matchLabel, teamName } from '../../competition/types'
import { useCommunityActor } from './community/useCommunity'

const date=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})
const clock=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})
export function Today(){
  const actor=useCommunityActor()
  const q=useData('today',async api=>{
    if(!actor)return []
    const [groups,cups]=await Promise.all([listCommunities(actor),api.events()])
    const jobs = [
      ...groups.filter(c=>c.my_role).map(c=>async ()=>{
        const group=await readCommunity(actor,c.id)
        return group.events.filter(e=>!e.room_id&&e.status==='scheduled'&&date.format(new Date(e.starts_at))===date.format(new Date()))
          .map(e=>({href:'/communities/'+c.id+'?event='+encodeURIComponent(e.id),name:e.name,status:clock.format(new Date(e.starts_at))+' · '+c.name}))
      }),
      ...cups.filter(c=>c.can_manage&&['READY','IN_PROGRESS'].includes(c.state)).map(c=>async ()=>{
        const cup=await api.detail(c.id)
        return cup.matches.filter(m=>!m.finalized_at&&!m.result_type&&m.team_a&&m.team_b)
          .map(m=>({href:'/tournaments/'+c.id+(m.room_id?'/rooms/'+m.room_id:'?view=schedule&match='+encodeURIComponent(m.node_id)),
            name:teamName(cup,m.team_a)+' – '+teamName(cup,m.team_b),status:matchLabel(m)+' · '+c.name+' · '+m.node_id.split(':').pop()}))
      })
    ]
    const tasks = []
    for (let i = 0; i < jobs.length; i += 3) {
      tasks.push(...await Promise.allSettled(jobs.slice(i, i+3).map(job => job())))
    }
    return tasks.flatMap(task=>task.status==='fulfilled'?task.value:[{href:'',name:'Không tải được một phần lịch',status:'Thử lại'}])
  },60000)
  if(!actor)return null
  return <section className="today">
    <h2>Kèo hôm nay và trận cần điều hành</h2>
    {q.error?<p role="alert">{q.error} <button onClick={q.reload}>Thử lại</button></p>:!q.data?<p>Đang tải lịch…</p>:!q.data.length?<Link to="/communities">Chưa có lịch mới · Xem cộng đồng</Link>:
      <div>{q.data.map((item,i)=>item.href
        ? <Link key={item.href+i} to={item.href}><strong>{item.name}</strong><small>{item.status}</small></Link>
        : <button key={i} onClick={q.reload}>{item.name} · {item.status}</button>)}</div>}
  </section>
}
