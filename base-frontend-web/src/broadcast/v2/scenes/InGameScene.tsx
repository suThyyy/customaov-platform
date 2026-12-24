import type { DisplaySide, InGamePayload } from '../contract'
import { SCENE_ART } from './assets'
import { fitClass, formatGameTag, hasScore, seriesWinTarget } from './format'
import { Brand, Rule, StageImg, TeamMark } from './shared'

// Đoạn mở và lúc thanh tỷ số vào chỗ, khớp các mốc obss-ig-* trong scenes.css.
export const IN_GAME_INTRO_MS = 5400

function IntroTeam({ payload, side }: { payload: InGamePayload; side: DisplaySide }) {
  const team = payload[side]
  return (
    <div className={`obss-ig-name obss-ig-name--${side}`}>
      <TeamMark team={team} side={side} size={150} />
      <b className={fitClass(team.label, [10, 16, 26])}>{team.label}</b>
    </div>
  )
}

function BarTeam({ payload, side }: { payload: InGamePayload; side: DisplaySide }) {
  const team = payload[side]
  return (
    <div className={`obss-ig-team obss-ig-team--${side}`}>
      <TeamMark team={team} side={side} size={66} />
      <b className={fitClass(team.label, [12, 20, 30])}>{team.label}</b>
      {hasScore(payload) && <span className="obss-ig-wins">{team.wins}</span>}
    </div>
  )
}

export function InGameScene({ payload }: { payload: InGamePayload }) {
  const tag = formatGameTag(payload)
  const target = seriesWinTarget(payload.bestOf)
  const footer =
    payload.roundLabel || (target !== null ? `Ai thắng ${target} ván trước là thắng loạt` : payload.eventLabel)

  return (
    <section className="obss-ig">
      <div className="obss-ig-bar obss-ig-bar--top">
        <Brand />
        <div className="obss-ig-score">
          <BarTeam payload={payload} side="blue" />
          <div className="obss-ig-mid">
            <b>{payload.gameNumber !== null ? `VÁN ${payload.gameNumber}` : 'VS'}</b>
            {payload.bestOf !== null && <span>BO{payload.bestOf}</span>}
          </div>
          <BarTeam payload={payload} side="red" />
        </div>
        <p className={`obss-ig-event ${fitClass(payload.eventLabel, [20, 40])}`}>{payload.eventLabel}</p>
      </div>
      <div className="obss-ig-bar obss-ig-bar--bottom">
        <Rule text={footer} />
      </div>

      <div className="obss-ig-intro">
        <div className="obss-ig-half obss-ig-half--blue">
          <StageImg src={SCENE_ART.ice.src} focus="72% 30%" />
        </div>
        <div className="obss-ig-half obss-ig-half--red">
          <StageImg src={SCENE_ART.fire.src} focus="27% 30%" />
        </div>
        <i className="obss-ig-seam" />
        <i className="obss-ig-flash" />
        <div className="obss-ig-title">
          <IntroTeam payload={payload} side="blue" />
          <IntroTeam payload={payload} side="red" />
          <b className="obss-ig-vs">VS</b>
          {tag && <span className="obss-ig-tag">{tag}</span>}
        </div>
      </div>
    </section>
  )
}
