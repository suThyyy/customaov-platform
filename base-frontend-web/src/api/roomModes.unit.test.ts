import { beforeEach, expect, it, vi } from 'vitest'
import { commandRoomV2, createRoomV2, invitePreviewRoomV2, roomModesEnabled } from './roomModes'
import type { RoomV2Action } from './roomModesTypes'
const mocks=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('./source',()=>({DATA_SOURCE:'supabase'}))
vi.mock('./supabase/client',()=>({getSupabaseClient:()=>({rpc:mocks.rpc})}))
const actor={id:'owner',role:'admin'} as const
const caps={schema_version:2,lifecycle_contract_version:2,room_mode:null,game_roster_snapshots:true,v2_mutations_enabled:true,normal_enabled:true,between_game_preparation:true,immutable_results_enabled:true,hero_lane_timing:'post_start_until_result_confirmation',hero_lane_integration_ready:true,create_best_of:[1,3,5,7],planned_best_of:[1,3,5,7]}
beforeEach(()=>{vi.resetAllMocks();mocks.rpc.mockImplementation((name:string)=>Promise.resolve({error:null,data:name==='read_room_capabilities'?caps:{room_id:'room'}}))})
it('negotiates v2 and sends exact PostgreSQL named arguments for creation',async()=>{
  expect(await createRoomV2(actor,{name:'Phòng Local',roomMode:'NORMAL',bestOf:null,access:'private',playStyle:'fun',splitTool:'random'},'command')).toBe('room')
  expect(mocks.rpc).toHaveBeenLastCalledWith('create_room_v2',{p_command_id:'command',p_name:'Phòng Local',p_room_mode:'NORMAL',p_best_of:null,p_visibility:'private',p_style:'fun',p_mode:'random'})
})
it('does not silently create a legacy or Mock room on missing v2 capabilities',async()=>{
  mocks.rpc.mockResolvedValue({data:null,error:{code:'PGRST202',message:'read_room_capabilities missing'}})
  await expect(createRoomV2(actor,{name:'Phòng Local',roomMode:'NORMAL',bestOf:null,access:'private',playStyle:'fun',splitTool:'random'},'command')).rejects.toThrow('chưa bật')
  expect(mocks.rpc).toHaveBeenCalledTimes(1)
})
it.each([
 [{kind:'prepare'},'prepare_game_v2',{}],
 [{kind:'fifo'},'rotate_series_fifo_v2',{}],
 [{kind:'batch',people:[{name:'B'}]},'add_room_batch_v2',{p_people:[{name:'B'}]}],
 [{kind:'add',name:'A'},'add_room_player_v2',{p_display_name:'A'}],
 [{kind:'close'},'close_room_v2',{}],
 [{kind:'configure',playStyle:'fun',splitTool:'tier'},'configure_room_v2',{p_style:'fun',p_mode:'tier'}],
 [{kind:'kick',memberId:'m'},'kick_room_member_v2',{p_member_id:'m'}],
 [{kind:'fill',preparationId:'p',slot:3,memberId:'m'},'fill_preparation_slot_v2',{p_preparation_id:'p',p_slot:3,p_member_id:'m'}],
 [{kind:'swap',preparationId:'p',first:'x',second:'y'},'swap_preparation_players_v2',{p_preparation_id:'p',p_first:'x',p_second:'y'}],
 [{kind:'lineup',preparationId:'p',players:[]},'save_preparation_lineup_v2',{p_preparation_id:'p',p_players:[]}],
 [{kind:'start',preparationId:'p'},'start_game_v2',{p_preparation_id:'p'}],
 [{kind:'assign',gameId:'g',mode:'manual',players:[]},'assign_game_v2',{p_game_id:'g',p_mode:'manual',p_players:[]}],
 [{kind:'confirm',gameId:'g',matchId:'id',winner:'b',confirm:true},'confirm_game_result_v2',{p_game_id:'g',p_match_id:'id',p_winner:'b',p_confirm:true}],
 [{kind:'rotate',gameId:'g',action:'refresh'},'rotate_normal_match_v2',{p_completed_game_id:'g',p_action:'refresh'}],
 [{kind:'rotate',gameId:'g',action:'requeue'},'rotate_normal_match_v2',{p_completed_game_id:'g',p_action:'requeue'}],
 [{kind:'visibility',visibility:'public'},'set_room_visibility_v2',{p_visibility:'public'}],
 [{kind:'format',roomMode:'COMPETITIVE',bestOf:5},'set_room_format_v2',{p_room_mode:'COMPETITIVE',p_best_of:5}],
 [{kind:'upgrade',bestOf:7},'upgrade_series_best_of_v2',{p_best_of:7}],
 [{kind:'cancel',gameId:'g'},'cancel_game_v2',{p_game_id:'g'}],
 [{kind:'abort'},'abort_series_v2',{}],
 [{kind:'forfeit',loser:'b',reason:'AFK',confirm:true},'forfeit_series_v2',{p_loser:'b',p_reason:'AFK',p_confirm:true}],
 [{kind:'nextSeries',keepPlayers:true},'prepare_next_series_v2',{p_keep_players:true}],
 [{kind:'requeue',memberId:'m'},'requeue_room_member_v2',{p_member_id:'m'}],
 [{kind:'lobby',gameId:'g',code:'482913'},'set_game_lobby_code_v2',{p_game_id:'g',p_code:'482913'}],
] as const)('maps %j without changing command/version on retry',async(action,name,args)=>{
  await commandRoomV2(actor,'room',7,'cmd',action as RoomV2Action)
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(name,{p_room_id:'room',p_version:7,p_command_id:'cmd',...args})
})
it('surfaces conflicts in Vietnamese, never retries a changed request',async()=>{
  mocks.rpc.mockResolvedValue({data:null,error:{code:'40001',message:'stale'}})
  await expect(commandRoomV2(actor,'room',7,'cmd',{kind:'prepare'})).rejects.toThrow('vừa thay đổi')
  expect(mocks.rpc).toHaveBeenCalledTimes(1)
})
it('uses the receipt version after multiple queue triggers',async()=>{
  mocks.rpc.mockResolvedValue({data:{version:18},error:null})
  expect(await commandRoomV2(actor,'room',7,'cmd',{kind:'fifo'})).toBe(18)
})
it('keeps a paused v2 room on the v2 read contract instead of legacy UI',async()=>{
  mocks.rpc.mockResolvedValue({data:{...caps,v2_mutations_enabled:false,normal_enabled:false,between_game_preparation:false,hero_lane_integration_ready:false,create_best_of:[3,5,7]},error:null})
  expect(await roomModesEnabled('room')).toBe(true)
  expect(await roomModesEnabled()).toBe(false)
})
it('reads invite preview for guests and preserves 42501 / P0002 error codes',async()=>{
  const preview={room_id:'r1',room_name:'Kèo tối',room_mode:'COMPETITIVE',best_of:3,play_style:'tryhard',visibility:'private',status:'open',phase:'OPEN',host_name:'Minh',active_members:6,my_status:null}
  mocks.rpc.mockResolvedValueOnce({data:preview,error:null})
  expect(await invitePreviewRoomV2({id:'',role:'guest'},' INV-1 ')).toEqual(preview)
  expect(mocks.rpc).toHaveBeenLastCalledWith('read_room_invite_preview_v2',{p_invite_code:'INV-1'})

  mocks.rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'permission denied for function read_room_invite_preview_v2'}})
  await expect(invitePreviewRoomV2({id:'',role:'guest'},'INV-1')).rejects.toMatchObject({code:'42501'})

  mocks.rpc.mockResolvedValueOnce({data:null,error:{code:'P0002',message:'Room not found'}})
  await expect(invitePreviewRoomV2({id:'',role:'guest'},'BAD')).rejects.toMatchObject({code:'P0002',message:'Link mời không đúng hoặc đã hết hiệu lực.'})
})
