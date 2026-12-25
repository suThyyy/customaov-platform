import { useState, type ReactNode } from 'react'
import { EVENT_PLAYERS, type CommunityActor, type CommunityEvent, type CommunitySession, type CommunitySnapshot } from '../../../api/communityTypes'
import { cn } from '../../../lib/cn'
import { limitOf } from '../../../platform/store'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Badge } from '../../ui/primitives'
import { canOpenRoom, FORMAT_LABEL, formatWhen, isManagerRole, laneName, nameOf, rankName, ROLE_LABEL, rsvpOf, sessionSummary } from './communityUi'
import { SeatWall, TeamWall } from './Lineup'
import { entrantsOf, monthOf, playerNight, resultOf, RESULT_NOTE, seatsLeft, TEAM_LABEL, type NightFocus } from './matchNight'
import { RsvpControls } from './RsvpControls'
import type { useNightActions } from './useNight'

const HOUR = 3_600_000
type Props = { snap: CommunitySnapshot; actor: CommunityActor | null; busy: boolean; now: Date; actions: ReturnType<typeof useNightActions>; onSession: (id: string) => void }

export function MatchCard({ focus, ...props }: Props & { focus: NightFocus }) {
  return focus.kind === 'recap' ? <Recap {...props} session={focus.session} next={focus.next} /> : <Upcoming {...props} ev={focus.event} />
}

/** Text and buttons come before the art, so they are seen, read and tabbed to first. */
function Shell({ label, title, sub, tally, note, line, action, wall, foot }: { label: string; title: string; sub: string; tally: ReactNode; line: string; note?: string; action: ReactNode; wall: ReactNode; foot?: ReactNode }) {
  return <section aria-label={title} className="mn-match rounded-card border border-gold/40 bg-surface">
    <header className="flex min-w-0 items-start justify-between gap-4 p-4 md:p-6 md:pb-4">
      <div className="min-w-0 space-y-1"><p className="text-xs font-semibold tracking-wide text-gold uppercase">{label}</p><h2 className="text-2xl font-bold break-words max-md:text-lg">{title}</h2><p className="text-sm break-words text-fg-muted">{sub}</p></div>
      {tally}
    </header>
    <div className="mn-now"><div className="min-w-0"><p className="font-semibold">{line}</p>{note && <p className="text-sm text-fg-muted">{note}</p>}</div><div className="flex min-w-0 flex-wrap items-center gap-2">{action}</div></div>
    {wall}
    {foot && <div className="mn-foot">{foot}</div>}
  </section>
}

function Upcoming({ snap, actor, busy, now, actions, ev }: Props & { ev: CommunityEvent }) {
  const uid = actor?.id, [picked, pick] = useState('')
  const entrants = entrantsOf(ev), seat = entrants.indexOf(uid ?? '') + 1, left = seatsLeft(ev), live = Boolean(ev.room_id)
  const st = rsvpOf(ev, uid), open = canOpenRoom(snap, ev, uid, now), host = ev.host_id === uid
  const waiting = Math.max(0, entrants.length - EVENT_PLAYERS)
  // Managers may open a room days ahead; from here only offer it close to the start.
  const near = open === 'yes' && Date.parse(ev.starts_at) - now.getTime() <= HOUR
  const line = live ? 'Phòng kèo đang mở.' : host ? 'Bạn là chủ phòng, chỗ số 1.' : st.kind === 'going' ? `Bạn đã đăng ký, chỗ số ${seat}${seat > EVENT_PLAYERS ? ', đang chờ lượt' : ''}.`
    : st.kind === 'reserve' ? 'Bạn đang dự bị.' : left ? 'Bạn chưa đăng ký.' : `Đã đủ ${EVENT_PLAYERS} người, đăng ký để chờ lượt.`
  const join = !live && st.kind !== 'going' && !host && !busy ? () => void actions.rsvp(ev, 'going') : undefined
  return <><Shell
    label={`${live ? 'Phòng đang mở' : formatWhen(ev.starts_at, now).startsWith('Hôm nay') ? 'Kèo hôm nay' : 'Kèo sắp tới'} · ${FORMAT_LABEL[ev.format]}`}
    title={ev.name} sub={`${formatWhen(ev.starts_at, now)} · Chủ phòng ${nameOf(snap, ev.host_id)}`}
    tally={<p className="mn-tally"><b>{Math.min(entrants.length, EVENT_PLAYERS)}<i>/{EVENT_PLAYERS}</i></b><span>{left ? `còn ${left} chỗ` : waiting ? `${waiting} chờ lượt` : 'đủ người'}</span></p>}
    line={line} note={!live && open === 'later' ? `Phòng mở từ ${limitOf('early')} phút trước giờ hẹn.` : undefined}
    action={<>
      {live ? <Button onClick={() => void actions.enter(ev)}>{open === 'yes' || st.kind !== 'none' ? 'Vào phòng' : 'Xem phòng'}</Button>
        : near && <Button disabled={busy || actions.opening} onClick={() => void actions.enter(ev)}>{isManagerRole(snap.my_role) || host ? 'Mở phòng' : 'Vào phòng'}</Button>}
      {!live && !host && <RsvpControls ev={ev} uid={uid} badge={false} variant={near ? 'outline' : 'primary'} busy={busy} onRsvp={kind => void actions.rsvp(ev, kind)} />}
      <Button variant="ghost" onClick={() => void actions.share(ev)}>Chia sẻ kèo</Button>
    </>}
    wall={<SeatWall snap={snap} ids={entrants.slice(0, EVENT_PLAYERS)} uid={uid} onPick={pick} onJoin={join} />}
    foot={(waiting > 0 || ev.reserve.length > 0) && <>
      {waiting > 0 && <p><strong>Chờ lượt:</strong> {entrants.slice(EVENT_PLAYERS).map(id => nameOf(snap, id)).join(', ')}</p>}
      {ev.reserve.length > 0 && <p><strong>Dự bị:</strong> {ev.reserve.map(id => nameOf(snap, id)).join(', ')}</p>}</>}
  /><Player snap={snap} id={picked} now={now} onClose={() => pick('')} /></>
}

