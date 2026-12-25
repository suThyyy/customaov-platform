import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import type { DisplaySide, Lane, LayoutProfile, TeamView } from '../contract'
import { getHeroPortrait } from '../lineup/heroArt'
import { SideMark } from '../../../brand/TeamCrest'
import { SCENE_ART, TEAM_CREST, type SceneArtAsset } from './assets'
import {
  LANE_META,
  fitClass,
  formatGameTag,
  getMetaRightParts,
  hasScore,
  seriesWinTarget,
  type PayloadHeaderFields,
} from './format'
import { getSceneStage } from './heroStage'

export function StageImg({
  src,
  focus = '50% 30%',
  className = 'obss-art',
  onError,
}: {
  src: string
  focus?: string
  className?: string
  onError?: () => void
}) {
  return (
    <img
      className={className}
      src={src}
      alt=""
      loading="eager"
      decoding="sync"
      style={{ objectPosition: focus }}
      onError={onError}
    />
  )
}

export function HeroArtSlot({
  hero,
  avatar,
  className = '',
}: {
  hero: string | null | undefined
  avatar?: string
  className?: string
}) {
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const stage = getSceneStage(hero)
  const portrait = getHeroPortrait(hero) ?? avatar

  const markFailed = (src: string) => {
    setFailedUrls((prev) => (prev.includes(src) ? prev : [...prev, src]))
  }

  if (stage && !failedUrls.includes(stage.src)) {
    return (
      <StageImg
        src={stage.src}
        focus={stage.position}
        className={`obss-art ${className}`.trim()}
        onError={() => markFailed(stage.src)}
      />
    )
  }

  if (portrait && !failedUrls.includes(portrait)) {
    return (
      <div className={`obss-art obss-art--portrait ${className}`.trim()}>
        <img
          src={portrait}
          referrerPolicy="no-referrer"
          alt=""
          loading="eager"
          decoding="sync"
          onError={() => markFailed(portrait)}
        />
      </div>
    )
  }

  const label = hero?.trim() || 'Chưa chọn'
  return (
    <div className={`obss-art obss-art--name ${className}`.trim()}>
      <span>{label}</span>
    </div>
  )
}

export function TeamMark({
  team,
  side,
  size,
}: {
  team: TeamView
  side: DisplaySide
  size: number
}) {
  if (team.logoKey) {
    const style = {
      '--obss-d': `${size}px`,
      backgroundImage: `url(${TEAM_CREST[side]})`,
    } as CSSProperties
    return <span className={`obss-crest obss-crest--${side}`} style={style} aria-hidden="true" />
  }

  return (
    <span className="obss-insignia" style={{ width: `${size}px` }}>
      <SideMark side={side} />
    </span>
  )
}

export function LaneIcon({
  lane,
  className = '',
}: {
  lane: Lane | null | undefined
  className?: string
}) {
  if (!lane || !LANE_META[lane]) return null
  return (
    <svg
      className={`obss-lane-ic ${className}`.trim()}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path fill="currentColor" d={LANE_META[lane].path} />
    </svg>
  )
}

export function Brand() {
  return (
    <div className="obss-brand">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <polygon points="32,57 32,42 21,24 1,15 18,34 13,34" />
        <polygon points="32,57 32,42 43,24 63,15 46,34 51,34" />
        <polygon points="32,6 39,22 32,35 25,22" />
      </svg>
      <span>CUSTOMAOV</span>
    </div>
  )
}

export function MetaRight({
  roundLabel,
  bestOf,
}: Pick<PayloadHeaderFields, 'roundLabel' | 'bestOf'>) {
  const parts = getMetaRightParts({ roundLabel, bestOf })
  if (parts.length === 0) return null
  return (
    <p className="obss-meta-r">
      {parts.map((part, idx) => (
        <Fragment key={idx}>
          {idx > 0 && <i>/</i>}
          {part}
        </Fragment>
      ))}
    </p>
  )
}

export function Rule({ text, className = '' }: { text: string; className?: string }) {
  return (
    <p className={`obss-rule ${className}`.trim()}>
      <i />
      <span>{text}</span>
      <i />
    </p>
  )
}

