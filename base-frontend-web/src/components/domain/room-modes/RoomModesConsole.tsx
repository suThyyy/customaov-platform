import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DEFAULT_BALANCE_LEVEL, splitTeams5v5 } from '@customaov/team-core'
import { currentUser } from '../../../api'
import { useAuth } from '../../../context/AppContext'
import { commandRoomV2, detailGameV2, heroesRoomV2, historyRoomV2, participateRoomV2, readRoomV2, roomModesIsDemo, subscribeRoomV2 } from '../../../api/roomModes'
import type { RoomV2Action, RoomV2Detail, RoomV2History, RoomV2State } from '../../../api/roomModesTypes'
import type { GameAssignment, GameLane, Side } from '../../../api/supabase/series'
import { PageHeader } from '../../layout/PageHeader'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { TeamReveal } from '../open-room/TeamReveal'

const input='w-full min-w-0 rounded-btn border border-line-strong bg-surface-2 p-2 text-sm text-fg focus-visible:outline-gold'
const phases:Record<RoomV2State['room']['phase_v2'],string>={OPEN:'Chờ chuẩn bị',PREPARING:'Đang chuẩn bị',IN_GAME:'Đang thi đấu',BETWEEN_GAMES:'Giữa các ván',MATCH_COMPLETE:'Trận đã kết thúc',SERIES_COMPLETE:'Chuỗi đã kết thúc',CLOSED:'Phòng đã đóng'}
const lanes:Record<GameLane,string>={top:'Đường trên',jungle:'Đi rừng',mid:'Đường giữa',adc:'Xạ thủ',support:'Trợ thủ'}
function Panel({title,children}:{title:string;children:ReactNode}){return <section className="min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 md:p-6"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>}