function Recap({ snap, actor, busy, now, actions, onSession, session: s, next }: Props & { session: CommunitySession; next?: CommunityEvent }) {
  const uid = actor?.id, [picked, pick] = useState('')
  const result = resultOf(s), sum = sessionSummary(snap, s), mine = playerNight(s, uid), month = monthOf(snap, uid, now)
  if (!result) return null
  const joined = next && (rsvpOf(next, uid).kind !== 'none' || next.host_id === uid), day = next && formatWhen(next.starts_at, now).split(' · ')[0].replace(/^(Hôm|Ngày)/, w => w.toLowerCase())
  return <><Shell
    label={`Kết quả · ${FORMAT_LABEL[s.format]}`} title={s.name} sub={`${formatWhen(s.played_at, now)} · ${sum.playerCount} người chơi`}
    tally={result.series
      ? <p className={cn('mn-tally mn-won', result.winner === 'blue' ? 'text-team-blue-fg' : result.winner && 'text-team-red-fg')}><b>{result.winner ? TEAM_LABEL[result.winner] : 'Hòa'}</b><span>{result.winner ? `thắng ${Math.max(result.blue, result.red)}–${Math.min(result.blue, result.red)}` : `${result.blue}–${result.red}`}</span></p>
      : <p className="mn-tally"><b>{s.games.length}</b><span>ván đã đấu</span></p>}
    line={`${mine.games ? `Bạn thắng ${mine.wins}/${mine.games} ván.` : 'Bạn không đấu buổi này.'}${month ? ` Bạn đang đứng thứ ${month.rank} tháng này.` : ''}`}
    note={RESULT_NOTE}
    action={<>
      {next && (joined ? <Badge tone="success">Đã có tên ở kèo {day}</Badge> : <Button disabled={busy} onClick={() => void actions.rsvp(next, 'going')}>Đăng ký kèo {day}</Button>)}
      <Button variant="outline" onClick={() => void actions.shareResult(s)}>Chia sẻ kết quả</Button>
      <Button variant="ghost" onClick={() => onSession(s.event_id)}>Xem các ván</Button>
    </>}
    wall={<TeamWall snap={snap} result={result} uid={uid} onPick={pick} />}
  /><Player snap={snap} id={picked} now={now} onClose={() => pick('')} /></>
}

function Player({ snap, id, now, onClose }: { snap: CommunitySnapshot; id: string; now: Date; onClose: () => void }) {
  if (!id) return null
  const person = snap.people.find(p => p.user_id === id), member = snap.members.find(m => m.user_id === id), month = monthOf(snap, id, now)
  return <Modal open placement="sheet" title={nameOf(snap, id)} onClose={onClose}>
    <div className="space-y-1">
      {member && <p>{ROLE_LABEL[member.role]} · {member.tier ? `Tier ${member.tier}` : 'Chưa xếp Tier'}</p>}
      <p>{[rankName(person?.rank ?? null), laneName(person?.lane ?? null)].filter(Boolean).join(' · ') || 'Chưa cập nhật rank, đường'}</p>
      <p className="text-fg-muted">{month ? `Tháng này thắng ${month.wins}/${month.games} ván, đứng thứ ${month.rank}.` : 'Chưa đấu ván nào tháng này.'}</p>
    </div>
  </Modal>
}
