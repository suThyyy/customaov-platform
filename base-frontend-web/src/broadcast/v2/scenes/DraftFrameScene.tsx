import { useId, type CSSProperties } from 'react'
import type { DisplaySide, DraftPayload } from '../contract'
import { SCENE_ART } from './assets'
import {
  CUTOUT_CHAMFER,
  CUTOUT_HOLES,
  buildCutoutClipPath,
  getCutoutHolePoints,
  pointsToSvgPath,
} from './cutoutHoles'
import { fitClass, formatGameTag, hasScore } from './format'
import { Brand, FrameChrome, MetaRight, Rule, StageImg, TeamMark } from './shared'

export interface DraftFrameSceneProps {
  payload: DraftPayload
}

const CUTOUT_CLIP_PATH = buildCutoutClipPath(CUTOUT_HOLES)

function CutoutTeam({ payload, side }: { payload: DraftPayload; side: DisplaySide }) {
  const team = payload[side]
  const showScore = hasScore(payload)
  return (
    <div className={`obss-cx-team obss-cx-team--${side}`}>
      <TeamMark team={team} side={side} size={116} />
      <b className={`obss-cx-name ${fitClass(team.label, [12, 20, 30])}`}>{team.label}</b>
      {showScore && team.wins !== null && <span className="obss-cx-wins">{team.wins}</span>}
    </div>
  )
}

function CutoutDraftFrame({ payload }: { payload: DraftPayload }) {
  const uid = useId().replace(/:/g, '')
  const iceId = `obss-cx-ice-${uid}`
  const fireId = `obss-cx-fire-${uid}`
  const tag = formatGameTag(payload)
  const strokeBySide = {
    blue: `url(#${iceId})`,
    red: `url(#${fireId})`,
    gold: '#f7c974',
  } as const

  return (
    <section className="obss-sc obss-sc-frame obss-is-cutout obss-sc-frame--draft" data-layout="cutout-16x9">
      <div className="obss-cx-cover" style={{ clipPath: CUTOUT_CLIP_PATH }}>
        <div className="obss-cx-art obss-cx-art--ice">
          <StageImg src={SCENE_ART.ice.src} focus={SCENE_ART.ice.focus} />
        </div>
        <div className="obss-cx-art obss-cx-art--fire">
          <StageImg src={SCENE_ART.fire.src} focus={SCENE_ART.fire.focus} />
        </div>
        <i className="obss-cx-plate obss-cx-plate--blue" />
        <i className="obss-cx-plate obss-cx-plate--red" />
        <div className="obss-cx-gate">
          <div className="obss-cx-gate-in">
            <StageImg src={SCENE_ART.gate.src} focus={SCENE_ART.gate.focus} />
            <div className="obss-cx-gate-text">
              <Rule text={payload.roundLabel || 'CẤM CHỌN'} />
              <h2 className={`obss-cx-event ${fitClass(payload.eventLabel, [18, 30])}`}>
                {payload.eventLabel}
              </h2>
            </div>
          </div>
        </div>
        <span className="obss-cx-duel obss-cx-duel--blue">
          <TeamMark team={payload.blue} side="blue" size={150} />
        </span>
        <span className="obss-cx-duel obss-cx-duel--red">
          <TeamMark team={payload.red} side="red" size={150} />
        </span>
        <div className="obss-cx-top">
          <Brand />
          <MetaRight roundLabel={payload.roundLabel} bestOf={payload.bestOf} />
        </div>
        <div className="obss-cx-board">
          <CutoutTeam payload={payload} side="blue" />
          <div className="obss-cx-mid">
            <b>VS</b>
            {tag && <span>{tag}</span>}
          </div>
          <CutoutTeam payload={payload} side="red" />
        </div>
      </div>

      <svg className="obss-cx-frames" viewBox="0 0 1920 1080" aria-hidden="true">
        <defs>
          <linearGradient id={iceId} x1="0" x2="1">
            <stop offset="0" stopColor="#e6fbff" />
            <stop offset=".35" stopColor="#65dcff" />
            <stop offset="1" stopColor="#57c9ff" stopOpacity=".55" />
          </linearGradient>
          <linearGradient id={fireId} x1="1" x2="0">
            <stop offset="0" stopColor="#ffe3d9" />
            <stop offset=".35" stopColor="#ff655c" />
            <stop offset="1" stopColor="#ff7286" stopOpacity=".55" />
          </linearGradient>
        </defs>
        <path className="obss-cx-rail obss-cx-rail--blue" d="M30 108V808" stroke={`url(#${iceId})`} strokeWidth="3" />
        <path className="obss-cx-rail obss-cx-rail--red" d="M1890 108V808" stroke={`url(#${fireId})`} strokeWidth="3" />
        <path className="obss-cx-neck" d="M772 215V236M1148 215V236" stroke="#f7c974" strokeWidth="2" />
        {CUTOUT_HOLES.map((hole) => {
          const d = pointsToSvgPath(getCutoutHolePoints(hole, 3))
          const cls = [
            'obss-cx-f',
            `obss-cx-f--${hole.side}`,
            hole.n ? 'obss-cx-f--row' : '',
            hole.id.startsWith('ban') ? 'obss-cx-f--ban' : '',
          ]
            .filter(Boolean)
            .join(' ')
          const hiPath = hole.n
            ? hole.side === 'blue'
              ? `M${hole.x - 3} ${hole.y + CUTOUT_CHAMFER}V${hole.y + hole.h + 3}`
              : `M${hole.x + hole.w + 3} ${hole.y + CUTOUT_CHAMFER}V${hole.y + hole.h + 3}`
            : null

          return (
            <g
              key={hole.id}
              className={cls}
              style={{ '--obss-i': hole.n ?? 0 } as CSSProperties}
            >
              <path d={d} fill="none" stroke="#071324" strokeWidth="6" opacity=".8" />
              <path d={d} fill="none" stroke={strokeBySide[hole.side]} strokeWidth="2" />
              {hiPath && (
                <path className="obss-cx-f-hi" d={hiPath} stroke={strokeBySide[hole.side]} strokeWidth="5" />
              )}
            </g>
          )
        })}
      </svg>

      {CUTOUT_HOLES.filter((hole): hole is typeof hole & { n: number } => typeof hole.n === 'number').map(
        (hole) => {
          const left = hole.side === 'blue' ? 4 : hole.x + hole.w + 8
          return (
            <b
              key={`no-${hole.id}`}
              className={`obss-cx-no obss-cx-no--${hole.side}`}
              style={
                {
                  left: `${left}px`,
                  top: `${hole.y + hole.h / 2 - 22}px`,
                  '--obss-i': hole.n,
                } as CSSProperties
              }
            >
              0{hole.n}
            </b>
          )
        },
      )}
    </section>
  )
}

export function DraftFrameScene({ payload }: DraftFrameSceneProps) {
  if (payload.layoutProfile === 'cutout-16x9') {
    return <CutoutDraftFrame payload={payload} />
  }
  return <FrameChrome kind="draft" payload={payload} layoutProfile={payload.layoutProfile} />
}
