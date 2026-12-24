import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Info, Share2, ShieldOff } from 'lucide-react'
import type { RoomV2State } from '../../../api/roomModesTypes'
import type { Side } from '../../../api/supabase/series'
import { getHeroPortrait, getHeroStage } from '../../../broadcast/v2/lineup/heroArt'
import { LANES } from '../../../broadcast/v2/control/lineup/lanes'
import { useToast } from '../../../context/AppContext'
import { Button } from '../../ui/Button'
import { Insignia } from '../RoomStage'
import { formatLabel, formatOf, winTarget, type Format } from './roomFlow'

function ResultArt({ hero, avatar, name }: { hero?: string | null; avatar?: string; name: string }) {
  const [failed, setFailed] = useState<string[]>([])
  const art = getHeroStage(hero)
  const src = [art?.src, getHeroPortrait(hero), avatar].find(url => url && !failed.includes(url))
  return src ? <img src={src} alt="" style={{objectPosition: src === art?.src ? art.position : 'center'}}
    onError={() => setFailed(list => [...list, src])}/> : <i aria-hidden>{name.slice(0,2)}</i>
}

export function RoomResultBoard({ state, streamer, self, avatar, actions }: {
  state: RoomV2State; streamer: boolean; self?: string; avatar?: string; actions?: ReactNode
}) {
  const { notify } = useToast()
  const [sharing, setSharing] = useState(false)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  const { series } = state
  const games = state.games.filter(g => g.ended_at && g.winner && !g.cancelled_at && (!series || g.series_id === series.id))
  const game = games.at(-1)
  const gameNo = game ? games.length : null
  const bo: Format = series
    ? series.best_of > 1
      ? series.best_of
      : state.room.room_mode === 'NORMAL'
        ? null
        : series.best_of
    : formatOf(state.room)
  const aborted = !!series?.aborted
  const final = !!bo && !!series?.complete && !aborted
  const canShareImage = Boolean(game || series?.complete || aborted)
  const winner = aborted || !game ? null : final && series
    ? series.blue_wins >= winTarget(series.best_of) ? 'a' : series.red_wins >= winTarget(series.best_of) ? 'b' : null
    : game.winner
  const title = aborted ? 'Loạt đấu đã dừng' : !winner ? 'Chưa có kết quả'
    : final ? 'Chiến thắng chung cuộc' : bo ? 'Chiến thắng ván ' + gameNo : 'Chiến thắng'
  const label = (side: Side) => side === 'a' ? 'Đội Xanh' : 'Đội Đỏ'
  const roster = game ? state.gamePlayers.filter(p => p.game_id === game.id) : []

  const handleShareImage = async () => {
    if (sharing || !canShareImage) return
    setSharing(true)
    try {
      const { shareOrDownloadResultImage } = await import('./resultImage')
      await shareOrDownloadResultImage(state)
    } catch (error) {
      const abortedByUser = typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'
      if (!abortedByUser) notify('Không tạo được ảnh kết quả. Hãy thử lại.')
    } finally {
      if (mountedRef.current) setSharing(false)
    }
  }
  const team = (side: Side) => <section className="rv-squad" data-side={side} data-won={side === winner} aria-label={label(side)}>
    <h3><Insignia red={side === 'b'}/>{label(side)}{side === winner && <small>Thắng</small>}</h3>
    {roster.filter(p => p.team === side).sort((a,b) => a.slot - b.slot).map((p,i) => {
      const pick = game?.assignments.find(row => row.member_id === p.member_id)
      const lane = LANES.find(l => l.key === pick?.lane)
      return <article className="rv-card" key={p.member_id} style={{'--row': i} as CSSProperties}>
        <ResultArt hero={pick?.hero} avatar={p.member_id === self ? avatar : undefined} name={p.display_name}/>
        <div>
          <strong title={p.display_name}>{p.display_name}{p.member_id === self && ' · Bạn'}</strong>
          <span>{lane && <svg aria-hidden viewBox="0 0 24 24"><path fill="currentColor" d={lane.path}/></svg>}
            {[lane?.short, pick?.hero].filter(Boolean).join(' · ') || 'Chưa phân công'}</span>
        </div>
      </article>
    })}
  </section>

  return <section aria-label="Kết quả ván đấu" className="rv-result" data-winner={winner ?? 'none'} data-final={final}>
    <div className="rv-podium">
      {roster.length > 0 && team('a')}
      <div className="rv-verdict" role="status">
        <small>{formatLabel(bo)}{gameNo && ' · Ván ' + gameNo}</small>
        {winner ? <Insignia red={winner === 'b'}/> : <ShieldOff size={48}/>}
        <h2 aria-label={winner ? label(winner) + (final ? ' thắng chung cuộc' : bo ? ' thắng ván ' + gameNo : ' thắng') : title}>{title}</h2>
        {winner && <strong>{label(winner)}</strong>}
        {bo && series && <b>{series.blue_wins}–{series.red_wins}</b>}
        {bo && games.length > 0 && <ol aria-label="Lịch sử từng ván">{games.map((g, index) =>
          <li key={g.id} data-side={g.winner} title={label(g.winner!) + ' thắng'}>Ván {index + 1}<span className="sr-only">{label(g.winner!)} thắng</span></li>)}</ol>}
        {aborted && <p>Các ván đã đấu vẫn được giữ trong lịch sử.</p>}
      </div>
      {roster.length > 0 && team('b')}
    </div>
    <footer>
      {game && <span><Info size={15} aria-hidden/>Chủ phòng ghi nhận · Chưa xác minh từ game</span>}
      {game && <span>{streamer ? 'Mã trận đã ẩn' : game.match_id ? 'Mã trận ' + game.match_id : 'Không có mã trận'}</span>}
      {(canShareImage || actions) && (
        <div className="flex flex-wrap items-center gap-2">
          {canShareImage && (
            <Button
              variant="outline"
              size="sm"
              disabled={sharing}
              aria-busy={sharing || undefined}
              leftIcon={<Share2 size={15} aria-hidden />}
              onClick={() => void handleShareImage()}
            >
              {sharing ? 'Đang tạo ảnh…' : 'Chia sẻ ảnh'}
            </Button>
          )}
          {actions}
        </div>
      )}
    </footer>
  </section>
}
