import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AppContext'
import { currentUser } from '../../../api'
import { createRoomV2, roomModesIsDemo } from '../../../api/roomModes'
import type { RoomV2Config } from '../../../api/roomModesTypes'
import { PageHeader } from '../../layout/PageHeader'
import { Button } from '../../ui/Button'

const field='mt-2 w-full rounded-btn border border-line-strong bg-surface-2 p-3 text-sm text-fg focus-visible:outline-gold'
export function RoomModesWizard() {
  const { user, role, canOrganize }=useAuth(), navigate=useNavigate()
  const [step,setStep]=useState(0), [error,setError]=useState(''), [busy,setBusy]=useState(false)
  const [config,setConfig]=useState<RoomV2Config>({name:'',roomMode:'NORMAL',bestOf:null,access:'private',playStyle:'fun',splitTool:'random'})
  const command=useRef(crypto.randomUUID())
  const update=<K extends keyof RoomV2Config>(key:K,value:RoomV2Config[K])=>{setConfig(c=>({...c,[key]:value}));command.current=crypto.randomUUID();setError('')}
  const submit=async()=>{
    if(config.name.trim().length<3 || config.name.trim().length>60) {setError('Tên phòng cần từ 3 đến 60 ký tự.');setStep(0);return}
    if(step<3){setStep(step+1);return}
    if(!canOrganize){setError('Bạn cần quyền quản trị viên để tạo phòng.');return}
    setBusy(true);setError('')
    try{const id=await createRoomV2({id:user?.id??currentUser.id,role:role??'guest'},config,command.current);navigate(`/rooms/${id}`)}
    catch(e){setError(e instanceof Error?e.message:'Không thể tạo phòng.')}finally{setBusy(false)}
  }
  return <div className="min-w-0"><PageHeader title="Tạo phòng Custom" description="Chọn chế độ phòng, cách chia đội và kiểm tra cấu hình."/>
    {roomModesIsDemo&&<p className="mt-4 text-sm text-fg-muted">Dữ liệu thử nghiệm lưu trên trình duyệt, không ghi Supabase.</p>}
    <form className="mt-6 space-y-6 rounded-card border border-line bg-surface p-4 md:p-6" onSubmit={e=>{e.preventDefault();void submit()}}>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Các bước tạo phòng">{['Phòng','Phong cách','Công cụ','Xem lại'].map((label,i)=><li key={label} aria-current={step===i?'step':undefined} className={step===i?'font-semibold text-gold':'text-fg-muted'}>{i+1}. {label}</li>)}</ol>
      {step===0&&<><h2 className="text-lg font-semibold">Thông tin phòng</h2><label className="block">Tên phòng<input className={field} value={config.name} maxLength={60} onChange={e=>update('name',e.target.value)}/></label>
        <label className="block">Chế độ phòng<select className={field} value={config.roomMode} onChange={e=>{const mode=e.target.value as RoomV2Config['roomMode'];setConfig(c=>({...c,roomMode:mode,bestOf:mode==='NORMAL'?null:3}));command.current=crypto.randomUUID()}}><option value="NORMAL">Thường — từng trận liên tục</option><option value="COMPETITIVE">Thi đấu — chuỗi BO</option></select></label>
        {config.roomMode==='COMPETITIVE'&&<label className="block">Thể thức<select className={field} value={config.bestOf??3} onChange={e=>update('bestOf',Number(e.target.value) as 1|3|5|7)}>{[1,3,5,7].map(n=><option key={n} value={n}>BO{n}</option>)}</select></label>}
        <label className="block">Hiển thị phòng<select className={field} value={config.access} onChange={e=>update('access',e.target.value as RoomV2Config['access'])}><option value="private">Riêng tư — liên kết mời</option><option value="public">Công khai</option></select></label>
        <p className="text-sm text-fg-muted">Thường: sau mỗi trận chọn Giữ hoặc Làm mới đội hình. Thi đấu: có thể chuẩn bị lại đội hình giữa các ván.</p></>}
      {step===1&&<><h2 className="text-lg font-semibold">Phong cách thi đấu</h2><label className="block">Phong cách<select className={field} value={config.playStyle} onChange={e=>update('playStyle',e.target.value as RoomV2Config['playStyle'])}><option value="fun">Vui vẻ</option><option value="tryhard">Nghiêm túc</option></select></label><p className="text-sm text-fg-muted">Phong cách không thay đổi chế độ phòng hoặc công cụ chia đội.</p></>}
      {step===2&&<><h2 className="text-lg font-semibold">Công cụ chia đội</h2><label className="block">Cách chia đội<select className={field} value={config.splitTool} onChange={e=>update('splitTool',e.target.value as RoomV2Config['splitTool'])}><option value="random">Ngẫu nhiên</option><option value="tier">Theo Tier</option><option value="rank">Theo Rank</option></select></label><p className="text-sm text-fg-muted">Tier/Rank yêu cầu nhập trình độ của đủ 10 người trước khi chia đội.</p></>}
      {step===3&&<><h2 className="text-lg font-semibold">Xem lại cấu hình</h2><dl className="space-y-3"><div><dt>Tên phòng</dt><dd className="font-semibold break-words">{config.name}</dd></div><div><dt>Chế độ</dt><dd>{config.roomMode==='NORMAL'?'Thường — mỗi trận độc lập':`Thi đấu — BO${config.bestOf}`}</dd></div><div><dt>Truy cập</dt><dd>{config.access==='public'?'Công khai':'Riêng tư'}</dd></div><div><dt>Chia đội</dt><dd>{config.splitTool==='random'?'Ngẫu nhiên':config.splitTool==='tier'?'Theo Tier':'Theo Rank'}</dd></div></dl><p className="text-sm text-fg-muted">Bắt đầu trận sẽ khóa đội hình. Tướng/Đường vẫn chỉnh được đến khi xác nhận Match ID và bên thắng.</p></>}
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <div className="flex justify-between gap-3"><Button type="button" variant="ghost" disabled={!step||busy} onClick={()=>setStep(step-1)}>Quay lại</Button><Button type="submit" disabled={busy}>{busy?'Đang tạo…':step===3?'Tạo phòng':'Tiếp tục'}</Button></div>
    </form></div>
}
