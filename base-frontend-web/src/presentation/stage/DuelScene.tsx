import type { CSSProperties } from 'react'
import type { Frame, Player } from '../model'
import { FitText, HeroArt, LaneIcon, Seam, StageTop, laneName, type SideKey } from './kit'
import css from './duelScene.css?inline'

export interface Duel {
  lane: { key: string }
  players: Player[]
}

export interface DuelSceneProps {
  frame: Frame
  duels: Duel[]
  index: number
  durationMs: number
}

const SIDES: readonly SideKey[] = ['a', 'b']
const LANE_KEYS = new Set<NonNullable<Player['lane']>>(['top', 'jungle', 'mid', 'adc', 'support'])
const BASE_DURATION_MS = 3000

function toLaneKey(key: string | null | undefined): Player['lane'] {
  return key && LANE_KEYS.has(key as NonNullable<Player['lane']>)
    ? (key as NonNullable<Player['lane']>)
    : null
}

function playerForSide(duel: Duel | undefined, side: SideKey): Player | undefined {
  if (!duel) return undefined
  return duel.players.find(p => p.side === side) ?? duel.players[side === 'a' ? 0 : 1]
}

export function DuelScene({ frame, duels, index, durationMs }: DuelSceneProps) {
  const safeIndex = duels.length > 0 ? Math.min(Math.max(0, index), duels.length - 1) : 0
  const current = duels[safeIndex]
  const currentLane = toLaneKey(current?.lane.key)
  const laneHeading = laneName(currentLane, true) || current?.lane.key || 'Đối đầu'
  const laneToken = `${safeIndex}-${current?.lane.key ?? ''}`

  const safeDuration = Math.max(0, durationMs)
  const scale = Math.min(1, Math.max(0.25, safeDuration / BASE_DURATION_MS))
  const timing = {
    '--dl-dur': `${safeDuration}ms`,
    '--dl-in': `${Math.round(550 * scale)}ms`,
    '--dl-who-delay': `${Math.round(180 * scale)}ms`,
    '--dl-who-in': `${Math.round(550 * scale)}ms`,
    '--dl-push': `${Math.round(6000 * scale)}ms`,
    '--dl-count': Math.max(1, duels.length),
  } as CSSProperties

  return <section className="dl-scene" data-index={safeIndex} style={timing}>
    <style>{css}</style>
    {SIDES.map(side => {
      const player = playerForSide(current, side)
      return (
        <div key={`${laneToken}-${side}`} className="dl-half" data-side={side}>
          <div className="dl-pic">
            {player && <HeroArt player={player} faceSize={460} />}
          </div>
        </div>
      )
    })}
    <Seam />
    <StageTop frame={frame} />
    <h1 key={`lane-${laneToken}`} className="dl-lane st-d">
      <LaneIcon lane={currentLane} />
      <span>{laneHeading}</span>
    </h1>
    {SIDES.map(side => {
      const player = playerForSide(current, side)
      if (!player) return null
      return (
        <div key={`who-${laneToken}-${side}`} className="dl-who" data-side={side}>
          <FitText as="b" className="dl-player st-d" maxHeight={300}>{player.name}</FitText>
          <span className="dl-hero st-d">{player.hero?.trim() || 'Chưa chọn tướng'}</span>
        </div>
      )
    })}
    {duels.length > 0 && (
      <div className="dl-rail">
        {duels.map((duel, n) => {
          const lane = toLaneKey(duel.lane.key)
          const state = n < safeIndex ? 'done' : n === safeIndex ? 'on' : 'wait'
          return (
            <div key={`${duel.lane.key}-${n}`} className="dl-cell" data-s={state}>
              <LaneIcon lane={lane} />
              <span>{laneName(lane) || duel.lane.key}</span>
            </div>
          )
        })}
      </div>
    )}
  </section>
}
