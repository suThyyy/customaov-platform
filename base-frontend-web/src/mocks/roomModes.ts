import type { RoomV2Action, RoomV2Actor, RoomV2Config, RoomV2Detail, RoomV2History, RoomV2InvitePreview, RoomV2LobbyCode, RoomV2State } from '../api/roomModesTypes'
import { roomFullTitle } from './rooms'
import type { Room } from './types'
import { visibleHeroes } from '../platform/store'

export const ROOM_DEMO_HEROES = ['Heino', 'Krixi', 'Yorn', 'Violet', 'Valhein', 'Alice', 'Thane', 'Mina', 'Zuka', 'Nakroth',
  'Omen', 'Florentino', 'Richter', 'Murad', 'Keera', 'Aoi', 'Liliana', 'Tulen', 'Hayate', 'Elsu', 'Gildur', 'Aya']
/** Lobby codes live outside Room state, like game_lobby_codes: only the Host and that Game's ten players read them. */
export interface RoomModesDemo { rooms: Record<string, RoomV2State>; history: Record<string, RoomV2Detail>; receipts: Record<string, { actor: string; payload: string }>
  forfeits?: Record<string, { actor: string; reason: string; at: string }>
  lobby?: Record<string, { room_id: string; code: string; updated_at: string }> }
export const emptyRoomModesDemo = (): RoomModesDemo => ({ rooms: {}, history: {}, receipts: {} })
const timestamp = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T
function organizer(actor: RoomV2Actor, state?: RoomV2State) {
  // A community event room is run by the event host, who may be a plain member (Community migration).
  const eventHost = Boolean(state?.room.community_event_id) && actor.role !== 'guest' && state?.room.host_user_id === actor.id
  if (!eventHost && (!['admin', 'super_admin'].includes(actor.role) || state && state.room.host_user_id !== actor.id)) throw new Error('Bạn không có quyền quản lý phòng này.')
}
/** open_event_room: private room hosted by the event host, RSVP'd members queued in order after the host. */
export function createEventRoomDemo(store: RoomModesDemo, plan: { roomId: string; eventId: string; name: string; hostId: string; hostName: string; format: 'single' | 'bo3' | 'bo5' | 'bo7'; players: { user_id: string; name: string }[] }): RoomModesDemo {
  if (store.rooms[plan.roomId]) return store
  const bestOf = plan.format === 'single' ? null : Number(plan.format.slice(2)) as 3 | 5 | 7
  const config: RoomV2Config = { name: plan.name.slice(0, 60).padEnd(3, '.'), roomMode: bestOf ? 'COMPETITIVE' : 'NORMAL', bestOf, access: 'private', playStyle: 'fun', splitTool: 'tier' }
  const next = createRoomModesDemo(store, { id: plan.hostId, role: 'admin' }, config, plan.roomId, plan.hostName)
  const s = next.rooms[plan.roomId], joined = timestamp()
  s.room.community_event_id = plan.eventId
  plan.players.forEach((p, i) => {
    const id = uuid()
    s.members.push({ id, room_id: plan.roomId, user_id: p.user_id, member_kind: 'account', display_name: p.name.slice(0, 40), status: 'active', joined_at: joined, left_at: null })
    s.queue.push({ id: uuid(), room_id: plan.roomId, member_id: id, queue_seq: i + 2, status: 'waiting', selected_round_no: null, joined_at: joined })
  })
  return next
}
export function createRoomModesDemo(store: RoomModesDemo, actor: RoomV2Actor, config: RoomV2Config, roomId: string, hostName = 'Chủ phòng'): RoomModesDemo {
  organizer(actor)
  if (config.name.trim().length < 3 || config.name.trim().length > 60 || !['NORMAL', 'COMPETITIVE'].includes(config.roomMode)
    || config.roomMode === 'NORMAL' && config.bestOf !== null || config.roomMode === 'COMPETITIVE' && ![1,3,5,7].includes(config.bestOf ?? 0)) throw new Error('Cấu hình phòng không hợp lệ.')
  const next = clone(store)
  const key=`${roomId}:create`, payload=JSON.stringify(config)
  if (next.rooms[roomId]) {
    if (next.receipts[key]?.actor===actor.id && next.receipts[key]?.payload===payload) return store
    throw new Error('Mã thao tác đã được sử dụng cho dữ liệu khác.')
  }
  next.receipts[key]={actor:actor.id,payload}
  next.rooms[roomId] = { room: { id: roomId, host_user_id: actor.id, room_name: config.name.trim(), invite_code: uuid(), room_mode: config.roomMode,
    lifecycle_contract_version: 2, phase_v2: 'OPEN', status: 'open', best_of: config.bestOf, visibility: config.access,
    play_style: config.playStyle, allocation_mode: config.splitTool, version: 1, current_round_no: 0 },
  version: 1, members: [], queue: [], currentPlayers: [], preparation: null, series: null, games: [], gamePlayers: [] }
  // The Host plays by default: first member and first in the queue (create_room_v2, migration 10).
  const hostMember = uuid(), joined = timestamp()
  next.rooms[roomId].members.push({ id: hostMember, room_id: roomId, user_id: actor.id, member_kind: 'account', display_name: hostName.trim().slice(0, 40) || 'Chủ phòng', status: 'active', joined_at: joined, left_at: null })
  next.rooms[roomId].queue.push({ id: uuid(), room_id: roomId, member_id: hostMember, queue_seq: 1, status: 'waiting', selected_round_no: null, joined_at: joined })
  return next
}
/** Opens a fixture Room (dashboard samples) in the current Room flow, with its players queued; `live` fixtures start game 1. */
export function createSampleRoomDemo(store: RoomModesDemo, room: Room): RoomModesDemo {
  if (store.rooms[room.id]) return store
  const host: RoomV2Actor = { id: room.host.id, role: 'admin' }
  const config: RoomV2Config = { name: roomFullTitle(room), roomMode: 'NORMAL', bestOf: null, access: room.visibility, playStyle: room.modeLabel === 'Tryhard' ? 'tryhard' : 'fun', splitTool: 'random' }
  let next = createRoomModesDemo(store, host, config, room.id, room.host.name)
  const s = next.rooms[room.id], joined = timestamp()
  const others = [...room.teams.blue, ...room.teams.red].filter(m => m.player.id !== host.id)
  others.forEach(({ player }, i) => {
    const id = uuid()
    s.members.push({ id, room_id: room.id, user_id: player.id, member_kind: 'account', display_name: player.name, status: 'active', joined_at: joined, left_at: null })
    s.queue.push({ id: uuid(), room_id: room.id, member_id: id, queue_seq: i + 2, status: 'waiting', selected_round_no: null, joined_at: joined })
  })
  if (room.status !== 'live') return next
  const send = (action: RoomV2Action) => { next = changeRoomModesDemo(next, host, room.id, next.rooms[room.id].version, uuid(), action) }
  send({ kind: 'prepare' })
  const preparationId = next.rooms[room.id].preparation!.id, blue = new Set(room.teams.blue.map(m => m.player.id))
  const userOf = (memberId: string) => s.members.find(m => m.id === memberId)?.user_id ?? ''
  send({ kind: 'lineup', preparationId, players: next.rooms[room.id].currentPlayers.map(p => ({ member_id: p.member_id, team: blue.has(userOf(p.member_id)) ? 'a' : 'b', skill_mode: 'random', skill_value: null, skill_score: null })) })
  send({ kind: 'start', preparationId })
  return next
}
export function changeRoomModesDemo(store: RoomModesDemo, actor: RoomV2Actor, roomId: string, expectedVersion: number, commandId: string, action: RoomV2Action): RoomModesDemo {
  const previous = store.rooms[roomId]
  if (!previous) throw new Error('Không tìm thấy phòng.')
  organizer(actor, previous)
  const key = `${roomId}:${commandId}`
  const payload = JSON.stringify({ expectedVersion, action })
  const receipt = store.receipts[key]
  if (receipt) {
    if (receipt.actor !== actor.id || receipt.payload !== payload) throw new Error('Mã thao tác đã được sử dụng cho dữ liệu khác.')
    return store
  }
  if (previous.version !== expectedVersion) throw new Error('Phòng vừa thay đổi. Hãy tải lại trước khi thao tác.')
  if (previous.room.status !== 'open') throw new Error('Phòng đã đóng.')
  const next = clone(store)
  const s = next.rooms[roomId]
  const active = (id: string) => s.members.find(m => m.id === id && m.status === 'active')
  const waiting = () => s.queue.filter(q => q.status === 'waiting' && active(q.member_id)).sort((a,b) => a.queue_seq-b.queue_seq)
  const enqueue = (memberId: string) => {
    if (s.queue.filter(q => ['waiting','selected'].includes(q.status)).length >= 50) throw new Error('Hàng chờ đã đầy.')
    const row = { id: uuid(), room_id: roomId, member_id: memberId, queue_seq: Math.max(0,...s.queue.map(q => q.queue_seq))+1, status: 'waiting' as const, selected_round_no: null, joined_at: timestamp() }
    s.queue.push(row); return row
  }
  const prepare = (keep: boolean) => {
    const last = s.games.at(-1)
    const ongoing = s.series && !s.series.complete
    if (!ongoing) s.room.current_round_no++
    s.preparation = { id: uuid(), room_id: roomId, series_id: ongoing ? s.series!.id : null, completed_game_id: last?.id ?? null,
      planned_game_no: ongoing ? (last?.game_no ?? 0)+1 : 1, state: 'draft', rotation: null }
    s.currentPlayers = []
    const picked = keep ? s.gamePlayers.filter(p => p.game_id === last?.id && active(p.member_id)) : []
    if (!keep) s.queue.forEach(q => { if (q.status === 'selected') q.status = 'played' })
    const choices = keep ? picked.map(p => ({ p, q: s.queue.find(q => q.member_id === p.member_id && ['waiting','selected'].includes(q.status)) ?? enqueue(p.member_id) }))
      : waiting().slice(0,10).map(q => ({ q, p: null }))
    choices.forEach(({q,p},i) => {
      q.status = 'selected'; q.selected_round_no = s.room.current_round_no
      s.currentPlayers.push({ room_id: roomId, round_no: s.room.current_round_no, member_id: q.member_id, queue_entry_id: q.id,
        slot: p?.slot ?? i+1, team: p?.team ?? null, skill_mode: p?.skill_mode === 'random' || p?.skill_mode === 'tier' || p?.skill_mode === 'rank' ? p.skill_mode : null,
        skill_value: p?.skill_value ?? null, skill_score: p?.skill_score ?? null, ready_state: 'pending', preparation_id: s.preparation!.id })
    })
    s.room.phase_v2 = 'PREPARING'
  }
  if(action.kind==='batch'){
    if(!action.people.length || action.people.length>50) throw Error('Cần từ 1 đến 50 người.')
    const seen=new Set<string>()
    const used=s.queue.filter(q=>q.status==='selected'||q.status==='waiting').length
    action.people.forEach((p,i)=>{
      const line='Dòng '+(i+1)+': '
      if(used+i>=50) throw Error(line+'Phòng đã đủ 50 người.')
      if(!p.name.trim() || [...p.name.trim()].length>40) throw Error(line+'Tên cần 1–40 ký tự.')
      if('userId' in p){
        if(!p.userId || seen.has(p.userId)||s.members.some(m=>m.user_id===p.userId&&m.status!=='left')) throw Error(line+'Đã có trong phòng hoặc đã bị xóa.')
        seen.add(p.userId)
      }
    })
    for(const p of action.people){
      const old='userId' in p && s.members.find(m=>m.user_id===p.userId)
      if(old){old.status='active'; old.left_at=null; old.display_name=p.name; enqueue(old.id); continue}
      const id=uuid()
      s.members.push({id,room_id:roomId,user_id:'userId' in p?p.userId:null,member_kind:'userId' in p?'account':'guest',display_name:p.name.trim(),status:'active',joined_at:timestamp(),left_at:null})
      enqueue(id)
    }
  } else if (action.kind === 'add') {
    if (!action.name.trim() || action.name.trim().length > 40) throw new Error('Tên người chơi cần từ 1 đến 40 ký tự.')
    const id = uuid()
    s.members.push({ id, room_id: roomId, user_id: null, member_kind: 'guest', display_name: action.name.trim(), status: 'active', joined_at: timestamp(), left_at: null })
    enqueue(id)
  } else if (action.kind === 'prepare') {
    if (!['OPEN','BETWEEN_GAMES','SERIES_COMPLETE'].includes(s.room.phase_v2)) throw new Error('Chưa thể chuẩn bị trận tiếp theo.')
    prepare(s.room.phase_v2 === 'BETWEEN_GAMES')
  } else if (action.kind === 'rotate' || action.kind==='fifo') {
    const gameId=action.kind==='fifo' ? s.games.filter(g=>!g.cancelled_at).at(-1)?.id : action.gameId
    const rotation=action.kind==='fifo'?'requeue':action.action
    if (action.kind==='fifo' ? s.room.phase_v2!=='SERIES_COMPLETE' || (s.series&&!s.series.complete) : s.room.room_mode !== 'NORMAL' || s.room.phase_v2 !== 'MATCH_COMPLETE' || s.games.at(-1)?.id !== gameId) throw new Error('Trận vừa hoàn tất đã thay đổi.')
    if (rotation === 'refresh') {
      const old = new Set(s.gamePlayers.filter(p => p.game_id === gameId).map(p => p.member_id))
      s.members.forEach(m => { if (old.has(m.id) && m.status === 'active') { m.status = 'left'; m.left_at = timestamp() } })
      s.queue.forEach(q => { if (old.has(q.member_id) && ['waiting','selected'].includes(q.status)) q.status = 'removed' })
    }
    if (rotation === 'requeue') {
      // Waiting players go first; the ten who played move to the back in slot order.
      const played = s.gamePlayers.filter(p => p.game_id === gameId).sort((a,b) => a.slot-b.slot).map(p => p.member_id)
      s.queue.forEach(q => { if (played.includes(q.member_id) && ['waiting','selected'].includes(q.status)) q.status = 'removed' })
      played.filter(id => active(id)).forEach(id => enqueue(id))
    }
    prepare(rotation === 'keep'); s.preparation!.rotation = rotation
  } else if (action.kind === 'kick') {
    const m = active(action.memberId)
    if (!m || m.user_id === s.room.host_user_id) throw new Error('Không thể mời người chơi này ra khỏi phòng.')
    m.status = 'kicked'; m.left_at = timestamp()
    s.queue.forEach(q => { if (q.member_id === m.id && ['waiting','selected'].includes(q.status)) q.status = 'removed' })
    if (s.room.phase_v2 === 'PREPARING') s.currentPlayers = s.currentPlayers.filter(p => p.member_id !== m.id)
  } else if (action.kind === 'configure') {
    if(!['OPEN','PREPARING'].includes(s.room.phase_v2)||!['fun','tryhard'].includes(action.playStyle)||!['random','tier','rank'].includes(action.splitTool))throw new Error('Chỉ đổi cấu hình trước khi bắt đầu trận.')
    if(s.room.allocation_mode!==action.splitTool)s.currentPlayers.forEach(p=>{p.team=null;p.skill_mode=null;p.skill_value=null;p.skill_score=null})
    s.room.play_style=action.playStyle;s.room.allocation_mode=action.splitTool
  } else if (action.kind === 'close') {
    if (s.series && !s.series.complete) throw new Error('Hoàn tất Series trước khi đóng phòng.')
    s.room.status = 'closed'; s.room.phase_v2 = 'CLOSED'
    if (s.preparation) s.preparation.state = 'discarded'
  } else if (action.kind === 'assign' || action.kind === 'confirm') {
    const game = s.games.find(g => g.id === action.gameId)
    if (!game || game.ended_at || s.room.phase_v2 !== 'IN_GAME') throw new Error('Kết quả đã xác nhận, không thể thay đổi.')
    const roster = s.gamePlayers.filter(p => p.game_id === game.id)
    if (action.kind === 'assign') {
      if (action.mode === 'automatic' && game.auto_generated) throw new Error('Đã tạo tự động cho trận này.')
      const lanes = ['top','jungle','mid','adc','support'] as const, heroes = visibleHeroes(ROOM_DEMO_HEROES)
      const rows = action.mode === 'automatic' ? (['a','b'] as const).flatMap(team => roster.filter(p => p.team === team).map((p,i) => ({ member_id: p.member_id, hero: heroes[i], lane: lanes[i] }))) : action.players ?? []
      const seen = new Set<string>(); const members = new Set<string>()
      for (const row of rows) {
        const p = roster.find(p => p.member_id === row.member_id)
        if (!p || members.has(row.member_id) || row.hero && !heroes.includes(row.hero) || row.lane && !lanes.includes(row.lane)) throw new Error('Phân công không hợp lệ.')
        members.add(row.member_id)
        for (const [field,value] of [['hero',row.hero],['lane',row.lane]]) if (value) {
          const id = `${p.team}:${field}:${value}`
          if (seen.has(id)) throw new Error('Tướng hoặc đường trùng trong đội.')
          seen.add(id)
        }
      }
      game.assignments = clone(rows); game.assignment_mode = action.mode; game.auto_generated ||= action.mode === 'automatic'
    } else {
      const matchId = action.matchId.trim() || null
      if (!action.confirm || (matchId?.length ?? 0) > 128 || !['a','b'].includes(action.winner)) throw new Error('Chọn bên thắng và đánh dấu xác nhận trước khi lưu.')
      if (matchId && Object.values(next.history).some(d => d.game.match_id === matchId)) throw new Error('Match ID đã được sử dụng.')
      if (game.assignments.length && (game.assignments.length !== 10 || game.assignments.some(p => !p.hero || !p.lane))) throw new Error('Hoàn tất hoặc xóa bản nháp Tướng/Đường trước khi kết thúc.')
      game.match_id = matchId; game.winner = action.winner; game.loser = action.winner === 'a' ? 'b' : 'a'; game.ended_at = timestamp()
      const series = s.series!
      if (action.winner === 'a') series.blue_wins++; else series.red_wins++
      series.complete = Math.max(series.blue_wins,series.red_wins) >= Math.floor(series.best_of/2)+1
      s.room.phase_v2 = !series.complete ? 'BETWEEN_GAMES' : s.room.room_mode === 'NORMAL' ? 'MATCH_COMPLETE' : 'SERIES_COMPLETE'
      next.history[game.id] = { game: clone(game), series: clone(series), roster: { game_id: game.id, room_id: roomId, source_version: 2, snapshot_origin: 'game_start_v2', players: clone(roster) },
        provenance: 'HOST_REPORTED', verification: 'UNVERIFIED', revisions: [{ id: 1, match_id: game.match_id, winner: game.winner, reported_at: game.ended_at, provenance: 'HOST_REPORTED', verification: 'UNVERIFIED' }] }
    }
  } else if (action.kind === 'visibility') {
    if (!['public','private'].includes(action.visibility)) throw new Error('Quyền riêng tư không hợp lệ.')
    s.room.visibility = action.visibility
  } else if (action.kind === 'format') {
    if (action.roomMode === 'NORMAL' ? action.bestOf !== null : action.roomMode !== 'COMPETITIVE' || ![1,3,5,7].includes(action.bestOf ?? 0)) throw new Error('Thể thức không hợp lệ.')
    if (s.series && !s.series.complete || !['OPEN','PREPARING','MATCH_COMPLETE','SERIES_COMPLETE'].includes(s.room.phase_v2)) throw new Error('Chỉ đổi thể thức khi không có loạt đang đấu.')
    let phase = s.room.phase_v2
    if (phase === 'MATCH_COMPLETE' && action.roomMode === 'COMPETITIVE') phase = 'SERIES_COMPLETE'
    else if (phase === 'SERIES_COMPLETE' && action.roomMode === 'NORMAL') phase = 'MATCH_COMPLETE'
    if (phase === 'MATCH_COMPLETE' && !s.games.some(g => !g.cancelled_at)) phase = 'OPEN'
    s.room.room_mode = action.roomMode; s.room.best_of = action.bestOf; s.room.phase_v2 = phase
  } else if (action.kind === 'upgrade') {
    const series = s.series
    if (!series || series.complete || s.room.room_mode !== 'COMPETITIVE' || ![3,5,7].includes(action.bestOf) || action.bestOf <= series.best_of) throw new Error('Chỉ nâng thể thức khi loạt đang diễn ra.')
    series.best_of = action.bestOf; s.room.best_of = action.bestOf
  } else if (action.kind === 'cancel') {
    const game = s.games.find(g => g.id === action.gameId)
    if (!game || game.ended_at || s.room.phase_v2 !== 'IN_GAME') throw new Error('Ván này không còn đang diễn ra.')
    game.ended_at = game.cancelled_at = timestamp()
    if (s.series && (s.room.room_mode === 'NORMAL' || !s.series.blue_wins && !s.series.red_wins)) {
      s.series.complete = true
      s.series.aborted = true
    }
    prepare(true)
  } else if (action.kind === 'abort' || action.kind === 'forfeit') {
    const series = s.series
    if (!series || series.complete || s.room.room_mode !== 'COMPETITIVE' || !['BETWEEN_GAMES','PREPARING'].includes(s.room.phase_v2)) throw new Error('Chỉ dừng loạt giữa các ván.')
    if (s.games.some(g => !g.ended_at)) throw new Error('Hủy ván đang đấu trước khi dừng loạt.')
    if (action.kind === 'forfeit') {
      if (s.room.phase_v2 !== 'PREPARING' || s.preparation?.series_id !== series.id ||
          series.best_of < 3 || !s.games.some(g => g.series_id === series.id && g.winner && !g.cancelled_at) ||
          !action.reason.trim() || action.confirm !== true || !['a','b'].includes(action.loser)) {
        throw new Error('Chỉ xử thua khi đã có điểm và xác nhận lý do.')
      }
      series.forfeit_loser = action.loser
      next.forfeits ??= {}
      next.forfeits[series.id] = { actor: actor.id, reason: action.reason.trim(), at: timestamp() }
    } else series.aborted = true
    series.complete = true
    if (s.preparation) { s.preparation.state = 'discarded'; s.preparation = null }
    s.currentPlayers = []
    s.queue.forEach(q => { if (q.status === 'selected') { q.status = 'waiting'; q.selected_round_no = null } })
    s.room.phase_v2 = 'SERIES_COMPLETE'
  } else if (action.kind === 'nextSeries') {
    if (s.room.phase_v2 !== 'SERIES_COMPLETE' || s.series && !s.series.complete) throw new Error('Loạt hiện tại chưa kết thúc.')
    prepare(action.keepPlayers)
  } else if (action.kind === 'requeue') {
    if (!['OPEN','PREPARING'].includes(s.room.phase_v2) || !active(action.memberId)) throw new Error('Chỉ chuyển người xuống hàng chờ trước khi bắt đầu ván.')
    const entry = s.queue.find(q => q.member_id === action.memberId && ['waiting','selected'].includes(q.status))
    if (!entry) throw new Error('Người chơi không còn trong hàng chờ.')
    const current = s.currentPlayers.find(p => p.member_id === action.memberId)
    entry.status = 'removed'
    s.currentPlayers = s.currentPlayers.filter(p => p.member_id !== action.memberId)
    enqueue(action.memberId)
    // The first waiting player takes the free slot without a team; the Host re-splits or saves the lineup.
    const filler = current && waiting().find(q => q.member_id !== action.memberId)
    if (current && filler) {
      filler.status = 'selected'; filler.selected_round_no = s.room.current_round_no
      s.currentPlayers.push({ ...current, member_id: filler.member_id, queue_entry_id: filler.id, team: null, skill_mode: null, skill_value: null, skill_score: null })
    }
  } else if (action.kind === 'lobby') {
    const game = s.games.find(g => g.id === action.gameId)
    if (!game || game.ended_at || s.room.phase_v2 !== 'IN_GAME') throw new Error('Ván này không còn đang diễn ra.')
    const code = action.code.trim()
    next.lobby ??= {}
    if (!code) delete next.lobby[game.id]
    else if (!/^[a-z0-9]{1,20}$/i.test(code)) throw new Error('ID phòng chỉ gồm chữ và số, tối đa 20 ký tự.')
    else next.lobby[game.id] = { room_id: roomId, code, updated_at: timestamp() }
  } else {
    if (s.room.phase_v2 !== 'PREPARING' || s.preparation?.id !== action.preparationId) throw new Error('Đợt chuẩn bị đã thay đổi.')
    if (action.kind === 'lineup') {
      if (s.currentPlayers.length !== 10 || action.players.length !== 10 || new Set(action.players.map(p => p.member_id)).size !== 10
        || action.players.filter(p => p.team === 'a').length !== 5 || action.players.filter(p => p.team === 'b').length !== 5) throw new Error('Cần đủ đội hình 5v5.')
      for (const row of action.players) {
        const p = s.currentPlayers.find(p => p.member_id === row.member_id)
        if (!p || !active(row.member_id) || row.skill_mode !== s.room.allocation_mode || row.skill_mode !== 'random' && (!row.skill_value?.trim() || !row.skill_score || row.skill_score<=0 || row.skill_score>=100000)) throw new Error('Dữ liệu trình độ không hợp lệ.')
        Object.assign(p,row)
      }
    } else if (action.kind === 'swap') {
      const x = s.currentPlayers.find(p => p.member_id === action.first), y = s.currentPlayers.find(p => p.member_id === action.second)
      if (!x || action.first === action.second || !active(action.first) || !active(action.second)) throw new Error('Chọn hai người chơi khác nhau.')
      if (y) { const slot=x.slot, team=x.team; x.slot=y.slot; x.team=y.team; y.slot=slot; y.team=team }
      else {
        const q=waiting().find(q=>q.member_id===action.second)
        if (!q) throw new Error('Người chơi không còn trong hàng chờ.')
        s.queue.find(q=>q.id===x.queue_entry_id)!.status='removed'
        q.status='selected'; q.selected_round_no=s.room.current_round_no
        const outgoing=x.member_id
        x.member_id=q.member_id; x.queue_entry_id=q.id; x.skill_mode=s.room.allocation_mode==='random'?'random':null; x.skill_value=null; x.skill_score=null
        enqueue(outgoing)
      }
    } else if (action.kind === 'fill') {
      const q=waiting().find(q=>q.member_id===action.memberId)
      if (!q || action.slot<1 || action.slot>10 || s.currentPlayers.some(p=>p.slot===action.slot)) throw new Error('Chọn vị trí trống và người đang chờ.')
      q.status='selected'; q.selected_round_no=s.room.current_round_no
      s.currentPlayers.push({ room_id:roomId,round_no:s.room.current_round_no,member_id:q.member_id,queue_entry_id:q.id,slot:action.slot,team:null,skill_mode:null,skill_value:null,skill_score:null,ready_state:'pending',preparation_id:action.preparationId })
    } else if (action.kind === 'start') {
      if (s.currentPlayers.length!==10 || s.currentPlayers.filter(p=>p.team==='a').length!==5 || s.currentPlayers.filter(p=>p.team==='b').length!==5
        || s.currentPlayers.some(p=>!active(p.member_id)||p.skill_mode!==s.room.allocation_mode||p.skill_mode!=='random'&&p.skill_score==null)) throw new Error('Lưu đội hình 5v5 hợp lệ trước khi bắt đầu.')
      if (!s.preparation.series_id) { s.series={id:uuid(),room_id:roomId,round_no:s.room.current_round_no,best_of:s.room.best_of??1,blue_wins:0,red_wins:0,complete:false,rules_version:2}; s.games=[] }
      if (s.series!.complete || s.games.some(g=>!g.ended_at)) throw new Error('Series đã xong hoặc còn trận chưa kết thúc.')
      const game={id:uuid(),series_id:s.series!.id,game_no:s.preparation.planned_game_no,started_at:timestamp(),ended_at:null,match_id:null,winner:null,loser:null,assignments:[],assignment_mode:null,auto_generated:false}
      s.games.push(game)
      s.gamePlayers.push(...s.currentPlayers.map(p=>({game_id:game.id,member_id:p.member_id,display_name:active(p.member_id)!.display_name,slot:p.slot,team:p.team!,skill_mode:p.skill_mode,skill_value:p.skill_value,skill_score:p.skill_score})))
      s.preparation.state='consumed'; s.preparation=null; s.room.phase_v2='IN_GAME'
    }
  }
  s.currentPlayers.sort((a,b)=>a.slot-b.slot)
  s.version++; s.room.version=s.version
  next.receipts[key]={actor:actor.id,payload}
  return next
}
export function lobbyCodeDemo(store: RoomModesDemo, actor: RoomV2Actor, gameId: string): RoomV2LobbyCode {
  const s = Object.values(store.rooms).find(r => r.games.some(g => g.id === gameId))
  const game = s?.games.find(g => g.id === gameId)
  if (!s || !game) throw new Error('Không tìm thấy ván.')
  const host = s.room.host_user_id === actor.id
  const player = s.gamePlayers.some(p => p.game_id === gameId && s.members.some(m => m.id === p.member_id && m.status === 'active' && m.user_id === actor.id))
  if (!host && !player) throw new Error('Chỉ chủ phòng và 10 người trong ván xem được ID phòng.')
  const lobby = store.lobby ?? {}
  const previous = Object.entries(lobby).filter(([id, l]) => l.room_id === s.room.id && id !== gameId).sort((a, b) => b[1].updated_at.localeCompare(a[1].updated_at))[0]
  return { game_id: gameId, code: game.ended_at ? null : lobby[gameId]?.code ?? null, previous_code: host ? previous?.[1].code ?? null : null }
}
export function invitePreviewDemo(store: RoomModesDemo, actor: RoomV2Actor, invite: string): RoomV2InvitePreview {
  const s = Object.values(store.rooms).find(r => r.room.invite_code === invite.trim())
  if (!s) throw Object.assign(new Error('Link mời không đúng hoặc đã hết hiệu lực.'), { code: 'P0002' })
  const host = s.members.find(m => m.user_id === s.room.host_user_id)
  return {
    room_id: s.room.id, room_name: s.room.room_name, room_mode: s.room.room_mode, best_of: s.room.best_of, play_style: s.room.play_style,
    visibility: s.room.visibility, status: s.room.status, phase: s.room.phase_v2, host_name: host?.display_name ?? null,
    active_members: s.members.filter(m => m.status === 'active').length,
    my_status: actor.role === 'guest' ? null : (s.members.find(m => m.user_id === actor.id)?.status ?? null),
  }
}
export function roomModesHistory(store: RoomModesDemo, roomId: string): RoomV2History[] {
  return Object.values(store.history).filter(d=>d.roster.room_id===roomId).map(d=>({...d.game,round_no:d.series.round_no,best_of:d.series.best_of}))
    .sort((a,b)=>b.round_no-a.round_no||b.game_no-a.game_no)
}
export function participateRoomModesDemo(store:RoomModesDemo,actor:RoomV2Actor,roomId:string,action:'join'|'leave'|'queue',name=''):RoomModesDemo {
  if(actor.role==='guest')throw new Error('Bạn cần đăng nhập tài khoản để tham gia phòng.')
  const next=clone(store),s=next.rooms[roomId]
  if(!s||s.room.status!=='open')throw new Error('Phòng không tồn tại hoặc đã đóng.')
  let member=s.members.find(m=>m.user_id===actor.id&&m.status==='active')
  if(action==='leave'){
    if(!member)throw new Error('Bạn không còn là thành viên phòng.')
    member.status='left';member.left_at=timestamp()
    s.queue.forEach(q=>{if(q.member_id===member!.id&&['selected','waiting'].includes(q.status))q.status='removed'})
    if(s.room.phase_v2==='PREPARING')s.currentPlayers=s.currentPlayers.filter(p=>p.member_id!==member!.id)
  }else{
    if(action==='queue'&&!member)throw new Error('Bạn không còn là thành viên phòng.')
    if(!name.trim()&&action==='join')throw new Error('Nhập tên hiển thị để tham gia.')
    if(member&&s.queue.some(q=>q.member_id===member!.id&&['waiting','selected'].includes(q.status)))return store
    if(s.queue.filter(q=>['selected','waiting'].includes(q.status)).length>=50)throw new Error('Hàng chờ đã đầy.')
    if(!member){member={id:uuid(),room_id:roomId,user_id:actor.id,display_name:name.trim(),member_kind:'account',status:'active',joined_at:timestamp(),left_at:null};s.members.push(member)}
    s.queue.push({id:uuid(),room_id:roomId,member_id:member.id,queue_seq:Math.max(0,...s.queue.map(q=>q.queue_seq))+1,status:'waiting',selected_round_no:null,joined_at:timestamp()})
  }
  s.version++;s.room.version=s.version
  return next
}
