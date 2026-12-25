import type { CSSProperties } from 'react'
import type { DisplaySide, LineupPayload, LineupSlot } from '../contract'
import { computeLineupTimeline } from '../lineupTimeline'
import { SCENE_ART } from './assets'
import { LANE_META, fitClass, formatGameTag, hasScore } from './format'
import {
  BackgroundArt,
  Brand,
  HeroArtSlot,
  LaneIcon,
  MetaRight,
  Rule,
  Score,
  TeamMark,
} from './shared'

// Local presentation keeps unassigned players without changing the broadcast wire format.
type SceneSlot = Omit<LineupSlot, 'lane'> & { lane?: LineupSlot['lane']; avatar?: string }

export interface LineupSceneProps {
  payload: Omit<LineupPayload, 'slots'> & { slots: SceneSlot[] }
  duelLanes?: LineupSlot['lane'][]
  presentationFrame?: { phase: 'overview' | 'pair' | 'team'; pairIndex: number | null }
  elapsedMs: number
  remainingMs: number | null
  reducedMotion: boolean
}

function slotsBySide(slots: readonly SceneSlot[], side: DisplaySide): SceneSlot[] {
  return slots
    .filter((s) => s.side === side)
    .slice()
    .sort((a, b) => (a.lane ? LANE_META[a.lane].order : 9) - (b.lane ? LANE_META[b.lane].order : 9))
}

function laneShort(lane: LineupSlot['lane'] | undefined): string {
  return lane && LANE_META[lane] ? LANE_META[lane].short : 'Chưa chọn đường'
}

function laneLong(lane: LineupSlot['lane'] | undefined): string {
  return lane && LANE_META[lane] ? LANE_META[lane].long : 'Chưa chọn đường'
}

function LineupCard({ slot, index }: { slot: SceneSlot; index: number }) {
  return (
    <article
      className={`obss-lc obss-lc--${slot.side}`}
      style={{ '--obss-i': index } as CSSProperties}
    >
      <div className="obss-lc-in">
        <div className="obss-lc-art">
          <HeroArtSlot hero={slot.hero} avatar={slot.avatar} />
        </div>
        <div className="obss-lc-meta">
          <span className="obss-lc-ic">
            <LaneIcon lane={slot.lane} />
          </span>
          <b className={`obss-lc-player ${fitClass(slot.name, [12, 18, 28])}`}>{slot.name}</b>
          <span className="obss-lc-hero">{slot.hero || 'Chưa chọn tướng'}</span>
          <span className="obss-lc-lane">{laneShort(slot.lane)}</span>
        </div>
      </div>
    </article>
  )
}

function OverviewRow({
  slot,
  side,
  index,
}: {
  slot: SceneSlot | undefined
  side: DisplaySide
  index: number
}) {
  const name = slot?.name ?? ''
  const hero = slot?.hero || 'Chưa chọn tướng'
  return (
    <div
      className={`obss-lr obss-lr--${side}`}
      style={{ '--obss-i': index } as CSSProperties}
    >
      <div className="obss-lr-in">
        <div className="obss-lr-art">
          <HeroArtSlot hero={slot?.hero} avatar={slot?.avatar} />
        </div>
        <div className="obss-lr-text">
          <b className={fitClass(name, [18, 26])}>{name}</b>
          <span>{hero}</span>
        </div>
      </div>
    </div>
  )
}

