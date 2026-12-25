import { useLayoutEffect, useState } from 'react'
import { LineupScene } from '../broadcast/v2/scenes/LineupScene'
import sceneStyles from '../broadcast/v2/scenes/scenes.css?inline'
import type { IntroMode } from './control'
import { INTRO_TIMING, pairs, type Frame } from './model'

interface Props {
  frame: Frame
  elapsed: number
  finished: boolean
  mode: IntroMode
  win: Window
}

export function LineupVideo({ frame, elapsed, finished, mode, win }: Props) {
  const { seconds, lead } = INTRO_TIMING[mode === 'fast' ? 'fast' : 'full']
  const measure = () => Math.min(win.innerWidth / 1920, win.innerHeight / 1080)
  const [scale, setScale] = useState(measure)
  useLayoutEffect(() => {
    const resize = () => setScale(Math.min(win.innerWidth / 1920, win.innerHeight / 1080))
    win.addEventListener('resize', resize)
    return () => win.removeEventListener('resize', resize)
  }, [win])

  const team = (side: 'a' | 'b') => ({
    label: frame[side].name, wins: frame.wins?.[side] ?? null, logoKey: null,
  })
  return <>
    <style>{sceneStyles}</style>
    <div className="obss-stage" data-scene="LINEUP"
      style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
      <LineupScene
        payload={{
          eventLabel: 'ĐỘI HÌNH XUẤT TRẬN', roundLabel: null,
          gameNumber: frame.number, bestOf: frame.bestOf ?? null,
          blue: team('a'), red: team('b'),
          slots: frame.players.map((player, index) => ({
            key: String(index), name: player.name, side: player.side === 'a' ? 'blue' : 'red',
            hero: player.hero ?? '', lane: player.lane ?? undefined, avatar: player.avatar,
          })),
          durationSeconds: seconds, showCountdown: false, introSkipped: finished,
        }}
        duelLanes={pairs(frame.players).map(pair => pair.lane.key)}
        elapsedMs={finished ? 0 : elapsed + lead}
        remainingMs={null}
        reducedMotion={false}
      />
    </div>
  </>
}
