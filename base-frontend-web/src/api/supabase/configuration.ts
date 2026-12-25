import type { RoomConfig, RoomConfigEditable } from '../roomConfig'
import { readOpenRoomSnapshot } from './room'
import { requestOpenRoomRefetch } from './realtime'
import { rpc, RoomMutationError } from './roomMutations'
import type { OpenRoomRow } from './types'
import { readRoomModesCapabilities } from './roomModesFoundation'

export interface DiscoveredRoom { room_id: string; room_name: string; best_of: 1 | 3 | 5 | 7 | null; room_mode?: 'NORMAL'|'COMPETITIVE'|null; play_style: 'fun' | 'tryhard'; allocation_mode: 'random' | 'tier' | 'rank'; invite_code: string; host_name?: string | null; member_count?: number; round_state?: string; is_member?: boolean }
export const configFromRoom = (room: OpenRoomRow): RoomConfig | null => room.best_of && room.room_name && room.play_style && room.allocation_mode ? {
  name: room.room_name, series: `BO${room.best_of}`, access: room.visibility ?? 'private', playStyle: room.play_style, splitTool: room.allocation_mode,
} : null
export const createSeriesRoom = (config: RoomConfig) => rpc<OpenRoomRow>('create_series_room', {
  p_name: config.name.trim(), p_best_of: Number(config.series.slice(2)), p_visibility: config.access, p_style: config.playStyle, p_mode: config.splitTool,
})
export async function discoverSeriesRooms(): Promise<DiscoveredRoom[]> {
  const caps=await readRoomModesCapabilities()
  const result = await rpc<DiscoveredRoom[]>(caps.schema_version===2&&caps.normal_enabled?'discover_rooms_v2':'discover_series_rooms')
  if (!result.ok) throw result.error
  return result.data ?? []
}
export interface DiscoveredRoomsQuery { q?: string; style?: 'fun' | 'tryhard'; limit: number; offset: number }
// Backend chưa có migration 33 thì đọc cả danh sách rồi chia trang tại trình duyệt như trước.
let pagesAvailable = true
export async function discoverRoomsPage({ q, style, limit, offset }: DiscoveredRoomsQuery): Promise<{ items: DiscoveredRoom[]; total: number }> {
  const caps = await readRoomModesCapabilities()
  if (pagesAvailable && caps.schema_version === 2 && caps.normal_enabled) {
    const result = await rpc<{ items: DiscoveredRoom[]; total: number }>('discover_rooms_page_v2', { p_query: q ?? null, p_style: style ?? null, p_limit: limit, p_offset: offset })
    if (result.ok) return result.data
    if (!/could not find the function/i.test(result.error.sourceMessage ?? '')) throw result.error
    pagesAvailable = false
  }
  const text = q?.toLocaleLowerCase()
  const rows = (await discoverSeriesRooms()).filter(row => (!style || (row.play_style === 'fun') === (style === 'fun'))
    && (!text || `${row.room_name} ${row.host_name ?? ''}`.toLocaleLowerCase().includes(text)))
  return { items: rows.slice(offset, offset + limit), total: rows.length }
}
export async function updateConfiguredRoom(roomId: string, editable: RoomConfigEditable, expectedVersion?: number) {
  let snapshot = await readOpenRoomSnapshot(roomId)
  if (!snapshot) throw new Error('Không có quyền xem phòng.')
  try {
    if (expectedVersion !== undefined && snapshot.version !== expectedVersion) throw new RoomMutationError('version_conflict', 'Phòng vừa thay đổi. Kiểm tra lại cấu hình trước khi gửi.')
    for (const [field, value, name, parameter] of [
      ['play_style', editable.playStyle, 'set_room_play_style', 'p_style'],
      ['allocation_mode', editable.splitTool, 'set_room_allocation_mode', 'p_mode'],
    ] as const) {
      if (snapshot.room[field] === value) continue
      const result = await rpc<OpenRoomRow>(name, { p_room_id: roomId, p_version: snapshot.version, [parameter]: value })
      if (!result.ok) throw result.error
      snapshot = await readOpenRoomSnapshot(roomId)
      if (!snapshot) throw new Error('Không có quyền xem phòng.')
    }
    const config = configFromRoom(snapshot.room)
    if (!config) throw new Error('Phòng này không có cấu hình BO.')
    return { config, configPersisted: true }
  } finally {
    await requestOpenRoomRefetch(roomId)
  }
}
