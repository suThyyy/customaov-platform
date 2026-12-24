import { useId, useMemo } from 'react'
import type { ControlState, Lane, SourceSide } from '../contract'
import { getHeroPortrait, getHeroStage } from '../lineup/heroArt'
import { LANE_BY_KEY } from './lineup/lanes'
import { countMissingLineupPlayers } from './broadcastControlContext'

export interface LineupSummaryProps {
  editing: NonNullable<ControlState['editing']>
  swapSides: boolean
  onEditLineup?: () => void
}

function HeroThumb({ hero }: { hero: string | null }) {
  const portrait = getHeroPortrait(hero)
  if (portrait) {
    return (
      <span className="obs-ls-thumb" aria-hidden="true">
        <img src={portrait} alt="" loading="lazy" decoding="async" />
      </span>
    )
  }
  const stage = getHeroStage(hero)
  if (stage) {
    return (
      <span className="obs-ls-thumb" aria-hidden="true">
        <img
          src={stage.src}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ objectPosition: stage.position }}
        />
      </span>
    )
  }
  if (hero?.trim()) {
    const initials = hero
      .trim()
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase()
    return (
      <span className="obs-ls-thumb obs-ls-thumb--text" aria-hidden="true">
        {initials}
      </span>
    )
  }
  return (
    <span className="obs-ls-thumb obs-ls-thumb--empty" aria-hidden="true">
      —
    </span>
  )
}

function SummaryLaneIcon({ lane }: { lane: Lane }) {
  return (
    <svg className="obs-ls-lane-ic" viewBox="0 0 24 24" aria-hidden="true">
      <path d={LANE_BY_KEY[lane].path} />
    </svg>
  )
}

export function LineupSummary({ editing, swapSides, onEditLineup }: LineupSummaryProps) {
  const titleId = useId()
  const slotMap = useMemo(
    () => new Map(editing.draft.slots.map((s) => [s.memberId, s])),
    [editing.draft.slots],
  )

  const missingCount = useMemo(() => countMissingLineupPlayers(editing), [editing])
  const hasMembers = editing.members.length > 0

  const blueSource: SourceSide = swapSides ? 'b' : 'a'
  const redSource: SourceSide = swapSides ? 'a' : 'b'

  const teamColumns = useMemo(() => {
    const build = (sourceSide: SourceSide, displaySide: 'blue' | 'red') => {
      const members = editing.members
        .filter((m) => m.side === sourceSide)
        .slice()
        .sort((x, y) => x.slot - y.slot)
      const complete = members.filter((m) => {
        const ds = slotMap.get(m.memberId)
        return Boolean(ds?.lane && ds?.hero?.trim())
      }).length
      return {
        displaySide,
        label: editing.teams[sourceSide].label,
        members,
        complete,
      }
    }
    return [build(blueSource, 'blue'), build(redSource, 'red')] as const
  }, [editing.members, editing.teams, blueSource, redSource, slotMap])

  return (
    <section className="obs-card obs-ls" aria-labelledby={titleId}>
      <div className="obs-ls-head">
        <div className="obs-ls-title-row">
          <h2 className="obs-card-title" id={titleId}>
            Đội hình ván {editing.gameNumber}
          </h2>
          {!hasMembers ? (
            <span className="obs-status obs-status--warn">Chưa chia đội</span>
          ) : missingCount === 0 ? (
            <span className="obs-status obs-status--ok">Đủ 10/10</span>
          ) : (
            <span className="obs-status obs-status--warn">Còn thiếu {missingCount} người</span>
          )}
        </div>
        {onEditLineup && (
          <button
            type="button"
            className="obs-btn obs-btn--sm obs-btn--outline"
            onClick={onEditLineup}
          >
            Khai báo ở phòng
          </button>
        )}
      </div>

      <p className="obs-help obs-ls-sub">
        Đọc từ khai báo tướng và đường trong phòng.
      </p>

      {!hasMembers ? (
        <p className="obs-empty-note">
          Chưa chia đội. Chia đội và khai báo ở phòng để phát cảnh Đội hình.
        </p>
      ) : (
        <div className="obs-ls-teams">
          {teamColumns.map((col) => (
            <div key={col.displaySide} className={`obs-ls-team obs-ls-team--${col.displaySide}`}>
              <div className="obs-ls-team-head">
                <strong title={col.label}>{col.label}</strong>
                <span>{col.complete}/5</span>
              </div>
              <ul className="obs-ls-list">
                {col.members.map((m) => {
                  const ds = slotMap.get(m.memberId)
                  const lane = ds?.lane ?? null
                  const hero = ds?.hero?.trim() || null
                  const incomplete = !lane || !hero
                  return (
                    <li
                      key={m.memberId}
                      className={incomplete ? 'obs-ls-row obs-ls-row--missing' : 'obs-ls-row'}
                    >
                      <HeroThumb hero={hero} />
                      <div className="obs-ls-info">
                        <strong className="obs-ls-player" title={m.name}>
                          {m.name}
                        </strong>
                        <span className="obs-ls-meta">
                          {lane ? (
                            <span className="obs-ls-lane">
                              <SummaryLaneIcon lane={lane} />
                              {LANE_BY_KEY[lane].short}
                            </span>
                          ) : (
                            <span className="obs-ls-missing">Thiếu đường</span>
                          )}
                          <i className="obs-sep" aria-hidden="true">·</i>
                          {hero ? (
                            <span className="obs-ls-hero" title={hero}>
                              {hero}
                            </span>
                          ) : (
                            <span className="obs-ls-missing">Thiếu tướng</span>
                          )}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
