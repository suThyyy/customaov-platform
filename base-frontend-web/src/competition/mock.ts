import type { CommunityActor, CommunitySnapshot } from '../api/communityTypes'
import { readCommunity } from '../api/community'
import { seedCommunityDemo, readCommunityDemo } from '../mocks/communityFlow'
import type {
  Action,
  Award,
  Directory,
  EventData,
  EventSummary,
  Game,
  Person,
  Play,
  Receipt,
  Room,
  Team,
  Match,
  Settings,
} from './types'
import { forfeitScore } from '../platform/forfeit'
import { formats, isOver, threshold } from './types'
import { visibleHeroes } from '../platform/store'
import { generate, graphSize, resolve, tied } from './mockGraph'
import { gameNoInView } from './sides'
import type { GameAssignment, Side } from '../api/supabase/series'
import { ROOM_DEMO_HEROES } from '../mocks/roomModes'
import { rosterErrors } from './eligibility'
import { LANES } from '../components/domain/room-modes/roomFlow'
const key = 'customaov.competition.v1'
const change = 'customaov:competition-change'
const uuid = () => crypto.randomUUID()
async function digest(token: string) {
  const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, '0')).join('')
}
const now = () => new Date().toISOString()
function check(value: unknown, code = 'NOT_ALLOWED'): asserts value {
  if (!value) throw Error(code)
}
const person = (m: CommunitySnapshot['members'][number]): Person => ({ ...m, account_id: m.user_id })
type Store = Directory & {
  frozen?: Record<string, Record<string,Person[]>>
  events: EventData[]
  rooms: Record<string, Room>
  awards: Award[]
  invites: Record<string, string>
  codes: Record<string, string>
  orders: Record<string, Record<number, string[]>>
  receipts: Record<string, { body: string; result: Receipt }>
}
function event(settings: Settings, community_id: string, btc_id: string, id: string): EventData {
  return {
    ...settings,
    id,
    community_id,
    btc_id,
    can_manage: false,
    state: 'DRAFT',
    version: 0,
    graph_version: 0,
    graph: null,
    placements: {},
    registrations: [],
    matches: [],
    standings: [],
  }
}
function register(t: EventData, x: Team, approved = false) {
  t.registrations.push({
    id: uuid(),
    team_id: x.id,
    team_name: x.name,
    team_logo: x.logo,
    captain_id: x.captain_id,
    status: approved ? 'approved' : 'pending',
    roster: x.members,
  })
}
function seed(): Store {
  const base = seedCommunityDemo()
  const d: Store = {
    teams: [],
    requests: [],
    events: [],
    rooms: {},
    awards: [],
    invites: {},
    codes: {},
    orders: {},
    receipts: {},
  }
  const pool = readCommunityDemo(
    base,
    { id: 'a-linh', role: 'user', name: 'Linh' },
    'arena',
    () => null,
  ).members.map(person)
  function team(name: string, ids: string[], community_id = 'arena') {
    const members = ids.map((id) => {
      const p = base.accounts.find((x) => x.id === id)!
      return (
        pool.find((m) => m.account_id === id) ?? {
          account_id: id,
          user_id: id,
          display_name: p.name,
          handle: p.handle,
          rank: p.rank,
          lane: p.lane,
        }
      )
    })
    d.teams.push({
      name,
      id: uuid(),
      community_id,
      logo: '',
      version: 0,
      can_manage: false,
      captain_id: ids[0],
      members,
    })
  }
  team('Hỏa Phượng', ['a-linh', 'a-minz', 'a-rika', 'a-kiet', 'a-hieu', 'a-huy'])
  team('Sóng Ngầm', ['a-ha', 'a-vanhh', 'a-vy', 'a-bo', 'a-long', 'a-phuc'])
  team('Bão Đêm', ['a-baok', 'a-meo'])
  team('Thiên Hà', ['a-tram'])
  // The two additional approved squads must also qualify at first open.
  for(const x of d.teams.slice(2)){
    while(x.members.length<6){
      const id=x.captain_id+'-reserve-'+x.members.length
      x.members.push({account_id:id,user_id:id,display_name:x.name+' '+(x.members.length+1),handle:id,rank:null,lane:null})
    }
  }
  team('Chill Club', ['a-nam', 'suthy'], 'chill')
  team(
    'Cú Đêm',
    base.communities
      .find((x) => x.id === 'night')!
      .members.slice(0, 10)
      .map((p) => p.user_id),
    'night',
  )
  d.requests.push(
    { id: uuid(), community_id: 'arena', requester_id: 'a-tine', name: 'Sao Mai', status: 'pending', logo: '' },
    {
      id: uuid(),
      community_id: 'arena',
      requester_id: 'suthy',
      name: 'Lửa Xanh',
      status: 'rejected',
      reason: 'Vui lòng đổi tên đội',
      logo: '',
    },
  )
  const cups = [
    { name: 'Arena • Cúp mùa đông', format: 'SE', bo: 3, teams: 4, forfeit: 1 },
    { name: 'Đại chiến hai miền', format: 'DE', bo: 5, teams: 4 },
    { name: 'Đường tới vinh quang', format: 'GROUP_KNOCKOUT', bo: 7, teams: 4 },
    { name: 'Đêm chung kết', format: 'SE', bo: 1, teams: 2, forfeit: 0 },
    { name: 'Cúp mở rộng', format: 'SE' },
    { name: 'Ngũ Kiệt Cup – Mùa 1', format: 'SE' },
  ] as const
  for (const cup of cups) {
    const { name, format } = cup
    const t = event(
      {
        name,
        format,
        scope: 'PUBLIC',
        banner: '',
        rules: 'Thi đấu 5 đấu 5. Có mặt trước giờ thi đấu 15 phút.',
        description: 'Arena After Hours · Tranh tài cuối tuần',
        starts_at: now(),
        registration_ends_at: null,
        ends_at: null,
        points_per_win: format === 'GROUP_KNOCKOUT' ? 3 : null,
      },
      'arena',
      'a-linh',
      uuid(),
    )
    d.events.push(t)
    t.state = 'REGISTRATION_OPEN'
    if (!('teams' in cup)) continue
    d.teams.slice(0, cup.teams).forEach((x) => register(t, x, true))
    generate(t)
    t.registrations.forEach((r, j) => (t.placements[j + 1] = r.team_id))
    resolve(t)
    t.matches[0].best_of = cup.bo
    if ('forfeit' in cup) {
      const m = t.matches[cup.forfeit]
      Object.assign(m, {
        result_type: 'FORFEIT',
        score_a: 1,
        winner_id: m.team_a,
        loser_id: m.team_b,
        reason: 'Đội không có mặt',
        finalized_at: now(),
      })
      finish(d, t)
    }
  }
  return d
}
function finish(d: Store, t: EventData) {
  t.locked_at ??= now()
  t.state = 'IN_PROGRESS'
  resolve(t, d.orders[t.id])
  const winner = t.matches.find((m) => m.node_id === t.graph?.final)?.winner_id
  if (!winner) return
  t.champion_team_id = winner
  t.state = 'COMPLETED'
  const snapshot_at = now()
  for (const registration of t.registrations) {
    registration.roster = registration.roster.map(({ account_id, display_name, rank, lane, avatar_url, mock_avatar }) => ({
      account_id,
      captain: account_id === registration.captain_id,
      snapshot_at, display_name, rank: rank ?? null, lane: lane ?? null,
      avatar_url: avatar_url ?? null, mock_avatar,
    }))
  }
  for (const p of t.registrations.find((r) => r.team_id === winner)!.roster)
    d.awards.push({
      tournament_id: t.id,
      tournament_name: t.name,
      team_name: t.registrations.find(x=>x.team_id===winner)!.team_name,
      account_id: p.account_id,
      earned_at: now(),
    })
}
function save(d: Store) {
  localStorage.setItem(key, JSON.stringify(d))
  window.dispatchEvent(new Event(change))
}
export function subscribeMockCompetition(refresh: () => void) {
  const storage = (e: StorageEvent) => {
    if (e.storageArea === localStorage && (e.key === key || e.key === null)) refresh()
  }
  window.addEventListener(change, refresh)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener(change, refresh)
    window.removeEventListener('storage', storage)
  }
}
function store() {
  const json = localStorage.getItem(key)
  const d: Store = json ? JSON.parse(json) : seed()
  // v1 omitted format for the sixth seed. Preserve existing edits and results.
  for (const t of d.events)
    if (!t.format && t.name === 'Ngũ Kiệt Cup – Mùa 1' && t.community_id === 'arena') t.format = 'SE'
  if (!json) save(d)
  for (const x of d.teams) for (const m of x.members) m.captain = m.account_id === x.captain_id
  for (const t of d.events)
    if (!isOver(t) && !d.frozen?.[t.id]) {
      const used = new Set<string>()
      for (const r of t.registrations) {
        const x = d.teams.find((a) => a.id === r.team_id)
        r.roster = x?.members ?? []
        if (x) Object.assign(r, { team_name: x.name, team_logo: x.logo, captain_id: x.captain_id })
        if (r.status === 'approved')
          for (const m of r.roster) {
            check(!used.has(m.account_id), 'TOURNAMENT_ACCOUNT_DUPLICATE')
            used.add(m.account_id)
          }
      }
    }
  return d
}
const fixturePlayers = ['Hoàng', 'Minh', 'Long', 'Nam', 'Huy', 'Quân', 'Đức']
const fixtureLanes = ['top', 'jungle', 'mid', 'adc', 'support', 'jungle', 'support']
const fixtureRanks = ['cao-thu', 'chien-tuong', 'kim-cuong-i', 'tinh-anh-i']

