import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Info,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { createMockBroadcast, type BroadcastSource } from '../api/mockBroadcast'
import { createSupabaseBroadcast } from '../api/supabaseBroadcast'
import type {
  BroadcastApi,
  BroadcastContext,
  ControlState,
  Duration,
  LayoutProfile,
  MatchOption,
  OutputPresence,
  Presentation,
  PreviewRequest,
  Scene,
  ScenePayload,
} from '../contract'
import { useAppConfig } from '../../../platform/store'
import { ERROR_MESSAGES } from '../errors'
import { useControl, type UseControlReturn } from '../useControl'
import {
  getAutoSceneStorageKey,
  readAutoSceneSetting,
  useOptionalBroadcastControl,
  writeAutoSceneSetting,
  type BroadcastControlContextValue,
  type ResultProfile,
} from './broadcastControlContext'
import { LineupPreviewButton } from './LineupPreviewButton'
import { LineupSummary } from './LineupSummary'
import { SceneFrame } from './SceneFrame'
import './control.css'

export interface ControlPanelProps {
  target?: { roomId: string } | { tournamentId: string } | null
  initialRoomId?: string | null
  mockSource?: BroadcastSource | null
  api?: BroadcastApi
  defaultExpanded?: boolean
  onEditLineup?: () => void
}

type HeadPillState = { tone: 'air' | 'ok' | 'warn' | 'bad'; label: string }

function profileObsHint(profile: LayoutProfile): string {
  if (profile === 'safe-16x9') {
    return 'Trong OBS, thu nguồn game vào vùng trống giữa hai dải: rộng 1564, cao 880, cách trên 112.'
  }
  if (profile === 'cutout-16x9') {
    return 'Trong OBS, kéo nguồn game rộng đúng 1920, giữ nguyên tỷ lệ rồi đặt giữa khung. Đừng kéo giãn cho kín chiều cao.'
  }
  return 'Để nguồn game đủ khung 1920 × 1080 trong OBS.'
}

function handleRadioGroupKeyDown<T>(
  event: KeyboardEvent<HTMLElement>,
  values: readonly T[],
  current: T,
  onSelect: (next: T) => void,
) {
  let nextIndex = -1
  const currentIndex = values.indexOf(current)
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    nextIndex = (currentIndex + 1) % values.length
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    nextIndex = (currentIndex - 1 + values.length) % values.length
  } else if (event.key === 'Home') {
    nextIndex = 0
  } else if (event.key === 'End') {
    nextIndex = values.length - 1
  } else {
    return
  }
  event.preventDefault()
  onSelect(values[nextIndex])
  const radios = event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')
  radios[nextIndex]?.focus()
}

function getStorageKey(target: ControlPanelProps['target']): string | null {
  if (!target) return null
  return 'roomId' in target
    ? `customaov.obs-v2.open.room:${target.roomId}`
    : `customaov.obs-v2.open.tournament:${target.tournamentId}`
}

function readStoredOpen(key: string | null): boolean | null {
  if (!key) return null
  try {
    const raw = window.sessionStorage.getItem(key)
    if (raw === '1') return true
    if (raw === '0') return false
    return null
  } catch {
    return null
  }
}

