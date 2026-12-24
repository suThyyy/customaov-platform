// Contract OBS v2: docs/product/OBS_V2_CONTRACT.md. Chỉ đổi cùng lúc với tài liệu đó và RPC.

export const SCHEMA_VERSION = 1
export type Scene = 'WAITING' | 'DRAFT_FRAME' | 'LINEUP' | 'IN_GAME' | 'RESULT_FRAME'
export type Lane = 'top' | 'jungle' | 'mid' | 'adc' | 'support'
/** Phía hiển thị sau khi áp dụng đổi bên. */
export type DisplaySide = 'blue' | 'red'
/** Phía trong dữ liệu gốc. */
export type SourceSide = 'a' | 'b'
export type Duration = 5 | 10 | 20 | 30 | null
/** safe: game thu nhỏ, chừa dải trên và dưới. direct: phủ lên game đã căn. cutout: phủ kín, khoét lỗ theo giao diện cấm chọn, chỉ dùng cho DRAFT_FRAME. */
export type LayoutProfile = 'safe-16x9' | 'direct-16x9' | 'cutout-16x9'

export interface TeamView { label: string; wins: number | null; logoKey: string | null }
interface PayloadBase {
  eventLabel: string
  roundLabel: string | null
  gameNumber: number | null
  /** null khi phòng chơi Từng ván hoặc không xác định được thể thức: ẩn nhãn BO và tỷ số. */
  bestOf: number | null
  blue: TeamView
  red: TeamView
}
export interface WaitingSlot { key: string; side: DisplaySide | null; name: string }
export interface WaitingPayload extends PayloadBase {
  mode: 'neutral' | 'teams'
  capacity: number
  slots: WaitingSlot[]
  reserveCount: number
}
export interface DraftPayload extends PayloadBase { layoutProfile: LayoutProfile }
/** Đoạn mở hai đội rồi thanh tỷ số; không có hạn, bỏ qua layoutProfile. */
export type InGamePayload = PayloadBase
export interface LineupSlot { key: string; side: DisplaySide; name: string; lane: Lane; hero: string }
export interface LineupPayload extends PayloadBase {
  slots: LineupSlot[]
  durationSeconds: Duration
  showCountdown: boolean
  introSkipped: boolean
}
export type MatchResult =
  | { status: 'pending' }
  | { status: 'game_won' | 'series_won'; winner: DisplaySide }
export interface ResultPayload extends PayloadBase { layoutProfile: LayoutProfile; result: MatchResult }

export type ScenePayload =
  | { scene: 'WAITING'; payload: WaitingPayload }
  | { scene: 'DRAFT_FRAME'; payload: DraftPayload }
  | { scene: 'LINEUP'; payload: LineupPayload }
  | { scene: 'IN_GAME'; payload: InGamePayload }
  | { scene: 'RESULT_FRAME'; payload: ResultPayload }

export type Presentation = ScenePayload & {
  presentationId: string
  startsAt: string
  expiresAt: string | null
}
export type OutputEnvelope =
  | { status: 'revoked' | 'ended' }
  | { status: 'unchanged'; schemaVersion: number; revision: number; serverNow: string }
  | { status: 'ok'; schemaVersion: number; revision: number; serverNow: string; presentation: Presentation | null }

export type OutputState = 'rendered' | 'hidden' | 'suppressed' | 'error'
export interface OutputAck { clientId: string; renderedRevision: number; state: OutputState }

export interface BroadcastContext { roomId: string; gameRef: string }
/** `memberId` là khóa người, không đổi qua START: phòng thường là room_members.id, phòng giải là account_id. */
export interface ControlMember { memberId: string; side: SourceSide; slot: number; name: string }
export interface DraftSlot { memberId: string; lane: Lane | null; hero: string | null }
export interface LineupDraft { gameRef: string; version: number; slots: DraftSlot[]; updatedAt: string | null }
export interface MatchOption {
  roomId: string | null
  nodeId: string
  label: string
  teamA: string | null
  teamB: string | null
  bestOf: number
  finalized: boolean
}
export interface OutputPresence { clientId: string; lastSeenAt: string; renderedRevision: number; state: OutputState }

