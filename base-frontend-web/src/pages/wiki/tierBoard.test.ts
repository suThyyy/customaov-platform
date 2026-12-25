// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { addTier, decodeBoard, emptyBoard, encodeBoard, historyReducer, MAX_TIERS, moveHeroes, removeTier, shiftTier, type Board, type History } from './tierBoard'

const known = new Set(['a', 'b', 'c', 'd', 'flowborn-2'])
const rows = (board: Board) => board.tiers.map(tier => tier.heroes.join(''))
const start = moveHeroes(emptyBoard(), ['a', 'b', 'c', 'd'], { tier: 't0', index: 0 })

describe('bảng Tier List', () => {
  it('xếp, đổi thứ tự trong hàng, chuyển hàng và bỏ khỏi bảng', () => {
    expect(rows(start)).toEqual(['abcd', '', '', '', ''])
    expect(rows(moveHeroes(start, ['a'], { tier: 't0', index: 3 }))[0]).toBe('bcad')
    expect(rows(moveHeroes(start, ['d'], { tier: 't0', index: 1 }))[0]).toBe('adbc')
    expect(rows(moveHeroes(start, ['b'], { tier: 't0', index: 1 }))[0]).toBe('abcd')
    expect(rows(moveHeroes(start, ['c', 'a'], { tier: 't2', index: 0 }))).toEqual(['bd', '', 'ca', '', ''])
    expect(rows(moveHeroes(start, ['b'], { tier: null, index: 0 }))[0]).toBe('acd')
  })

  it('thêm hàng không trùng id, có giới hạn; đổi chỗ và xóa hàng', () => {
    let board = removeTier(start, 't1')
    for (let i = 0; i < 20; i++) board = addTier(board)
    expect(board.tiers).toHaveLength(MAX_TIERS)
    expect(new Set(board.tiers.map(tier => tier.id)).size).toBe(MAX_TIERS)
    expect(shiftTier(start, 't0', 1).tiers.map(tier => tier.label).join('')).toBe('ASBCD')
    expect(shiftTier(start, 't0', -1)).toBe(start)
    const one = { ...start, tiers: start.tiers.slice(0, 1) }
    expect(removeTier(one, 't0')).toBe(one)
  })

  it('link chia sẻ giữ nguyên bảng, kể cả tên có ký tự đặc biệt', () => {
    const board = moveHeroes({ title: 'Mùa 5 & "rank" #1 ~ 100%', tiers: start.tiers.map((t, i) => i ? t : { ...t, label: 'S~+' }) }, ['flowborn-2'], { tier: 't1', index: 0 })
    expect(decodeBoard(`#${encodeBoard(board)}`, known)).toEqual(board)
  })

  it('bỏ tướng lạ, tướng trùng, màu sai và link hỏng', () => {
    const board = decodeBoard('#t=X&r=S~ff7f7f~a.zzz.a.b&r=A~javascript~c&r=B~7fd4ff~b.c', known)!
    expect(rows(board)).toEqual(['ab', 'c'])
    expect(decodeBoard('#main-content', known)).toBeNull()
    expect(decodeBoard('#t=%E0%A4%A', known)).toBeNull()
  })

  it('hoàn tác, làm lại; thao tác không đổi gì thì không ghi lịch sử', () => {
    let state: History = { past: [], now: start, next: [] }
    state = historyReducer(state, { type: 'set', change: board => ({ ...board }) })
    expect(state.past).toHaveLength(0)
    state = historyReducer(state, { type: 'set', change: () => emptyBoard() })
    state = historyReducer(state, { type: 'undo' })
    expect(rows(state.now)[0]).toBe('abcd')
    state = historyReducer(state, { type: 'redo' })
    expect(rows(state.now)[0]).toBe('')
  })
})
