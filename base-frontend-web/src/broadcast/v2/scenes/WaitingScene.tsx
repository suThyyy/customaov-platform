import type { CSSProperties } from 'react'
import type { DisplaySide, WaitingPayload } from '../contract'
import { SCENE_ART } from './assets'
import { fitClass, formatGameTag, getInitials, hasScore } from './format'
import {
  BackgroundArt,
  Brand,
  MetaRight,
  Rule,
  Score,
  StageImg,
  TeamMark,
} from './shared'

export interface WaitingSceneProps {
  payload: WaitingPayload
}

function WaitingNeutral({ payload }: { payload: WaitingPayload }) {
  const capacity = Math.max(1, payload.capacity)
  const filled = payload.slots.length
  const shown = Math.min(filled, capacity)
  const extra = Math.max(payload.reserveCount, Math.max(0, filled - capacity))

  const note =
    filled === 0
      ? 'Đang chờ người chơi vào phòng'
      : filled < capacity
        ? `Cần thêm ${capacity - filled} người để chia đội`
        : `Đủ người, sắp chia đội${extra > 0 ? ` / ${extra} người dự bị` : ''}`

  const slotIndices = Array.from({ length: capacity }, (_, i) => i)

  return (
    <section className="obss-sc obss-sc-wait obss-is-neutral" data-mode="neutral">
      <BackgroundArt asset={SCENE_ART.waitNeutral} />
      <Brand />
      <MetaRight roundLabel={payload.roundLabel} bestOf={payload.bestOf} />
      <header className="obss-wn-head">
        <Rule text="PHÒNG CHỜ" />
        <h2 className={`obss-wn-title ${fitClass(payload.eventLabel, [20, 32])}`}>
          {payload.eventLabel}
        </h2>
      </header>
      <ol className="obss-wn-grid">
        {slotIndices.map((i) => {
          const slot = payload.slots[i]
          const num = `${i < 9 ? '0' : ''}${i + 1}`
          if (slot) {
            return (
              <li
                key={slot.key}
                className="obss-wn-slot obss-is-on"
                style={{ '--obss-i': i } as CSSProperties}
              >
                <span className="obss-wn-no">{num}</span>
                <span className="obss-wn-av">{getInitials(slot.name)}</span>
                <b className={`obss-wn-name ${fitClass(slot.name, [16, 22])}`}>{slot.name}</b>
              </li>
            )
          }
          return (
            <li
              key={`empty-${i}`}
              className="obss-wn-slot"
              style={{ '--obss-i': i } as CSSProperties}
            >
              <span className="obss-wn-no">{num}</span>
              <span className="obss-wn-plus" aria-hidden="true" />
              <b className="obss-wn-name">Chỗ trống</b>
            </li>
          )
        })}
      </ol>
      <footer className="obss-wn-foot">
        <div className="obss-wn-count">
          <b>
            {shown < 10 ? `0${shown}` : shown}
            <span>/{capacity}</span>
          </b>
          <span className="obss-wn-bars">
            {slotIndices.map((k) => (
              <i key={k} className={k < shown ? 'obss-on' : undefined} />
            ))}
          </span>
        </div>
        <p>{note}</p>
      </footer>
    </section>
  )
}

function TeamBand({ payload, side }: { payload: WaitingPayload; side: DisplaySide }) {
  const team = payload[side]
  const art = side === 'blue' ? SCENE_ART.ice : SCENE_ART.fire
  return (
    <div className={`obss-wt-band obss-wt-band--${side}`}>
      <div className="obss-wt-band-art">
        <StageImg src={art.src} focus={art.focus} />
      </div>
      <span className="obss-wt-mark">
        <TeamMark team={team} side={side} size={168} />
      </span>
      <b className={`obss-wt-team ${fitClass(team.label, [10, 16, 28])}`}>{team.label}</b>
    </div>
  )
}

function TeamNamesList({ payload, side }: { payload: WaitingPayload; side: DisplaySide }) {
  const members = payload.slots.filter((s) => s.side === side)
  return (
    <ol className={`obss-wt-names obss-wt-names--${side}`}>
      {members.map((slot, i) => (
        <li key={slot.key} style={{ '--obss-i': i } as CSSProperties}>
          <span>{`${i < 9 ? '0' : ''}${i + 1}`}</span>
          <b>{slot.name}</b>
        </li>
      ))}
    </ol>
  )
}

function WaitingTeams({ payload }: { payload: WaitingPayload }) {
  const showScore = hasScore(payload)
  const showNonZeroScore =
    showScore && ((payload.blue.wins ?? 0) > 0 || (payload.red.wins ?? 0) > 0)
  const tag = formatGameTag(payload)

  return (
    <section className="obss-sc obss-sc-wait obss-is-teams" data-mode="teams">
      <BackgroundArt asset={SCENE_ART.waitTeams} />
      <Brand />
      <MetaRight roundLabel={payload.roundLabel} bestOf={payload.bestOf} />
      <header className="obss-wt-head">
        <Rule text={payload.roundLabel || 'PHÒNG CHỜ'} />
        <h2 className={`obss-wt-title ${fitClass(payload.eventLabel, [20, 32])}`}>
          {payload.eventLabel}
        </h2>
      </header>
      <TeamBand payload={payload} side="blue" />
      <TeamBand payload={payload} side="red" />
      <TeamNamesList payload={payload} side="blue" />
      <TeamNamesList payload={payload} side="red" />
      <div className="obss-wt-mid">
        <div className="obss-wt-plate">
          {showNonZeroScore && payload.blue.wins !== null && payload.red.wins !== null ? (
            <Score blueWins={payload.blue.wins} redWins={payload.red.wins} />
          ) : (
            <b className="obss-vs">VS</b>
          )}
        </div>
        {tag && <span className="obss-wt-tag">{tag}</span>}
      </div>
      {payload.reserveCount > 0 && (
        <p className="obss-wt-reserve">{payload.reserveCount} người dự bị</p>
      )}
    </section>
  )
}

export function WaitingScene({ payload }: WaitingSceneProps) {
  return payload.mode === 'neutral' ? (
    <WaitingNeutral payload={payload} />
  ) : (
    <WaitingTeams payload={payload} />
  )
}
