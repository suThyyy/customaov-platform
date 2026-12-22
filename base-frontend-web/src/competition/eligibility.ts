import { DATA_SOURCE } from '../api'
import type { EventData } from './types'

// Deployment attestation only. v21 has no capability RPC. Never infer a
// frozen roster from locked_at alone (legacy START also sets it).
export const openingEnabled=DATA_SOURCE==='mock'||(DATA_SOURCE==='supabase'&&import.meta.env.VITE_VERIFIED_ROSTER_V21==='true')
export const pendingContract='Chưa xác minh khóa danh sách toàn giải trên máy chủ. Chỉ xem phòng.'
export function rosterErrors(t:EventData){
  const seen=new Set<string>()
  return t.registrations.filter(r=>r.status==='approved').flatMap(r=>{
    const issues:string[]=[]
    if(r.roster.length<5||r.roster.length>10)issues.push('cần 5–10 người')
    if(r.roster.filter(p=>p.account_id===r.captain_id).length!==1)issues.push('kiểm tra đội trưởng')
    for(const p of r.roster){
      if(seen.has(p.account_id))issues.push('trùng tuyển thủ')
      seen.add(p.account_id)
    }
    return issues.length?[r.team_name+' · '+issues.join(', ')]:[]
  })
}
