import type { Frame } from '../model'
import { FitText, ScoreText, Strip, TeamMark, gameLabel, squad } from './kit'
import css from './lineupBoard.css?inline'

const HEIGHT = 1080
const BLUE_SPAN = 950
const RED_START = 966
const RED_SPAN = 960
const HEADER_ART_TOP = 150

export function LineupBoard({ frame, still = false }: { frame: Frame; still?: boolean }) {
  const blue = squad(frame, 'a')
  const red = squad(frame, 'b')
  const blueWidth = blue.length > 0 ? BLUE_SPAN / blue.length : 0
  const redWidth = red.length > 0 ? RED_SPAN / red.length : 0

  return (
    <section className="lb-scene" data-still={still ? 'true' : undefined}>
      <style>{css}</style>
      {blue.map((player, i) => (
        <Strip
          key={`a-${i}`}
          player={player}
          left={i * blueWidth}
          width={blueWidth}
          height={HEIGHT}
          order={i}
          first={i === 0}
          artTop={HEADER_ART_TOP}
        />
      ))}
      {red.map((player, i) => (
        <Strip
          key={`b-${i}`}
          player={player}
          left={RED_START + i * redWidth}
          width={redWidth}
          height={HEIGHT}
          order={i}
          artTop={HEADER_ART_TOP}
        />
      ))}
      <header className="lb-board">
        <h1 className="lb-sr">Đội hình thi đấu</h1>
        <div className="lb-row">
          <div className="lb-tm" data-side="a">
            <TeamMark team={frame.a} side="a" className="lb-mark" />
            <FitText as="b" className="st-d lb-name" maxHeight={96}>{frame.a.name}</FitText>
          </div>
          <div className="lb-mid">
            <ScoreText score={frame.score} className="lb-score" />
            <small className={frame.score ? 'lb-meta' : 'lb-meta lb-meta-solo'}>{gameLabel(frame)}</small>
          </div>
          <div className="lb-tm" data-side="b">
            <TeamMark team={frame.b} side="b" className="lb-mark" />
            <FitText as="b" className="st-d lb-name" maxHeight={96}>{frame.b.name}</FitText>
          </div>
        </div>
      </header>
    </section>
  )
}