export interface ControlState {
  serverNow: string
  channel: { id: string; kind: 'room' | 'tournament'; label: string; status: 'active' | 'ended'; revision: number; grant: string | null }
  /** Trận đang soạn; null khi kênh giải chưa chọn trận. */
  editing: {
    context: BroadcastContext
    roundLabel: string | null
    mode: 'NORMAL' | 'COMPETITIVE'
    bestOf: number | null
    /** Số ván hiện trên sóng, không đếm ván hủy; có thể khác game_no trong gameRef. */
    gameNumber: number
    teams: Record<SourceSide, { label: string; wins: number | null }>
    /** Đội hình ván đang soạn; rỗng khi chưa chia đội. */
    members: ControlMember[]
    waiting: { name: string }[]
    /** Ván dùng cho RESULT_FRAME: ván đang chạy, hoặc ván vừa chốt. null khi chưa có ván nào. */
    result: ({ context: BroadcastContext; gameNumber: number | null } & (
      | { status: 'pending' }
      | { status: 'game_won' | 'series_won'; winner: SourceSide }
    )) | null
    /** Nháp đã lưu, hoặc điền sẵn từ đường và tướng đã xếp trong phòng (version 0). */
    draft: LineupDraft
  } | null
  matches: MatchOption[]
  published: {
    context: BroadcastContext
    presentation: Presentation | null
    /** Lượt LINEUP còn phát lại được, kể cả vừa hết hạn; null sau HIDE, đổi ván hoặc hủy ván. */
    replayPresentationId: string | null
    stale: 'ROSTER' | 'SCORE' | 'RESULT' | null
  } | null
  outputs: OutputPresence[]
}

export interface PreviewRequest {
  /** RESULT_FRAME dùng editing.result.context; các cảnh khác dùng editing.context. */
  context: BroadcastContext
  scene: Scene
  swapSides: boolean
  layoutProfile: LayoutProfile
  durationSeconds: Duration
  showCountdown: boolean
}
export interface PreviewIssue { code: ErrorCode; memberId?: string; missing?: ('lane' | 'hero')[] }
export type PreviewResult = {
  sourceVersion: string
  content: ScenePayload | null
  errors: PreviewIssue[]
  warnings: ('DUPLICATE_HERO' | 'DUPLICATE_LANE')[]
}
export type Command = { commandId: string; expectedRevision: number } & (
  | ({ action: 'PUBLISH'; sourceVersion: string } & PreviewRequest)
  | { action: 'SKIP_INTRO' | 'REPLAY'; presentationId: string }
  | { action: 'HIDE' | 'ISSUE_LINK' | 'REVOKE_LINK' | 'END' | 'REOPEN' }
)

export type ErrorCode =
  | 'FORBIDDEN' | 'NOT_FOUND' | 'CHANNEL_ENDED' | 'REVISION_CONFLICT' | 'CONTEXT_CHANGED' | 'ROSTER_CHANGED'
  | 'SOURCE_CHANGED' | 'INCOMPLETE_LINEUP' | 'INVALID_LINEUP' | 'NOTHING_TO_REPLAY' | 'COMMAND_REUSED'
  | 'INVALID_REQUEST' | 'ROOM_IN_TOURNAMENT' | 'RATE_LIMITED' | 'FEATURE_OFF'

export interface BroadcastApi {
  open(target: { roomId: string } | { tournamentId: string }): Promise<ControlState>
  readControl(channelId: string, roomId: string | null): Promise<ControlState>
  preview(channelId: string, request: PreviewRequest): Promise<PreviewResult>
  saveDraft(channelId: string, draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft>
  command(channelId: string, command: Command): Promise<ControlState>
}
export interface OutputTransport {
  read(grant: string, knownRevision: number, ack: OutputAck | null, signal: AbortSignal): Promise<OutputEnvelope>
}
