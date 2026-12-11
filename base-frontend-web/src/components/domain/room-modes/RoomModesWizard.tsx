import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AppContext'
import { currentUser } from '../../../api'
import { createRoomV2, roomModesIsDemo } from '../../../api/roomModes'
import { communityPersona } from '../../../api/community'
import type { RoomV2Config } from '../../../api/roomModesTypes'
import { PageHeader } from '../../layout/PageHeader'
import { Button } from '../../ui/Button'
import { cn } from '../../../lib/cn'

const field='mt-2 w-full rounded-btn border border-line-strong bg-surface-2 p-3 text-base text-fg focus-visible:outline-gold'
/** Decision B3: the Room is created with defaults (Từng ván, Vui vẻ, Ngẫu nhiên); the Host confirms the format inside the Room. */
export function RoomModesWizard() {
  const { user, role, canOrganize, canCreateRoom }=useAuth(), navigate=useNavigate()
  const [name,setName]=useState(''),[access,setAccess]=useState<RoomV2Config['access']>('private')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const command=useRef(crypto.randomUUID())
  const submit=async()=>{
    if(name.trim().length<3||name.trim().length>60){setError('Tên phòng cần từ 3 đến 60 ký tự.');return}
    if(!canCreateRoom){setError('Bạn chưa có quyền tạo phòng.');return}
    setBusy(true);setError('')
    try{
      // Mock: same acting account as the Room console ("Xem với tư cách" on Community).
      const id=await createRoomV2({id:roomModesIsDemo?communityPersona():user?.id??currentUser.id,role:role??'guest'},{name,roomMode:'NORMAL',bestOf:null,access,playStyle:'fun',splitTool:'random'},command.current,user?.displayName??currentUser.name)
      navigate(`/rooms/${id}`)
    }catch(e){setError(e instanceof Error?e.message:'Không thể tạo phòng.')}finally{setBusy(false)}
  }
  return <div className="min-w-0"><PageHeader title="Tạo phòng" description="Đặt tên và quyền riêng tư. Thể thức và mức độ chọn trong phòng, trước khi chia đội."/>
    {roomModesIsDemo&&<p className="mt-4 text-sm text-fg-muted">Dữ liệu thử nghiệm lưu trên trình duyệt, không ghi Supabase.</p>}
    <form className="mt-6 max-w-lg space-y-6 rounded-card border border-line bg-surface p-4 md:p-6" onSubmit={e=>{e.preventDefault();void submit()}}>
      <label className="block text-sm font-semibold">Tên phòng<input className={field} value={name} maxLength={60} placeholder="Ví dụ: Custom tối thứ 6" onChange={e=>{setName(e.target.value);setError('');command.current=crypto.randomUUID()}}/></label>
      <div role="radiogroup" aria-label="Quyền riêng tư" className="grid gap-2 sm:grid-cols-2">
        {([['private','Riêng tư','Chỉ người có link mời mới vào được.'],['public','Công khai',canOrganize?'Mọi người đều thấy và vào được.':'Chỉ quản trị viên mở được phòng công khai.']] as const).map(([key,label,desc])=>
          <button key={key} type="button" role="radio" aria-checked={access===key} disabled={key==='public'&&!canOrganize} onClick={()=>{setAccess(key);command.current=crypto.randomUUID()}}
            className={cn('grid gap-1 rounded-btn border p-3 text-left disabled:cursor-not-allowed disabled:opacity-60',access===key?'border-gold bg-gold-tint':'border-line-strong bg-surface-2 hover:bg-surface-3')}>
            <strong className={cn('text-sm',access===key&&'text-gold')}>{label}</strong><span className="text-xs text-fg-muted">{desc}</span>
          </button>)}
      </div>
      <p className="text-sm text-fg-muted">Bạn vào phòng với tư cách người chơi đầu tiên. Thể thức mặc định là Từng ván, đổi được trong phòng.</p>
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" size="lg" disabled={busy}>{busy?'Đang tạo…':'Tạo phòng'}</Button>
    </form></div>
}