export function createMockTournament(actor: CommunityActor | null, format: Settings['format'], count: number) {
  check(actor?.id)
  check(Object.prototype.hasOwnProperty.call(formats, format), 'INVALID_INPUT')
  graphSize(format, count)
  const d = store()
  const id = uuid()
  const community = 'mock-tournament:' + id
  const t = event({
    name: 'Giải thử · ' + formats[format] + ' · ' + count + ' đội',
    format,
    scope: 'PUBLIC',
    description: 'Giải đấu thử trong chế độ Mock.',
    rules: 'Thi đấu 5 đấu 5.',
    banner: '',
    starts_at: null,
    ends_at: null,
    registration_ends_at: now(),
    points_per_win: format === 'GROUP_KNOCKOUT' ? 3 : null,
  }, community, actor.id, id)
  t.mock_fixture = true
  t.state = 'REGISTRATION_CLOSED'
  for (let i = 1; i <= count; i++) {
    const tag = 'T' + String(i).padStart(2, '0')
    const members = fixturePlayers.map((name, j): Person => {
      const account_id = uuid()
      const hue = ((i * 7 + j) * 47) % 360
      const avatar = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="hsl(${hue},55%,28%)"/><text x="20" y="26" text-anchor="middle" fill="white" font-size="17">${name[0]}${j + 1}</text></svg>`
      return {
        account_id,
        user_id: account_id,
        display_name: tag + ' - ' + name,
        handle: tag.toLowerCase() + '-' + (j + 1),
        rank: fixtureRanks[(i + j) % fixtureRanks.length],
        lane: fixtureLanes[j],
        captain: j === 0,
        mock_reserve: j >= 5,
        mock_avatar: 'data:image/svg+xml,' + encodeURIComponent(avatar),
      }
    })
    const team: Team = {
      id: uuid(), community_id: community, name: 'Team ' + i, logo: '',
      captain_id: members[0].account_id, members, version: 0, can_manage: false,
    }
    d.teams.push(team)
    register(t, team, true)
  }
  generate(t)
  d.events.unshift(t)
  save(d)
  return id
}

export function deleteMockTournament(actor: CommunityActor | null, id: string) {
  const d = store()
  const t = d.events.find((e) => e.id === id)
  check(t?.mock_fixture && t.btc_id === actor?.id, 'NOT_BTC')
  const rooms = new Set<string>()
  for (const r of Object.values(d.rooms)) {
    if (r.match.tournament_id !== id) continue
    rooms.add(r.room_id)
    for (const g of [...r.completed_games, ...r.cancelled_games, r.active_game])
      if (g) delete d.codes[g.game.id]
    delete d.rooms[r.room_id]
  }
  for (const [receiptId, receipt] of Object.entries(d.receipts)) {
    const action = JSON.parse(receipt.body)
    if (receipt.result.tournament_id === id || action.tournament_id === id || (Array.isArray(action) && rooms.has(action[0])))
      delete d.receipts[receiptId]
  }
  d.events = d.events.filter((e) => e.id !== id)
  d.teams = d.teams.filter((x) => x.community_id !== t.community_id)
  d.awards = d.awards.filter((a) => a.tournament_id !== id)
  delete d.orders[id]
  delete d.invites[id]
  save(d)
}
function live(d: Store, m: Match) {
  const frozen=d.frozen?.[m.tournament_id]
  return (['a', 'b'] as const).flatMap(
    (side) => {
      const id=m[side==='a'?'team_a':'team_b']
      const members=frozen ? frozen[id??''] : d.teams.find(x=>x.id===id)?.members
      return (members??[]).map(p=>({...p,side}))
    },
  )
}
function played(r: Room, me: string) {
  return [...r.completed_games, r.active_game, ...r.cancelled_games].some((g) =>
    g?.roster.players.some((p) => (p.account_id ?? p.member_id) === me),
  )
}
function room(d: Store, id: string, me: string) {
  const r = d.rooms[id]
  check(r, 'NOT_FOUND')
  const t = d.events.find((e) => e.id === r.match.tournament_id)!
  const m = t.matches.find((x) => x.room_id === id)
  check(m, 'STALE_GRAPH')
  r.match = m
  r.can_manage = t.btc_id === me && t.state !== 'CANCELLED'
  r.live_roster = live(d, m)
  r.can_read_games = r.can_manage || played(r, me)
  check(r.can_read_games || r.live_roster.some((p) => p.account_id === me))
  r.preparation.players = r.preparation.players.filter((p) =>
    r.live_roster.some((x) => x.account_id === p.account_id && p.side === x.side),
  )
  r.preparation.editable = !!(m.team_a && m.team_b && r.can_manage && !r.active_game && !m.finalized_at)
  r.official_score = { a: m.score_a, b: m.score_b }
  return { r, t, m }
}
export function removeCommunityMembership(communityId: string, userId: string | undefined, deleted: boolean) {
  if (!localStorage.getItem(key)) return
  const d = store()
  if (deleted) {
    d.teams = d.teams.filter((team) => team.community_id !== communityId)
    for (const r of d.requests) if (r.community_id === communityId && r.status === 'pending') r.status = 'rejected'
  } else {
    const team = d.teams.find(
      (t) => t.community_id === communityId && t.members.some((m) => m.account_id === userId),
    )
    if (!team) return
    check(team.captain_id !== userId, 'CAPTAIN_HANDOVER_REQUIRED')
    team.members = team.members.filter((p) => p.account_id !== userId)
    team.version++
  }
  save(d)
}
/** Mock only: what cancel_tournament_as_platform and reassign_lead do to this store. The caller checks permissions. */
export const competitionDemo = {
  list: (): EventData[] => store().events,
  cancel(id: string) {
    const d = store(), t = d.events.find((e) => e.id === id)
    check(t && !isOver(t), 'TOURNAMENT_FINALIZED')
    for (const r of Object.values(d.rooms)) {
      if (r.match.tournament_id !== id) continue
      if (r.active_game) {
        delete d.codes[r.active_game.game.id]
        r.cancelled_games.push(r.active_game)
        r.active_game = null
      }
      r.preparation.players = []
      r.phase = 'CLOSED'
      r.version++
    }
    t.state = 'CANCELLED'
    t.cancelled_at = now()
    t.version++
    save(d)
  },
  reassign(id: string, user: string) {
    const d = store(), t = d.events.find((e) => e.id === id)
    check(t && !isOver(t), 'TOURNAMENT_FINALIZED')
    t.btc_id = user
    t.version++
    for (const r of Object.values(d.rooms)) if (r.match.tournament_id === id) r.version++
    save(d)
  },
}
export function mockPublicEvents() {
  return store()
    .events.filter((t) => t.state !== 'DRAFT')
    .map(({ name, id }) => ({ name, id }))
}
function validateAssignments(game: Game, rows: GameAssignment[], confirming = false) {
  const seen = new Set<string>()
  const invalid = 'Invalid or duplicate assignment'
  for (const row of rows) {
    const player = game.roster.players.find((p) => p.member_id === row.member_id)
    check(player && !seen.has(row.member_id), invalid)
    seen.add(row.member_id)
    if (row.hero != null) {
      const key = player.team + ':hero:' + row.hero
      // A hero hidden while the game is running does not block recording its result.
      check((confirming || visibleHeroes(ROOM_DEMO_HEROES).includes(row.hero)) && !seen.has(key), invalid)
      seen.add(key)
    }
    if (row.lane != null) {
      const key = player.team + ':lane:' + row.lane
      check(LANES.some(([lane]) => lane === row.lane) && !seen.has(key), invalid)
      seen.add(key)
    }
  }
  if (confirming && rows.length)
    check(rows.length === 10 && rows.every((row) => row.hero && row.lane), 'Complete assignments first')
}

export function mock(actor: CommunityActor | null) {
  const me = actor?.id ?? ''
  const community = async (id: string) => {
    const c = await readCommunity(actor, id)
    check(c.my_role, 'NOT_MEMBER')
    return c
  }
  const manager = async (id: string) => {
    const c = await community(id)
    check(c.my_role !== 'member')
    return c
  }
  const directory = async (id: string) => {
    const c = await community(id),
      d = store()
    return {
      teams: d.teams.filter((x) => x.community_id === id).map((x) => ({ ...x, can_manage: x.captain_id === me })),
      requests: d.requests.filter(
        (x) => x.community_id === id && (x.requester_id === me || c.my_role !== 'member'),
      ),
    }
  }
  return {
    directory,
    async search(id: string, q: string): Promise<Person[]> {
      const x = store().teams.find((a) => a.id === id)
      check(x?.captain_id === me, 'NOT_CAPTAIN')
      const c = await community(x.community_id),
        { teams } = await directory(c.id)
      return c.members
        .filter((p) => (p.display_name + ' ' + p.handle).toLowerCase().includes(q.toLowerCase()))
        .map((p) => ({
          ...person(p),
          current_team_id: teams.find((a) => a.members.some((m) => m.account_id === p.user_id))?.id,
        }))
    },
    async events(): Promise<EventSummary[]> {
      return store()
        .events.filter((t) => t.state !== 'DRAFT' || t.btc_id === me)
        .map((t) => ({ ...t, can_manage: t.btc_id === me, registrations: [], matches: [], standings: [] }))
    },
    async detail(id: string) {
      const d = store(),
        t = d.events.find((x) => x.id === id)
      check(t && (t.state !== 'DRAFT' || t.btc_id === me), 'NOT_FOUND')
      t.can_manage = t.btc_id === me
      if (!t.can_manage) {
        t.registrations = t.registrations.filter((r) => r.status === 'approved' || r.captain_id === me)
        for (const r of t.registrations) {
          const team = d.teams.find((x) => x.id === r.team_id)
          if (!team || !actor || (t.mock_fixture ? r.captain_id !== me : !(await readCommunity(actor, team.community_id)).my_role))
            r.roster = []
        }
      }
      for (const m of t.matches) {
        const r = m.room_id && d.rooms[m.room_id]
        m.room_phase = r && me && m.team_a && m.team_b && r.match.tournament_id === t.id &&
          r.match.node_id === m.node_id && r.match.team_a === m.team_a && r.match.team_b === m.team_b &&
          (t.can_manage || played(r, me) || live(d, m).some((p) => p.account_id === me)) ? r.phase : null
      }
      return t
    },
    async awards(id: string) {
      check(me)
      return store().awards.filter((a) => a.account_id === id)
    },
    async validate(id: string, token: string) {
      const d = store()
      check(
        me &&
          token &&
          d.invites[id] === (await digest(token)) &&
          d.events.some((t) => t.id === id && t.scope === 'INVITATION' && t.state === 'REGISTRATION_OPEN'),
        'INVALID_INVITATION',
      )
      return { tournament_id: id, confirmation_required: true }
    },
    async command(a: Action, id: string): Promise<Receipt> {
      check(me)
      const d = store(),
        result: Receipt = {},
        body =
          a.type === 'register_team'
            ? JSON.stringify({ ...a, token: a.token ? await digest(a.token) : undefined })
            : JSON.stringify(a),
        receipt = d.receipts[me + id]
      if (receipt) {
        check(receipt.body === body, 'COMMAND_MISMATCH')
        return { ...receipt.result, replayed: true }
      }
      const guards = await import('../mocks/platformAdmin')
      guards.assertCanWrite(me)
      if (a.type === 'request_team' || a.type === 'create_tournament') guards.assertCommunityOpen(me, a.community_id)
      if (a.type === 'create_tournament') guards.assertTournamentFormat(a.format, true)
      function free(cid: string, uid: string) {
        check(
          !d.teams.some((x) => x.community_id === cid && x.members.some((m) => m.account_id === uid)),
          'ALREADY_IN_TEAM',
        )
      }
      function overlap(t: EventData, uid: string) {
        check(
          !t.registrations.some((r) => r.status === 'approved' && r.roster.some((m) => m.account_id === uid)),
          'TOURNAMENT_ACCOUNT_DUPLICATE',
        )
      }
      if (a.type === 'request_team') {
        await community(a.community_id)
        free(a.community_id, me)
        check(
          !d.requests.some(
            (r) => r.requester_id === me && r.status === 'pending' && r.community_id === a.community_id,
          ),
          'DUPLICATE',
        )
        d.requests.push({ ...a, id, requester_id: me, status: 'pending' })
      } else if (a.type === 'review_team') {
        const req = d.requests.find((r) => r.id === a.request_id)
        check(req?.status === 'pending', 'REQUEST_FINALIZED')
        const c = await manager(req.community_id)
        if (a.decision === 'approve') {
          guards.assertCommunityOpen(me, c.id)
          free(c.id, req.requester_id)
          const p = c.members.find((m) => m.user_id === req.requester_id)
          check(p, 'NOT_MEMBER')
          d.teams.push({
            id,
            community_id: c.id,
            name: req.name,
            logo: req.logo,
            version: 0,
            captain_id: p.user_id,
            members: [person(p)],
            can_manage: false,
          })
          req.status = 'approved'
          result.team_id = id
        } else {
          req.status = 'rejected'
          req.reason = a.reason
        }
      } else if (a.type === 'create_tournament') {
        await manager(a.community_id)
        d.events.unshift(event(a, a.community_id, me, id))
        result.tournament_id = id
      } else if (a.type === 'register_team') {
        const t = d.events.find((e) => e.id === a.tournament_id),
          x = d.teams.find((v) => v.id === a.team_id)
        check(x?.captain_id === me, 'NOT_CAPTAIN')
        check(t?.state !== 'CANCELLED', 'TOURNAMENT_CANCELLED')
        check(t?.state === 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED')
        check(t.scope !== 'INTERNAL' || x.community_id === t.community_id, 'SCOPE_DENIED')
        check(
          t.scope !== 'INVITATION' || (a.confirm && a.token && d.invites[t.id] === (await digest(a.token))),
          'INVALID_INVITATION',
        )
        check(!t.registrations.some((r) => r.team_id === x.id), 'DUPLICATE')
        register(t, x)
      } else if ('team_id' in a && !('tournament_id' in a)) {
        const x = d.teams.find((v) => v.id === a.team_id)
        check(x?.captain_id === me, 'NOT_CAPTAIN')
        check(x.version === a.version, 'STALE_VERSION')
        if (a.type === 'edit_team') {
          x.name = a.name
          x.logo = a.logo
        } else if (a.type === 'dissolve_team') {
          check(a.confirm_name === x.name)
          d.teams = d.teams.filter((v) => v !== x)
        } else if (a.type === 'add_member') {
          const c = await community(x.community_id),
            p = c.members.find((m) => m.user_id === a.account_id)
          check(p, 'NOT_MEMBER')
          free(c.id, p.user_id)
          check(x.members.length < 10, 'TEAM_FULL')
          for (const t of d.events)
            if (
              !isOver(t) && !d.frozen?.[t.id] &&
              t.registrations.some((r) => r.team_id === x.id && r.status === 'approved')
            )
              overlap(t, p.user_id)
          x.members.push(person(p))
        } else {
          check(x.members.some((p) => p.account_id === a.account_id) && a.account_id !== me)
          if (a.type === 'appoint_captain') x.captain_id = a.account_id
          else x.members = x.members.filter((p) => p.account_id !== a.account_id)
        }
        x.version++
      } else {
        const t = d.events.find((e) => e.id === a.tournament_id)
        check(t?.btc_id === me, 'NOT_BTC')
        check(t.version === a.version, 'STALE_VERSION')
        check(t.state !== 'CANCELLED', 'TOURNAMENT_CANCELLED')
        check(t.state !== 'COMPLETED', 'TOURNAMENT_FINALIZED')
        if (a.type === 'edit_tournament') {
          check(!t.locked_at, 'GRAPH_LOCKED')
          if (t.format !== a.format) guards.assertTournamentFormat(a.format, false)
          if (t.scope !== a.scope) check(!t.registrations.length, 'REGISTRATION_SCOPE_IN_USE')
          if (t.format !== a.format || t.points_per_win !== a.points_per_win) {
            check(!t.locked_at, 'GRAPH_LOCKED')
            if (t.graph) {
              t.graph = null
              t.matches = []
              t.standings = []
              t.placements = {}
              t.state = 'REGISTRATION_CLOSED'
            }
          }
          Object.assign(t, a)
        } else if (a.type === 'publish' || a.type === 'open_registration') {
          check(!t.graph && (a.type !== 'publish' || t.state === 'DRAFT'), 'INVALID_STATE')
          t.state = 'REGISTRATION_OPEN'
        } else if (a.type === 'close_registration') {
          check(t.state === 'REGISTRATION_OPEN')
          t.state = 'REGISTRATION_CLOSED'
        } else if (a.type === 'issue_invitation') {
          check(t.scope === 'INVITATION')
          result.token = uuid()
          d.invites[t.id] = await digest(result.token)
        } else if (a.type === 'review_registration') {
          const r = t.registrations.find((o) => o.id === a.registration_id)
          check(!t.graph && r?.status === 'pending', 'REGISTRATION_FINALIZED')
          if (a.decision === 'approve') {
            check(
              d.teams.some((x) => x.id === r.team_id),
              'TEAM_DISSOLVED',
            )
            r.roster.forEach((p) => overlap(t, p.account_id))
            r.status = 'approved'
          } else r.status = 'rejected'
        } else if (a.type === 'generate') {
          check(!t.locked_at && ['READY', 'REGISTRATION_CLOSED'].includes(t.state), 'GRAPH_LOCKED')
          generate(t)
        } else if (a.type === 'place') {
          check(!t.locked_at && t.graph?.initial.some((s) => String(s.slot) === a.slot), 'GRAPH_LOCKED')
          const previousRooms = t.matches.filter((m) => m.room_id).map((m) => ({ ...m }))
          const old = Object.keys(t.placements).find((k) => t.placements[k] === a.team_id)
          if (old) {
            if (t.placements[a.slot]) t.placements[old] = t.placements[a.slot]
            else delete t.placements[old]
          }
          if (a.team_id) {
            check(t.registrations.some((r) => r.team_id === a.team_id && r.status === 'approved'))
            t.placements[a.slot] = a.team_id
          } else delete t.placements[a.slot]
          resolve(t)
          for (const previous of previousRooms) {
            const m = t.matches.find((match) => match.node_id === previous.node_id)!
            if (m.team_a === previous.team_a && m.team_b === previous.team_b) continue
            const r = d.rooms[previous.room_id!]
            r.preparation.players = []
            r.match = m
            r.phase = 'OPEN'
            r.version++
          }
        } else if (a.type === 'configure_match') {
          const m = t.matches.find((m) => m.node_id === a.node_id)
          check(m && !m.finalized_at && (!m.series_id || m.best_of === a.best_of), 'MATCH_STARTED_OR_MISSING')
          m.best_of = a.best_of
          m.scheduled_at = a.scheduled_at
        }
        t.version++
      }
      check(
        new Set(d.teams.map((x) => x.community_id + ':' + x.name.trim().toLowerCase())).size === d.teams.length,
        'DUPLICATE',
      )
      if (a.type !== 'issue_invitation') d.receipts[me + id] = { body, result }
      save(d)
      return result
    },
    async tie(t: EventData, group: number, order: string[]) {
      ;(await import('../mocks/platformAdmin')).assertCanWrite(me)
      const d = store(),
        e = d.events.find((x) => x.id === t.id)
      check(e?.btc_id === me)
      check(e.state !== 'CANCELLED', 'TOURNAMENT_CANCELLED')
      check(e.version === t.version, 'STALE_VERSION')
      const s = e.standings.find((s) => s.group === group)?.standing
      check(s?.complete && s.unresolved, 'NO_UNRESOLVED_TIE')
      check(
        new Set(order).size === s.rows.length &&
          order.length === s.rows.length &&
          order.every((id, i) => s.rows.some((r) => r.team_id === id && tied(r, s.rows[i]))),
        'TIE_ORDER_OVERRIDES_SCORE',
      )
      const orders = (d.orders[e.id] ??= {})
      orders[group] = order
      resolve(e, orders)
      e.version++
      save(d)
    },
    async open(id: string, node: string) {
      ;(await import('../mocks/platformAdmin')).assertCanWrite(me)
      const d = store(),
        t = d.events.find((x) => x.id === id)
      check(t?.btc_id === me, 'NOT_BTC')
      check(t.state !== 'CANCELLED', 'TOURNAMENT_CANCELLED')
      const m = t.matches.find((x) => x.node_id === node)
      check(m?.team_a && m.team_b && !m.finalized_at, 'MATCH_NOT_READY')
      if (m.room_id) return m.room_id
      if(!t.locked_at && !t.matches.some(x=>x.room_id)){
        const approved=t.registrations.filter(x=>x.status==='approved')
        check(t.state==='READY' && t.graph && approved.length===t.graph.count &&
          new Set(Object.values(t.placements)).size===approved.length &&
          approved.every(x=>Object.values(t.placements).includes(x.team_id)), 'PLACEMENTS_INCOMPLETE')
        check(!rosterErrors(t).length,'INVALID_TOURNAMENT_ROSTER')
        d.frozen??={}
        d.frozen[t.id]=Object.fromEntries(approved.map(x=>[x.team_id,structuredClone(d.teams.find(team=>team.id===x.team_id)!.members)]))
        t.locked_at=now()
        t.state='IN_PROGRESS'
        t.version++
      }
      const rid = (m.room_id = uuid())
      d.rooms[rid] = {
        room_id: rid,
        version: 0,
        phase: 'OPEN',
        can_manage: true,
        match: m,
        live_roster: [],
        preparation: { editable: true, players: [] },
        actual_score: { a: 0, b: 0 },
        official_score: { a: 0, b: 0 },
        can_read_games: true,
        active_game: null,
        completed_games: [],
        cancelled_games: [],
      }
      save(d)
      return rid
    },
    async readRoom(id: string) {
      const { r } = room(store(), id, me)
      r.game_sides ??= []
      if (!r.can_read_games) {
        r.active_game = null
        r.completed_games = []
        r.cancelled_games = []
      }
      return r
    },
    async lobby(game: string) {
      const d = store(),
        r = Object.values(d.rooms).find((x) => x.active_game?.game.id === game)
      check(
        r &&
          (d.events.find((t) => t.id === r.match.tournament_id)?.btc_id === me ||
            r.active_game?.roster.players.some((p) => p.member_id === me)),
      )
      return { code: d.codes[game] || null }
    },
    async play(
      input: Room,
      a: Play | { type: 'lobby'; code: string } | { type: 'assign'; players: GameAssignment[] },
      id: string,
    ) {
      ;(await import('../mocks/platformAdmin')).assertCanWrite(me, a.type === 'result' || a.type === 'forfeit')
      const d = store(),
        { r, t, m } = room(d, input.room_id, me)
      check(t.state !== 'CANCELLED', 'TOURNAMENT_CANCELLED')
      check(r.can_manage, 'NOT_BTC')
      const body = JSON.stringify([r.room_id, input.version, a])
      if (d.receipts[me + id]) {
        check(d.receipts[me + id].body === body, 'COMMAND_MISMATCH')
        return
      }
      check(input.version === r.version, 'STALE_VERSION')
      check(!m.finalized_at, 'SERIES_FINALIZED')
      const valid = (p: { side: Side; account_id: string }) =>
        r.live_roster.some((x) => x.side === p.side && x.account_id === p.account_id)
      if (a.type === 'lineup') {
        check(
          r.preparation.editable &&
            a.players.every((p) => valid(p) && p.slot >= 1 && p.slot <= 5) &&
            new Set(a.players.map((p) => p.account_id)).size === a.players.length &&
            new Set(a.players.map((p) => p.side + p.slot)).size === a.players.length,
          'INVALID_LINEUP',
        )
        r.preparation.players = a.players
        // Migration 18 saves lineup and version only. PREPARING is transient inside START.
      } else if (a.type === 'side') {
        const game_no = gameNoInView(r)
        r.game_sides = [...(r.game_sides ?? []).filter((x) => x.game_no !== game_no), { game_no, blue_side: a.blue_side }]
      } else if (a.type === 'assign' || a.type === 'lobby') {
        check(r.active_game)
        if (a.type === 'assign') {
          validateAssignments(r.active_game, a.players)
          r.active_game.game.assignments = a.players
        } else d.codes[r.active_game.game.id] = a.code
      } else {
        check(t.graph?.count === Object.keys(t.placements).length, 'PLACEMENTS_INCOMPLETE')
        if (a.type === 'start') {
          const players = r.preparation.players
          check(r.preparation.editable && players.length === 10 && players.every(valid), 'ELIGIBLE_5V5_REQUIRED')
          m.series_id ??= uuid()
          r.phase = 'IN_GAME'
          t.state = 'IN_PROGRESS'
          t.locked_at ??= now()
          t.version++
          const snapshot_at = now()
          r.active_game = {
            game: { id: uuid(), game_no: r.completed_games.length + 1, assignments: [] },
            roster: {
              players: players.map(({ account_id, side, slot }) => {
                const member = r.live_roster.find((x) => x.account_id === account_id)!
                return {
                  account_id, member_id: account_id, team: side, slot, snapshot_at,
                  display_name: member.display_name, captain: !!member.captain,
                  rank: member.rank, preferred_lane: member.lane, avatar_url: member.avatar_url ?? null,
                  mock_avatar: member.mock_avatar,
                }
              }),
            },
          }
        } else {
          const target = threshold(m.best_of)
          if (a.type === 'result') {
            check(a.confirm && r.active_game?.game.id === a.game_id && r.active_game, 'INVALID_GAME_STATE')
            validateAssignments(r.active_game, r.active_game.game.assignments, true)
            r.active_game.game.winner = a.winner
            r.active_game.game.match_id = a.match_id
            r.completed_games.push(r.active_game)
            r.actual_score[a.winner]++
            m.score_a = r.actual_score.a
            m.score_b = r.actual_score.b
          } else {
            check(
              a.confirm && a.reason.trim() && [m.team_a, m.team_b].includes(a.loser_team_id),
              'FORFEIT_CONFIRMATION_REQUIRED',
            )
            if (r.active_game) r.cancelled_games.push(r.active_game)
            const official = forfeitScore(m.best_of, r.actual_score, m.team_a === a.loser_team_id ? 'a' : 'b')
            m.score_a = official.a
            m.score_b = official.b
            m.reason = a.reason
          }
          if (r.active_game) delete d.codes[r.active_game.game.id]
          r.active_game = null
          r.phase = 'BETWEEN_GAMES'
          if (Math.max(m.score_a, m.score_b) === target) {
            m.result_type = a.type === 'result' ? 'PLAYED' : 'FORFEIT'
            m.finalized_at = now()
            m.winner_id = m.score_a === target ? m.team_a : m.team_b
            m.loser_id = m.score_a === target ? m.team_b : m.team_a
            r.phase = 'SERIES_COMPLETE'
            finish(d, t)
          }
          t.version++
        }
      }
      if (a.type !== 'lobby') d.receipts[me + id] = { body, result: {} }
      r.version++
      save(d)
    },
  }
}