function writeStoredOpen(key: string | null, open: boolean) {
  if (!key) return
  try {
    window.sessionStorage.setItem(key, open ? '1' : '0')
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

type DraftProfile = 'cutout-16x9' | 'safe-16x9' | 'direct-16x9'
type DialogState =
  | null
  | { kind: 'reissue' }
  | { kind: 'revoke' }
  | { kind: 'pick-match' }
  | { kind: 'confirm-switch'; match: MatchOption }

const SCENE_ORDER: readonly Scene[] = ['WAITING', 'DRAFT_FRAME', 'LINEUP', 'IN_GAME', 'RESULT_FRAME']

const SCENE_LABEL: Record<Scene, string> = {
  WAITING: 'Phòng chờ',
  DRAFT_FRAME: 'Cấm chọn',
  LINEUP: 'Đội hình',
  IN_GAME: 'Trong trận',
  RESULT_FRAME: 'Kết quả',
}

const PROFILE_LABEL: Record<LayoutProfile, string> = {
  'cutout-16x9': 'Khung thi đấu',
  'safe-16x9': 'Game thu nhỏ',
  'direct-16x9': 'Phủ lên game',
}

const PROFILE_DESC: Record<LayoutProfile, string> = {
  'cutout-16x9': 'Che kín màn hình, chỉ chừa tên, tướng, 4 lượt cấm mỗi đội và giờ.',
  'safe-16x9': 'Game thu nhỏ, tên đội ở dải trên và dưới.',
  'direct-16x9': 'Game giữ nguyên, chỉ hai bảng tên nhỏ ở góc trên.',
}

const DURATIONS: readonly Duration[] = [5, 10, 20, 30, null]

function durLabel(duration: Duration): string {
  return duration === null ? 'giữ' : `${duration} giây`
}

function maskGrant(origin: string, grant: string, shown: boolean): string {
  if (shown) return `${origin}/overlay#${grant}`
  const masked = grant.replace(/[0-9a-f]/gi, '•').slice(0, -4) + grant.slice(-4)
  return `${origin}/overlay#${masked}`
}

function isOutputConfirmed(outputs: OutputPresence[], revision: number, nowMs: number): boolean {
  return outputs.some(
    (o) =>
      o.state === 'rendered' &&
      o.renderedRevision === revision &&
      nowMs - Date.parse(o.lastSeenAt) <= 60_000,
  )
}

function outputStateText(output: OutputPresence): { tone: 'ok' | 'warn' | 'bad'; label: string } {
  switch (output.state) {
    case 'rendered':
      return { tone: 'ok', label: 'Đã nhận cảnh mới nhất' }
    case 'suppressed':
      return { tone: 'warn', label: 'Tự ẩn mất tín hiệu' }
    case 'error':
      return { tone: 'bad', label: 'Lỗi hiển thị' }
    default:
      return { tone: 'warn', label: 'Đang ẩn' }
  }
}

function stripPresentationMeta(payload: ScenePayload): string {
  if (payload.scene === 'LINEUP') {
    const rest = { ...payload.payload, introSkipped: false }
    return JSON.stringify({ scene: payload.scene, payload: rest })
  }
  return JSON.stringify({ scene: payload.scene, payload: payload.payload })
}

function buildThumbnailPresentation(
  editing: NonNullable<ControlState['editing']> | null,
  channelLabel: string,
  scene: Scene,
  swapSides: boolean,
  draftProfile: DraftProfile,
  resultProfile: ResultProfile,
  durationSeconds: Duration,
  showCountdown: boolean,
): Presentation | null {
  if (!editing) return null
  const aTeam = { label: editing.teams.a.label, wins: editing.bestOf === null ? null : editing.teams.a.wins, logoKey: null }
  const bTeam = { label: editing.teams.b.label, wins: editing.bestOf === null ? null : editing.teams.b.wins, logoKey: null }
  const blue = swapSides ? bTeam : aTeam
  const red = swapSides ? aTeam : bTeam
  const base = {
    eventLabel: channelLabel,
    roundLabel: editing.roundLabel,
    gameNumber: scene === 'RESULT_FRAME' ? (editing.result?.gameNumber ?? null) : editing.gameNumber,
    bestOf: editing.bestOf,
    blue,
    red,
  }
  const mapSide = (s: 'a' | 'b'): 'blue' | 'red' =>
    !swapSides ? (s === 'a' ? 'blue' : 'red') : s === 'a' ? 'red' : 'blue'

  const startsAt = '2026-12-24T00:00:00.000Z'
  if (scene === 'WAITING') {
    const split = editing.members.length > 0
    return {
      scene: 'WAITING',
      presentationId: 'thumb-waiting',
      startsAt,
      expiresAt: null,
      payload: {
        ...base,
        mode: split ? 'teams' : 'neutral',
        capacity: 10,
        slots: split
          ? editing.members.map((m, idx) => ({
              key: `t-${idx}`,
              side: mapSide(m.side),
              name: m.name,
            }))
          : editing.waiting.map((w, idx) => ({ key: `w-${idx}`, side: null, name: w.name })),
        reserveCount: split ? editing.waiting.length : 0,
      },
    }
  }
  if (scene === 'DRAFT_FRAME') {
    return {
      scene: 'DRAFT_FRAME',
      presentationId: 'thumb-draft',
      startsAt,
      expiresAt: null,
      payload: { ...base, layoutProfile: draftProfile },
    }
  }
  if (scene === 'IN_GAME') {
    return { scene, presentationId: 'thumb-ingame', startsAt, expiresAt: null, payload: base }
  }
  if (scene === 'RESULT_FRAME') {
    const res = editing.result
    return {
      scene: 'RESULT_FRAME',
      presentationId: 'thumb-result',
      startsAt,
      expiresAt: null,
      payload: {
        ...base,
        layoutProfile: resultProfile,
        result:
          !res || res.status === 'pending'
            ? { status: 'pending' }
            : { status: res.status, winner: mapSide(res.winner) },
      },
    }
  }
  const slotMap = new Map(editing.draft.slots.map((s) => [s.memberId, s]))
  const readySlots = editing.members
    .map((m, idx) => {
      const ds = slotMap.get(m.memberId)
      if (!ds?.lane || !ds.hero) return null
      return {
        key: `l-${idx}`,
        side: mapSide(m.side),
        name: m.name,
        lane: ds.lane,
        hero: ds.hero,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
  return {
    scene: 'LINEUP',
    presentationId: 'thumb-lineup',
    startsAt,
    expiresAt: null,
    payload: {
      ...base,
      slots: readySlots,
      durationSeconds,
      showCountdown,
      introSkipped: false,
    },
  }
}

export function ControlPanel({
  target,
  initialRoomId = null,
  mockSource = null,
  api,
  defaultExpanded = false,
  onEditLineup,
}: ControlPanelProps) {
  const provider = useOptionalBroadcastControl()
  const resolvedTarget = target !== undefined ? target : (provider?.target ?? null)
  const storageKey = getStorageKey(resolvedTarget)
  const [expanded, setExpanded] = useState<boolean>(
    () => readStoredOpen(storageKey) ?? defaultExpanded,
  )
  const [hasOpened, setHasOpened] = useState<boolean>(expanded)
  const [barStatus, setBarStatus] = useState<HeadPillState | null>(null)
  const [tabOverride, setTabOverride] = useState<{ tab: 'control' | 'settings'; seq: number } | null>(
    null,
  )
  const panelId = useId()
  const shellRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!provider) return
    const opener = (options?: { tab?: 'control' | 'settings' }) => {
      setHasOpened(true)
      setExpanded(true)
      writeStoredOpen(storageKey, true)
      if (options?.tab) {
        setTabOverride((prev) => ({ tab: options.tab!, seq: (prev?.seq ?? 0) + 1 }))
      }
      window.setTimeout(() => {
        shellRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
      }, 0)
    }
    provider.registerPanelOpener(opener)
    return () => {
      provider.registerPanelOpener(null)
    }
  }, [provider, storageKey])

  if (provider && !provider.enabled) return null
  if (!resolvedTarget) return null

  const toggle = () => {
    const next = !expanded
    if (next) setHasOpened(true)
    setExpanded(next)
    writeStoredOpen(storageKey, next)
  }

  return (
    <div ref={shellRef} className="obs-shell">
      <button
        type="button"
        className="obs-bar"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={toggle}
      >
        <span className="obs-bar-title">Trình chiếu OBS</span>
        <span className="obs-bar-right">
          {!expanded && provider?.autoSceneNotice && (
            <span className="obs-pill obs-pill--warn" title={provider.autoSceneNotice}>Chưa tự đổi được cảnh</span>
          )}
          {!expanded && barStatus && (
            <span className={`obs-pill obs-pill--${barStatus.tone}`}>{barStatus.label}</span>
          )}
          <ChevronDown
            size={18}
            className={expanded ? 'obs-bar-chev obs-bar-chev--open' : 'obs-bar-chev'}
            aria-hidden
          />
        </span>
      </button>
      {hasOpened && (
        <div id={panelId} className="obs-shell-body" hidden={!expanded}>
          {provider ? (
            <ControlPanelView
              target={resolvedTarget}
              control={provider.control}
              provider={provider}
              onEditLineup={onEditLineup}
              onStatusChange={setBarStatus}
              tabOverride={tabOverride}
            />
          ) : (
            <ControlPanelStandalone
              target={resolvedTarget}
              initialRoomId={initialRoomId}
              mockSource={mockSource}
              api={api}
              onEditLineup={onEditLineup}
              onStatusChange={setBarStatus}
              tabOverride={tabOverride}
            />
          )}
        </div>
      )}
    </div>
  )
}

interface ControlPanelStandaloneProps {
  target: { roomId: string } | { tournamentId: string }
  initialRoomId?: string | null
  mockSource?: BroadcastSource | null
  api?: BroadcastApi
  onEditLineup?: () => void
  onStatusChange: (status: HeadPillState | null) => void
  tabOverride: { tab: 'control' | 'settings'; seq: number } | null
}

function ControlPanelStandalone({
  target,
  initialRoomId = null,
  mockSource = null,
  api: apiProp,
  onEditLineup,
  onStatusChange,
  tabOverride,
}: ControlPanelStandaloneProps) {
  const mockSourceRef = useRef<BroadcastSource | null>(mockSource)
  mockSourceRef.current = mockSource

  const api = useMemo<BroadcastApi>(() => {
    if (apiProp) return apiProp
    const mode = import.meta.env.VITE_DATA_SOURCE
    if (mode === 'supabase') return createSupabaseBroadcast()
    if (mode === 'mock') {
      return createMockBroadcast({ getSource: () => mockSourceRef.current })
    }
    return {
      async open() {
        throw new Error('Nguồn dữ liệu không hợp lệ.')
      },
      async readControl() {
        throw new Error('Nguồn dữ liệu không hợp lệ.')
      },
      async preview() {
        throw new Error('Nguồn dữ liệu không hợp lệ.')
      },
      async saveDraft() {
        throw new Error('Nguồn dữ liệu không hợp lệ.')
      },
      async command() {
        throw new Error('Nguồn dữ liệu không hợp lệ.')
      },
    }
  }, [apiProp])

  const control = useControl({ api, target, initialRoomId })

  return (
    <ControlPanelView
      target={target}
      control={control}
      provider={null}
      onEditLineup={onEditLineup}
      onStatusChange={onStatusChange}
      tabOverride={tabOverride}
    />
  )
}

interface ControlPanelViewProps {
  target: { roomId: string } | { tournamentId: string }
  control: UseControlReturn
  provider: BroadcastControlContextValue | null
  onEditLineup?: () => void
  onStatusChange: (status: HeadPillState | null) => void
  tabOverride: { tab: 'control' | 'settings'; seq: number } | null
}

function ControlPanelView({
  target,
  control,
  provider,
  onEditLineup,
  onStatusChange,
  tabOverride,
}: ControlPanelViewProps) {
  const { state, previewResult } = control
  const autoSceneId = useId()
  const autoSceneKey = getAutoSceneStorageKey(target)

  const [tab, setTab] = useState<'control' | 'settings'>('control')
  const [scene, setScene] = useState<Scene>('LINEUP')
  const [localSwapSides, setLocalSwapSides] = useState(false)
  const [introSeq, setIntroSeq] = useState(0)
  const [draftProfile, setDraftProfile] = useState<DraftProfile>('cutout-16x9')
  const [localResultProfile, setLocalResultProfile] = useState<ResultProfile>('safe-16x9')
  const [localAutoScene, setLocalAutoScene] = useState<boolean>(() =>
    readAutoSceneSetting(autoSceneKey),
  )
  const [duration, setDuration] = useState<Duration>(20)
  const [showCountdown, setShowCountdown] = useState(true)
  const [linkShown, setLinkShown] = useState(false)
  const [dismissedConflict, setDismissedConflict] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)
  const initialScenePickedRef = useRef(false)

  const swapSides = provider ? provider.swapSides : localSwapSides
  const setSwapSides = provider ? provider.setSwapSides : setLocalSwapSides
  const swapSidesLocked = provider?.swapSidesLocked ?? false
  const resultProfile = provider ? provider.resultProfile : localResultProfile
  const setResultProfile = provider ? provider.setResultProfile : setLocalResultProfile
  const autoScene = provider ? provider.autoScene : localAutoScene
  const setAutoScene = useCallback(
    (next: boolean) => {
      if (provider) {
        provider.setAutoScene(next)
      } else {
        setLocalAutoScene(next)
        writeAutoSceneSetting(autoSceneKey, next)
      }
    },
    [provider, autoSceneKey],
  )

  useEffect(() => {
    if (!provider) {
      setLocalAutoScene(readAutoSceneSetting(autoSceneKey))
    }
  }, [provider, autoSceneKey])

  useEffect(() => {
    if (tabOverride) {
      setTab(tabOverride.tab)
    }
  }, [tabOverride])

  const chooseScene = useCallback((next: Scene) => {
    initialScenePickedRef.current = true
    setIntroSeq(0)
    setScene(next)
  }, [])

  useEffect(() => {
    if (!state || initialScenePickedRef.current) return
    initialScenePickedRef.current = true
    const pres = state.published?.presentation ?? null
    const livePres =
      pres && (!pres.expiresAt || Date.parse(pres.expiresAt) > Date.parse(state.serverNow))
        ? pres
        : null
    if (livePres) {
      setScene(livePres.scene)
      return
    }
    const ed = state.editing
    if (!ed || ed.members.length === 0) {
      setScene('WAITING')
      return
    }
    const slotMap = new Map(ed.draft.slots.map((s) => [s.memberId, s]))
    const complete =
      ed.members.length === 10 &&
      ed.members.every((m) => {
        const ds = slotMap.get(m.memberId)
        return Boolean(ds?.lane && ds?.hero?.trim())
      })
    setScene(complete ? 'LINEUP' : 'DRAFT_FRAME')
  }, [state])

  const toastTimerRef = useRef<number | null>(null)
  const notifyLocal = useCallback((msg: string) => {
    setToastMsg(msg)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (control.error) setDismissedConflict(false)
  }, [control.error, control.errorCode])

  const activeProfile: LayoutProfile =
    scene === 'RESULT_FRAME' ? resultProfile : draftProfile

  const editing = state?.editing ?? null
  const previewContext: BroadcastContext | null =
    scene === 'RESULT_FRAME'
      ? (editing?.result?.context ?? null)
      : (editing?.context ?? null)

  const previewDepsKey = editing
    ? JSON.stringify({
        ch: state?.channel.id,
        ctx: previewContext,
        scene,
        swapSides,
        activeProfile,
        duration,
        showCountdown,
        draftVer: editing.draft.version,
        draftSlots: editing.draft.slots,
        members: editing.members,
        teams: editing.teams,
        waiting: editing.waiting,
        result: editing.result,
        gameNumber: editing.gameNumber,
        bestOf: editing.bestOf,
      })
    : null

  useEffect(() => {
    if (!state || !previewContext) return
    const req: PreviewRequest = {
      context: previewContext,
      scene,
      swapSides,
      layoutProfile: activeProfile,
      durationSeconds: duration,
      showCountdown,
    }
    void control.preview(req)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewDepsKey])

  const channel = state?.channel ?? null
  const published = state?.published ?? null
  const outputs = state?.outputs ?? []
  const matches = state?.matches ?? []

  const activePublished = useMemo(() => {
    const pres = published?.presentation ?? null
    if (!pres) return null
    if (pres.expiresAt && state?.serverNow && Date.parse(pres.expiresAt) <= Date.parse(state.serverNow)) {
      return null
    }
    return pres
  }, [published, state?.serverNow])

  const isLineupExpired = Boolean(
    published && !activePublished && published.replayPresentationId,
  )

  const previewPresentation: Presentation | null =
    previewResult?.content && previewResult.content.scene === scene
      ? {
          ...previewResult.content,
          presentationId: 'preview',
          startsAt: state?.serverNow ?? '2026-12-24T00:00:00.000Z',
          expiresAt: null,
        }
      : null

  const sameAsPublished = Boolean(
    activePublished &&
      previewResult?.content &&
      stripPresentationMeta(activePublished) === stripPresentationMeta(previewResult.content),
  )

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://customaov.vn'

  const copyGrant = async (grant: string, okMsg = 'Đã sao chép link.') => {
    const url = `${origin}/overlay#${grant}`
    try {
      await navigator.clipboard.writeText(url)
      notifyLocal(okMsg)
    } catch {
      notifyLocal('Không sao chép được link.')
    }
  }

  const copyLink = async () => {
    if (!channel?.grant) return
    await copyGrant(channel.grant)
  }

  const handleCreateLink = async (andCopy: boolean) => {
    const res = await control.issueLink()
    const newGrant = res?.channel.grant
    if (!newGrant) return
    setLinkShown(false)
    if (andCopy) {
      await copyGrant(newGrant, 'Đã tạo và sao chép link OBS.')
    } else {
      notifyLocal('Đã tạo link. Dán link vào OBS.')
    }
  }

  const missingLineupInfo = useMemo(() => {
    if (!editing || scene !== 'LINEUP') return null
    if (editing.members.length !== 10) {
      return 'Đội hình chưa đủ 10 người.'
    }
    const slotMap = new Map(editing.draft.slots.map((s) => [s.memberId, s]))
    const missingNames: string[] = []
    let missingCount = 0
    for (const m of editing.members) {
      const ds = slotMap.get(m.memberId)
      const noHero = !ds?.hero || !ds.hero.trim()
      const noLane = !ds?.lane
      if (noHero || noLane) {
        missingCount += 1
        if (missingNames.length < 2) {
          const reason = noHero && noLane ? 'đường và tướng' : noHero ? 'tướng' : 'đường'
          missingNames.push(`${m.name} thiếu ${reason}`)
        }
      }
    }
    if (missingCount === 0) return null
    return `Còn thiếu ${missingCount} ô: ${missingNames.join(', ')}${
      missingCount > 2 ? ` và ${missingCount - 2} ô khác.` : '.'
    }`
  }, [editing, scene])

  const { obs: obsOn } = useAppConfig().settings
  const publishBlocker = useMemo(() => {
    if (!state || !channel) return 'Đang tải kênh phát...'
    if (!obsOn) return ERROR_MESSAGES.FEATURE_OFF
    if (channel.status === 'ended') return 'Kênh phát đã kết thúc. Mở lại kênh để tiếp tục.'
    if (!channel.grant || outputs.length === 0) {
      return 'Mở link trong OBS để bật nút Phát.'
    }
    if (!editing) return 'Chưa chọn trận để phát.'
    if (scene === 'RESULT_FRAME' && !editing.result) {
      return 'Chưa có ván đấu nào để hiện kết quả.'
    }
    if (missingLineupInfo) return missingLineupInfo
    if (previewResult?.errors.length) {
      return 'Dữ liệu cảnh chưa hợp lệ. Hãy kiểm tra lại.'
    }
    if (!previewResult?.sourceVersion) return 'Đang chuẩn bị xem trước...'
    return null
  }, [state, channel, obsOn, outputs.length, editing, scene, missingLineupInfo, previewResult])

  const warningText = useMemo(() => {
    if (scene !== 'LINEUP' || !previewResult?.warnings.length) return null
    if (previewResult.warnings.includes('DUPLICATE_HERO')) {
      return 'Có tướng bị chọn hai lần. Vẫn phát được nếu luật phòng cho phép.'
    }
    if (previewResult.warnings.includes('DUPLICATE_LANE')) {
      return 'Có đường bị trùng trong một đội. Vẫn phát được.'
    }
    return null
  }, [scene, previewResult])

  const serverNowMs = state?.serverNow ? Date.parse(state.serverNow) : Date.now()
  const confirmed = channel ? isOutputConfirmed(outputs, channel.revision, serverNowMs) : false

  const outputBadge: { tone: 'ok' | 'warn' | 'bad'; label: string } = !channel
    ? { tone: 'warn', label: 'Đang tải...' }
    : control.error && !control.errorCode
      ? { tone: 'bad', label: 'Mất kết nối' }
      : !channel.grant || outputs.length === 0
        ? { tone: 'warn', label: 'Chưa có đầu ra' }
        : published && !confirmed
          ? { tone: 'warn', label: 'Chưa có xác nhận' }
          : { tone: 'ok', label: 'Đầu ra đã nhận' }

  const headPill: HeadPillState = useMemo(
    () =>
      activePublished
        ? { tone: 'air', label: `Đang phát / ${SCENE_LABEL[activePublished.scene]}` }
        : !channel?.grant || outputs.length === 0
          ? { tone: 'warn', label: 'Chưa có đầu ra' }
          : outputBadge.tone === 'bad'
            ? { tone: 'bad', label: 'Mất kết nối' }
            : { tone: 'ok', label: 'Đang hiện game' },
    [activePublished, channel?.grant, outputs.length, outputBadge.tone],
  )

  useEffect(() => {
    onStatusChange(state ? headPill : null)
  }, [state, headPill, onStatusChange])

  const handlePublish = async () => {
    if (publishBlocker || !previewContext || !previewResult?.sourceVersion || control.pendingCommand) {
      return
    }
    const res = await control.publish({
      context: previewContext,
      scene,
      swapSides,
      layoutProfile: activeProfile,
      durationSeconds: duration,
      showCountdown,
      sourceVersion: previewResult.sourceVersion,
    })
    if (res) {
      notifyLocal(`Đã gửi ${SCENE_LABEL[scene]}.`)
    }
  }

  const handleHide = async () => {
    const res = await control.hide()
    if (res) {
      notifyLocal('Đã gửi Hiện game.')
    }
  }

  const handlePublishNewResult = async () => {
    if (!editing?.result || !channel?.grant || outputs.length === 0) return
    setScene('RESULT_FRAME')
    const prev = await control.preview({
      context: editing.result.context,
      scene: 'RESULT_FRAME',
      swapSides,
      layoutProfile: resultProfile,
      durationSeconds: duration,
      showCountdown,
    })
    if (prev?.sourceVersion && prev.errors.length === 0) {
      const res = await control.publish({
        context: editing.result.context,
        scene: 'RESULT_FRAME',
        swapSides,
        layoutProfile: resultProfile,
        durationSeconds: duration,
        showCountdown,
        sourceVersion: prev.sourceVersion,
      })
      if (res) notifyLocal('Đã gửi Kết quả.')
    }
  }

  const selectMatchOption = async (match: MatchOption) => {
    if (!match.roomId || match.roomId === editing?.context.roomId) {
      setDialog(null)
      return
    }
    if (activePublished && published?.context.roomId !== match.roomId) {
      setDialog({ kind: 'confirm-switch', match })
      return
    }
    setDialog(null)
    await control.selectRoom(match.roomId)
    notifyLocal(`Đang soạn ${match.label}.`)
  }

  const sceneHint = (k: Scene): string => {
    if (k === 'WAITING') {
      return editing && editing.members.length > 0 ? 'Hai đội, phủ kín' : 'Danh sách vào phòng'
    }
    if (k === 'DRAFT_FRAME') return PROFILE_LABEL[draftProfile]
    if (k === 'LINEUP') return `Phủ kín, ${durLabel(duration)}`
    if (k === 'IN_GAME') return 'Mở đầu 5 giây, rồi thanh tỷ số'
    if (!editing?.result || editing.result.status === 'pending') return 'Chưa có kết quả'
    return PROFILE_LABEL[resultProfile]
  }

  const renderBanner = () => {
    if (control.error && !dismissedConflict) {
      const isConflict = control.errorCode === 'REVISION_CONFLICT'
      return (
        <div className={isConflict ? 'obs-banner' : 'obs-banner obs-banner--bad'} role="alert">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>
              {isConflict
                ? 'Kênh vừa được điều khiển từ thiết bị khác'
                : 'Không thực hiện được thao tác'}
            </strong>
            <p>{control.error}</p>
          </div>
          <div className="obs-banner-actions">
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--outline"
              onClick={() => {
                setDismissedConflict(true)
                control.clearError()
                void control.refresh()
              }}
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )
    }

    if (channel?.status === 'ended') {
      return (
        <div className="obs-banner" role="status">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Kênh phát đã kết thúc</strong>
            <p>Mở lại kênh để cấp link mới và tiếp tục phát cảnh.</p>
          </div>
          <div className="obs-banner-actions">
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--outline"
              onClick={() => void control.reopen()}
            >
              Mở lại kênh
            </button>
          </div>
        </div>
      )
    }

    if (published?.stale === 'RESULT') {
      return (
        <div className="obs-banner obs-banner--bad" role="alert">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Kết quả trận đấu vừa được sửa</strong>
            <p>Cảnh trên OBS khác với kết quả hiện tại. Nên ẩn ngay rồi phát lại bản mới.</p>
          </div>
          <div className="obs-banner-actions">
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--cut"
              onClick={() => void handleHide()}
            >
              <Eye size={16} aria-hidden />
              Hiện game
            </button>
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--outline"
              disabled={!channel?.grant || outputs.length === 0 || !editing?.result}
              onClick={() => void handlePublishNewResult()}
            >
              Phát kết quả mới
            </button>
          </div>
        </div>
      )
    }

    if (published?.stale === 'ROSTER') {
      return (
        <div className="obs-banner" role="status">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Đội hình trong phòng vừa đổi</strong>
            <p>Kiểm tra lại đội hình và xem trước trước khi phát bản mới.</p>
          </div>
        </div>
      )
    }

    if (published?.stale === 'SCORE') {
      return (
        <div className="obs-banner" role="status">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Tỷ số hoặc ván đấu vừa đổi</strong>
            <p>Duyệt lại xem trước rồi phát bản mới để cập nhật trên OBS.</p>
          </div>
        </div>
      )
    }

    if (provider?.autoSceneNotice) {
      return (
        <div className="obs-banner" role="status">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Tự đổi cảnh tạm bỏ qua một lượt</strong>
            <p>{provider.autoSceneNotice}</p>
          </div>
          <div className="obs-banner-actions">
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--outline"
              onClick={() => provider.dismissAutoSceneNotice()}
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )
    }

    if (tab === 'control' && state && (!channel?.grant || outputs.length === 0)) {
      return (
        <div className="obs-banner obs-banner--info" role="status">
          <Info size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Chưa có đầu ra</strong>
            <p>
              Chưa có OBS nào mở link của kênh này. Bạn vẫn soạn và xem trước được; nút Phát mở
              khi OBS nhận link.
            </p>
          </div>
          <div className="obs-banner-actions">
            <button
              type="button"
              className="obs-btn obs-btn--sm obs-btn--outline"
              onClick={() => setTab('settings')}
            >
              Mở Cài đặt OBS
            </button>
          </div>
        </div>
      )
    }

    return null
  }

  const renderOptionsCard = () => {
    if (!editing) {
      return (
        <section className="obs-card obs-opts" aria-labelledby="obsOptTitle">
          <h2 className="obs-card-title" id="obsOptTitle">
            Tùy chọn cảnh {SCENE_LABEL[scene]}
          </h2>
          <p className="obs-empty-note">Chọn một trận trong giải để soạn và phát lên OBS.</p>
        </section>
      )
    }

    const split = editing.members.length > 0
    const swapToggle = (help: string) => (
      <label className="obs-switch" htmlFor="obsSwSwap">
        <span>{swapSidesLocked ? 'Đổi bên xanh và đỏ (theo phòng đấu)' : 'Đổi bên xanh và đỏ'}</span>
        <input
          id="obsSwSwap"
          type="checkbox"
          role="switch"
          checked={swapSides}
          disabled={swapSidesLocked}
          onChange={(e) => setSwapSides(e.target.checked)}
        />
        {help ? <span className="sr-only">{help}</span> : null}
      </label>
    )

    let body: React.ReactNode = null
    if (scene === 'WAITING') {
      const count = split ? editing.members.length + editing.waiting.length : editing.waiting.length
      body = (
        <>
          <ul className="obs-facts">
            <li>
              <span>Người trong phòng</span>
              <strong>{count}</strong>
            </li>
            <li>
              <span>Chia đội</span>
              <strong>{split ? 'Đã chia' : 'Chưa chia'}</strong>
            </li>
            {split && (
              <li>
                <span>Dự bị</span>
                <strong>{editing.waiting.length} người, chỉ hiện con số</strong>
              </li>
            )}
          </ul>
          <p className="obs-help">
            {count === 0
              ? 'Phòng chưa có ai. Vẫn phát được để người xem biết phòng đang mở.'
              : split
                ? 'Cảnh hiện hai đội theo đội hình đã chia.'
                : 'Chưa chia đội nên cảnh hiện danh sách theo thứ tự vào phòng, không gán bên xanh hay đỏ.'}
          </p>
          {split && (
            <div>
              {swapToggle('Chỉ đổi cách bày trên sóng, không đổi đội trong phòng.')}
              <p className="obs-help">Chỉ đổi cách bày trên sóng, không đổi đội trong phòng.</p>
            </div>
          )}
        </>
      )
    } else if (scene === 'DRAFT_FRAME') {
      const draftProfiles: DraftProfile[] = ['cutout-16x9', 'safe-16x9', 'direct-16x9']
      body = (
        <>
          <fieldset className="obs-fs">
            <legend className="obs-field-title">Mẫu khung</legend>
            <div
              className="obs-profile obs-profile--3"
              role="radiogroup"
              aria-label="Mẫu khung Cấm chọn"
              onKeyDown={(e) => handleRadioGroupKeyDown(e, draftProfiles, draftProfile, setDraftProfile)}
            >
              {draftProfiles.map((k) => {
                const illClass =
                  k === 'cutout-16x9'
                    ? 'obs-pf-ill obs-pf-ill--cutout'
                    : k === 'safe-16x9'
                      ? 'obs-pf-ill obs-pf-ill--safe'
                      : 'obs-pf-ill obs-pf-ill--direct'
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={draftProfile === k}
                    tabIndex={draftProfile === k ? 0 : -1}
                    onClick={() => setDraftProfile(k)}
                  >
                    <span className={illClass} aria-hidden="true">
                      <i className="g" />
                      <i className="t" />
                      <i className="b" />
                      <i className="c" />
                      <i className="d" />
                    </span>
                    <span className="obs-pf-text">
                      <strong>{PROFILE_LABEL[k]}</strong>
                      <small>{PROFILE_DESC[k]}</small>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="obs-help">{profileObsHint(draftProfile)}</p>
          </fieldset>
          <div>
            {swapToggle('Dùng khi đội trong game ngồi ngược bên với phòng.')}
            <p className="obs-help">Dùng khi đội trong game ngồi ngược bên với phòng.</p>
          </div>
          <p className="obs-help">
            Khung không vẽ đồng hồ và không đoán tướng. Lượt cấm chọn xem trực tiếp trong game.
          </p>
        </>
      )
    } else if (scene === 'IN_GAME') {
      body = (
        <>
          <p className="obs-help">
            Bấm Phát khi vào trận: hai tướng lao vào, hiện tên hai đội, rồi thu lại thành thanh tỷ số ở cạnh trên.
          </p>
          <button type="button" className="obs-btn obs-btn--sm obs-btn--outline" onClick={() => setIntroSeq((n) => n + 1)}>
            Xem thử đoạn mở
          </button>
          <p className="obs-help">{profileObsHint('cutout-16x9')}</p>
          <div>
            {swapToggle('Dùng khi đội trong game ngồi ngược bên với phòng.')}
            <p className="obs-help">Dùng khi đội trong game ngồi ngược bên với phòng.</p>
          </div>
        </>
      )
    } else if (scene === 'RESULT_FRAME') {
      const r = editing.result
      const resultProfiles: ResultProfile[] = ['safe-16x9', 'direct-16x9']
      const resultText = !r
        ? 'Chưa có ván đấu nào'
        : r.status === 'pending'
          ? 'Chưa có kết quả'
          : `${editing.teams[r.winner].label} ${
              r.status === 'series_won'
                ? 'thắng loạt'
                : r.gameNumber !== null
                  ? `thắng ván ${r.gameNumber}`
                  : 'thắng ván'
            }`
      body = (
        <>
          <ul className="obs-facts">
            <li>
              <span>{r?.gameNumber !== null && r?.gameNumber !== undefined ? `Ván ${r.gameNumber}` : 'Kết quả trận'}</span>
              <strong>{resultText}</strong>
            </li>
            {editing.bestOf !== null && editing.teams.a.wins !== null && editing.teams.b.wins !== null && (
              <li>
                <span>Tỷ số loạt</span>
                <strong>
                  {editing.teams.a.wins}–{editing.teams.b.wins}
                </strong>
              </li>
            )}
          </ul>
          {!r ? (
            <p className="obs-empty-note">Chưa có ván đấu nào để hiện kết quả.</p>
          ) : (
            <p className="obs-help">
              {r.status === 'pending'
                ? r.gameNumber !== null
                  ? `Cảnh chỉ hiện "Kết quả ván ${r.gameNumber}" tới khi có kết quả.`
                  : 'Cảnh chỉ hiện "Kết quả" tới khi có kết quả.'
                : 'Kết quả do chủ phòng nhập, chưa xác minh từ game.'}
            </p>
          )}
          <fieldset className="obs-fs">
            <legend className="obs-field-title">Mẫu khung</legend>
            <div
              className="obs-profile"
              role="radiogroup"
              aria-label="Mẫu khung Kết quả"
              onKeyDown={(e) => handleRadioGroupKeyDown(e, resultProfiles, resultProfile, setResultProfile)}
            >
              {resultProfiles.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={resultProfile === k}
                  tabIndex={resultProfile === k ? 0 : -1}
                  onClick={() => setResultProfile(k)}
                >
                  <span
                    className={`obs-pf-ill obs-pf-ill--${k === 'safe-16x9' ? 'safe' : 'direct'}`}
                    aria-hidden="true"
                  >
                    <i className="g" />
                    <i className="t" />
                    <i className="b" />
                  </span>
                  <span className="obs-pf-text">
                    <strong>{PROFILE_LABEL[k]}</strong>
                    <small>{PROFILE_DESC[k]}</small>
                  </span>
                </button>
              ))}
            </div>
            <p className="obs-help">{profileObsHint(resultProfile)}</p>
          </fieldset>
          {swapToggle('')}
        </>
      )
    } else {
      body = (
        <>
          <fieldset className="obs-fs">
            <legend className="obs-field-title">Thời gian trình chiếu</legend>
            <div
              className="obs-seg"
              role="radiogroup"
              aria-label="Thời gian trình chiếu"
              onKeyDown={(e) => handleRadioGroupKeyDown(e, DURATIONS, duration, setDuration)}
            >
              {DURATIONS.map((d) => (
                <button
                  key={String(d)}
                  type="button"
                  role="radio"
                  aria-checked={duration === d}
                  tabIndex={duration === d ? 0 : -1}
                  onClick={() => setDuration(d)}
                >
                  {d === null ? 'Giữ' : `${d} giây`}
                </button>
              ))}
            </div>
            <p className="obs-help">
              {duration !== null
                ? `Tự ẩn sau ${duration} giây. 5 giây hiện cả hai đội; từ 10 giây có giới thiệu từng cặp đường.`
                : 'Giữ trên sóng tới khi bạn chọn Hiện game.'}
            </p>
          </fieldset>
          <div className="obs-sw-pair">
            {duration !== null && (
              <label className="obs-switch" htmlFor="obsSwCountdown">
                <span>Hiện đếm ngược trên sóng</span>
                <input
                  id="obsSwCountdown"
                  type="checkbox"
                  role="switch"
                  checked={showCountdown}
                  onChange={(e) => setShowCountdown(e.target.checked)}
                />
              </label>
            )}
            {swapToggle('')}
          </div>
        </>
      )
    }

    return (
      <section className="obs-card obs-opts" aria-labelledby="obsOptTitle">
        <h2 className="obs-card-title" id="obsOptTitle">
          Tùy chọn cảnh {SCENE_LABEL[scene]}
        </h2>
        {body}
      </section>
    )
  }

  if (control.loading && !state) {
    return (
      <section className="obs-panel" aria-label="Điều khiển trình chiếu OBS">
        <div className="obs-card">Đang tải bảng điều khiển OBS…</div>
      </section>
    )
  }

  if (!state && control.error) {
    return (
      <section className="obs-panel" aria-label="Điều khiển trình chiếu OBS">
        <div className="obs-banner obs-banner--bad" role="alert">
          <AlertTriangle size={18} aria-hidden />
          <div className="obs-banner-body">
            <strong>Không mở được bảng điều khiển OBS</strong>
            <p>{control.error}</p>
          </div>
        </div>
      </section>
    )
  }

  if (!state || !channel) return null

  const otherMatchOnAir =
    activePublished &&
    editing &&
    published?.context.roomId !== editing.context.roomId
      ? matches.find((m) => m.roomId === published?.context.roomId)
      : null

  const publishedCaption = !activePublished
    ? isLineupExpired
      ? 'Đội hình đã hết giờ, OBS đang hiện game.'
      : `OBS đang hiện game${outputs.length > 0 ? '.' : ', chưa có đầu ra.'}`
    : `${SCENE_LABEL[activePublished.scene]}${
        activePublished.scene === 'LINEUP'
          ? activePublished.expiresAt
            ? `, ${durLabel(activePublished.payload.durationSeconds)}`
            : ', giữ tới khi ẩn'
          : activePublished.scene === 'DRAFT_FRAME' || activePublished.scene === 'RESULT_FRAME'
            ? `, ${PROFILE_LABEL[activePublished.payload.layoutProfile]}`
            : ''
      }`

  return (
    <section className="obs-panel" aria-label="Điều khiển trình chiếu OBS">
      <div className="obs-head">
        <div className="obs-ph-row">
          <div className="obs-ph-title">
            <p>
              {channel.kind === 'tournament' && (
                <>
                  {channel.label}
                  <i className="obs-sep">/</i>
                </>
              )}
              {editing ? (
                <>
                  {editing.roundLabel ? (
                    <>
                      {editing.roundLabel}
                      <i className="obs-sep">/</i>
                    </>
                  ) : null}
                  {editing.teams.a.label} vs {editing.teams.b.label}
                  {editing.bestOf !== null && (
                    <>
                      <i className="obs-sep">/</i>
                      Ván {editing.gameNumber} BO{editing.bestOf}
                    </>
                  )}
                </>
              ) : (
                'Chưa chọn trận'
              )}
              {(channel.kind === 'tournament' || matches.length > 0) && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="obs-link-btn"
                    onClick={() => setDialog({ kind: 'pick-match' })}
                  >
                    Đổi trận
                  </button>
                </>
              )}
            </p>
          </div>
          <span className={`obs-pill obs-pill--${headPill.tone}`} role="status">
            {headPill.label}
          </span>
        </div>

        {otherMatchOnAir && (
          <p className="obs-help">
            OBS đang hiện cảnh của trận khác: {otherMatchOnAir.label} / {otherMatchOnAir.teamA ?? ''} vs{' '}
            {otherMatchOnAir.teamB ?? ''}.
          </p>
        )}

        <div className="obs-tabs" role="tablist" aria-label="Phần điều khiển OBS">
          <button
            type="button"
            role="tab"
            id="obs-tab-control"
            aria-controls="obs-tp-control"
            aria-selected={tab === 'control'}
            onClick={() => setTab('control')}
          >
            Điều khiển
          </button>
          <button
            type="button"
            role="tab"
            id="obs-tab-settings"
            aria-controls="obs-tp-settings"
            aria-selected={tab === 'settings'}
            onClick={() => setTab('settings')}
          >
            Cài đặt OBS
          </button>
        </div>
      </div>

      {renderBanner()}

      {tab === 'control' ? (
        <div role="tabpanel" id="obs-tp-control" aria-labelledby="obs-tab-control" className="obs-ctl">
          <div className="obs-stage-col">
            <section className="obs-preview" aria-labelledby="obsPvTitle">
              <h3 className="sr-only" id="obsPvTitle">
                Xem trước
              </h3>
              <div className="obs-pv-stage">
                <SceneFrame
                  presentation={previewPresentation}
                  emptyLabel={
                    scene === 'LINEUP'
                      ? ''
                      : editing
                        ? 'Chưa có xem trước phù hợp'
                        : 'Chưa chọn trận'
                  }
                  className="obs-mini--lg"
                  introSeq={introSeq}
                />
                {scene === 'LINEUP' && !previewPresentation && (
                  <div className="obs-pv-overlay">
                    <p>
                      {!editing || editing.members.length === 0
                        ? 'Chia đội trước rồi khai báo đội hình'
                        : 'Khai báo đủ đường và tướng cho 10 người ở phòng để xem trước'}
                    </p>
                  </div>
                )}
              </div>
              <div className="obs-pv-cap">
                <span>
                  <span className="obs-pv-more">
                    Xem trước<i className="obs-sep">/</i>1920 × 1080<i className="obs-sep">/</i>
                  </span>
                  {SCENE_LABEL[scene]}
                  {scene === 'LINEUP' ? (
                    <>
                      {`, ${durLabel(duration)}`}
                      {showCountdown && duration ? (
                        <span className="obs-pv-more">, có đếm ngược</span>
                      ) : null}
                    </>
                  ) : scene === 'DRAFT_FRAME' || scene === 'RESULT_FRAME' ? (
                    `, ${PROFILE_LABEL[activeProfile]}`
                  ) : (
                    ''
                  )}
                </span>
                <span className="obs-pv-cap-right">
                  {scene === 'LINEUP' && previewPresentation?.scene === 'LINEUP' && (
                    <LineupPreviewButton
                      slots={previewPresentation.payload.slots}
                      teams={{
                        blue: previewPresentation.payload.blue,
                        red: previewPresentation.payload.red,
                      }}
                      gameNumber={previewPresentation.payload.gameNumber}
                      bestOf={previewPresentation.payload.bestOf}
                      eventLabel={previewPresentation.payload.eventLabel}
                      roundLabel={previewPresentation.payload.roundLabel}
                    />
                  )}
                  <span className={sameAsPublished ? 'obs-pv-state obs-pv-state--same' : 'obs-pv-state'}>
                    {sameAsPublished ? 'Giống cảnh đang phát' : 'Chưa phát bản này'}
                  </span>
                </span>
              </div>
            </section>

            {renderOptionsCard()}
          </div>

          <div className="obs-side-col">
            <section
              className={activePublished ? 'obs-onair obs-onair--on' : 'obs-onair'}
              aria-labelledby="obsOaTitle"
            >
              <div className="obs-oa-head">
                <h3 id="obsOaTitle">Đang trên sóng</h3>
                <span>{published ? outputBadge.label : ''}</span>
              </div>
              <SceneFrame
                presentation={activePublished}
                live
                emptyLabel={isLineupExpired ? 'Hết giờ, đang hiện game' : 'Đang hiện game'}
                className="obs-mini--air"
              />
              <p className="obs-oa-cap">
                <strong>{publishedCaption}</strong>
                {published?.stale && (
                  <span className="obs-warn-text">
                    {published.stale === 'ROSTER'
                      ? 'Đội hình đã đổi so với cảnh đang phát.'
                      : published.stale === 'RESULT'
                        ? 'Kết quả đã đổi so với cảnh đang phát.'
                        : 'Tỷ số đã đổi so với cảnh đang phát.'}
                  </span>
                )}
              </p>
              {published?.replayPresentationId && (
                <div className="obs-oa-actions">
                  {activePublished?.scene === 'LINEUP' && !activePublished.payload.introSkipped && (
                    <button
                      type="button"
                      className="obs-btn obs-btn--sm obs-btn--outline"
                      disabled={control.pendingCommand !== null}
                      onClick={() => void control.skip(activePublished.presentationId)}
                    >
                      <SkipForward size={16} aria-hidden />
                      Bỏ qua phần mở
                    </button>
                  )}
                  <button
                    type="button"
                    className="obs-btn obs-btn--sm obs-btn--outline"
                    disabled={control.pendingCommand !== null}
                    onClick={() => void control.replay(published.replayPresentationId!)}
                  >
                    <RotateCcw size={16} aria-hidden />
                    Phát lại
                  </button>
                </div>
              )}
            </section>

            <section className="obs-scenes-card" aria-labelledby="obsScTitle">
              <h2 className="obs-scenes-title" id="obsScTitle">
                Chọn cảnh
              </h2>
              <div
                className="obs-scenes"
                role="radiogroup"
                aria-labelledby="obsScTitle"
                onKeyDown={(e) => handleRadioGroupKeyDown(e, SCENE_ORDER, scene, chooseScene)}
              >
                {SCENE_ORDER.map((k) => {
                  const thumb = buildThumbnailPresentation(
                    editing,
                    channel.label,
                    k,
                    swapSides,
                    draftProfile,
                    resultProfile,
                    duration,
                    showCountdown,
                  )
                  const onAirMatch = activePublished?.scene === k
                  return (
                    <button
                      key={k}
                      type="button"
                      className="obs-scene"
                      role="radio"
                      aria-checked={scene === k}
                      tabIndex={scene === k ? 0 : -1}
                      onClick={() => chooseScene(k)}
                    >
                      <SceneFrame
                        presentation={thumb}
                        emptyLabel={SCENE_LABEL[k]}
                        className="obs-mini--thumb"
                      />
                      <span className="obs-sc-text">
                        <strong>{SCENE_LABEL[k]}</strong>
                        <small>{sceneHint(k)}</small>
                      </span>
                      {onAirMatch ? (
                        <span className="obs-on-air-tag">Đang phát</span>
                      ) : scene === k ? (
                        <span className="obs-sc-check" aria-hidden>
                          <Check size={16} />
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>

              <div className="obs-actions" role="region" aria-label="Phát và ẩn">
                {(publishBlocker || warningText) && (
                  <p className="obs-note obs-note--warn" id="obsActNote">
                    {publishBlocker ?? warningText}
                  </p>
                )}
                <button
                  type="button"
                  className="obs-btn obs-btn--primary obs-act-publish"
                  disabled={Boolean(publishBlocker) || control.pendingCommand !== null}
                  aria-describedby={publishBlocker || warningText ? 'obsActNote' : undefined}
                  onClick={() => void handlePublish()}
                >
                  <Play size={16} aria-hidden />
                  <span>Phát {SCENE_LABEL[scene]}</span>
                  {scene === 'LINEUP' && (
                    <span className="obs-pub-dur">· {durLabel(duration)}</span>
                  )}
                </button>
                <div className="obs-act-row">
                  <button
                    type="button"
                    className="obs-btn obs-btn--cut"
                    onClick={() => void handleHide()}
                  >
                    <Eye size={16} aria-hidden />
                    <span>Hiện game</span>
                  </button>
                  {channel.grant ? (
                    <button
                      type="button"
                      className="obs-btn obs-btn--outline obs-act-copy"
                      onClick={() => void copyLink()}
                    >
                      <Copy size={16} aria-hidden />
                      <span>Sao chép link OBS</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="obs-btn obs-btn--outline obs-act-copy"
                      disabled={channel.status === 'ended' || control.pendingCommand !== null}
                      onClick={() => void handleCreateLink(true)}
                    >
                      <Copy size={16} aria-hidden />
                      <span>Tạo link OBS</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="obs-auto-scene">
                <label className="obs-switch" htmlFor={autoSceneId}>
                  <span>Tự đổi cảnh</span>
                  <input
                    id={autoSceneId}
                    type="checkbox"
                    role="switch"
                    checked={autoScene}
                    onChange={(e) => setAutoScene(e.target.checked)}
                  />
                </label>
                <p className="obs-help">
                  Tự phát Phòng chờ, Khung thi đấu và Kết quả theo bước phòng. Đội hình chỉ phát khi bấm nút.
                </p>
              </div>
            </section>
          </div>

          {editing && (
            <div className="obs-editor-slot">
              <LineupSummary
                editing={editing}
                swapSides={swapSides}
                onEditLineup={onEditLineup}
              />
            </div>
          )}
        </div>
      ) : (
        <div role="tabpanel" id="obs-tp-settings" aria-labelledby="obs-tab-settings" className="obs-settings">
          <div className="obs-set-col">
            <section className="obs-card" aria-labelledby="obsLkTitle">
              <h2 className="obs-card-title" id="obsLkTitle">
                Link nguồn trình duyệt
              </h2>
              {channel.grant ? (
                <>
                  <div className="obs-link-field" data-testid="obs-link-field">
                    {maskGrant(origin, channel.grant, linkShown)}
                  </div>
                  <div className="obs-link-actions">
                    <button
                      type="button"
                      className="obs-btn obs-btn--outline"
                      onClick={() => void copyLink()}
                    >
                      <Copy size={16} aria-hidden />
                      Sao chép link
                    </button>
                    <button
                      type="button"
                      className="obs-btn obs-btn--ghost"
                      aria-pressed={linkShown}
                      onClick={() => setLinkShown((v) => !v)}
                    >
                      {linkShown ? 'Ẩn link' : 'Hiện link'}
                    </button>
                  </div>
                  <p className="obs-help">
                    Ai có link đều xem được cảnh đang phát. Chỉ dán vào OBS, không gửi vào nhóm chat.
                  </p>
                </>
              ) : (
                <>
                  <p className="obs-empty-note">Chưa có link. Tạo link rồi dán vào OBS.</p>
                  <div className="obs-link-actions">
                    <button
                      type="button"
                      className="obs-btn obs-btn--primary"
                      disabled={channel.status === 'ended' || control.pendingCommand !== null}
                      onClick={() => void handleCreateLink(false)}
                    >
                      Tạo link
                    </button>
                  </div>
                </>
              )}
            </section>

            <section className="obs-card" aria-labelledby="obsOuTitle">
              <h2 className="obs-card-title" id="obsOuTitle">
                Đầu ra đang nhận <small>{outputs.length} nguồn</small>
              </h2>
              {outputs.length > 0 ? (
                <ul className="obs-outs">
                  {outputs.map((o, idx) => {
                    const statusInfo = outputStateText(o)
                    return (
                      <li key={o.clientId}>
                        <span>OBS nguồn #{idx + 1}</span>
                        <span className={`obs-status obs-status--${statusInfo.tone}`}>
                          {statusInfo.label}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="obs-empty-note">
                  Chưa có OBS nào mở link này. Làm theo 5 bước bên cạnh.
                </p>
              )}
            </section>

            {channel.grant && (
              <section className="obs-card" aria-labelledby="obsRkTitle">
                <h2 className="obs-card-title" id="obsRkTitle">
                  Đổi link
                </h2>
                <p className="obs-help">Dùng khi link bị lộ. Link cũ ngừng hoạt động ngay.</p>
                <div className="obs-link-actions">
                  <button
                    type="button"
                    className="obs-btn obs-btn--danger"
                    disabled={channel.status === 'ended'}
                    onClick={() => setDialog({ kind: 'reissue' })}
                  >
                    Cấp link mới
                  </button>
                  <button
                    type="button"
                    className="obs-btn obs-btn--ghost"
                    onClick={() => setDialog({ kind: 'revoke' })}
                  >
                    Tắt link
                  </button>
                </div>
              </section>
            )}
          </div>

          <section className="obs-card" aria-labelledby="obsObTitle">
            <h2 className="obs-card-title" id="obsObTitle">
              Dán vào OBS
            </h2>
            <ol className="obs-steps">
              <li>
                <p>
                  Trong OBS, ở khung <strong>Nguồn (Sources)</strong>, chọn <strong>+</strong> rồi chọn{' '}
                  <strong>Trình duyệt (Browser)</strong>.
                </p>
              </li>
              <li>
                <p>
                  Đặt tên dễ nhận, ví dụ <code>CustomAOV</code>, rồi chọn <strong>OK</strong>.
                </p>
              </li>
              <li>
                <p>
                  Ở ô <strong>URL</strong>, dán link vừa sao chép.
                </p>
              </li>
              <li>
                <p>
                  Đặt <strong>Chiều rộng</strong> <code>1920</code>, <strong>Chiều cao</strong>{' '}
                  <code>1080</code>, bật <strong>Use custom frame rate</strong> <code>30</code> FPS,
                  bỏ chọn <strong>Shutdown source when not visible</strong> và{' '}
                  <strong>Refresh browser when scene becomes active</strong> rồi chọn <strong>OK</strong>.
                </p>
              </li>
              <li>
                <p>
                  Kéo nguồn <code>CustomAOV</code> lên trên nguồn game trong danh sách{' '}
                  <strong>Nguồn</strong>. Khi OBS mở link, bảng này hiện{' '}
                  <strong>Đầu ra đã nhận</strong>.
                </p>
              </li>
            </ol>
          </section>
        </div>
      )}

      {toastMsg && (
        <div className="obs-status obs-status--ok" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}

      <Modal
        open={dialog?.kind === 'reissue'}
        onClose={() => setDialog(null)}
        title="Cấp link mới?"
      >
        <p className="obs-help">
          Link cũ ngừng hoạt động ngay, OBS đang dùng link cũ sẽ trống và cảnh đang phát bị ẩn.
          Bạn cần dán link mới vào OBS.
        </p>
        <div className="obs-dlg-actions">
          <button type="button" className="obs-btn obs-btn--ghost" onClick={() => setDialog(null)}>
            Hủy
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--danger"
            onClick={() => {
              setDialog(null)
              setLinkShown(false)
              void control.issueLink().then((res) => {
                if (res) notifyLocal('Đã cấp link mới. Dán link vào OBS.')
              })
            }}
          >
            Cấp link mới
          </button>
        </div>
      </Modal>

      <Modal
        open={dialog?.kind === 'revoke'}
        onClose={() => setDialog(null)}
        title="Tắt link?"
      >
        <p className="obs-help">OBS sẽ trống tới khi bạn cấp link mới và dán lại vào OBS.</p>
        <div className="obs-dlg-actions">
          <button type="button" className="obs-btn obs-btn--ghost" onClick={() => setDialog(null)}>
            Hủy
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--danger"
            onClick={() => {
              setDialog(null)
              void control.revokeLink().then((res) => {
                if (res) notifyLocal('Đã tắt link.')
              })
            }}
          >
            Tắt link
          </button>
        </div>
      </Modal>

      <Modal
        open={dialog?.kind === 'pick-match'}
        onClose={() => setDialog(null)}
        title="Chọn trận để soạn"
      >
        <p className="obs-help">Đổi trận để soạn không đổi cảnh đang phát.</p>
        <div className="obs-rounds">
          <div className="obs-round">
            <ul>
              {matches.map((m) => {
                const ready = Boolean(m.roomId && m.teamA && m.teamB)
                const isCurrent = m.roomId !== null && m.roomId === editing?.context.roomId
                const isOnAir =
                  activePublished !== null &&
                  m.roomId !== null &&
                  published?.context.roomId === m.roomId
                const tag = isCurrent
                  ? 'Đang soạn'
                  : isOnAir
                    ? 'Đang phát'
                    : m.finalized
                      ? 'Đã xong'
                      : ready
                        ? `BO${m.bestOf}`
                        : 'Chờ đội'
                return (
                  <li key={m.nodeId}>
                    <button
                      type="button"
                      className="obs-match"
                      aria-current={isCurrent ? 'true' : undefined}
                      disabled={!ready}
                      onClick={() => void selectMatchOption(m)}
                    >
                      <strong>
                        {m.teamA ?? 'Chưa có đội'} vs {m.teamB ?? 'Chưa có đội'}
                      </strong>
                      <small>
                        {m.label} · {tag}
                      </small>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
        <div className="obs-dlg-actions">
          <button type="button" className="obs-btn obs-btn--ghost" onClick={() => setDialog(null)}>
            Đóng
          </button>
        </div>
      </Modal>

      <Modal
        open={dialog?.kind === 'confirm-switch'}
        onClose={() => setDialog(null)}
        title={
          dialog?.kind === 'confirm-switch'
            ? `Đổi sang ${dialog.match.teamA ?? ''} vs ${dialog.match.teamB ?? ''}?`
            : ''
        }
      >
        <p className="obs-help">
          OBS đang hiện {activePublished ? SCENE_LABEL[activePublished.scene] : 'cảnh'} của trận khác.
          Cảnh đó vẫn ở trên sóng tới khi bạn phát cảnh mới hoặc chọn Hiện game.
        </p>
        <div className="obs-dlg-actions">
          <button type="button" className="obs-btn obs-btn--ghost" onClick={() => setDialog(null)}>
            Hủy
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--outline"
            onClick={() => {
              if (dialog?.kind !== 'confirm-switch' || !dialog.match.roomId) return
              const targetRoom = dialog.match.roomId
              const label = dialog.match.label
              setDialog(null)
              void control.hide().then(() => control.selectRoom(targetRoom)).then(() => {
                notifyLocal(`Đang soạn ${label}.`)
              })
            }}
          >
            Hiện game rồi đổi
          </button>
          <button
            type="button"
            className="obs-btn obs-btn--outline"
            onClick={() => {
              if (dialog?.kind !== 'confirm-switch' || !dialog.match.roomId) return
              const targetRoom = dialog.match.roomId
              const label = dialog.match.label
              setDialog(null)
              void control.selectRoom(targetRoom).then(() => {
                notifyLocal(`Đang soạn ${label}.`)
              })
            }}
          >
            Đổi trận
          </button>
        </div>
      </Modal>
    </section>
  )
}
