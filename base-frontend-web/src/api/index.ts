import type { CreateRoomBody, CreateTournamentBody, UpdateMeBody } from '@customaov/contracts'
import { profileAdapter, roomsAdapter, tournamentsAdapter } from './adapters'
import { clearDataCache } from './hooks'
import {
  RoomConfigValidationError,
  parseRoomConfig,
  validateRoomConfigEditable,
  type RoomConfig,
  type RoomConfigCreateResult,
  type RoomConfigEditable,
  type RoomConfigReadResult,
  type RoomConfigUpdateResult,
} from './roomConfig'

export { ApiError } from './client'
export { DATA_SOURCE } from './source'
export { authAdapter, profileAdapter, roomsAdapter, chatAdapter, tournamentsAdapter, registrationsAdapter, activitiesAdapter, searchAdapter } from './adapters'
export { timeAgo } from './time'
export type { ActivitiesParams, ActivityPage } from './adapter'
export { WINS_NEEDED, organizerErrorMessage, seriesOf, vietnamIso } from './organizer'
export { mockCurrentUser as currentUser, mockPlayers as players } from './mock'
export * from './hooks'
export * from './types'
export type { RoomsPage, RoomsPageParams } from './adapter'
export * from './roomConfig'
export { setAccountAvatar, useAccountAvatars } from './avatars'
export * from './supabase'

export async function createTournament(body: CreateTournamentBody, signal?: AbortSignal): Promise<{ slug: string }> {
  const { CreateTournamentBodySchema } = await import('@customaov/contracts')
  const parsed = CreateTournamentBodySchema.parse(body)
  return tournamentsAdapter.create(parsed, signal)
}

export async function updateProfile(body: UpdateMeBody, signal?: AbortSignal): Promise<void> {
  const { UpdateMeBodySchema } = await import('@customaov/contracts')
  const parsed = UpdateMeBodySchema.parse(body)
  await profileAdapter.update(parsed, signal)
}

export const uploadAvatar = (image: Blob): Promise<string> => profileAdapter.uploadAvatar(image)

/**
 * Vào phòng với vai trò người chơi (adapter tương ứng), trả về mã phòng để điều hướng.
 * Chế độ mock: không gọi gì (giữ hành vi cũ: điều hướng thẳng).
 * Lỗi (409 phòng đầy / đang ở phòng khác, 403, 429…) ném `ApiError` cho nơi gọi hiện toast.
 */
export async function joinRoom(code: string, signal?: AbortSignal): Promise<{ code: string }> {
  const room = await roomsAdapter.join(code, signal)
  clearDataCache() // danh sách phòng, "phòng của bạn", chi tiết phòng đều đổi
  return { code: room.code }
}

/** Tạo phòng qua adapter đang chọn; trả về mã phòng để điều hướng. */
export async function createRoom(body: CreateRoomBody, signal?: AbortSignal): Promise<{ code: string }> {
  const room = await roomsAdapter.create(body, signal)
  clearDataCache()
  return { code: room.code }
}

export const createRoomWithConfig = (config: RoomConfig, signal?: AbortSignal): Promise<RoomConfigCreateResult> =>
  roomsAdapter.createRoomWithConfig(parseRoomConfig(config), signal)

export const getRoomConfig = (roomId: string, signal?: AbortSignal): Promise<RoomConfigReadResult> =>
  roomsAdapter.getRoomConfig(roomId, signal)

export function updateRoomConfig(
  roomId: string,
  editable: RoomConfigEditable,
  signal?: AbortSignal,
): Promise<RoomConfigUpdateResult> {
  const errors = validateRoomConfigEditable(editable)
  if (Object.keys(errors).length) throw new RoomConfigValidationError(errors)
  return roomsAdapter.updateRoomConfig(roomId, editable, signal)
}
