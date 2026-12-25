import { beforeEach, describe, expect, it } from 'vitest'
import { computeGlobalBan } from '../components/domain/quick-pick/globalBan'
import type { QuickPickPlayer } from '../components/domain/quick-pick/quickPickLogic'
import { buildTurns, DEFAULT_CONFIG, type DraftConfig } from './order'
import { act, createLiveDraft, currentGroupSize, currentTurn, heroBlock, isDone, removeEntry, rowsOfDraft, swapPlayers, turnLabel, undoLast, viewOfDraft, withRows, type LiveDraft } from './state'
import { readDraftConfig, readLiveDraft, writeDraftConfig, writeLiveDraft } from './storage'

const players: QuickPickPlayer[] = (['a', 'b'] as const).flatMap(side =>
  [1, 2, 3, 4, 5].map(slot => ({ id: side + slot, name: side.toUpperCase() + slot, side, slot })))
const config = (patch: Partial<DraftConfig>): DraftConfig => ({ ...DEFAULT_CONFIG, mode: 'standard', ...patch })
const code = (c: DraftConfig) => buildTurns(c).map(t => (t.kind === 'ban' ? 'x' : '') + t.tone[0]).join(' ')
const labels = { blue: 'Đội Xanh', red: 'Đội Đỏ' }
const context = { players, blueSide: 'a' as const, now: 1000 }

function play(draft: LiveDraft, heroes: (string | null)[], ctx = context) {
  return heroes.reduce<LiveDraft>((state, hero) => {
    const turn = currentTurn(state)!
    return act(state, { ...turn, hero }, ctx)
  }, draft)
}
const names = (n: number, from = 1) => Array.from({ length: n }, (_, i) => 'Tướng ' + (i + from))

describe('thứ tự lượt', () => {
  it('chuẩn giải: cấm 2, chọn 3, cấm 2, chọn 2', () => {
    expect(code(config({}))).toBe('xb xr xb xr b r r b b r xr xb xr xb r b b r')
  })
  it('lần lượt: chỉ có 10 lượt chọn 1-2-2-2-2-1', () => {
    expect(code(config({ mode: 'turns', bans: 5 }))).toBe('b r r b b r r b b r')
    expect(buildTurns(config({ mode: 'turns' })).map(t => t.group)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5])
  })
  it('tùy chỉnh: số cấm lẻ chia phần nhiều cho giai đoạn đầu, một giai đoạn thì cấm hết trước', () => {
    expect(code(config({ mode: 'custom', bans: 3, phases: 2 }))).toBe('xb xr xb xr b r r b b r xr xb r b b r')
    expect(code(config({ mode: 'custom', bans: 2, phases: 1 }))).toBe('xb xr xb xr b r r b b r r b b r')
    expect(code(config({ mode: 'custom', bans: 0, phases: 2 }))).toBe('b r r b b r r b b r')
  })
  it('đội đỏ đi trước thì cả thứ tự đảo theo, số lượt liền nhau giữ nguyên', () => {
    expect(code(config({ first: 'red' }))).toBe('xr xb xr xb r b b r r b xb xr xb xr b r r b')
    expect(buildTurns(config({ mode: 'turns', first: 'red' })).map(t => t.group)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5])
  })
})

