import { useEffect, useState, type CSSProperties } from 'react'
import { getHeroPortrait, getHeroSplash, getHeroStage } from '../broadcast/v2/lineup/heroArt'
import { LANE_BY_KEY } from '../broadcast/v2/control/lineup/lanes'
import { SCENE_ART } from '../broadcast/v2/scenes/assets'
import { Insignia } from '../components/domain/RoomStage'
import type { Tone } from '../live-draft/order'
import { turnLabel, type DraftView, type DraftViewPlayer } from '../live-draft/state'
import type { Frame } from './model'
import css from './draftStage.css?inline'

export interface DraftStageProps {
  /** a luôn là đội bên xanh, b là đội bên đỏ. */
  frame: Frame
  view: DraftView
  /** Cửa sổ trình chiếu, không phải cửa sổ của host. */
  win: Window
  reduced: boolean
}

interface ArtCandidate {
  src: string
  position?: string
}

function stageCandidates(hero: string): ArtCandidate[] {
  const list: ArtCandidate[] = []
  const seen = new Set<string>()
  const push = (src: string | null | undefined, position?: string) => {
    if (!src || seen.has(src)) return
    seen.add(src)
    list.push({ src, position })
  }
  const stage = getHeroStage(hero)
  if (stage) push(stage.src, stage.position)
  push(getHeroSplash(hero), '50% 25%')
  push(getHeroPortrait(hero), '50% 20%')
  return list
}

function portraitCandidates(hero: string): ArtCandidate[] {
  const list: ArtCandidate[] = []
  const seen = new Set<string>()
  const push = (src: string | null | undefined, position?: string) => {
    if (!src || seen.has(src)) return
    seen.add(src)
    list.push({ src, position })
  }
  push(getHeroPortrait(hero), '50% 20%')
  const stage = getHeroStage(hero)
  if (stage) push(stage.src, stage.position)
  push(getHeroSplash(hero), '50% 25%')
  return list
}

function useCandidate(hero: string, mode: 'stage' | 'portrait') {
  const [failed, setFailed] = useState<{ hero: string; urls: string[] }>({ hero, urls: [] })
  const failedUrls = failed.hero === hero ? failed.urls : []
  const candidates = mode === 'stage' ? stageCandidates(hero) : portraitCandidates(hero)
  const current = candidates.find((item) => !failedUrls.includes(item.src)) ?? null
  const onError = () => {
    if (!current) return
    setFailed((prev) => {
      const urls = prev.hero === hero ? prev.urls : []
      return urls.includes(current.src) ? prev : { hero, urls: [...urls, current.src] }
    })
  }
  return { current, onError }
}

function remainingSeconds(seconds: number, turnStartedAt: number, now: number): number {
  if (seconds <= 0) return 0
  const elapsed = Math.max(0, now - turnStartedAt)
  return Math.max(0, Math.ceil((seconds * 1000 - elapsed) / 1000))
}

function BanSlot({
  hero,
  active,
  flash,
}: {
  hero: string | null | undefined
  active: boolean
  flash: boolean
}) {
  const { current, onError } = useCandidate(hero ?? '', 'portrait')
  const state = hero === undefined ? 'empty' : hero === null ? 'skip' : 'hero'
  const label = state === 'hero' ? `Cấm ${hero}` : state === 'skip' ? 'Bỏ lượt cấm' : 'Chưa tới lượt cấm'
  return (
    <div
      className="ds-ban"
      data-ban-state={state}
      data-active={active ? 'true' : undefined}
      aria-label={label}
      title={hero ?? undefined}
    >
      {state === 'hero' && (
        current ? (
          <img
            src={current.src}
            alt=""
            referrerPolicy="no-referrer"
            style={{ objectPosition: current.position }}
            onError={onError}
          />
        ) : (
          <span className="ds-ban-fallback">{hero}</span>
        )
      )}
      {state !== 'empty' && (
        <svg className="ds-ban-slash" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1="12"
            y1="88"
            x2="88"
            y2="12"
            stroke={state === 'hero' ? '#ff7286' : '#afc8e1'}
            strokeWidth={state === 'hero' ? '5' : '4'}
            strokeLinecap="round"
            opacity={state === 'hero' ? '0.92' : '0.68'}
          />
        </svg>
      )}
      {flash && <i key={hero ?? 'skip'} className="ds-flash" aria-hidden="true" />}
    </div>
  )
}

