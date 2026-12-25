import type { DataAdapter, RoomsAdapter } from '../adapter'
import { supabaseAuthAdapter } from './auth'
import { supabaseProfileAdapter } from './profile'
import { joinOpenRoom } from './roomMutations'
import { configFromRoom, createSeriesRoom, discoverRoomsPage, discoverSeriesRooms, updateConfiguredRoom, type DiscoveredRoom } from './configuration'
import { readOpenRoomSnapshot } from './room'
import type { Room } from '../types'
import { getSupabaseClient } from './client'

const roomCapabilities = {
  readyImmediately: false,
  supportsRealtime: true,
  persistsWrites: true,
  isSampleData: false,
  showsSampleBadge: false,
} as const

const listedRoom = (row: DiscoveredRoom) => ({ id: row.room_id, title: row.room_name, formatLabel: row.best_of ? `BO${row.best_of}` : 'Từng ván', thumbnail: '', host: { id: '', name: row.host_name ?? '', avatar: '' }, modeLabel: row.play_style === 'fun' ? 'Fun' : 'Tryhard', visibility: 'public', playerCount: row.member_count ?? 0, capacity: 50, status: row.round_state === undefined ? 'unknown' : row.round_state === 'active' ? 'live' : 'waiting', inviteCode: row.invite_code, isMember: row.is_member ?? false, teams: { blue: [], red: [] }, metadataUnavailable: row.member_count === undefined } as Room)

/** Discovery exposes only public configured rooms; no private UUID lookup. */
export const supabaseRoomsAdapter: RoomsAdapter = {
  ...roomCapabilities,
  configPersisted: true,
  roomView: 'open-room',
  initial: () => [],
  initialPage: (params) => ({ ...params, items: [], total: 0 }),
  initialRoom: () => undefined,
  async list(params) {
    if (params.mine) {
      const result = await getSupabaseClient().from('rooms')
        .select('id,room_name,host_user_id,play_style,visibility,current_round_state,best_of,room_mode').eq('status', 'open').order('created_at', { ascending: false })
      if (result.error) throw result.error
      return (result.data ?? []).map((row) => ({ id: row.id, title: row.room_name ?? 'Phòng chưa đặt tên', formatLabel: row.best_of ? `BO${row.best_of}` : row.room_mode === 'NORMAL' ? 'Từng ván' : undefined, thumbnail: '', host: { id: row.host_user_id, name: '', avatar: '' }, modeLabel: row.play_style === 'fun' ? 'Fun' : 'Tryhard', visibility: row.visibility, playerCount: 0, capacity: 50, status: row.current_round_state === 'active' ? 'live' : 'waiting', teams: { blue: [], red: [] }, isMember: true, metadataUnavailable: true } as Room))
    }
    const rows = await discoverSeriesRooms()
    return rows.filter(row => !params.q || `${row.room_name} ${row.host_name ?? ''}`.toLocaleLowerCase().includes(params.q.toLocaleLowerCase()))
      .filter(row => !params.mode || (row.play_style === 'fun' ? 'friendly' : 'normal') === params.mode)
      .map(listedRoom)
  },
  async page(params) {
    const { q, mode, page, pageSize } = params
    const style = mode && (mode === 'friendly' ? 'fun' : 'tryhard')
    const { items, total } = await discoverRoomsPage({ q, style, limit: pageSize, offset: (page - 1) * pageSize })
    return { items: items.map(listedRoom), total, page, pageSize }
  },
  async room(id) {
    const snapshot = await readOpenRoomSnapshot(id)
    if (!snapshot) return undefined
    const room = snapshot.room
    return {
      id: room.id,
      title: room.room_name ?? 'Open Room',
      thumbnail: '',
      host: { id: room.host_user_id, name: '', avatar: '' },
      modeLabel: room.play_style === 'fun' ? 'Fun' : 'Tryhard',
      visibility: room.visibility,
      playerCount: 0,
      capacity: 50,
      status: room.status === 'closed' ? 'finished' : room.current_round_state === 'active' ? 'live' : 'waiting',
      teams: { blue: [], red: [] },
      isMember: snapshot.viewer.isMember,
      metadataUnavailable: true,
    } as Room
  },
  create: async () => { throw new Error('Thao tác phòng sẽ có ở bản sau.') },
  async createRoomWithConfig(config) {
    const result = await createSeriesRoom(config)
    if (!result.ok) throw result.error
    const persisted = configFromRoom(result.data)
    if (!persisted) throw new Error('Server không trả cấu hình phòng.')
    return { roomId: result.data.id, status: 'OPEN', config: persisted, configPersisted: true }
  },
  async getRoomConfig(roomId) {
    const snapshot = await readOpenRoomSnapshot(roomId)
    return { config: snapshot ? configFromRoom(snapshot.room) : null, configPersisted: true }
  },
  updateRoomConfig: (roomId, editable) => updateConfiguredRoom(roomId, editable),
  async join(roomId) {
    const discovered = (await discoverSeriesRooms()).find(room => room.room_id === roomId)
    if (!discovered) throw new Error('Phòng riêng tư cần link mời hợp lệ.')
    const user = await supabaseAuthAdapter.restore()
    if (!user) throw new Error('Bạn cần đăng nhập.')
    const result = await joinOpenRoom(discovered.invite_code, user.displayName)
    if (!result.ok) throw result.error
    return { code: result.data.room_id }
  },
}

export const supabaseAdapter: Pick<DataAdapter, 'auth' | 'profile' | 'rooms'> = {
  auth: supabaseAuthAdapter,
  profile: supabaseProfileAdapter,
  rooms: supabaseRoomsAdapter,
}

export * from './realtime'
export * from './room'
export * from './roomActions'
export * from './roomMutations'
export * from './types'
export * from './series'
