import type { UpdateMeBody } from '@customaov/contracts'
import { resolveAvatar } from '../../brand/defaults'
import type { ProfileAdapter } from '../adapter'
import type { UserProfile } from '../types'
import { setAccountAvatar } from '../avatars'
import { getSupabaseClient } from './client'
import { SupabaseAdapterError, throwSupabase } from './errors'
import type { GameProfileRow, MyGameLinkRow, ProfileRow } from './types'

const capabilities = {
  readyImmediately: false,
  supportsRealtime: false,
  persistsWrites: true,
  isSampleData: false,
  showsSampleBadge: false,
} as const

const isMissingRow = (error: { code?: string } | null): boolean => error?.code === 'PGRST116'

export function mapSupabaseProfile(
  account: ProfileRow | null,
  game: GameProfileRow | null,
  userId: string,
  gameLink?: MyGameLinkRow | null,
): UserProfile {
  const name = account?.display_name?.trim() || game?.ingame_name?.trim() || userId.slice(0, 8)
  return {
    player: {
      id: userId,
      name,
      avatar: resolveAvatar(account?.avatar_url) ?? '',
      crowned: account?.role === 'admin' || account?.role === 'organizer',
      tier: game?.current_tier ?? undefined,
      rankTier: game?.current_rank ?? undefined,
    },
    publicId: `@${userId}`,
    uid: gameLink?.uid ?? 'Chưa liên kết',
    roleBadge: account?.role === 'admin' ? 'Quản trị viên' : account?.role === 'organizer' ? 'Ban tổ chức' : 'Người chơi',
    playerBadge: game?.current_rank || 'Chưa có hạng',
    bio: account?.bio?.trim() || 'Chưa có giới thiệu.',
    bioExtra: '',
    achievements: [],
    stats: { totalMatches: 0, winRate: 0, customMatches: 0, mvp: 0 },
    champions: [],
    roles: [],
    history: [],
    hasGameData: false,
  }
}

async function currentUserId(): Promise<string | null> {
  const { data, error } = await getSupabaseClient().auth.getSession()
  if (error) throwSupabase(error)
  const user = data.session?.user
  return !user || user.is_anonymous || user.app_metadata?.is_anonymous === true ? null : user.id
}

/** Xóa ảnh cũ trong thư mục của mình. Lỗi thì bỏ qua: lần đổi ảnh sau sẽ dọn tiếp. */
async function removeOldUploads(userId: string, keep?: string | null) {
  try {
    const files = getSupabaseClient().storage.from('avatars')
    const { data } = await files.list(userId)
    const old = (data ?? []).map((file) => `${userId}/${file.name}`).filter((path) => `upload:${path}` !== keep)
    if (old.length) await files.remove(old)
  } catch { /* như trên */ }
}

async function loadMyGameLink(): Promise<MyGameLinkRow | null> {
  const { data, error } = await getSupabaseClient().rpc('read_my_game_link')
  if (error) throwSupabase(error)
  return (data as MyGameLinkRow | null) ?? null
}

export const supabaseProfileAdapter: ProfileAdapter = {
  ...capabilities,
  publicProfileIsLimited: true,
  initial: () => undefined,
  async load(requestedUserId) {
    const ownId = await currentUserId()
    const userId = requestedUserId || ownId
    if (!userId) throw new SupabaseAdapterError('Bạn cần đăng nhập để xem hồ sơ.', 'AUTH_REQUIRED', 401)

    const client = getSupabaseClient()
    const isOwn = !!ownId && userId === ownId
    const [accountResult, gameResult, gameLinkResult] = await Promise.all([
      client.from('profiles').select('id, role, display_name, avatar_url, bio, created_at').eq('id', userId).maybeSingle<ProfileRow>(),
      client.from('game_profiles').select('id, user_id, ingame_name, current_tier, current_rank, main_roles, system_mmr, created_at').eq('user_id', userId).maybeSingle<GameProfileRow>(),
      isOwn ? loadMyGameLink() : Promise.resolve(null),
    ])
    if (accountResult.error && !isMissingRow(accountResult.error)) throwSupabase(accountResult.error)
    if (gameResult.error && !isMissingRow(gameResult.error)) throwSupabase(gameResult.error)
    if (!accountResult.data && !gameResult.data) return undefined
    return mapSupabaseProfile(accountResult.data, gameResult.data, userId, gameLinkResult)
  },
  async update(body: UpdateMeBody) {
    const userId = await currentUserId()
    if (!userId) throw new SupabaseAdapterError('Bạn cần đăng nhập để cập nhật hồ sơ.', 'AUTH_REQUIRED', 401)
    const patch = { display_name: body.displayName, avatar_url: body.avatarUrl, bio: body.bio }
    const { error } = await getSupabaseClient().from('profiles').update(patch).eq('id', userId)
    if (error) throwSupabase(error)
    if (body.avatarUrl !== undefined) {
      setAccountAvatar(userId, resolveAvatar(body.avatarUrl))
      await removeOldUploads(userId, body.avatarUrl)
    }
  },
  async uploadAvatar(image) {
    const userId = await currentUserId()
    if (!userId) throw new SupabaseAdapterError('Bạn cần đăng nhập để đổi ảnh đại diện.', 'AUTH_REQUIRED', 401)
    const client = getSupabaseClient()
    const { data, error: readError } = await client.from('profiles').select('avatar_url').eq('id', userId).maybeSingle<Pick<ProfileRow, 'avatar_url'>>()
    if (readError) throwSupabase(readError)
    await removeOldUploads(userId, data?.avatar_url)
    const path = `${userId}/${crypto.randomUUID()}.jpg`
    const { error } = await client.storage.from('avatars').upload(path, image, { contentType: 'image/jpeg', cacheControl: '31536000' })
    if (error) throw new SupabaseAdapterError('Không tải được ảnh lên. Vui lòng thử lại sau.', 'AVATAR_UPLOAD')
    return `upload:${path}`
  },
  async requestGameUidChange(input) {
    const uid = input.uid.trim()
    if (!Number.isFinite(input.worldId) || input.worldId <= 0) {
      throw new SupabaseAdapterError('World ID không hợp lệ.', 'INVALID_WORLD_ID', 400)
    }
    if (!uid) throw new SupabaseAdapterError('Game UID không được để trống.', 'INVALID_GAME_UID', 400)
    const { error } = await getSupabaseClient().rpc('set_my_game_link', {
      p_world: input.worldId,
      p_uid: uid,
      p_ingame_name: input.ingameName?.trim() || null,
    })
    if (error) throwSupabase(error)
  },
}