describe('đi lượt', () => {
  it('đi hết ván chuẩn giải thì đủ 10 người có tướng, đúng đội', () => {
    const done = play(createLiveDraft('g1', config({}), 0), names(18))
    expect(isDone(done)).toBe(true)
    const rows = rowsOfDraft(done, players, [])
    expect(rows).toHaveLength(10)
    expect(rows.find(r => r.member_id === 'a1')?.hero).toBe('Tướng 5')
    expect(rows.filter(r => r.member_id.startsWith('b')).map(r => r.lane).sort()).toEqual(['adc', 'jungle', 'mid', 'support', 'top'])
  })
  it('không nhận sai lượt, tướng đã cấm, tướng đã chọn hay lượt chọn trống', () => {
    const start = createLiveDraft('g1', config({}), 0)
    expect(act(start, { kind: 'ban', tone: 'red', hero: 'Yena' }, context)).toBe(start)
    expect(act(start, { kind: 'pick', tone: 'blue', hero: 'Yena' }, context)).toBe(start)
    const picking = play(start, ['Yena', null, 'Zip', 'Aoi'])
    expect(currentTurn(picking)).toMatchObject({ kind: 'pick', tone: 'blue' })
    expect(act(picking, { kind: 'pick', tone: 'blue', hero: 'yena' }, context)).toBe(picking)
    expect(act(picking, { kind: 'pick', tone: 'blue', hero: null }, context)).toBe(picking)
    const picked = play(picking, ['Krixi'])
    expect(heroBlock(picked, 'Krixi', { kind: 'pick', tone: 'red' }, { labels, blueSide: 'a' })?.label).toBe('Đội Xanh đã chọn')
    expect(currentGroupSize(picked)).toBe(2)
  })
  it('đồng hồ chạy lại khi đổi đội, không chạy lại giữa hai lượt liền nhau', () => {
    const start = createLiveDraft('g1', config({ mode: 'turns' }), 0)
    const one = act(start, { kind: 'pick', tone: 'blue', hero: 'A' }, { ...context, now: 10 })
    const two = act(one, { kind: 'pick', tone: 'red', hero: 'B' }, { ...context, now: 20 })
    const three = act(two, { kind: 'pick', tone: 'red', hero: 'C' }, { ...context, now: 30 })
    expect([one, two, three].map(d => d.turnStartedAt)).toEqual([10, 10, 30])
  })
  it('hoàn tác trả lại đúng lượt', () => {
    const three = play(createLiveDraft('g1', config({}), 0), names(3))
    const back = undoLast(three, 5)
    expect(back.entries).toHaveLength(2)
    expect(currentTurn(back)).toMatchObject({ kind: 'ban', tone: 'blue' })
    expect(undoLast(createLiveDraft('g1', config({}), 0), 5).entries).toEqual([])
  })
  it('xóa một lượt ở giữa: các lượt sau giữ nguyên, lượt đó mở lại trước tiên', () => {
    const six = play(createLiveDraft('g1', config({ mode: 'turns' }), 0), names(6))
    const removed = removeEntry(six, 1, 7)
    expect(removed.entries).toHaveLength(5)
    expect(currentTurn(removed)).toMatchObject({ kind: 'pick', tone: 'red' })
    expect(currentGroupSize(removed)).toBe(2)
    const fixed = act(removed, { kind: 'pick', tone: 'red', hero: 'Aoi' }, context)
    expect(fixed.entries.find(e => e.hero === 'Aoi')?.playerId).toBe('b1')
    expect(currentTurn(fixed)).toEqual(currentTurn(six))
  })
  it('xóa một lượt cấm ở giai đoạn đầu khi đang ở giai đoạn sau', () => {
    const late = play(createLiveDraft('g1', config({}), 0), ['A', null, 'C', 'D', ...names(7)])
    const removed = removeEntry(late, 1, 7)
    expect(currentTurn(removed)).toMatchObject({ kind: 'ban', tone: 'red' })
    expect(currentTurn(act(removed, { kind: 'ban', tone: 'red', hero: 'Aoi' }, context))).toEqual(currentTurn(late))
  })
  it('hoàn tác được cả xóa và đổi tướng', () => {
    const three = play(createLiveDraft('g1', config({ mode: 'turns' }), 0), names(4))
    expect(undoLast(removeEntry(three, 0, 7), 8).entries).toEqual(three.entries)
    expect(undoLast(swapPlayers(three, 'b1', 'b2', players), 8).entries).toEqual(three.entries)
  })
  it('đi hết lượt rồi sửa ở Quick Pick thì mở lại lượt theo bản đã sửa', () => {
    const done = play(createLiveDraft('g1', config({ mode: 'turns' }), 0), names(10))
    const rows = rowsOfDraft(done, players, []).map(r => (r.member_id === 'a1' ? { ...r, hero: 'Aoi' } : r))
    expect(withRows(done, rows).entries[0].hero).toBe('Aoi')
    expect(isDone(withRows(done, rows.slice(1)))).toBe(false)
  })
  it('đổi tướng: đường đi theo tướng, trừ khi đang đúng đường quen; hoàn tác trả lại cả đường', () => {
    const three = play(createLiveDraft('g1', config({ mode: 'turns' }), 0), names(4))
    const rows = [{ member_id: 'b1', hero: 'Tướng 2', lane: 'adc' as const }, { member_id: 'b2', hero: 'Tướng 3', lane: 'mid' as const }]
    const swapped = swapPlayers(three, 'b1', 'b2', players)
    const lanes = (list: typeof rows, previousLanes?: Record<string, 'adc' | 'mid'>) => {
      const next = rowsOfDraft(swapped, players, list, { previousLanes })
      return ['b1', 'b2'].map(id => next.find(r => r.member_id === id)?.lane)
    }
    expect(lanes(rows)).toEqual(['mid', 'adc'])
    expect(lanes(rows, { b1: 'adc' })).toEqual(['adc', 'mid'])
    const back = rowsOfDraft(undoLast(swapped, 9), players, rowsOfDraft(swapped, players, rows))
    expect(back.filter(r => r.member_id[0] === 'b')).toEqual(rows)
  })
  it('đi tự do: đội nào còn lượt thì bấm được, hết lượt thì thôi', () => {
    let d = createLiveDraft('g1', config({ mode: 'turns', freeOrder: true }), 0)
    for (const hero of names(5)) d = act(d, { kind: 'pick', tone: 'red', hero }, context)
    expect(d.entries).toHaveLength(5)
    expect(act(d, { kind: 'pick', tone: 'red', hero: 'X' }, context)).toBe(d)
    expect(currentTurn(d)).toMatchObject({ tone: 'blue' })
  })
  it('chọn cho người được chỉ định, rồi đổi tướng giữa hai đồng đội', () => {
    const start = createLiveDraft('g1', config({ mode: 'turns' }), 0)
    const picked = act(start, { kind: 'pick', tone: 'blue', hero: 'Yena', playerId: 'a4' }, context)
    expect(picked.entries[0].playerId).toBe('a4')
    expect(swapPlayers(picked, 'a4', 'a1', players).entries[0].playerId).toBe('a1')
    expect(swapPlayers(picked, 'a4', 'b1', players)).toBe(picked)
    expect(act(start, { kind: 'pick', tone: 'blue', hero: 'Yena', playerId: 'b4' }, context).entries[0].playerId).toBe('a1')
  })
  it('đội b ở bên xanh thì chọn trước', () => {
    const d = act(createLiveDraft('g1', config({ mode: 'turns' }), 0), { kind: 'pick', tone: 'blue', hero: 'Yena' }, { ...context, blueSide: 'b' })
    expect(d.entries[0].playerId).toBe('b1')
  })
})

