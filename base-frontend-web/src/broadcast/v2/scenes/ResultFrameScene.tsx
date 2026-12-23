import type { ResultPayload } from '../contract'
import { SCENE_ART } from './assets'
import { fitClass, formatGameTag, hasScore } from './format'
import { FrameChrome, Score, StageImg, TeamMark } from './shared'

export interface ResultFrameSceneProps {
  payload: ResultPayload
}

function ResultStrip({ payload }: { payload: ResultPayload }) {
  const { result } = payload
  const tag = formatGameTag(payload)
  const kickerParts = [payload.roundLabel, tag].filter(Boolean)
  const kicker = kickerParts.join(' / ')

  if (result.status === 'pending') {
    const title = payload.gameNumber !== null ? `Kết quả ván ${payload.gameNumber}` : 'Kết quả'
    return (
      <div className="obss-rs obss-rs--pending" data-result-status="pending">
        <div className="obss-rs-in">
          <span className="obss-rs-mark">
            <TeamMark team={payload.blue} side="blue" size={96} />
          </span>
          <div className="obss-rs-main">
            {kicker && <p className="obss-rs-kicker">{kicker}</p>}
            <h2 className="obss-rs-title">{title}</h2>
            <p className="obss-rs-wait">Đang chờ xác nhận</p>
          </div>
          <span className="obss-rs-mark">
            <TeamMark team={payload.red} side="red" size={96} />
          </span>
        </div>
      </div>
    )
  }

  const winnerSide = result.winner
  const winnerTeam = payload[winnerSide]
  const isSeries = result.status === 'series_won'
  const showScore = hasScore(payload)
  const cls = [
    'obss-rs',
    isSeries ? 'obss-rs--series' : 'obss-rs--game',
    `obss-rs--${winnerSide}`,
    !showScore ? 'obss-rs--noscore' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const scoreLabel = isSeries
    ? 'Tỷ số chung cuộc'
    : payload.gameNumber !== null
      ? `Tỷ số sau ván ${payload.gameNumber}`
      : 'Tỷ số hiện tại'

  return (
    <div className={cls} data-result-status={result.status} data-winner={winnerSide}>
      <div className="obss-rs-in">
        {isSeries && (
          <div className="obss-rs-art">
            <StageImg src={SCENE_ART.champion.src} focus={SCENE_ART.champion.focus} />
          </div>
        )}
        <span className="obss-rs-mark">
          <TeamMark team={winnerTeam} side={winnerSide} size={isSeries ? 150 : 124} />
        </span>
        <div className="obss-rs-main">
          {kicker && <p className="obss-rs-kicker">{kicker}</p>}
          <h2 className="obss-rs-title">{isSeries ? 'Thắng chung cuộc' : 'Chiến thắng'}</h2>
          <b className={`obss-rs-team ${fitClass(winnerTeam.label, [14, 24])}`}>
            {winnerTeam.label}
          </b>
        </div>
        {showScore && payload.blue.wins !== null && payload.red.wins !== null && (
          <div className="obss-rs-side">
            <p className="obss-rs-label">{scoreLabel}</p>
            <Score blueWins={payload.blue.wins} redWins={payload.red.wins} />
            {isSeries ? (
              payload.bestOf !== null && <p className="obss-rs-next">Hết loạt BO{payload.bestOf}</p>
            ) : (
              payload.gameNumber !== null && (
                <p className="obss-rs-next">
                  Tiếp theo<i>/</i>Ván {payload.gameNumber + 1}
                </p>
              )
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export function ResultFrameScene({ payload }: ResultFrameSceneProps) {
  return (
    <FrameChrome
      kind="result"
      payload={payload}
      layoutProfile={payload.layoutProfile}
      hideWinTarget={payload.result.status === 'series_won'}
    >
      <ResultStrip payload={payload} />
    </FrameChrome>
  )
}
