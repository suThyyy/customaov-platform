import type { Frame } from '../model'
import { FitText, ScoreText, Seam, StageTop, TeamMark, type SceneArt, type SideKey } from './kit'
import css from './openingScene.css?inline'

const SIDES: readonly SideKey[] = ['a', 'b']

export interface OpeningSceneProps {
  frame: Frame
  art: { a: SceneArt; b: SceneArt }
  mode: 'wait' | 'open' | 'leave'
}

export function OpeningScene({ frame, art, mode }: OpeningSceneProps) {
  const leaving = mode === 'leave'
  const score = frame.score?.trim()

  return <section className="op-scene" data-mode={mode} aria-hidden={leaving || undefined}>
    <style>{css}</style>
    {SIDES.map(side => (
      <div key={side} className="op-half" data-side={side}>
        <div className="op-pic">
          <img
            className="st-cover"
            src={art[side].src}
            alt=""
            referrerPolicy="no-referrer"
            style={{ objectPosition: art[side].position }}
          />
        </div>
      </div>
    ))}
    {!leaving && <>
      <Seam charge={mode === 'open'} />
      <StageTop frame={frame} />
      <div className="op-mid">
        {score ? <ScoreText score={score} className="op-score" /> : <span className="op-score op-vs st-d">VS</span>}
        <h1 className="op-sub st-d">Sắp bắt đầu</h1>
      </div>
      {SIDES.map(side => (
        <div key={side} className="op-team" data-side={side}>
          <TeamMark team={frame[side]} side={side} className="op-mark" />
          <FitText as="b" className="op-team-name st-d" maxHeight={330}>{frame[side].name}</FitText>
        </div>
      ))}
    </>}
  </section>
}