export function RoomModesConsole({roomId}:{roomId:string}) {
  const {user,role,canOrganize}=useAuth()
  const [state,setState]=useState<RoomV2State|null>(null),[history,setHistory]=useState<RoomV2History[]>([]),[detail,setDetail]=useState<RoomV2Detail|null>(null)
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[online,setOnline]=useState(navigator.onLine)
  const [refreshing,setRefreshing]=useState(true),[connection,setConnection]=useState<'connecting'|'connected'|'disconnected'>('connecting')
  const [name,setName]=useState(''),[first,setFirst]=useState(''),[second,setSecond]=useState(''),[slot,setSlot]=useState('1')
  const [scores,setScores]=useState<Record<string,string>>({}),[assignments,setAssignments]=useState<GameAssignment[]|null>(null),[heroes,setHeroes]=useState<string[]>([])
  const [matchId,setMatchId]=useState(''),[winner,setWinner]=useState<Side>('a'),[confirmed,setConfirmed]=useState(false)
  const [confirmation,setConfirmation]=useState<{message:string;action:RoomV2Action}|null>(null)
  const [leaveConfirm,setLeaveConfirm]=useState(false)
  const [params,setParams]=useSearchParams(),gameId=params.get('game')
  const activeGameId=state?.games.at(-1)?.id??''
  useEffect(()=>{setMatchId('');setWinner('a');setConfirmed(false);setAssignments(null)},[activeGameId])
  const generation=useRef(0),pending=useRef<{action:RoomV2Action;version:number;id:string}|null>(null)
  const actor={id:user?.id??currentUser.id,role:role??'guest' as const}
  const refresh=useCallback(async()=>{
    const token=++generation.current
    setRefreshing(true)
    try{const [s,h]=await Promise.all([readRoomV2(roomId),historyRoomV2(roomId)]);if(token===generation.current){setState(s);setHistory(h)}}
    catch(e){if(token===generation.current){setState(null);setHistory([]);setDetail(null);setError(e instanceof Error?e.message:'Không tải được phòng.')}}
    finally{if(token===generation.current)setRefreshing(false)}
  },[roomId])
  useEffect(()=>{const requestGeneration=generation;void refresh();const off=subscribeRoomV2(roomId,()=>{void refresh()},setConnection);const connection=()=>{setOnline(navigator.onLine);if(navigator.onLine)void refresh()};window.addEventListener('online',connection);window.addEventListener('offline',connection);void heroesRoomV2().then(setHeroes,e=>setError(String(e)));return()=>{requestGeneration.current++;off();window.removeEventListener('online',connection);window.removeEventListener('offline',connection)}},[roomId,refresh])
  useEffect(()=>{let active=true;setDetail(null);if(gameId)void detailGameV2(gameId).then(d=>{if(active&&d.roster.room_id===roomId)setDetail(d)},e=>{if(active)setError(e instanceof Error?e.message:'Không tải được trận.')});return()=>{active=false}},[gameId,roomId,state?.version])
  const closeConfirmation=useCallback(()=>setConfirmation(null),[])
  const closeLeave=useCallback(()=>setLeaveConfirm(false),[])
  const participate=async(action:'join'|'leave'|'queue')=>{
    setBusy(true);setError('')
    try{await participateRoomV2(actor,roomId,action,user?.displayName??currentUser.name);setLeaveConfirm(false);await refresh()}
    catch(e){setError(e instanceof Error?e.message:'Không thể thay đổi trạng thái tham gia.')}
    finally{setBusy(false)}
  }
  const run=async(action:RoomV2Action,retry=false)=>{
    if(!state||busy)return
    const request=retry?pending.current:{action,version:state.version,id:crypto.randomUUID()}
    if(!request)return
    pending.current=request;setBusy(true);setError('')
    try{await commandRoomV2(actor,roomId,request.version,request.id,request.action);pending.current=null;setConfirmation(null);setAssignments(null);await refresh()}
    catch(e){setError(e instanceof Error?e.message:'Không thể thực hiện thao tác.');await refresh()}
    finally{setBusy(false)}
  }
  const split=async()=>{
    if(!state?.preparation)return
    try{
      const entries=state.currentPlayers.map(p=>({id:p.member_id,score:Number(scores[p.member_id]??p.skill_score??'')}))
      if(state.room.allocation_mode!=='random'&&entries.some(p=>!Number.isFinite(p.score)||p.score<=0||p.score>=100000))throw new Error('Nhập điểm trình độ hợp lệ cho đủ 10 người.')
      const result=state.room.allocation_mode==='random'?splitTeams5v5(entries,{mode:'random'}):splitTeams5v5(entries,{mode:state.room.allocation_mode,balanceLevel:DEFAULT_BALANCE_LEVEL,scores:Object.fromEntries(entries.map(p=>[p.id,p.score])),getScoreKey:p=>p.id})
      const blue=new Set(result.teamA.map(p=>p.id))
      await run({kind:'lineup',preparationId:state.preparation.id,players:entries.map(p=>({member_id:p.id,team:blue.has(p.id)?'a':'b',skill_mode:state.room.allocation_mode,skill_value:state.room.allocation_mode==='random'?null:String(p.score),skill_score:state.room.allocation_mode==='random'?null:p.score}))})
    }catch(e){setError(e instanceof Error?e.message:'Không thể chia đội.')}
  }
  if(!state)return <div className="mt-6" role={error?'alert':'status'}>{error||'Đang tải phòng…'}{error&&<Button onClick={()=>void refresh()}>Thử lại</Button>}</div>
  const owner=canOrganize&&actor.id===state.room.host_user_id,open=state.room.status==='open',prep=state.preparation
  const game=state.games.at(-1),playing=state.room.phase_v2==='IN_GAME'&&game
  const showingGame=game&&state.room.phase_v2!=='PREPARING'
  const waiting=state.queue.filter(q=>q.status==='waiting').sort((a,b)=>a.queue_seq-b.queue_seq)
  const membership=state.members.find(m=>m.user_id===actor.id&&m.status==='active')
  const myQueue=state.queue.find(q=>q.member_id===membership?.id&&['waiting','selected'].includes(q.status))
  const vacantSlots=Array.from({length:10},(_,i)=>i+1).filter(n=>!state.currentPlayers.some(p=>p.slot===n))
  const vacantSlot=vacantSlots.includes(Number(slot))?Number(slot):vacantSlots[0]
  const memberName=(id:string)=>state.members.find(m=>m.id===id)?.display_name??id
  const roster=showingGame?state.gamePlayers.filter(p=>p.game_id===game.id):state.currentPlayers.map(p=>({...p,display_name:memberName(p.member_id)}))
  const draft=assignments??game?.assignments??[]
  const setAssignment=(id:string,patch:Partial<GameAssignment>)=>setAssignments(roster.map(p=>({member_id:p.member_id,hero:null,lane:null,...draft.find(a=>a.member_id===p.member_id),...(p.member_id===id?patch:{})})))
  const disabled=busy||!online||refreshing||connection!=='connected'
  return <div className="min-w-0 space-y-6"><PageHeader title={state.room.room_name} description={`${state.room.room_mode==='NORMAL'?'Thường':`Thi đấu BO${state.room.best_of}`} · ${phases[state.room.phase_v2]}`}/>
    <p className="text-sm text-fg-muted">{roomModesIsDemo?'Dữ liệu thử nghiệm trên trình duyệt. ':''}Phiên bản {state.version}. {owner?'Bạn là chủ phòng.':'Chỉ chủ phòng có quyền điều hành.'}</p>
    {!online&&<p role="status">Mất kết nối. Thao tác tạm khóa; kết nối lại sẽ tải trạng thái mới.</p>}
    {online&&connection!=='connected'&&<p role="status">Đang kết nối lại cập nhật phòng. Thao tác tạm khóa.</p>}
    {owner&&open&&<label className="block text-sm">Liên kết mời<input className={input} readOnly value={`${location.origin}/join/${state.room.invite_code}`} onFocus={e=>e.currentTarget.select()}/></label>}
    {open&&<Panel title="Tham gia phòng">{membership?<><p>{!online||refreshing||connection!=='connected'?'Đang xác nhận lại trạng thái hàng chờ…':myQueue?.status==='selected'?'Bạn đã được chọn vào đội hình.':myQueue?`Vị trí hàng chờ của bạn: ${waiting.findIndex(q=>q.id===myQueue.id)+1}/${waiting.length}`:'Bạn chưa có trong hàng chờ.'}</p><div className="flex flex-wrap gap-3">{!myQueue&&<Button variant="outline" disabled={disabled} onClick={()=>void participate('queue')}>Vào lại hàng chờ</Button>}<Button variant="ghost" disabled={disabled} onClick={()=>setLeaveConfirm(true)}>Rời phòng</Button></div></>:owner?<Button variant="outline" disabled={disabled} onClick={()=>void participate('join')}>Tham gia với tư cách người chơi</Button>:<p>Mở liên kết mời để tham gia hàng chờ.</p>}</Panel>}
    {error&&<div role="alert" className="space-y-2 text-danger"><p>{error}</p><Button variant="outline" onClick={()=>{pending.current=null;setError('');void refresh()}}>Tải lại trạng thái</Button>{pending.current&&<Button variant="outline" disabled={disabled} onClick={()=>void run(pending.current!.action,true)}>Thử lại thao tác vừa gửi</Button>}</div>}
    {owner&&open&&<Panel title="Điều hành phòng"><div className="flex flex-wrap gap-3">
      {['OPEN','BETWEEN_GAMES','SERIES_COMPLETE'].includes(state.room.phase_v2)&&<Button disabled={disabled} onClick={()=>void run({kind:'prepare'})}>{state.room.phase_v2==='BETWEEN_GAMES'?'Chuẩn bị ván tiếp':'Chuẩn bị đội hình'}</Button>}
      {prep?.state==='draft'&&<><Button variant="outline" disabled={disabled||state.currentPlayers.length!==10} onClick={()=>void split()}>Chia và lưu đội hình</Button><Button disabled={disabled||state.currentPlayers.length!==10||state.currentPlayers.some(p=>!p.team)} onClick={()=>void run({kind:'start',preparationId:prep.id})}>Bắt đầu trận</Button></>}
      {state.room.phase_v2==='MATCH_COMPLETE'&&game&&<><Button variant="outline" disabled={disabled} onClick={()=>void run({kind:'rotate',gameId:game.id,action:'keep'})}>Giữ đội hình</Button><Button variant="outline" disabled={disabled} onClick={()=>setConfirmation({message:'Làm mới sẽ loại membership của cả 10 người vừa chơi, kể cả chủ phòng nếu có tham gia. Quyền sở hữu phòng vẫn giữ nguyên. Người đang chờ được chọn FIFO; không tự bắt đầu trận.',action:{kind:'rotate',gameId:game.id,action:'refresh'}})}>Làm mới đội hình</Button></>}
      <Button variant="ghost" disabled={disabled||Boolean(state.series&&!state.series.complete)} onClick={()=>setConfirmation({message:'Đóng phòng vĩnh viễn? Lịch sử vẫn được giữ.',action:{kind:'close'}})}>Đóng phòng</Button>
    </div>{['OPEN','PREPARING'].includes(state.room.phase_v2)&&<div className="grid gap-3 sm:grid-cols-2"><label>Cách chia đội<select className={input} value={state.room.allocation_mode} disabled={disabled} onChange={e=>void run({kind:'configure',playStyle:state.room.play_style,splitTool:e.target.value as 'random'|'tier'|'rank'})}><option value="random">Ngẫu nhiên</option><option value="tier">Theo Tier</option><option value="rank">Theo Rank</option></select></label><label>Phong cách<select className={input} value={state.room.play_style} disabled={disabled} onChange={e=>void run({kind:'configure',playStyle:e.target.value as 'fun'|'tryhard',splitTool:state.room.allocation_mode})}><option value="fun">Vui vẻ</option><option value="tryhard">Nghiêm túc</option></select></label><p className="text-sm text-fg-muted">Đổi cách chia đội sẽ xóa bản chia đội chuẩn bị. Điểm chuỗi và snapshot các ván cũ giữ nguyên.</p></div>}</Panel>}
    <Panel title={showingGame?`Ván ${game.game_no} — ${game.ended_at?'Kết quả đã khóa':'Đội hình đã khóa'}`:`Đội hình chuẩn bị (${state.currentPlayers.length}/10)`}>
      {showingGame&&game.ended_at&&<p>Match ID: {game.match_id} · {game.winner==='a'?'Đội Xanh':'Đội Đỏ'} thắng · Chủ phòng khai báo, chưa xác minh.</p>}
      {state.series&&<p className="font-semibold">Đội Xanh {state.series.blue_wins} — {state.series.red_wins} Đội Đỏ · BO{state.series.best_of}</p>}
      {roster.length===0?<p className="text-fg-muted">Chưa có người được chọn.</p>:<TeamReveal revealKey={playing?`v2:${game.id}`:null} variant={state.room.allocation_mode==='random'?'roulette':'meteor'} title="Đội hình trận đấu" entries={roster.filter(p=>p.team).map(p=>({id:p.member_id,slot:p.slot,team:p.team as Side,primary:p.display_name,score:p.skill_score??0}))}>
        <div className="grid gap-4 md:grid-cols-2">{(['a','b',null] as const).map(team=>{const rows=roster.filter(p=>p.team===team);return rows.length>0&&<div key={String(team)} className="min-w-0 space-y-3"><h3 className="font-semibold">{team==='a'?'Đội Xanh':team==='b'?'Đội Đỏ':'Chưa chia đội'}</h3>{rows.map(p=><div key={p.member_id} className="space-y-2 rounded-btn border border-line p-3"><p className="break-words">{p.slot}. {p.display_name}</p>
          {owner&&prep&&!playing&&state.room.allocation_mode!=='random'&&<label className="block text-sm">Điểm {state.room.allocation_mode==='tier'?'Tier':'Rank'} — {p.display_name}<input className={input} type="number" min="1" max="99999" value={scores[p.member_id]??p.skill_score??''} onChange={e=>setScores(v=>({...v,[p.member_id]:e.target.value}))}/></label>}
          {playing&&(owner?<div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><label className="text-sm">Tướng — {p.display_name}<select className={input} value={draft.find(a=>a.member_id===p.member_id)?.hero??''} onChange={e=>setAssignment(p.member_id,{hero:e.target.value||null})}><option value="">Chưa chọn</option>{heroes.map(h=><option key={h}>{h}</option>)}</select></label><label className="text-sm">Đường — {p.display_name}<select className={input} value={draft.find(a=>a.member_id===p.member_id)?.lane??''} onChange={e=>setAssignment(p.member_id,{lane:(e.target.value||null) as GameLane|null})}><option value="">Chưa chọn</option>{Object.entries(lanes).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>:<p className="text-sm">{game.assignments.find(a=>a.member_id===p.member_id)?.hero??'Chưa chọn tướng'}</p>)}
          {showingGame&&game.ended_at&&<p className="text-sm text-fg-muted">{game.assignments.find(a=>a.member_id===p.member_id)?.hero??'Không chọn tướng'} · {game.assignments.find(a=>a.member_id===p.member_id)?.lane?lanes[game.assignments.find(a=>a.member_id===p.member_id)!.lane!]:'Không chọn đường'}</p>}
        </div>)}</div>})}</div>
      </TeamReveal>}
      {owner&&playing&&<div className="space-y-4"><p className="text-sm text-fg-muted">Tướng/Đường còn chỉnh được đến khi xác nhận kết quả. Lưu đủ 10 người hoặc xóa toàn bộ bản nháp.</p><div className="flex flex-wrap gap-3"><Button variant="outline" disabled={disabled||game.auto_generated} onClick={()=>void run({kind:'assign',gameId:game.id,mode:'automatic'})}>Tự động Tướng/Đường</Button><Button variant="outline" disabled={disabled} onClick={()=>void run({kind:'assign',gameId:game.id,mode:'manual',players:draft})}>Lưu Tướng/Đường</Button><Button variant="ghost" disabled={disabled} onClick={()=>void run({kind:'assign',gameId:game.id,mode:'manual',players:[]})}>Xóa bản nháp</Button></div>
        <form className="space-y-3 border-t border-line pt-4" onSubmit={e=>{e.preventDefault();setConfirmation({message:'Xác nhận kết quả sẽ khóa vĩnh viễn Match ID, bên thắng, Tướng/Đường và đội hình của ván này. Đây là kết quả do chủ phòng khai báo, chưa xác minh từ trò chơi.',action:{kind:'confirm',gameId:game.id,matchId,winner,confirm:confirmed}})}}>
          <label className="block">Match ID<input className={input} value={matchId} maxLength={128} required onChange={e=>setMatchId(e.target.value)}/></label><label className="block">Bên thắng<select className={input} value={winner} onChange={e=>setWinner(e.target.value as Side)}><option value="a">Đội Xanh</option><option value="b">Đội Đỏ</option></select></label><label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Tôi xác nhận thông tin kết quả chính xác.</label><Button type="submit" disabled={disabled||!confirmed||!matchId.trim()||assignments!==null}>Xác nhận kết quả</Button>{assignments!==null&&<p>Lưu hoặc xóa bản nháp Tướng/Đường trước khi xác nhận.</p>}
        </form></div>}
    </Panel>
    <Panel title={`Hàng chờ (${waiting.length})`}><ol className="space-y-2">{waiting.map((q,i)=><li key={q.id} className="break-words">{i+1}. {memberName(q.member_id)}</li>)}</ol>{!waiting.length&&<p>Chưa có người đang chờ.</p>}
      {owner&&open&&<><form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void run({kind:'add',name}).then(()=>setName(''))}}><label className="min-w-0 flex-1">Tên người chơi khách<input className={input} value={name} maxLength={40} onChange={e=>setName(e.target.value)}/></label><Button type="submit" variant="outline" disabled={disabled||!name.trim()}>Thêm vào hàng chờ</Button></form>
        <div className="grid gap-3 sm:grid-cols-2"><label>Người được chọn<select className={input} value={first} onChange={e=>setFirst(e.target.value)}><option value="">Chọn người</option>{state.currentPlayers.map(p=><option key={p.member_id} value={p.member_id}>{memberName(p.member_id)}</option>)}</select></label><label>Người đổi / thêm vào<select className={input} value={second} onChange={e=>setSecond(e.target.value)}><option value="">Chọn người</option>{[...state.currentPlayers.map(p=>p.member_id),...waiting.map(q=>q.member_id)].map(id=><option key={id} value={id}>{memberName(id)}</option>)}</select></label></div>
        <div className="flex flex-wrap items-end gap-3">{prep&&<><Button variant="outline" disabled={disabled||!first||!second||first===second} onClick={()=>void run({kind:'swap',preparationId:prep.id,first,second})}>Đổi chỗ</Button><label>Vị trí trống<select className={input} value={vacantSlot??''} onChange={e=>setSlot(e.target.value)}>{vacantSlots.map(n=><option key={n}>{n}</option>)}</select></label><Button variant="outline" disabled={disabled||!waiting.some(q=>q.member_id===second)||!vacantSlot} onClick={()=>void run({kind:'fill',preparationId:prep.id,memberId:second,slot:vacantSlot})}>Điền vị trí trống</Button></>}
          <Button variant="ghost" disabled={disabled||!second} onClick={()=>setConfirmation({message:`Mời ${memberName(second)} ra khỏi phòng? Không tự động thay thế người bị mời ra.`,action:{kind:'kick',memberId:second}})}>Mời người đã chọn ra</Button></div></>}
    </Panel>
    <Panel title="Lịch sử trận đấu"><p className="text-sm text-fg-muted">Chủ phòng khai báo · Chưa được xác minh từ trò chơi.</p>{!history.length&&<p>Chưa có trận đấu.</p>}<ul className="space-y-2">{history.map(g=><li key={g.id}><Button variant="ghost" onClick={()=>setParams({game:g.id})}>Chuỗi {g.round_no} · Ván {g.game_no} · {g.match_id??'Đang thi đấu'}{g.winner?` · ${g.winner==='a'?'Đội Xanh':'Đội Đỏ'} thắng`:''}</Button></li>)}</ul>
      {game&&!history.some(g=>g.id===game.id)&&<Button variant="outline" onClick={()=>setParams({game:game.id})}>Chi tiết ván hiện tại</Button>}
      {gameId&&<article className="space-y-3 border-t border-line pt-4"><h3 className="font-semibold">Chi tiết trận</h3>{detail?<><p>Ván {detail.game.game_no} · Match ID: {detail.game.match_id??'Chưa khai báo'} · {detail.game.ended_at?'Đã khóa kết quả':'Chưa xác nhận'}</p><ul className="space-y-2">{detail.roster.players.map(p=>{const a=detail.game.assignments.find(a=>a.member_id===p.member_id);return <li key={p.member_id}>{p.display_name} · {p.team==='a'?'Đội Xanh':'Đội Đỏ'} · {a?.hero??'Không chọn tướng'} · {a?.lane?lanes[a.lane]:'Không chọn đường'}</li>})}</ul><p>Nguồn đội hình: snapshot v{detail.roster.source_version}. Kết quả chủ phòng khai báo, chưa xác minh.</p></>:<p role="status">Đang tải chi tiết…</p>}<Button variant="ghost" onClick={()=>setParams({})}>Đóng chi tiết</Button></article>}
    </Panel>
    <Modal open={confirmation!==null} onClose={closeConfirmation} title="Xác nhận thao tác"><p className="mb-4 text-sm">{confirmation?.message}</p><div className="flex gap-3"><Button variant="ghost" onClick={closeConfirmation} disabled={busy}>Hủy</Button><Button variant="outline" disabled={disabled} onClick={()=>confirmation&&void run(confirmation.action)}>Xác nhận</Button></div></Modal>
    <Modal open={leaveConfirm} onClose={closeLeave} title="Rời khỏi phòng?"><p className="mb-4">Bạn sẽ rời membership và hàng chờ. Đội hình lịch sử được giữ nguyên; chủ phòng vẫn giữ quyền sở hữu.</p><Button variant="outline" disabled={disabled} onClick={()=>void participate('leave')}>Xác nhận rời phòng</Button></Modal>
  </div>
}