function PickSlot({
  player,
  flash,
}: {
  player: DraftViewPlayer
  flash: boolean
}) {
  const hero = player.hero
  const { current, onError } = useCandidate(hero ?? '', 'stage')
  const lane = hero && player.lane ? LANE_BY_KEY[player.lane] : null

  return (
    <article
      className="ds-slot"
      data-picked={hero ? 'true' : 'false'}
      data-active={player.active ? 'true' : undefined}
    >
      <div className="ds-slot-in">
        <i className="ds-slot-bar" aria-hidden="true" />
        {hero && (
          <div className="ds-slot-art">
            {current ? (
              <img
                className="ds-art-img"
                src={current.src}
                alt=""
                referrerPolicy="no-referrer"
                style={{ objectPosition: current.position }}
                onError={onError}
              />
            ) : (
              <div className="ds-slot-fallback" aria-hidden="true" />
            )}
          </div>
        )}
        <div className="ds-slot-meta">
          <div className="ds-slot-text">
            {hero ? (
              <>
                <b className="ds-slot-hero">{hero}</b>
                <span className="ds-slot-player">{player.name}</span>
              </>
            ) : (
              <>
                <b className="ds-slot-player">{player.name}</b>
                <span className="ds-slot-status">{player.active ? 'Đang chọn' : 'Chờ chọn'}</span>
              </>
            )}
          </div>
          {lane && (
            <span className="ds-lane" title={lane.long} aria-label={lane.long}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d={lane.path} />
              </svg>
            </span>
          )}
        </div>
        {flash && hero && <i key={hero} className="ds-flash" aria-hidden="true" />}
      </div>
    </article>
  )
}

function SpotlightArt({ last }: { last: NonNullable<DraftView['last']> }) {
  const { current, onError } = useCandidate(last.hero, 'stage')
  return (
    <div
      key={`${last.kind}:${last.tone}:${last.hero}`}
      className={`ds-spot${last.kind === 'ban' ? ' ds-spot--ban' : ''}`}
      data-tone={last.tone}
      style={{ '--ds-team-deep': last.tone === 'blue' ? '#0b2747' : '#3a1426' } as CSSProperties}
    >
      {current ? (
        <img
          className="ds-spot-img"
          src={current.src}
          alt=""
          referrerPolicy="no-referrer"
          style={{ objectPosition: current.position }}
          onError={onError}
        />
      ) : (
        <div className="ds-spot-fallback">
          <span>{last.hero}</span>
        </div>
      )}
      {last.kind === 'ban' && (
        <svg className="ds-spot-slash" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1="20"
            y1="82"
            x2="80"
            y2="22"
            stroke="#ff7286"
            strokeWidth="1.35"
            opacity="0.78"
          />
        </svg>
      )}
    </div>
  )
}

function UsedThumb({ hero }: { hero: string }) {
  const { current, onError } = useCandidate(hero, 'portrait')
  return (
    <span className="ds-used-thumb" title={hero} aria-label={hero}>
      {current ? (
        <img
          src={current.src}
          alt=""
          referrerPolicy="no-referrer"
          style={{ objectPosition: current.position }}
          onError={onError}
        />
      ) : (
        <span className="ds-used-thumb-text">{hero.slice(0, 2)}</span>
      )}
    </span>
  )
}

function TeamColumn({
  tone,
  bans,
  showBans,
  players,
  turn,
  last,
  reduced,
}: {
  tone: Tone
  bans: (string | null | undefined)[]
  showBans: boolean
  players: DraftViewPlayer[]
  turn: DraftView['turn']
  last: DraftView['last']
  reduced: boolean
}) {
  const activeBanIndex =
    turn?.kind === 'ban' && turn.tone === tone ? bans.findIndex((item) => item === undefined) : -1

  return (
    <div className="ds-col" data-tone={tone}>
      {showBans && (
        <div
          className="ds-bans"
          style={{ '--ds-ban-count': Math.max(1, bans.length) } as CSSProperties}
        >
          {bans.map((hero, index) => (
            <BanSlot
              key={index}
              hero={hero}
              active={index === activeBanIndex}
              flash={!reduced && last?.kind === 'ban' && last.tone === tone && hero === last.hero}
            />
          ))}
        </div>
      )}
      <div className="ds-picks">
        {players.map((player, index) => (
          <PickSlot
            key={index}
            player={player}
            flash={
              !reduced &&
              last?.kind === 'pick' &&
              last.tone === tone &&
              player.hero === last.hero
            }
          />
        ))}
      </div>
    </div>
  )
}