describe('cấm chọn quốc tế', () => {
  const used = (gameNo: number) => computeGlobalBan({ bestOf: 7, currentGameNo: gameNo, earlierGames: [
    { gameNo: 1, assignments: [{ member_id: 'a1', hero: 'Yena' }, { member_id: 'b1', hero: 'Zip' }],
      roster: [{ member_id: 'a1', side: 'a' }, { member_id: 'b1', side: 'b' }] }] })
  it('đội đã dùng thì không chọn lại được, đội kia chọn được và cả hai đều cấm được', () => {
    const start = createLiveDraft('g2', config({ mode: 'turns' }), 0)
    const ctx = { ...context, used: used(2) }
    expect(act(start, { kind: 'pick', tone: 'blue', hero: 'Yena' }, ctx)).toBe(start)
    expect(act(start, { kind: 'pick', tone: 'blue', hero: 'Zip' }, ctx).entries).toHaveLength(1)
    expect(act(createLiveDraft('g2', config({}), 0), { kind: 'ban', tone: 'blue', hero: 'Yena' }, ctx).entries).toHaveLength(1)
  })
  it('ván 7 mở lại toàn bộ tướng', () => {
    const start = createLiveDraft('g7', config({ mode: 'turns' }), 0)
    expect(act(start, { kind: 'pick', tone: 'blue', hero: 'Yena' }, { ...context, used: used(7) }).entries).toHaveLength(1)
    expect(viewOfDraft(start, players, [], { blueSide: 'a', used: used(7) }).used).toEqual([])
    expect(viewOfDraft(start, players, [], { blueSide: 'b', used: used(2) }).used).toEqual([{ gameNo: 1, heroes: { blue: ['Zip'], red: ['Yena'] } }])
  })
})

describe('màn trình chiếu', () => {
  it('có đủ ô cấm, ô sắp chọn và không lộ mã người chơi', () => {
    const view = viewOfDraft(play(createLiveDraft('g1', config({}), 0), ['A', null, 'C', 'D', 'E']), players, [], { blueSide: 'a' })
    expect(view.bans).toEqual({ blue: ['A', 'C', undefined, undefined], red: [null, 'D', undefined, undefined] })
    expect(view.players.red.map(p => p.active)).toEqual([true, true, false, false, false])
    expect(view.last).toEqual({ kind: 'pick', tone: 'blue', hero: 'E' })
    expect(turnLabel(view.turn, labels)).toBe('Đội Đỏ chọn 2 tướng')
    expect(JSON.stringify(view)).not.toMatch(/"[ab][1-5]"|g1/)
  })
  it('đi hết lượt thì theo khai báo host sửa ở Quick Pick', () => {
    const done = play(createLiveDraft('g1', config({ mode: 'turns' }), 0), names(10))
    const view = viewOfDraft(done, players, [{ member_id: 'a1', hero: 'Aoi', lane: 'mid' }], { blueSide: 'a' })
    expect(view.players.blue[0]).toMatchObject({ hero: 'Aoi', lane: 'mid' })
    expect(turnLabel(view.turn, labels)).toBe('Đã chọn xong')
  })
})

describe('ghi nhớ', () => {
  beforeEach(() => localStorage.clear())
  it('đọc lại đúng ván, bỏ qua ván khác và dữ liệu hỏng', () => {
    const d = play(createLiveDraft('g1', config({ seconds: 30 }), 0), ['A', null])
    writeLiveDraft('r', d)
    expect(readLiveDraft('r', 'g1')).toEqual(d)
    expect(readLiveDraft('r', 'g2')).toBeNull()
    localStorage.setItem('customaov.live-draft.state.room:r', '{"gameId":"g1","entries":[{"kind":"pick"}]}')
    expect(readLiveDraft('r', 'g1')).toBeNull()
    localStorage.setItem('customaov.live-draft.config.room:r', '{"mode":"zzz","bans":99,"seconds":7}')
    expect(readDraftConfig('r')).toEqual(DEFAULT_CONFIG)
    writeDraftConfig('r', config({ freeOrder: true }))
    expect(readDraftConfig('r').freeOrder).toBe(true)
  })
})
