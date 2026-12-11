import { describe, expect, it } from 'vitest'
import { createSampleRoomDemo, emptyRoomModesDemo } from './roomModes'
import { findRoom } from './rooms'

describe('createSampleRoomDemo', () => {
  it('phòng đang chờ: đủ người trong hàng chờ, không trùng, chủ phòng giữ nguyên', () => {
    const s = createSampleRoomDemo(emptyRoomModesDemo(), findRoom('AOV-1024')!).rooms['AOV-1024']
    expect(s.room.phase_v2).toBe('OPEN')
    expect(s.room.host_user_id).toBe('suthy')
    expect(new Set(s.members.map((m) => m.user_id)).size).toBe(10)
    expect(s.queue).toHaveLength(10)
  })
  it('phòng đang đấu: vào ván 1 với đúng hai đội của dữ liệu mẫu', () => {
    const room = findRoom('AOV-1025')!
    const s = createSampleRoomDemo(emptyRoomModesDemo(), room).rooms[room.id]
    expect(s.room.phase_v2).toBe('IN_GAME')
    const blue = s.gamePlayers.filter((p) => p.team === 'a').map((p) => p.display_name).sort()
    expect(blue).toEqual(room.teams.blue.map((m) => m.player.name).sort())
  })
  it('đã mở rồi thì không tạo lại', () => {
    const room = findRoom('AOV-1026')!
    const store = createSampleRoomDemo(emptyRoomModesDemo(), room)
    expect(createSampleRoomDemo(store, room)).toBe(store)
  })
})