export function Score({ blueWins, redWins }: { blueWins: number; redWins: number }) {
  return (
    <b className="obss-score">
      <span>{blueWins}</span>
      <i>–</i>
      <span>{redWins}</span>
    </b>
  )
}

export function BackgroundArt({ asset }: { asset: SceneArtAsset }) {
  return (
    <div className="obss-bg">
      <StageImg src={asset.src} focus={asset.focus} />
    </div>
  )
}

export function ScoreboardPlate({ team, side }: { team: TeamView; side: DisplaySide }) {
  return (
    <div className={`obss-sb-plate obss-sb-plate--${side}`}>
      <div className="obss-sb-in">
        <TeamMark team={team} side={side} size={60} />
        <b className={`obss-sb-name ${fitClass(team.label, [14, 24])}`}>{team.label}</b>
      </div>
    </div>
  )
}

export function FrameChrome({
  kind,
  payload,
  layoutProfile,
  hideWinTarget = false,
  children,
}: {
  kind: 'draft' | 'result'
  payload: PayloadHeaderFields
  layoutProfile: LayoutProfile
  hideWinTarget?: boolean
  children?: ReactNode
}) {
  const isDirect = layoutProfile === 'direct-16x9'
  const showScore = hasScore(payload)
  const tag = formatGameTag(payload)
  const target = hideWinTarget ? null : seriesWinTarget(payload.bestOf)
  const cls = `obss-sc obss-sc-frame ${isDirect ? 'obss-is-direct' : 'obss-is-safe'} obss-sc-frame--${kind}`

  if (isDirect) {
    const tagParts = [payload.eventLabel, tag].filter(Boolean)
    return (
      <section className={cls} data-layout={layoutProfile}>
        <div className="obss-dp obss-dp--blue">
          <ScoreboardPlate team={payload.blue} side="blue" />
          {showScore && payload.blue.wins !== null && (
            <span className="obss-dp-wins">{payload.blue.wins}</span>
          )}
        </div>
        <div className="obss-dp obss-dp--red">
          <ScoreboardPlate team={payload.red} side="red" />
          {showScore && payload.red.wins !== null && (
            <span className="obss-dp-wins">{payload.red.wins}</span>
          )}
        </div>
        {tagParts.length > 0 && (
          <p className="obss-dp-tag">
            {tagParts.map((part, idx) => (
              <Fragment key={idx}>
                {idx > 0 && <i>/</i>}
                {part}
              </Fragment>
            ))}
          </p>
        )}
        {children}
      </section>
    )
  }

  const scoreBoxCls = [
    'obss-sb-score',
    !showScore ? 'obss-sb-score--noscore' : '',
    !tag ? 'obss-sb-score--notag' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <section className={cls} data-layout={layoutProfile}>
      <div className="obss-fx">
        <div className="obss-fx-art obss-fx-art--ice">
          <StageImg src={SCENE_ART.ice.src} focus={SCENE_ART.ice.focus} />
        </div>
        <div className="obss-fx-art obss-fx-art--fire">
          <StageImg src={SCENE_ART.fire.src} focus={SCENE_ART.fire.focus} />
        </div>
      </div>
      <i className="obss-fx-rim obss-fx-rim--ice" />
      <i className="obss-fx-rim obss-fx-rim--fire" />
      <div className="obss-sb">
        <ScoreboardPlate team={payload.blue} side="blue" />
        <div className={scoreBoxCls}>
          {showScore && payload.blue.wins !== null && payload.red.wins !== null ? (
            <Score blueWins={payload.blue.wins} redWins={payload.red.wins} />
          ) : (
            <b className="obss-sb-vs">VS</b>
          )}
          {tag && <span className="obss-sb-tag">{tag}</span>}
        </div>
        <ScoreboardPlate team={payload.red} side="red" />
      </div>
      <div className="obss-fx-bottom">
        <Brand />
        <Rule text={payload.eventLabel} />
        {target !== null && <p className="obss-fx-rule">Ai thắng {target} ván trước là thắng loạt</p>}
      </div>
      {children}
    </section>
  )
}
