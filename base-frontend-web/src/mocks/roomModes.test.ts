import { officialScore } from '../platform/forfeit'
import { describe, expect, it } from 'vitest'
import { changeRoomModesDemo, createEventRoomDemo, createRoomModesDemo, emptyRoomModesDemo, invitePreviewDemo, lobbyCodeDemo, participateRoomModesDemo, roomModesHistory } from './roomModes'
import type { RoomV2Action, RoomV2Actor, RoomV2Config } from '../api/roomModesTypes'
const owner:RoomV2Actor={id:'owner',role:'admin'}
const config:RoomV2Config={name:'Phòng kiểm thử',roomMode:'NORMAL',bestOf:null,access:'private',playStyle:'fun',splitTool:'random'}
function fixture(bo:1|3|5|7|null=null,count=12) {
  let store=createRoomModesDemo(emptyRoomModesDemo(),owner,{...config,roomMode:bo?'COMPETITIVE':'NORMAL',bestOf:bo},'room')
  const state=()=>store.rooms.room
  const act=(action:RoomV2Action)=>{store=changeRoomModesDemo(store,owner,'room',state().version,crypto.randomUUID(),action)}
  // The Host is created as the first member, so `count` includes them.
  for(let i=0;i<count-1;i++)act({kind:'add',name:`P${i}`})
  const prepare=()=>act({kind:'prepare'})
  const lineup=()=>act({kind:'lineup',preparationId:state().preparation!.id,players:state().currentPlayers.map((p,i)=>({member_id:p.member_id,team:i<5?'a':'b',skill_mode:'random',skill_value:null,skill_score:null}))})
  const start=()=>{lineup();act({kind:'start',preparationId:state().preparation!.id});return state().games.at(-1)!}
  const confirm=()=>act({kind:'confirm',gameId:state().games.at(-1)!.id,matchId:crypto.randomUUID(),winner:'a',confirm:true})
  return {state,act,prepare,lineup,start,confirm,store:()=>store}
}
describe('Room Modes v2 Mock contract',()=>{
  it('lets a plain-member event host run the event room, but not a normal room',()=>{
    const plan={roomId:'ev-room',eventId:'ev-1',name:'Kèo tối thứ Sáu',hostId:'member',hostName:'Minh',format:'bo3' as const,players:[{user_id:'p1',name:'P1'},{user_id:'p2',name:'P2'}]}
    const store=createEventRoomDemo(emptyRoomModesDemo(),plan), s=store.rooms['ev-room']
    expect([s.room.room_mode,s.room.best_of,s.room.visibility,s.room.community_event_id]).toEqual(['COMPETITIVE',3,'private','ev-1'])
    expect(s.queue.map(q=>s.members.find(m=>m.id===q.member_id)!.user_id)).toEqual(['member','p1','p2'])
    const member:RoomV2Actor={id:'member',role:'user'}
    expect(changeRoomModesDemo(store,member,'ev-room',s.version,'c1',{kind:'visibility',visibility:'public'}).rooms['ev-room'].room.visibility).toBe('public')
    expect(()=>changeRoomModesDemo(store,{id:'p1',role:'user'},'ev-room',s.version,'c2',{kind:'visibility',visibility:'public'})).toThrow()
    const normal=createRoomModesDemo(emptyRoomModesDemo(),owner,config,'room')
    expect(()=>changeRoomModesDemo(normal,{id:'owner',role:'user'},'room',1,'c3',{kind:'visibility',visibility:'public'})).toThrow()
  })
  it.each([1,3,5,7] as const)('plays BO%i with immutable per-Game roster and clinch',bo=>{
    const f=fixture(bo), snapshots:string[]=[]
    for(let i=0;i<Math.floor(bo/2)+1;i++){
      f.prepare();const g=f.start();snapshots.push(JSON.stringify(f.state().gamePlayers.filter(p=>p.game_id===g.id)))
      f.act({kind:'assign',gameId:g.id,mode:'automatic'});f.confirm()
      expect(()=>f.act({kind:'assign',gameId:g.id,mode:'manual',players:[]})).toThrow()
      expect(()=>f.act({kind:'confirm',gameId:g.id,matchId:'correction',winner:'b',confirm:true})).toThrow()
    }
    expect(f.state().series?.complete).toBe(true)
    expect(f.state().series?.blue_wins).toBe(Math.floor(bo/2)+1)
    f.state().games.forEach((g,i)=>expect(JSON.stringify(f.state().gamePlayers.filter(p=>p.game_id===g.id))).toBe(snapshots[i]))
    expect(roomModesHistory(f.store(),'room')).toHaveLength(snapshots.length)
  })
  it.each([0,7,10,20])('refresh removes ten memberships, preserves history, selects FIFO with %i Waiting',waiting=>{
    const f=fixture(null,10+waiting);f.prepare();const g=f.start();f.confirm()
    const old=f.state().gamePlayers.map(p=>p.member_id),before=JSON.stringify(f.store().history[g.id])
    f.act({kind:'rotate',gameId:g.id,action:'refresh'})
    expect(f.state().currentPlayers).toHaveLength(Math.min(10,waiting))
    expect(f.state().members.filter(m=>old.includes(m.id)&&m.status==='active')).toHaveLength(0)
    expect(JSON.stringify(f.store().history[g.id])).toBe(before)
    expect(f.state().room.phase_v2).toBe('PREPARING')
    expect(f.state().room.host_user_id).toBe('owner')
    expect(()=>f.act({kind:'rotate',gameId:g.id,action:'refresh'})).toThrow()
  })
  it('keep preserves eligible roster and leaves kicked vacancies unfilled',()=>{
    const f=fixture();f.prepare();const g=f.start();f.confirm();const removed=f.state().gamePlayers.find(p=>f.state().members.find(m=>m.id===p.member_id)?.user_id!==owner.id)!.member_id
    f.act({kind:'kick',memberId:removed});f.act({kind:'rotate',gameId:g.id,action:'keep'})
    expect(f.state().currentPlayers).toHaveLength(9)
    expect(()=>f.start()).toThrow()
  })
  it('swaps cross-team slots, then Selected/Waiting at capacity without moving other Waiting',()=>{
    const f=fixture(null,50);f.prepare();f.lineup();let s=f.state();const x=s.currentPlayers[0],y=s.currentPlayers[5]
    f.act({kind:'swap',preparationId:s.preparation!.id,first:x.member_id,second:y.member_id})
    expect(f.state().currentPlayers.find(p=>p.member_id===x.member_id)?.team).toBe('b')
    s=f.state();const waiting=s.queue.filter(q=>q.status==='waiting'),target=waiting[1].member_id
    f.act({kind:'swap',preparationId:s.preparation!.id,first:x.member_id,second:target})
    expect(f.state().queue.filter(q=>q.status==='waiting').map(q=>q.member_id)).toEqual([...waiting.filter(q=>q.member_id!==target).map(q=>q.member_id),x.member_id])
    f.act({kind:'start',preparationId:f.state().preparation!.id})
    f.act({kind:'assign',gameId:f.state().games[0].id,mode:'automatic'})
    expect(f.state().games[0].assignments).toHaveLength(10)
  })
  it('kick never automatically fills; explicit fill restores a slot',()=>{
    const f=fixture();f.prepare();const s=f.state();f.act({kind:'kick',memberId:s.currentPlayers[2].member_id})
    expect(f.state().currentPlayers).toHaveLength(9)
    f.act({kind:'fill',preparationId:s.preparation!.id,slot:3,memberId:s.queue.find(q=>q.status==='waiting')!.member_id})
    expect(f.state().currentPlayers).toHaveLength(10)
    f.start()
  })
  it.each(['user','admin','super_admin'] as const)('denies unrelated %s management',role=>{
    const f=fixture()
    expect(()=>changeRoomModesDemo(f.store(),{id:'other',role},'room',f.state().version,'cmd',{kind:'prepare'})).toThrow('quyền')
  })
  it('rejects stale version; receipt replay does not mutate twice or accept changed payload',()=>{
    const f=fixture(),s=f.state(),id='retry',action:RoomV2Action={kind:'add',name:'Retry'}
    const next=changeRoomModesDemo(f.store(),owner,'room',s.version,id,action)
    expect(changeRoomModesDemo(next,owner,'room',s.version,id,action)).toBe(next)
    expect(()=>changeRoomModesDemo(next,owner,'room',s.version,id,{kind:'prepare'})).toThrow()
    expect(()=>changeRoomModesDemo(next,owner,'room',s.version,'other',action)).toThrow('thay đổi')
  })
  it('invalid confirmation leaves Hero/Lane editable; successful confirmation locks it',()=>{
    const f=fixture();f.prepare();const g=f.start()
    expect(()=>f.act({kind:'confirm',gameId:g.id,matchId:'id',winner:'a',confirm:false})).toThrow()
    f.act({kind:'assign',gameId:g.id,mode:'automatic'})
    f.act({kind:'assign',gameId:g.id,mode:'manual',players:[]})
    f.confirm();expect(()=>f.act({kind:'assign',gameId:g.id,mode:'manual',players:[]})).toThrow()
  })
  it('creates the Host as first member and first in the queue',()=>{
    const s=createRoomModesDemo(emptyRoomModesDemo(),owner,config,'id','Suthy').rooms.id
    expect(s.members.map(m=>[m.user_id,m.display_name])).toEqual([['owner','Suthy']])
    expect(s.queue.map(q=>q.member_id)).toEqual([s.members[0].id])
  })
  it('accepts a blank Match ID and allows two Games without one',()=>{
    const f=fixture(3);f.prepare();let g=f.start()
    f.act({kind:'confirm',gameId:g.id,matchId:'  ',winner:'a',confirm:true})
    expect(f.state().games[0].match_id).toBeNull()
    f.prepare();g=f.start();f.act({kind:'confirm',gameId:g.id,matchId:'',winner:'b',confirm:true})
    expect([f.state().series?.blue_wins,f.state().series?.red_wins]).toEqual([1,1])
  })
  it.each([null,3,5,7] as const)('cancel at zero unlocks setup and retains the lineup for %s',bo=>{
    const f=fixture(bo);f.prepare();const g=f.start()
    const teams=JSON.stringify(f.state().gamePlayers.map(p=>[p.member_id,p.slot,p.team]))
    f.act({kind:'cancel',gameId:g.id})
    const s=f.state()
    expect([s.room.phase_v2,s.preparation?.planned_game_no,s.series?.blue_wins,s.series?.red_wins]).toEqual(['PREPARING',1,0,0])
    expect(JSON.stringify(s.currentPlayers.map(p=>[p.member_id,p.slot,p.team]))).toBe(teams)
    expect(roomModesHistory(f.store(),'room')).toHaveLength(0)
    expect(s.preparation?.series_id).toBeNull()
    f.act({kind:'format',roomMode:'COMPETITIVE',bestOf:5})
    f.act({kind:'configure',playStyle:'tryhard',splitTool:'random'})
    f.act({kind:'start',preparationId:s.preparation!.id})
    expect(f.state().series?.id).not.toBe(s.series?.id)
    expect(f.state().games.map(g=>g.game_no)).toEqual([1])
  })
  it.each([3,5,7] as const)('preserves a scored BO%s and can forfeit the leading team without fake games',bo=>{
    const f=fixture(bo)
    const forfeit={kind:'forfeit',loser:'a',reason:' AFK ',confirm:true} as const
    f.prepare();f.start();f.confirm()
    const id=f.state().series!.id
    expect(()=>f.act(forfeit)).toThrow()
    f.prepare();const g=f.start()
    expect(()=>f.act(forfeit)).toThrow()
    f.act({kind:'cancel',gameId:g.id})
    expect(f.state().preparation?.series_id).toBe(id)
    expect(()=>f.act({kind:'format',roomMode:'NORMAL',bestOf:null})).toThrow()
    expect(()=>f.act({...forfeit,reason:'  '})).toThrow()
    f.act(forfeit)
    expect(f.state().series).toMatchObject({complete:true,blue_wins:1,red_wins:0,forfeit_loser:'a'})
    expect(officialScore(f.state().series)).toEqual({a:1,b:(bo+1)/2})
    expect(f.state().room.phase_v2).toBe('SERIES_COMPLETE')
    expect(f.store().forfeits?.[id]).toMatchObject({reason:'AFK',actor:owner.id})
    expect(roomModesHistory(f.store(),'room')).toHaveLength(1)
    expect(()=>f.act(forfeit)).toThrow()
    f.act({kind:'nextSeries',keepPlayers:true})
    expect(f.state().currentPlayers).toHaveLength(10)
  })
  it('abort stops a BO between Games, then format and next Series restart with the same ten',()=>{
    const f=fixture(5);f.prepare();f.start();f.confirm()
    expect(()=>f.act({kind:'format',roomMode:'NORMAL',bestOf:null})).toThrow()
    f.act({kind:'abort'})
    let s=f.state()
    expect([s.room.phase_v2,s.series?.complete,s.series?.aborted,s.currentPlayers.length]).toEqual(['SERIES_COMPLETE',true,true,0])
    const played=s.gamePlayers.map(p=>[p.member_id,p.team])
    f.act({kind:'nextSeries',keepPlayers:true});s=f.state()
    expect(s.currentPlayers.map(p=>[p.member_id,p.team])).toEqual(played)
    expect(s.preparation?.series_id).toBeNull()
  })
  it('raises BO only upward while the Series runs, keeping the score',()=>{
    const f=fixture(3);f.prepare();f.start();f.confirm()
    expect(()=>f.act({kind:'upgrade',bestOf:3})).toThrow()
    f.act({kind:'upgrade',bestOf:5})
    expect([f.state().series?.best_of,f.state().room.best_of,f.state().series?.blue_wins]).toEqual([5,5,1])
    f.prepare();f.start();f.confirm();expect(f.state().series?.complete).toBe(false)
  })
  it('requeue before start fills the slot from the queue; requeue rotation lets the waiting play first',()=>{
    const f=fixture(null,14);f.prepare();let s=f.state()
    const moved=s.currentPlayers[3],firstWaiting=s.queue.find(q=>q.status==='waiting')!
    f.act({kind:'requeue',memberId:moved.member_id});s=f.state()
    expect(s.currentPlayers.find(p=>p.slot===moved.slot)?.member_id).toBe(firstWaiting.member_id)
    expect(s.queue.at(-1)?.member_id).toBe(moved.member_id)
    const g=f.start();f.confirm()
    const waiting=f.state().queue.filter(q=>q.status==='waiting').map(q=>q.member_id)
    f.act({kind:'rotate',gameId:g.id,action:'requeue'})
    expect(f.state().currentPlayers.slice(0,waiting.length).map(p=>p.member_id)).toEqual(waiting)
    expect(f.state().members.filter(m=>m.status==='active')).toHaveLength(14)
  })
  it('lobby code is readable by the Host and the ten players only, hidden after the Game ends',()=>{
    let f=fixture(3);f.prepare();let g=f.start()
    f.act({kind:'lobby',gameId:g.id,code:'482913'})
    expect(()=>f.act({kind:'lobby',gameId:g.id,code:'48 29'})).toThrow()
    expect(lobbyCodeDemo(f.store(),owner,g.id).code).toBe('482913')
    expect(JSON.stringify(f.state())).not.toContain('482913')
    expect(()=>lobbyCodeDemo(f.store(),{id:'stranger',role:'user'},g.id)).toThrow()
    f.confirm();expect(lobbyCodeDemo(f.store(),owner,g.id).code).toBeNull()
    f.prepare();g=f.start()
    expect(lobbyCodeDemo(f.store(),owner,g.id)).toEqual({game_id:g.id,code:null,previous_code:'482913'})
    f=fixture()
    const code=f.state().room.invite_code
    expect(invitePreviewDemo(f.store(),{id:'x',role:'user'},code)).toMatchObject({room_name:'Phòng kiểm thử',active_members:12,my_status:null})
    const guestPreview=invitePreviewDemo(f.store(),{id:owner.id,role:'guest'},code)
    expect(guestPreview).toMatchObject({room_name:'Phòng kiểm thử',host_name:'Chủ phòng',room_mode:'NORMAL',best_of:null,play_style:'fun',status:'open',active_members:12,my_status:null})
    expect(JSON.stringify(guestPreview)).not.toContain(owner.id)
    expect(JSON.stringify(guestPreview)).not.toContain('P0')
    expect(JSON.stringify(guestPreview)).not.toContain('482913')
    expect(()=>invitePreviewDemo(f.store(),{id:'',role:'guest'},'wrong-code')).toThrow('Link mời không đúng hoặc đã hết hiệu lực.')
    try{invitePreviewDemo(f.store(),{id:'',role:'guest'},'wrong-code')}catch(err){expect((err as {code?:string}).code).toBe('P0002')}
  })
  it('creation retry is idempotent and rejects changed configuration',()=>{
    const s=createRoomModesDemo(emptyRoomModesDemo(),owner,config,'id')
    expect(createRoomModesDemo(s,owner,config,'id')).toBe(s)
    expect(()=>createRoomModesDemo(s,owner,{...config,name:'Khác'},'id')).toThrow()
  })
  it('Host membership joins FIFO then is removed by NORMAL refresh without losing ownership',()=>{
    const f=fixture(null,10)
    let store=participateRoomModesDemo(f.store(),owner,'room','join','Host')
    const act=(a:RoomV2Action)=>{store=changeRoomModesDemo(store,owner,'room',store.rooms.room.version,crypto.randomUUID(),a)}
    act({kind:'prepare'});const s=store.rooms.room
    act({kind:'lineup',preparationId:s.preparation!.id,players:s.currentPlayers.map((p,i)=>({member_id:p.member_id,team:i<5?'a':'b',skill_mode:'random',skill_value:null,skill_score:null}))})
    act({kind:'start',preparationId:s.preparation!.id});const g=store.rooms.room.games[0]
    act({kind:'confirm',gameId:g.id,matchId:'host-match',winner:'a',confirm:true});act({kind:'rotate',gameId:g.id,action:'refresh'})
    expect(store.rooms.room.members.find(m=>m.user_id===owner.id)?.status).toBe('left')
    expect(store.rooms.room.room.host_user_id).toBe(owner.id)
  })
  it('join/continue are idempotent; leave removes selected slot only in preparation',()=>{
    const f=fixture(null,9),actor={id:'member',role:'user'} as const
    let store=participateRoomModesDemo(f.store(),actor,'room','join','Member')
    expect(participateRoomModesDemo(store,actor,'room','queue')).toBe(store)
    store=changeRoomModesDemo(store,owner,'room',store.rooms.room.version,'prepare',{kind:'prepare'})
    store=participateRoomModesDemo(store,actor,'room','leave')
    expect(store.rooms.room.currentPlayers).toHaveLength(9)
    expect(()=>participateRoomModesDemo(store,actor,'room','queue')).toThrow()
  })
  it('changing split mode clears preparation only, never the previous Game snapshot',()=>{
    const f=fixture();f.prepare();const g=f.start();f.confirm();f.act({kind:'rotate',gameId:g.id,action:'keep'})
    const frozen=JSON.stringify(f.state().gamePlayers)
    f.act({kind:'configure',playStyle:'tryhard',splitTool:'rank'})
    expect(f.state().currentPlayers.every(p=>p.team===null&&p.skill_score===null)).toBe(true)
    expect(JSON.stringify(f.state().gamePlayers)).toBe(frozen)
  })
})

