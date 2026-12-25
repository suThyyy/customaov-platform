import { useState, type CSSProperties } from 'react'
import { getHeroPortrait, getHeroStage, type HeroStage } from '../../broadcast/v2/lineup/heroArt'
import { SKINS } from '../../platform/skins'
import type { Frame } from '../model'
import { pickIndex } from './artPool'
import { FitText, HeroArt, ScoreText, StageTop, squad, type SideKey } from './kit'
import css from './championScene.css?inline'

const FALLBACK_KEY = '04-Dau-truong/29-Florentino-Quan-Quan.jpg'
const FALLBACK_POSITION = '50% 18%'

export function ChampionScene({ frame, seed }: { frame: Frame; seed: string }) {
  const [failedSrc, setFailedSrc] = useState('')
  const winner: SideKey = frame.winner ?? 'a'
  const loser: SideKey = winner === 'a' ? 'b' : 'a'
  const winners = squad(frame, winner)

  // Loại tướng chỉ có ảnh chân dung nhỏ để không kéo giãn mờ trên nền lớn.
  const candidates = winners
    .map(player => {
      const stage = getHeroStage(player.hero)
      const portrait = getHeroPortrait(player.hero)
      return stage && stage.src !== portrait ? stage : null
    })
    .filter((art): art is HeroStage => art !== null)

  const picked = candidates.length > 0 ? candidates[pickIndex(seed, candidates.length)] : null
  const fallbackSrc = SKINS[FALLBACK_KEY]
  const art =
    picked && picked.src !== failedSrc
      ? picked
      : { src: fallbackSrc, position: FALLBACK_POSITION }

  return (
    <section className="ch-scene" data-side={winner}>
      <style>{css}</style>

      {art.src && (
        <div className="ch-art">
          <img
            className="st-cover"
            src={art.src}
            alt=""
            referrerPolicy="no-referrer"
            style={{ objectPosition: art.position }}
            onError={() => {
              if (art.src !== fallbackSrc) setFailedSrc(art.src)
            }}
          />
        </div>
      )}
      <div className="ch-scrim" aria-hidden="true" />
      <StageTop frame={frame} />

      <div className="ch-txt">
        <h1 className="ch-win st-d"><span>Vô địch</span></h1>
        <FitText as="p" className="ch-nm st-d" maxHeight={180}>{frame[winner].name}</FitText>
        <p className="ch-vs">
          <ScoreText score={frame.score} className="ch-score" />
          <span className="ch-beat">Thắng {frame[loser].name}</span>
        </p>
      </div>

      {winners.length > 0 && (
        <ul className="ch-list" style={{ '--cols': Math.min(5, winners.length) } as CSSProperties}>
          {winners.map((player, i) => (
            <li key={`${winner}-${i}`} style={{ '--i': i } as CSSProperties}>
              <div className="ch-th">
                <HeroArt player={player} faceSize={120} />
              </div>
              <div className="ch-player">
                <FitText as="p" className="st-d ch-player-name" maxHeight={108}>{player.name}</FitText>
                <span className="ch-player-hero">{player.hero ?? 'Chưa chọn tướng'}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
