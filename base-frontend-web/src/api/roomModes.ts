import { DATA_SOURCE } from './source'
import { getSupabaseClient } from './supabase/client'
import { SupabaseAdapterError, throwSupabase } from './supabase/errors'
import { readRoomModesCapabilities } from './supabase/roomModesFoundation'
import { readHeroCatalog } from './supabase/series'
import { changeRoomModesDemo, createEventRoomDemo, createRoomModesDemo, createSampleRoomDemo, emptyRoomModesDemo, invitePreviewDemo, lobbyCodeDemo, participateRoomModesDemo, ROOM_DEMO_HEROES, roomModesHistory, type RoomModesDemo } from '../mocks/roomModes'
import { findRoom, SAMPLE_ROOM_IDS } from '../mocks/rooms'
import { platformMessage } from '../platform/errors'
import { visibleHeroes } from '../platform/store'
import type { RoomV2Action, RoomV2Actor, RoomV2Config, RoomV2Detail, RoomV2History, RoomV2InvitePreview, RoomV2LobbyCode, RoomV2State } from './roomModesTypes'

const KEY = 'customaov.room-modes-demo.v2'
const EVENT = 'customaov:room-modes'
function load(): RoomModesDemo {
  const raw = localStorage.getItem(KEY)
  if (!raw) return emptyRoomModesDemo()
  let data:RoomModesDemo
  try{data=JSON.parse(raw) as RoomModesDemo}catch{throw new Error('Dữ liệu phòng thử nghiệm bị hỏng. Hãy khôi phục bản lưu trước khi tiếp tục.')}
  if (!data.rooms || !data.history || !data.receipts) throw new Error('Dữ liệu phòng thử nghiệm không hợp lệ. Hãy khôi phục bản lưu trước khi tiếp tục.')
  return data
}
function save(store: RoomModesDemo) {
  localStorage.setItem(KEY, JSON.stringify(store))
  window.dispatchEvent(new Event(EVENT))
}
/** Mock only: the Super Admin demo works on the same store. */
export const roomDemoStore = { load, save, loadWithSamples: () => { SAMPLE_ROOM_IDS.forEach(hasDemoRoom); return load() } }
/** Same checks the server runs before any Room write, with the same Vietnamese messages. */
async function guard(check: (guards: typeof import('../mocks/platformAdmin')) => void): Promise<void> {
  try { check(await import('../mocks/platformAdmin')) } catch (e) { throw new Error(platformMessage(e) ?? (e as Error).message) }
}
/** Sample rooms are copied into the demo store on first visit. No event: this runs while the route renders. */
function hasDemoRoom(roomId: string): boolean {
  const store = load(), sample = SAMPLE_ROOM_IDS.has(roomId) ? findRoom(roomId) : undefined
  if (store.rooms[roomId]) return true
  if (!sample) return false
  localStorage.setItem(KEY, JSON.stringify(createSampleRoomDemo(store, sample)))
  return true
}
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) {
    const platform=platformMessage(error)
    if(platform)throw new Error(platform)
    if(error.code==='40001')throw new Error('Phòng vừa thay đổi. Hãy tải lại trạng thái rồi thao tác lại.')
    if(error.code==='42501')throw new Error('Bạn không còn quyền truy cập hoặc điều hành phòng này.')
    const raw=error.message??''
    if(raw.startsWith('Dòng ')) throw new Error(raw)
    if(error.code==='PGRST202') throw new Error('Máy chủ chưa hỗ trợ thao tác này.')
    if(/FINALIZED/.test(raw))throw new Error('Kết quả đã xác nhận; không thể thay đổi trận này.')
    if(/INVALID_PREPARATION|INVALID_PHASE/.test(raw))throw new Error('Đợt chuẩn bị hoặc trạng thái phòng đã thay đổi. Hãy tải lại.')
    if(/INVALID_GAME_STATE/.test(raw))throw new Error('Ván này không còn đang diễn ra. Hãy tải lại.')
    if(/INVALID_UPGRADE/.test(raw))throw new Error('Chỉ nâng lên BO cao hơn khi loạt đang diễn ra.')
    if(/Invalid lobby code/.test(raw))throw new Error('ID phòng chỉ gồm chữ và số, tối đa 20 ký tự.')
    if(/PAYLOAD_MISMATCH/.test(raw))throw new Error('Mã thao tác đã được sử dụng cho dữ liệu khác.')
    if(/capacity|full|50/i.test(raw))throw new Error('Hàng chờ đã đầy.')
    if(/23505/.test(error.code??''))throw new Error('Dữ liệu bị trùng. Kiểm tra Match ID và trạng thái phòng.')
    if(error.code==='P0001')throw new Error('Thao tác chưa hợp lệ. Kiểm tra đội hình 5v5, Tướng/Đường và trạng thái trận.')
    throwSupabase(error)
  }
  return data as T
}
/** Explicit Supabase capabilities preserve v1 compatibility. Never substitute demo data. */
export async function roomModesEnabled(roomId?: string): Promise<boolean> {
  if (DATA_SOURCE === 'mock') return roomId ? hasDemoRoom(roomId) : true
  const caps=await readRoomModesCapabilities(roomId)
  return roomId?caps.lifecycle_contract_version===2:caps.v2_mutations_enabled
}
export const roomModesIsDemo = DATA_SOURCE === 'mock'
/** Mock open_event_room: creates the event room in the Room demo store. */
export function createDemoEventRoom(plan: Parameters<typeof createEventRoomDemo>[1]): void { save(createEventRoomDemo(load(), plan)) }
/** Mock read of an event room for Community sessions: closed flag and confirmed games by user id. */
export function demoRoomOutcome(roomId: string): { closed: boolean; games: { game_no: number; winner: 'blue' | 'red'; blue: string[]; red: string[] }[] } | null {
  const store = load(), s = store.rooms[roomId]
  if (!s) return null
  const userOf = (memberId: string) => s.members.find(m => m.id === memberId)?.user_id ?? null
  const games = Object.values(store.history).filter(d => d.roster.room_id === roomId && d.game.winner && !(d.game as { cancelled_at?: string | null }).cancelled_at)
    .sort((a, b) => a.game.started_at.localeCompare(b.game.started_at))
    .map((d, i) => {
      const side = (team: 'a' | 'b') => d.roster.players.filter(p => p.team === team).map(p => userOf(p.member_id)).filter((id): id is string => Boolean(id))
      return { game_no: i + 1, winner: d.game.winner === 'a' ? 'blue' as const : 'red' as const, blue: side('a'), red: side('b') }
    })
  return { closed: s.room.status === 'closed', games }
}
export function demoRoomForInvite(invite:string):string|undefined {
  return DATA_SOURCE==='mock'?Object.values(load().rooms).find(s=>s.room.invite_code===invite)?.room.id:undefined
}
export function recentDemoRooms():RoomV2State['room'][] {return DATA_SOURCE==='mock'?Object.values(load().rooms).map(s=>s.room):[]}
export function demoRoomSummaries(viewerId:string):import('./types').Room[]{
  if(DATA_SOURCE!=='mock')return []
  return Object.values(load().rooms).map(s=>({id:s.room.id,title:s.room.room_name,thumbnail:'',host:{id:s.room.host_user_id,name:'Chủ phòng thử nghiệm',avatar:''},
    modeLabel:s.room.play_style==='fun'?'Fun':'Tryhard',visibility:s.room.visibility,capacity:50,playerCount:s.queue.filter(q=>['waiting','selected'].includes(q.status)).length,
    status:s.room.status==='closed'?'finished':s.room.phase_v2==='IN_GAME'?'live':'waiting',teams:{blue:[],red:[]},
    isMember:s.room.host_user_id===viewerId||s.members.some(m=>m.user_id===viewerId&&m.status==='active'),inviteCode:s.room.invite_code}))
}
export async function participateRoomV2(actor:RoomV2Actor,roomId:string,action:'join'|'leave'|'queue',name=''):Promise<void>{
  if(DATA_SOURCE==='mock'){
    await guard(g=>g.assertCanWrite(actor.id))
    const apply=()=>save(participateRoomModesDemo(load(),actor,roomId,action,name))
    if(navigator.locks)await navigator.locks.request(KEY,apply);else apply()
    return
  }
  if(action==='join'){
    const state=await readRoomV2(roomId)
    await rpc('join_open_room',{p_invite_code:state.room.invite_code,p_display_name:name})
    return
  }
  await rpc(action==='leave'?'leave_open_room':'continue_open_room_queue',{p_room_id:roomId})
}
/** Synchronous local decision avoids flashing a loader on existing Mock routes. */
export function localRoomModesEnabled(roomId?:string):boolean|null {
  if(DATA_SOURCE==='mock') {try{return roomId?hasDemoRoom(roomId):true}catch{return null}}
  return null
}
export async function createRoomV2(actor: RoomV2Actor, config: RoomV2Config, commandId: string, hostName?: string): Promise<string> {
  if (DATA_SOURCE === 'mock') {
    const apply=async()=>{
      if(!load().rooms[commandId])await guard(g=>g.assertCanCreateRoom(actor.id))
      save(createRoomModesDemo(load(),actor,config,commandId,hostName))
    }
    if(navigator.locks)await navigator.locks.request(KEY,apply);else await apply()
    return commandId
  }
  if (!await roomModesEnabled()) throw new Error('Backend chưa bật hợp đồng phòng v2.')
  const result = await rpc<{ room_id: string }>('create_room_v2', { p_command_id:commandId,p_name:config.name,p_room_mode:config.roomMode,
    p_best_of:config.bestOf,p_visibility:config.access,p_style:config.playStyle,p_mode:config.splitTool })
  return result.room_id
}
export async function readRoomV2(roomId: string): Promise<RoomV2State> {
  if (DATA_SOURCE === 'mock') {
    const s=load().rooms[roomId]; if (!s) throw new Error('Không tìm thấy phòng.')
    return s
  }
  return rpc('read_room_state_v2',{p_room_id:roomId})
}
export async function commandRoomV2(actor: RoomV2Actor, roomId: string, version: number, commandId: string, action: RoomV2Action): Promise<number> {
  if (DATA_SOURCE === 'mock') {
    // Serialize cross-tab read/modify/write when the browser provides Web Locks.
    const apply=async()=>{
      await guard(g=>g.assertCanWrite(actor.id,action.kind==='confirm'||action.kind==='forfeit'))
      const store=load()
      if(action.kind==='batch' && !store.receipts[roomId+':'+commandId]){
        const { readCommunity }=await import('./community')
        const event=store.rooms[roomId]?.room.community_event_id
        const groups=new Map<string,import('./communityTypes').CommunitySnapshot>()
        for(const [i,p] of action.people.entries()) if('userId' in p){
          const c=groups.get(p.communityId) ?? await readCommunity({...actor,name:''},p.communityId)
          groups.set(p.communityId,c)
          const member=c.members.find(m=>m.user_id===p.userId)
          if(!c.my_role || !member || (event && !c.events.some(e=>e.id===event)) || member.display_name!==p.name)
            throw Error('Dòng '+(i+1)+': Kiểm tra lại thành viên và cộng đồng của phòng.')
        }
      }
      save(changeRoomModesDemo(load(),actor,roomId,version,commandId,action))
    }
    if (navigator.locks) await navigator.locks.request(KEY,apply); else await apply()
    return version+1
  }
  const args: Record<string,unknown>={p_room_id:roomId,p_version:version,p_command_id:commandId}
  let name: string
  switch(action.kind) {
    case 'fifo': name='rotate_series_fifo_v2'; break
    case 'batch': name='add_room_batch_v2'; args.p_people=action.people; break
    case 'prepare': name='prepare_game_v2'; break
    case 'add': name='add_room_player_v2'; args.p_display_name=action.name; break
    case 'close': name='close_room_v2'; break
    case 'configure': name='configure_room_v2'; Object.assign(args,{p_style:action.playStyle,p_mode:action.splitTool}); break
    case 'kick': name='kick_room_member_v2'; args.p_member_id=action.memberId; break
    case 'fill': name='fill_preparation_slot_v2'; Object.assign(args,{p_preparation_id:action.preparationId,p_slot:action.slot,p_member_id:action.memberId}); break
    case 'swap': name='swap_preparation_players_v2'; Object.assign(args,{p_preparation_id:action.preparationId,p_first:action.first,p_second:action.second}); break
    case 'lineup': name='save_preparation_lineup_v2'; Object.assign(args,{p_preparation_id:action.preparationId,p_players:action.players}); break
    case 'start': name='start_game_v2'; args.p_preparation_id=action.preparationId; break
    case 'assign': name='assign_game_v2'; Object.assign(args,{p_game_id:action.gameId,p_mode:action.mode,p_players:action.players??null}); break
    case 'confirm': name='confirm_game_result_v2'; Object.assign(args,{p_game_id:action.gameId,p_match_id:action.matchId,p_winner:action.winner,p_confirm:action.confirm}); break
    case 'rotate': name='rotate_normal_match_v2'; Object.assign(args,{p_completed_game_id:action.gameId,p_action:action.action}); break
    case 'visibility': name='set_room_visibility_v2'; args.p_visibility=action.visibility; break
    case 'format': name='set_room_format_v2'; Object.assign(args,{p_room_mode:action.roomMode,p_best_of:action.bestOf}); break
    case 'upgrade': name='upgrade_series_best_of_v2'; args.p_best_of=action.bestOf; break
    case 'cancel': name='cancel_game_v2'; args.p_game_id=action.gameId; break
    case 'abort': name='abort_series_v2'; break
    case 'forfeit': name='forfeit_series_v2'; Object.assign(args,{p_loser:action.loser,p_reason:action.reason,p_confirm:action.confirm}); break
    case 'nextSeries': name='prepare_next_series_v2'; args.p_keep_players=action.keepPlayers; break
    case 'requeue': name='requeue_room_member_v2'; args.p_member_id=action.memberId; break
    case 'lobby': name='set_game_lobby_code_v2'; Object.assign(args,{p_game_id:action.gameId,p_code:action.code}); break
  }
  // queue_changed may increment the version once per ticket before room_v2_finish.
  return (await rpc<{version:number}>(name,args)).version
}
/** In-game room ID of one Game: only the Host and its ten players can read it (never part of Room state). */
export async function lobbyCodeRoomV2(actor: RoomV2Actor, gameId: string): Promise<RoomV2LobbyCode> {
  return DATA_SOURCE === 'mock' ? lobbyCodeDemo(load(),actor,gameId) : rpc('read_game_lobby_code_v2',{p_game_id:gameId})
}
/** Room summary for an invite link, before joining. Never exposes member list or user ids. */
export async function invitePreviewRoomV2(actor: RoomV2Actor, invite: string): Promise<RoomV2InvitePreview> {
  if (DATA_SOURCE === 'mock') return invitePreviewDemo(load(), actor, invite)
  const { data, error } = await getSupabaseClient().rpc('read_room_invite_preview_v2', { p_invite_code: invite.trim() })
  if (error) {
    const platform = platformMessage(error)
    if (platform) throw new SupabaseAdapterError(platform, error.code)
    if (error.code === '42501') throw new SupabaseAdapterError('Đăng nhập để xem thông tin và vào phòng.', '42501')
    if (error.code === 'P0002') throw new SupabaseAdapterError('Link mời không đúng hoặc đã hết hiệu lực.', 'P0002')
    if (error.code === 'PGRST202') throw new SupabaseAdapterError('Máy chủ chưa hỗ trợ xem trước lời mời.', 'PGRST202')
    throwSupabase(error)
  }
  if (!data) throw new SupabaseAdapterError('Link mời không đúng hoặc đã hết hiệu lực.', 'P0002')
  return data as RoomV2InvitePreview
}
export async function historyRoomV2(roomId: string): Promise<RoomV2History[]> {
  return DATA_SOURCE === 'mock' ? roomModesHistory(load(),roomId) : rpc('read_room_history_v2',{p_room_id:roomId,p_limit:50})
}
export async function detailGameV2(gameId: string): Promise<RoomV2Detail> {
  if (DATA_SOURCE !== 'mock') return rpc('read_game_detail_v2',{p_game_id:gameId})
  const store=load(), saved=store.history[gameId]
  if (saved) return saved
  const state=Object.values(store.rooms).find(s=>s.games.some(g=>g.id===gameId))
  const game=state?.games.find(g=>g.id===gameId)
  if (!state?.series || !game) throw new Error('Không tìm thấy trận.')
  return {game,series:state.series,roster:{game_id:gameId,room_id:state.room.id,source_version:2,snapshot_origin:'game_start_v2',players:state.gamePlayers.filter(p=>p.game_id===gameId)},provenance:'HOST_REPORTED',verification:'UNVERIFIED',revisions:[]}
}
export const heroesRoomV2=async():Promise<string[]>=>DATA_SOURCE==='mock' ? visibleHeroes(ROOM_DEMO_HEROES) : readHeroCatalog()
/** `changed` chỉ là true khi phòng thật sự có thay đổi, không phải lúc vừa kết nối hay có mạng lại. */
export function subscribeRoomV2(roomId: string, refresh:(changed?:boolean)=>void,connection?:(status:'connecting'|'connected'|'disconnected')=>void):()=>void {
  const reconnect=()=>refresh()
  const changed=()=>refresh(true)
  window.addEventListener('online',reconnect)
  if (DATA_SOURCE==='mock') {
    connection?.('connected')
    const storage=(event: StorageEvent)=>{if (event.key===KEY) changed()}
    window.addEventListener(EVENT,changed); window.addEventListener('storage',storage)
    return ()=>{window.removeEventListener(EVENT,changed);window.removeEventListener('storage',storage);window.removeEventListener('online',reconnect)}
  }
  const client=getSupabaseClient()
  const channel=client.channel(`room-v2:${roomId}:${crypto.randomUUID()}`).on('postgres_changes',{event:'UPDATE',schema:'public',table:'rooms',filter:`id=eq.${roomId}`},changed)
    .subscribe(status=>{if(status==='SUBSCRIBED'){connection?.('connected');refresh()}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status))connection?.('disconnected');else connection?.('connecting')})
  return ()=>{void client.removeChannel(channel);window.removeEventListener('online',reconnect)}
}
