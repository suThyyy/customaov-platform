import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommunityActor, CommunityEvent, CommunitySnapshot } from '../../../api/communityTypes'
import { AppProviders } from '../../../context/AppContext'
import { MOCK_SELF, readCommunityDemo, seedCommunityDemo } from '../../../mocks/communityFlow'
import { EventCard } from './EventCard'
import { MatchCard } from './MatchCard'
import type { NightFocus } from './matchNight'
import { useNightActions, type Run } from './useNight'

const now = new Date(2026, 11, 10, 18, 0)
const self: CommunityActor = { id: MOCK_SELF, name: MOCK_SELF, role: 'user' }
const arena = () => readCommunityDemo(seedCommunityDemo(now), self, 'arena', undefined, now)
const run = vi.fn<Run>(async () => true), onSession = vi.fn()

function Card({ snap, focus, actor = self }: { snap: CommunitySnapshot; focus: NightFocus; actor?: CommunityActor }) {
  const actions = useNightActions(snap, actor, run, false)
  return <MatchCard focus={focus} snap={snap} actor={actor} busy={false} now={now} actions={actions} onSession={onSession} />
}
const page = (ui: React.ReactNode) => <AppProviders><MemoryRouter>{ui}</MemoryRouter></AppProviders>
const next = (over: Partial<CommunityEvent> = {}): NightFocus & { kind: 'next' } => {
  const ev = arena().events[0]
  return { kind: 'next', event: { ...ev, host_id: 'a-linh', going: ['a-ha', 'a-minh'], reserve: [], starts_at: new Date(now.getTime() + 5 * 3_600_000).toISOString(), ...over } }
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('MatchCard', () => {
  it('signs up from the button or from the first empty seat', async () => {
    const focus = next(), user = userEvent.setup()
    render(page(<Card snap={arena()} focus={focus} />))
    await user.click(button('Đăng ký'))
    await user.click(button('Đăng ký chỗ số 4'))
    expect(run).toHaveBeenCalledTimes(2)
    for (const [action] of run.mock.calls) expect(action).toEqual({ type: 'rsvp', event_id: focus.event.id, kind: 'going' })
  })
  it('hides leaving behind Thay đổi and keeps keyboard focus on the card afterwards', async () => {
    const user = userEvent.setup(), snap = arena()
    const view = render(page(<Card snap={snap} focus={next({ going: ['a-ha', MOCK_SELF] })} />))
    expect(screen.getByText('Bạn đã đăng ký, chỗ số 3.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Hủy đăng ký' })).toBeNull()
    await user.click(button('Thay đổi'))
    await user.click(button('Giữ chỗ'))
    expect(run).not.toHaveBeenCalled()
    await user.click(button('Thay đổi'))
    await user.click(button('Hủy đăng ký'))
    expect(run.mock.calls[0][0]).toMatchObject({ type: 'rsvp', kind: 'none' })
    view.rerender(page(<Card snap={snap} focus={next({ going: ['a-ha'] })} />))
    await waitFor(() => expect(button('Đăng ký').parentElement).toBe(document.activeElement))
  })
  it('tells a late sign-up they are waiting for a turn', () => {
    const going = Array.from({ length: 10 }, (_, i) => `p${i}`)
    render(page(<Card snap={arena()} focus={next({ going: [...going, MOCK_SELF] })} />))
    expect(screen.getByText('Bạn đã đăng ký, chỗ số 12, đang chờ lượt.')).toBeTruthy()
  })
  it('does not offer the host a cancel that would change nothing', () => {
    render(page(<Card snap={arena()} focus={next({ host_id: MOCK_SELF, going: [MOCK_SELF] })} />))
    expect(screen.getByText('Bạn là chủ phòng, chỗ số 1.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^(Đăng ký|Thay đổi)/ })).toBeNull()
  })
  it('opens the profile of a player', async () => {
    const user = userEvent.setup()
    render(page(<Card snap={arena()} focus={next()} />))
    await user.click(button(/^Linh Arena/))
    expect(within(screen.getByRole('dialog', { name: 'Linh Arena' })).getByText(/^Chủ · /)).toBeTruthy()
  })
  it('sums up the night, labels the source and offers the next event', async () => {
    const user = userEvent.setup(), snap = arena(), event = next().event
    render(page(<Card snap={snap} focus={{ kind: 'recap', session: snap.sessions[0], next: event }} />))
    expect(screen.getByText('Kết quả do chủ phòng nhập, chưa xác minh từ game.')).toBeTruthy()
    await user.click(button('Đăng ký kèo hôm nay'))
    expect(run.mock.calls[0][0]).toEqual({ type: 'rsvp', event_id: event.id, kind: 'going' })
    await user.click(button('Xem các ván'))
    expect(onSession).toHaveBeenCalledWith(snap.sessions[0].event_id)
  })
})

describe('EventCard', () => {
  const card = (snap: CommunitySnapshot, ev: CommunityEvent, manage = false) => render(page(<EventCard now={now} snap={snap} ev={ev} uid={MOCK_SELF} hero expanded={false} busy={false}
    onToggle={vi.fn()} onRsvp={vi.fn()} onEnter={vi.fn()} onShare={vi.fn()} onEdit={manage ? vi.fn() : undefined} onCancel={manage ? vi.fn() : undefined} />))
  it('keeps editing for managers in the schedule only', () => {
    const snap = { ...arena(), my_role: 'admin' as const }
    card(snap, next().event); expect(screen.queryByRole('button', { name: 'Hủy kèo' })).toBeNull()
    cleanup(); card(snap, next().event, true); expect(button('Hủy kèo')).toBeTruthy()
  })
  it('counts the host among the ten when it says how many are missing', () => {
    card(arena(), next().event)
    expect(screen.getByText('Cần thêm 7 người')).toBeTruthy()
  })
})
