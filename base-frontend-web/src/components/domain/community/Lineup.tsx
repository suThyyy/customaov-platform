import type { CSSProperties } from 'react'
import { EVENT_PLAYERS, type CommunitySnapshot } from '../../../api/communityTypes'
import { cn } from '../../../lib/cn'
import { laneName, nameOf } from './communityUi'
import { heroesOf } from './heroCards'
import { TEAM_LABEL, type NightResult } from './matchNight'
import './matchNight.css'

const TEAM_SIZE = EVENT_PLAYERS / 2
const faceY = (y: number) => ({ '--y': y }) as CSSProperties

/** Ten small portraits, five per row. Decorative: the names are in the card next to it. */
export function LineupTiles({ snap, ids, teams, off }: { snap: CommunitySnapshot; ids: (string | undefined)[]; teams?: boolean; off?: boolean }) {
  const heroes = heroesOf(snap)
  return <div aria-hidden className={cn('mn-tiles', teams && 'mn-teams', off && 'mn-off')}>
    {Array.from({ length: EVENT_PLAYERS }, (_, i) => {
      const hero = ids[i] ? heroes.get(ids[i]) : undefined
      return hero ? <i key={i}><img src={hero.src} alt="" loading="lazy" decoding="async" style={faceY(hero.faceY)} /></i> : <i key={i} className="mn-hole">{teams ? '' : i + 1}</i>
    })}
  </div>
}

function Strip({ snap, id, index, uid, onPick }: { snap: CommunitySnapshot; id: string; index: number; uid?: string; onPick: (id: string) => void }) {
  const hero = heroesOf(snap).get(id), mine = id === uid, name = nameOf(snap, id)
  const lane = laneName(snap.people.find(p => p.user_id === id)?.lane ?? null)
  return <li className={cn('mn-strip', mine && 'mn-mine')} style={{ '--i': index } as CSSProperties}>
    <button type="button" className="mn-pan" aria-label={[mine ? `Bạn, ${name}` : name, lane].filter(Boolean).join(', ')} onClick={() => onPick(id)}>
      {hero && <img src={hero.src} alt="" decoding="async" />}
      <span className="mn-who"><b>{mine ? 'Bạn' : name}</b><small>{lane}</small></span>
    </button>
  </li>
}

/** The ten seats of an event. The first empty one signs the viewer up. */
export function SeatWall({ snap, ids, uid, onPick, onJoin }: { snap: CommunitySnapshot; ids: string[]; uid?: string; onPick: (id: string) => void; onJoin?: () => void }) {
  return <ol className="mn-wall" aria-label="Mười chỗ ván đầu">
    {Array.from({ length: EVENT_PLAYERS }, (_, i) => ids[i] ? <Strip key={ids[i]} snap={snap} id={ids[i]} index={i} uid={uid} onPick={onPick} />
      : <li key={`seat-${i}`} className="mn-strip mn-empty" style={{ '--i': i } as CSSProperties}>
        {onJoin && i === ids.length
          ? <button type="button" className="mn-pan mn-open" aria-label={`Đăng ký chỗ số ${i + 1}`} onClick={onJoin}><strong>{i + 1}</strong><span className="mn-who"><b>Đăng ký</b></span></button>
          : <div className="mn-pan"><strong aria-hidden>{i + 1}</strong><span className="mn-who"><small>Còn trống</small></span></div>}
      </li>)}
  </ol>
}

export function TeamWall({ snap, result, uid, onPick }: { snap: CommunitySnapshot; result: NightResult; uid?: string; onPick: (id: string) => void }) {
  const half = (side: 'blue' | 'red') => <ol className={cn('mn-half', side === 'blue' ? 'mn-blue' : 'mn-red', result.winner && result.winner !== side && 'mn-lost')} aria-label={TEAM_LABEL[side]}>
    {result.last[side].slice(0, TEAM_SIZE).map((id, i) => <Strip key={id} snap={snap} id={id} index={i} uid={uid} onPick={onPick} />)}
    {Array.from({ length: Math.max(0, TEAM_SIZE - result.last[side].length) }, (_, i) => <li key={`guest-${i}`} className="mn-strip mn-empty"><div className="mn-pan"><span className="mn-who"><small>Khách</small></span></div></li>)}
  </ol>
  return <div className="mn-wall mn-split">
    {half('blue')}
    {result.series
      ? <p className="mn-score"><span className="sr-only">Tỉ số Đội Xanh {result.blue}, Đội Đỏ {result.red}</span><span aria-hidden>{result.blue}</span><i aria-hidden /><span aria-hidden>{result.red}</span></p>
      : <p className="mn-score mn-one"><small>Ván {result.last.game_no}</small><span>{result.winner && TEAM_LABEL[result.winner]} thắng</span></p>}
    {half('red')}
  </div>
}