export function DraftStage({ frame, view, win, reduced }: DraftStageProps) {
  const showClock = view.turn !== null && view.seconds > 0
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!showClock) return
    const id = win.setInterval(() => {
      setTick((n) => n + 1)
      if (remainingSeconds(view.seconds, view.turnStartedAt, Date.now()) <= 0) {
        win.clearInterval(id)
      }
    }, 200)
    return () => win.clearInterval(id)
  }, [win, showClock, view.seconds, view.turnStartedAt])

  const secondsLeft = showClock ? remainingSeconds(view.seconds, view.turnStartedAt, Date.now()) : null
  const showBans = view.bans.blue.length > 0 || view.bans.red.length > 0
  const hasUsed = view.used.length > 0
  const splitUsed = view.used.length >= 4
  const turnText = view.turn
    ? turnLabel(view.turn, { blue: frame.a.name, red: frame.b.name })
    : 'ĐÃ CHỌN XONG'
  const lastKey = view.last ? `${view.last.kind}:${view.last.tone}:${view.last.hero}` : 'idle'

  return (
    <>
      <style>{css}</style>
      <section
        className="ds-stage"
        data-turn={view.turn?.tone}
        data-reduced={reduced ? 'true' : undefined}
      >
        <div className="ds-backdrop" aria-hidden="true">
          {view.last ? (
            <SpotlightArt last={view.last} />
          ) : (
            <div className="ds-ambient">
              <div className="ds-ambient-half ds-ambient-half--ice">
                <img src={SCENE_ART.ice.src} alt="" style={{ objectPosition: SCENE_ART.ice.focus }} />
              </div>
              <div className="ds-ambient-half ds-ambient-half--fire">
                <img src={SCENE_ART.fire.src} alt="" style={{ objectPosition: SCENE_ART.fire.focus }} />
              </div>
            </div>
          )}
          <div className="ds-backdrop-aura" />
          <div className="ds-backdrop-scrim" />
        </div>

        <div className="ds-layout">
          <TeamColumn
            tone="blue"
            bans={view.bans.blue}
            showBans={showBans}
            players={view.players.blue}
            turn={view.turn}
            last={view.last}
            reduced={reduced}
          />

          <div className="ds-center">
            <div className="ds-top">
              <div className="ds-board">
                <div className="ds-team ds-team--blue">
                  <Insignia red={false} logo={frame.a.logo} />
                  <b className={`ds-team-name${frame.a.name.length > 18 ? ' ds-team-name--long' : ''}`}>
                    {frame.a.name}
                  </b>
                </div>

                <div className="ds-score-box">
                  <div className="ds-score-in">
                    {frame.wins ? (
                      <div className="ds-score-val">
                        <span>{frame.wins.a}</span>
                        <i className="ds-score-sep">–</i>
                        <span>{frame.wins.b}</span>
                      </div>
                    ) : frame.score ? (
                      <div className="ds-score-val">{frame.score}</div>
                    ) : (
                      <b className="ds-score-vs">VS</b>
                    )}
                    <span className="ds-format">
                      Ván {frame.number} · {frame.format}
                    </span>
                  </div>
                </div>

                <div className="ds-team ds-team--red">
                  <Insignia red={true} logo={frame.b.logo} />
                  <b className={`ds-team-name${frame.b.name.length > 18 ? ' ds-team-name--long' : ''}`}>
                    {frame.b.name}
                  </b>
                </div>
              </div>

              <div className="ds-turn-bar" data-tone={view.turn?.tone}>
                <h1 className={`ds-turn-label${turnText.length > 28 ? ' ds-turn-label--long' : ''}`}>
                  {turnText}
                </h1>
                {secondsLeft !== null && (
                  <div
                    className="ds-clock"
                    data-urgent={secondsLeft < 10 ? 'true' : undefined}
                    aria-label={`Còn ${secondsLeft} giây`}
                  >
                    {secondsLeft}
                  </div>
                )}
              </div>
            </div>

            <div className={`ds-bottom${hasUsed ? ' ds-bottom--has-used' : ''}`}>
              {view.last ? (
                <div key={lastKey} className="ds-last-caption" data-tone={view.last.tone}>
                  {view.last.kind === 'ban' && <span className="ds-ban-tag">CẤM</span>}
                  <div className="ds-last-name">
                    <i aria-hidden="true" />
                    <strong>{view.last.hero}</strong>
                    <i aria-hidden="true" />
                  </div>
                </div>
              ) : (
                <div className="ds-idle-mark">
                  <i aria-hidden="true" />
                  <span>CẤM CHỌN</span>
                  <i aria-hidden="true" />
                </div>
              )}

              {hasUsed && (
                <div className={`ds-used${splitUsed ? ' ds-used--split' : ''}`}>
                  <div className="ds-used-head">
                    <i aria-hidden="true" />
                    <h2 className="ds-used-title">TƯỚNG ĐÃ DÙNG</h2>
                    <i aria-hidden="true" />
                  </div>
                  <div className="ds-used-rows">
                    {view.used.map((game) => (
                      <div className="ds-used-row" key={game.gameNo}>
                        <div className="ds-used-side ds-used-side--blue">
                          {game.heroes.blue.map((hero, i) => (
                            <UsedThumb key={`${game.gameNo}-b-${i}-${hero}`} hero={hero} />
                          ))}
                        </div>
                        <span className="ds-used-game">VÁN {game.gameNo}</span>
                        <div className="ds-used-side ds-used-side--red">
                          {game.heroes.red.map((hero, i) => (
                            <UsedThumb key={`${game.gameNo}-r-${i}-${hero}`} hero={hero} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <TeamColumn
            tone="red"
            bans={view.bans.red}
            showBans={showBans}
            players={view.players.red}
            turn={view.turn}
            last={view.last}
            reduced={reduced}
          />
        </div>
      </section>
    </>
  )
}
