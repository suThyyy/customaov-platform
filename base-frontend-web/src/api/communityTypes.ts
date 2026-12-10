// Community flow contract (docs/project/COMMUNITY_SCOPE.md). Shared by the Mock store,
// the Supabase adapter and customAOV migrations _11+. JSON keys match the SQL snapshot.

export type CommunityJoinMode = 'open' | 'approval' | 'invite'
export type CommunityRole = 'owner' | 'admin' | 'member'
export type CommunityTier = 1 | 2 | 3 | 4 | 5
export type CommunityEventFormat = 'single' | 'bo3' | 'bo5' | 'bo7'
export type CommunityEventStatus = 'scheduled' | 'cancelled' | 'finished'
export type CommunityPostStatus = 'pending' | 'published' | 'hidden'

export interface CommunityPerson {
  user_id: string
  display_name: string
  handle: string
  rank: string | null
  lane: string | null
}

export interface CommunityMember extends CommunityPerson {
  role: CommunityRole
  tier: CommunityTier | null
  joined_at: string
}

export interface CommunityRequest extends CommunityPerson { id: string; created_at: string }
export interface CommunityInvite extends CommunityPerson { id: string; invited_by: string; created_at: string }

export interface CommunityEvent {
  id: string
  name: string
  starts_at: string
  format: CommunityEventFormat
  host_id: string
  note: string
  recurring: boolean
  status: CommunityEventStatus
  room_id: string | null
  /** RSVP order: the first 10 play Game 1, the rest wait in the room queue. */
  going: string[]
  reserve: string[]
}

export interface CommunityComment { id: string; author_id: string; body: string; created_at: string }

export interface CommunityPost {
  id: string
  author_id: string
  body: string
  announcement: boolean
  pinned: boolean
  status: CommunityPostStatus
  created_at: string
  like_count: number
  liked_by_me: boolean
  comments: CommunityComment[]
  /** Owner and admins see every report; others see only whether they reported. */
  reports: { user_id: string; reason: string }[]
}

export interface CommunitySessionGame { game_no: number; winner: 'blue' | 'red'; blue: string[]; red: string[] }
export interface CommunitySession { event_id: string; room_id: string | null; name: string; played_at: string; format: CommunityEventFormat; games: CommunitySessionGame[] }

export interface CommunitySummary {
  id: string
  name: string
  description: string
  join_mode: CommunityJoinMode
  owner_id: string
  owner_name: string
  member_count: number
  events_this_month: number
  open_room_id: string | null
  my_role: CommunityRole | null
  my_request: 'pending' | 'rejected' | null
  my_invite_id: string | null
}

/** read_community: members-only parts are empty for non-members. */
export interface CommunitySnapshot extends CommunitySummary {
  rules: string
  moderated: boolean
  version: number
  members: CommunityMember[]
  people: CommunityPerson[]
  requests: CommunityRequest[]
  invites: CommunityInvite[]
  events: CommunityEvent[]
  posts: CommunityPost[]
  sessions: CommunitySession[]
}

export interface CommunityActor { id: string; name: string; role: 'guest' | 'user' | 'admin' | 'super_admin' }

export interface CommunitySettings { name: string; description: string; rules: string; join_mode: CommunityJoinMode; moderated: boolean }
export interface CommunityEventInput { name: string; starts_at: string; format: CommunityEventFormat; host_id: string; note: string; recurring: boolean }

export type CommunityAction =
  | { type: 'update_settings'; settings: CommunitySettings }
  | { type: 'delete_community'; confirm_name: string }
  | { type: 'join' }
  | { type: 'request' }
  | { type: 'cancel_request' }
  | { type: 'leave' }
  | { type: 'decide_request'; request_id: string; approve: boolean }
  | { type: 'invite'; user_id: string }
  | { type: 'revoke_invite'; invite_id: string }
  | { type: 'respond_invite'; invite_id: string; accept: boolean }
  | { type: 'set_role'; user_id: string; role: 'admin' | 'member' }
  | { type: 'transfer_owner'; user_id: string }
  | { type: 'set_tier'; user_id: string; tier: CommunityTier | null }
  | { type: 'kick'; user_id: string }
  | { type: 'create_post'; body: string; announcement: boolean }
  | { type: 'moderate_post'; post_id: string; op: 'approve' | 'reject' | 'pin' | 'unpin' | 'hide' | 'unhide' | 'delete' | 'dismiss_reports' }
  | { type: 'report_post'; post_id: string; reason: string }
  | { type: 'like_post'; post_id: string; like: boolean }
  | { type: 'comment'; post_id: string; body: string }
  | { type: 'delete_comment'; post_id: string; comment_id: string }
  | { type: 'create_event'; event: CommunityEventInput }
  | { type: 'update_event'; event_id: string; event: CommunityEventInput }
  | { type: 'cancel_event'; event_id: string }
  | { type: 'rsvp'; event_id: string; kind: 'going' | 'reserve' | 'none' }

export const COMMUNITY_LIMITS = { name: 80, description: 500, rules: 2000, post: 2000, comment: 500, report: 200, eventName: 80, eventNote: 500 } as const
export const EVENT_PLAYERS = 10
/** A member may open the event room from this many minutes before start. */
export const EVENT_ROOM_OPEN_MINUTES = 15
