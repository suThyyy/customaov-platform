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
import { FormatPicker, StylePicker } from './RoomFlowParts'
import { formatLabel, SPLIT_TOOLS, type Format, type SplitTool } from './roomFlow'

const field='mt-2 w-full rounded-btn border border-line-strong bg-surface-2 p-3 text-base text-fg focus-visible:outline-gold'
/** A valid server configuration is immediately playable. */
export function RoomModesWizard() {
  const { user, role, canOrganize }=useAuth(), navigate=useNavigate()
  const [name,setName]=useState(''),[access,setAccess]=useState<RoomV2Config['access']>('private')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const command=useRef(crypto.randomUUID())
  const [bo,format]=useState<Format>(null)
  const [style,play]=useState<RoomV2Config['playStyle']>('fun')
  const [tool,split]=useState<SplitTool>('random')
  const submit=async()=>{
    if(name.trim().length<3||name.trim().length>60){setError('Tên phòng cần từ 3 đến 60 ký tự.');return}
    if(!canOrganize){setError('Bạn cần quyền quản trị viên để tạo phòng.');return}
    setBusy(true);setError('')
    try{
      // Mock: same acting account as the Room console ("Xem với tư cách" on Community).
      const id=await createRoomV2({id:roomModesIsDemo?communityPersona():user?.id??currentUser.id,role:role??'guest'},{name,roomMode:bo?'COMPETITIVE':'NORMAL',bestOf:bo,access,playStyle:style,splitTool:tool},command.current,user?.displayName??currentUser.name)
      navigate(`/rooms/${id}`)
    }catch(e){setError(e instanceof Error?e.message:'Không thể tạo phòng.')}finally{setBusy(false)}
  }
  return <div className="creation-scene">
    <PageHeader art="room-create" title="Tạo phòng" description="Chọn quyền riêng tư và chỉnh luật trước khi chia đội."/>
    <div className="creation-fields">
    {roomModesIsDemo&&<p className="mt-4 text-sm text-fg-muted">Dữ liệu thử nghiệm lưu trên trình duyệt, không ghi Supabase.</p>}
    <form className="grid gap-4" onSubmit={e=>{e.preventDefault();if (!busy) void submit()}}>
      <label className="block text-sm font-semibold">Tên phòng<input className={field} value={name} maxLength={60} placeholder="Ví dụ: Custom tối thứ 6" onChange={e=>{setName(e.target.value);setError('');command.current=crypto.randomUUID()}}/></label>
      <div role="radiogroup" aria-label="Quyền riêng tư" className="grid gap-2 sm:grid-cols-2">
        {([['private','Riêng tư','Chỉ người có link mời mới vào được.'],['public','Công khai','Mọi người đều thấy và vào được.']] as const).map(([key,label,desc])=>
          <button key={key} type="button" role="radio" aria-checked={access===key} onClick={()=>{setAccess(key);command.current=crypto.randomUUID()}}
            className={cn('grid gap-1 rounded-btn border p-3 text-left',access===key?'border-gold bg-gold-tint':'border-line-strong bg-surface-2 hover:bg-surface-3')}>
            <strong className={cn('text-sm',access===key&&'text-gold')}>{label}</strong><span className="text-xs text-fg-muted">{desc}</span>
          </button>)}
      </div>
      <details onChangeCapture={()=>{command.current=crypto.randomUUID()}} onClickCapture={e=>{if((e.target as Element).closest('button'))command.current=crypto.randomUUID()}}>
        <summary>Luật chơi · {formatLabel(bo)} · {style==='fun'?'Vui vẻ':'Nghiêm túc'} · {SPLIT_TOOLS.find(t=>t.key===tool)?.label}</summary>
        <div className="grid gap-3">
          <strong>Thể thức</strong><FormatPicker value={bo} onChange={format}/>
          <strong>Lối chơi</strong><StylePicker value={style} onChange={play}/>
          <label>Cách chia đội<select className={field} value={tool} onChange={e=>split(e.target.value as SplitTool)}>
            {SPLIT_TOOLS.map(t=><option key={t.key} value={t.key}>{t.label}</option>)}
          </select></label>
        </div>
      </details>
      <p className="text-sm text-fg-muted">Bạn có suất đầu tiên. Chuyển mình xuống hàng chờ nếu chỉ điều hành.</p>
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" size="lg" disabled={busy}>{busy?'Đang tạo…':'Tạo phòng'}</Button>
    </form>
    </div>
  </div>
}