export function LineupScene({
  payload,
  duelLanes,
  presentationFrame,
  elapsedMs,
  remainingMs,
  reducedMotion,
}: LineupSceneProps) {
  const timeline = presentationFrame ?? computeLineupTimeline(
    elapsedMs,
    payload.durationSeconds,
    payload.introSkipped || reducedMotion,
  )
  const blue = slotsBySide(payload.slots, 'blue')
  const red = slotsBySide(payload.slots, 'red')
  if (duelLanes) {
    // Keep valid pairs together even when one side has missing or duplicate lanes.
    const order = (s: SceneSlot) => s.lane && duelLanes.includes(s.lane) ? duelLanes.indexOf(s.lane) : 9
    for (const team of [blue, red]) team.sort((a, b) => order(a) - order(b))
  }
  const rowCount = Math.max(blue.length, red.length, 5)
  const indices = Array.from({ length: rowCount }, (_, i) => i)

  const showScore = hasScore(payload)
  const tag = formatGameTag(payload)

  const showTimer = payload.showCountdown && payload.durationSeconds !== null
  const totalMs = payload.durationSeconds !== null ? payload.durationSeconds * 1000 : 0
  const leftMs = showTimer
    ? remainingMs !== null
      ? Math.max(0, remainingMs)
      : Math.max(0, totalMs - Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0))
    : 0
  const secondsLeft = showTimer ? Math.ceil(leftMs / 1000) : 0
  const barScale = showTimer && totalMs > 0 ? Math.min(1, Math.max(0, leftMs / totalMs)) : 0

  return (
    <section
      className="obss-sc obss-sc-lineup"
      data-phase={timeline.phase}
      data-pair={timeline.pairIndex ?? -1}
      data-duration={payload.durationSeconds ?? 'hold'}
    >
      <BackgroundArt asset={SCENE_ART.lineup} />
      <header className="obss-lh">
        <Brand />
        <p className="obss-lh-event">{payload.eventLabel}</p>
        <MetaRight roundLabel={payload.roundLabel} bestOf={payload.bestOf} />
        <div className="obss-lh-row">
          <div className="obss-lh-team obss-lh-team--blue">
            <TeamMark team={payload.blue} side="blue" size={130} />
            <b className={`obss-lh-name ${fitClass(payload.blue.label, [12, 20, 32])}`}>
              {payload.blue.label}
            </b>
          </div>
          {showScore && payload.blue.wins !== null && payload.red.wins !== null ? (
            <Score blueWins={payload.blue.wins} redWins={payload.red.wins} />
          ) : (
            <b className="obss-lh-vs">VS</b>
          )}
          <div className="obss-lh-team obss-lh-team--red">
            <TeamMark team={payload.red} side="red" size={130} />
            <b className={`obss-lh-name ${fitClass(payload.red.label, [12, 20, 32])}`}>
              {payload.red.label}
            </b>
          </div>
        </div>
        <i className="obss-lh-line obss-lh-line--blue" />
        <i className="obss-lh-line obss-lh-line--red" />
        {tag && <span className="obss-lh-tag">{tag}</span>}
      </header>

      <div className="obss-ln-full">
        <div className="obss-lc-group">
          {blue.map((slot, i) => (
            <LineupCard key={slot.key} slot={slot} index={i} />
          ))}
        </div>
        <div className="obss-lc-group">
          {red.map((slot, i) => (
            <LineupCard key={slot.key} slot={slot} index={i + 5} />
          ))}
        </div>
      </div>

      <div className="obss-ln-over">
        {indices.map((i) => {
          const b = blue[i]
          const r = red[i]
          const lane = duelLanes ? duelLanes[i] : b?.lane ?? r?.lane
          return (
            <div key={b?.key ?? r?.key ?? `over-${i}`} style={{ display: 'contents' }}>
              <OverviewRow slot={b} side="blue" index={i} />
              <div className="obss-lo-lane" style={{ '--obss-i': i } as CSSProperties}>
                <LaneIcon lane={lane} />
                <span>{laneShort(lane)}</span>
              </div>
              <OverviewRow slot={r} side="red" index={i} />
            </div>
          )
        })}
      </div>

      <div className="obss-ln-duels">
        {indices.slice(0, duelLanes?.length ?? rowCount).map((i) => {
          const b = blue[i]
          const r = red[i]
          const lane = b?.lane ?? r?.lane
          return (
            <div className="obss-du" data-i={i} data-active={presentationFrame?.pairIndex === i || undefined} key={b?.key ?? r?.key ?? `du-${i}`}>
              <div className="obss-du-half obss-du-half--blue">
                <div className="obss-du-art">
                  <HeroArtSlot hero={b?.hero} />
                </div>
                <div className="obss-du-meta">
                  <b className={fitClass(b?.name, [12, 20])}>{b?.name ?? ''}</b>
                  <span>{b?.hero || 'Chưa chọn tướng'}</span>
                </div>
              </div>
              <div className="obss-du-half obss-du-half--red">
                <div className="obss-du-art">
                  <HeroArtSlot hero={r?.hero} />
                </div>
                <div className="obss-du-meta">
                  <b className={fitClass(r?.name, [12, 20])}>{r?.name ?? ''}</b>
                  <span>{r?.hero || 'Chưa chọn tướng'}</span>
                </div>
              </div>
              <i className="obss-du-seam" />
              <div className="obss-du-lane">
                <LaneIcon lane={lane} />
                <span>{laneLong(lane)}</span>
              </div>
              <div className="obss-du-team obss-du-team--blue">
                <TeamMark team={payload.blue} side="blue" size={56} />
                <b>{payload.blue.label}</b>
              </div>
              <div className="obss-du-team obss-du-team--red">
                <TeamMark team={payload.red} side="red" size={56} />
                <b>{payload.red.label}</b>
              </div>
            </div>
          )
        })}
      </div>

      <footer className="obss-ln-foot">
        <Rule text="ĐỘI HÌNH XUẤT TRẬN" />
        {showTimer && (
          <div className="obss-ln-timer">
            <span>Thời gian trình chiếu</span>
            <b data-remaining>{secondsLeft}</b>
            <span>giây</span>
            <i data-bar style={{ transform: `scaleX(${barScale.toFixed(3)})` }} />
          </div>
        )}
      </footer>
    </section>
  )
}
