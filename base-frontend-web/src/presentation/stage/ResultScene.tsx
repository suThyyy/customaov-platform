import type { CSSProperties } from 'react'
import type { Frame } from '../model'
import { FitText, HeroArt, ScoreText, StageTop, Strip, TeamMark, squad, type SideKey } from './kit'
import css from './resultScene.css?inline'

const STRIP_HEIGHT = 912
const BLUE_SPAN = 1180
const RED_START = 690
const RED_SPAN = 1230

export function ResultScene({ frame }: { frame: Frame }) {
  const winner: SideKey = frame.winner ?? 'a'
  const loser: SideKey = winner === 'a' ? 'b' : 'a'
  const winners = squad(frame, winner)
  const losers = squad(frame, loser)

  const titleNorm = frame.title?.trim().toUpperCase() ?? ''
  const isFinal = titleNorm === 'CHIẾN THẮNG CHUNG CUỘC'
  const isCustomTitle = Boolean(titleNorm && titleNorm !== 'CHIẾN THẮNG' && !isFinal)

  const hasScore = Boolean(frame.score?.trim())
  const pipCount = frame.bestOf && frame.bestOf > 0 ? Math.ceil(frame.bestOf / 2) : 0
  const wins = frame.wins
  const showPips = hasScore && pipCount > 0 && Boolean(wins)

  const span = winner === 'a' ? BLUE_SPAN : RED_SPAN
  const startX = winner === 'a' ? 0 : RED_START
  const stripWidth = winners.length > 0 ? span / winners.length : 0

  return (
    <section
      className={isFinal ? 'rs-scene rs-long' : 'rs-scene'}
      data-win={winner}
      data-side={winner}
    >
      <style>{css}</style>

      {winners.length > 0 ? (
        winners.map((player, i) => (
          <Strip
            key={`${winner}-${i}`}
            player={player}
            left={startX + i * stripWidth}
            width={stripWidth}
            height={STRIP_HEIGHT}
            order={winner === 'a' ? i : winners.length - 1 - i}
            first={winner === 'a' && i === 0}
          />
        ))
      ) : (
        <div className="rs-crest" data-side={winner}>
          <TeamMark team={frame[winner]} side={winner} className="rs-crest-mark" />
        </div>
      )}

      <div className="rs-txt" data-noscore={hasScore ? undefined : 'true'}>
        {isCustomTitle ? (
          <FitText as="h1" className="rs-win st-d" maxHeight={440}>{frame.title!.trim()}</FitText>
        ) : (
          <h1 className="rs-win st-d">
            <span>Chiến</span>
            <span style={{ '--n': 1 } as CSSProperties}>thắng</span>
            {isFinal && (
              <span className="rs-sub" style={{ '--n': 2 } as CSSProperties}>chung cuộc</span>
            )}
          </h1>
        )}

        <FitText as="p" className="rs-nm st-d" maxHeight={132}>{frame[winner].name}</FitText>

        {hasScore ? (
          <div className="rs-sc2">
            <ScoreText score={frame.score} className="rs-score" />
            {showPips && wins && (
              <div className="rs-pips" aria-hidden="true">
                {(['a', 'b'] as const).map(side => (
                  <div key={side} data-side={side}>
                    {Array.from({ length: pipCount }, (_, n) => (
                      <span key={n} className="rs-pip" data-on={n < wins[side] ? '' : undefined} />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rs-bar" aria-hidden="true" />
        )}
      </div>

      <footer className="rs-lose" data-side={loser} data-empty={losers.length === 0 ? 'true' : undefined}>
        {losers.length > 0 ? (
          <>
            <FitText as="b" className="st-d rs-lose-name" maxHeight={150}>{frame[loser].name}</FitText>
            <ul className="rs-lose-list" style={{ '--cols': Math.min(5, losers.length) } as CSSProperties}>
              {losers.map((player, i) => (
                <li key={`${loser}-${i}`}>
                  <div className="rs-th">
                    <HeroArt player={player} faceSize={96} />
                  </div>
                  <div className="rs-lp">
                    <FitText as="p" className="rs-lp-name" maxHeight={76}>{player.name}</FitText>
                    <span className="rs-lp-hero">{player.hero ?? 'Chưa chọn tướng'}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="rs-lose-head">
            <TeamMark team={frame[loser]} side={loser} className="rs-lose-mark" />
            <FitText as="b" className="st-d rs-lose-name" maxHeight={120}>{frame[loser].name}</FitText>
          </div>
        )}
      </footer>

      <StageTop
        frame={frame}
        style={winner === 'a' ? { left: 'auto', width: 560 } : { right: 'auto', width: 560 }}
      />
    </section>
  )
}