it.each([0,4,10,17])('BO3 2–0 rotates %i waiting before starters without creating a game',waiting=>{
  const f=fixture(3,10+waiting),before=f.state()
  const ids=before.queue.map(q=>q.member_id)
  f.prepare();f.start();f.confirm()
  expect(()=>f.act({kind:'fifo'})).toThrow()
  f.prepare();f.start();f.confirm()
  expect(f.state().series).toMatchObject({blue_wins:2,red_wins:0,complete:true})
  f.act({kind:'fifo'})
  const order=ids.slice(10).concat(ids.slice(0,10))
  expect(f.state().currentPlayers.map(p=>p.member_id)).toEqual(order.slice(0,10))
  expect(f.state().queue.filter(q=>q.status==='waiting').map(q=>q.member_id)).toEqual(order.slice(10))
  expect(f.state().room.invite_code).toBe(before.room.invite_code)
  expect(f.state().games.length).toBe(2)
  f.start()
  expect(f.state().series).toMatchObject({blue_wins:0,red_wins:0})
  expect(Object.keys(f.store().history)).toHaveLength(2)
})
it('validates the whole batch and fills a neutral draft without splitting',()=>{
  const f=fixture(null,8)
  f.prepare()
  const p={name:'Minh',userId:'u',communityId:'arena'}
  expect(()=>f.act({kind:'batch',people:[p,p]})).toThrow('Dòng 2')
  expect(f.state().members).toHaveLength(8)
  f.act({kind:'batch',people:[p,{name:p.name}]})
  expect(f.state().members.slice(-2).map(m=>m.user_id)).toEqual(['u',null])
  for(const m of f.state().members.slice(-2)) f.act({kind:'fill',memberId:m.id,slot:f.state().currentPlayers.length+1,preparationId:f.state().preparation!.id})
  expect(f.state().currentPlayers.every(p=>p.team===null)).toBe(true)
  f.start()
})
