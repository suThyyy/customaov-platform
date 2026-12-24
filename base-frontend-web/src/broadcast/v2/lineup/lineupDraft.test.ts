import { describe, expect, it } from 'vitest'
import type { ControlMember, LineupDraft } from '../contract'
import { EDITING_FIXTURES, FIXTURE_MATCHES, FIXTURE_R3, FIXTURE_R4 } from '../fixtures'
import { getHeroArt } from './heroArt'
import {
  countMissingByTeam,
  createLineupDraftState,
  lineupDraftReducer,
  nextEmptySlot,
  reconcile,
  validateLineupDraft,
} from './lineupDraft'

describe('lineupDraft', () => {
  it('đổi hai tướng không đổi người hay đường, và hoàn tác nhiều bước', () => {
    const initial = createLineupDraftState(FIXTURE_R3.draft)
    const beforeA = initial.draft.slots[0]
    const beforeB = initial.draft.slots[1]

    const afterSwap = lineupDraftReducer(initial, {
      type: 'SWAP_HEROES',
      memberIdA: beforeA.memberId,
      memberIdB: beforeB.memberId,
    })

    expect(afterSwap.draft.slots[0]).toEqual({
      memberId: beforeA.memberId,
      lane: beforeA.lane,
      hero: beforeB.hero,
    })
    expect(afterSwap.draft.slots[1]).toEqual({
      memberId: beforeB.memberId,
      lane: beforeB.lane,
      hero: beforeA.hero,
    })

    const afterClear = lineupDraftReducer(afterSwap, {
      type: 'CLEAR_SLOT',
      memberId: beforeA.memberId,
    })
    expect(afterClear.draft.slots[0]).toEqual({
      memberId: beforeA.memberId,
      lane: null,
      hero: null,
    })

    const undo1 = lineupDraftReducer(afterClear, { type: 'UNDO' })
    expect(undo1.draft.slots[0].hero).toBe(beforeB.hero)
    expect(undo1.draft.slots[0].lane).toBe(beforeA.lane)

    const undo2 = lineupDraftReducer(undo1, { type: 'UNDO' })
    expect(undo2.draft.slots[0]).toEqual(beforeA)
    expect(undo2.draft.slots[1]).toEqual(beforeB)
    expect(undo2.history).toHaveLength(0)
  })

  it('ASSIGN_LANE đổi đường với đồng đội đang giữ đường đó trong một bước Hoàn tác duy nhất', () => {
    const initial = createLineupDraftState(FIXTURE_R3.draft)
    // r3-a-1 đang ở top, r3-a-3 đang ở mid.
    const afterAssign = lineupDraftReducer(initial, {
      type: 'ASSIGN_LANE',
      memberId: 'r3-a-1',
      lane: 'mid',
      members: FIXTURE_R3.members,
    })

    expect(afterAssign.history).toHaveLength(1)
    expect(afterAssign.draft.slots.find(s => s.memberId === 'r3-a-1')?.lane).toBe('mid')
    expect(afterAssign.draft.slots.find(s => s.memberId === 'r3-a-3')?.lane).toBe('top')

    const afterUndo = lineupDraftReducer(afterAssign, { type: 'UNDO' })
    expect(afterUndo.draft.slots.find(s => s.memberId === 'r3-a-1')?.lane).toBe('top')
    expect(afterUndo.draft.slots.find(s => s.memberId === 'r3-a-3')?.lane).toBe('mid')
    expect(afterUndo.history).toHaveLength(0)
  })

  it('nextEmptySlot quay vòng qua cuối danh sách và trả về null khi đủ', () => {
    const slots: LineupDraft['slots'] = [
      { memberId: 'm1', lane: 'top', hero: 'Florentino' },
      { memberId: 'm2', lane: null, hero: 'Nakroth' },
      { memberId: 'm3', lane: 'mid', hero: 'Krixi' },
      { memberId: 'm4', lane: 'adc', hero: null },
    ]

    expect(nextEmptySlot(slots)).toBe('m2')
    expect(nextEmptySlot(slots, 'm2')).toBe('m4')
    expect(nextEmptySlot(slots, 'm4')).toBe('m2')

    const full = slots.map((s, i) => ({
      ...s,
      lane: s.lane ?? 'jungle',
      hero: s.hero ?? `Hero${i}`,
    }))
    expect(nextEmptySlot(full, 'm1')).toBeNull()
  })

  it('reconcile khi thay người: giữ ô đúng memberId, báo ô bị thay và không gán theo thứ tự mảng', () => {
    const result = reconcile(FIXTURE_R3.draft, FIXTURE_R4.members)

    expect(result.hasChanges).toBe(true)
    expect(result.keptMemberIds).toHaveLength(9)
    expect(result.addedMemberIds).toEqual(['r4-b-5-sub'])
    expect(result.removedMemberIds).toEqual(['r3-b-5'])

    const replacedSlot = result.draft.slots.find(s => s.memberId === 'r4-b-5-sub')
    expect(replacedSlot).toEqual({ memberId: 'r4-b-5-sub', lane: null, hero: null })
    expect(result.draft.slots.find(s => s.memberId === 'r3-a-1')).toEqual(FIXTURE_R3.draft.slots[0])
  })

  it('reconcile khi đổi đội và đảo thứ tự vẫn giữ nguyên tướng và đường theo memberId', () => {
    const swappedAndShuffled: ControlMember[] = [...FIXTURE_R3.members]
      .reverse()
      .map(member => {
        if (member.memberId === 'r3-a-1') return { ...member, side: 'b', slot: 1 }
        if (member.memberId === 'r3-b-1') return { ...member, side: 'a', slot: 1 }
        return member
      })

    const result = reconcile(FIXTURE_R3.draft, swappedAndShuffled)

    expect(result.hasChanges).toBe(false)
    expect(result.addedMemberIds).toEqual([])
    expect(result.removedMemberIds).toEqual([])
    expect(result.draft.slots.find(s => s.memberId === 'r3-a-1')).toEqual(FIXTURE_R3.draft.slots[0])
    expect(result.draft.slots.find(s => s.memberId === 'r3-b-1')).toEqual(FIXTURE_R3.draft.slots[5])
  })

  it('RECONCILE chiếu history qua roster mới, không tạo bước undo và UNDO không đưa người đã rời quay lại', () => {
    let state = createLineupDraftState(FIXTURE_R3.draft)
    state = lineupDraftReducer(state, {
      type: 'ASSIGN_HERO',
      memberId: 'r3-a-1',
      hero: 'Airi',
    })
    expect(state.history).toHaveLength(1)

    const afterReconcile = lineupDraftReducer(state, {
      type: 'RECONCILE',
      members: FIXTURE_R4.members,
    })
    // Không thêm bước undo cho RECONCILE.
    expect(afterReconcile.history).toHaveLength(1)
    expect(afterReconcile.draft.slots.map(s => s.memberId)).not.toContain('r3-b-5')
    expect(afterReconcile.draft.slots.find(s => s.memberId === 'r4-b-5-sub')).toEqual({
      memberId: 'r4-b-5-sub',
      lane: null,
      hero: null,
    })

    // UNDO khôi phục thao tác ASSIGN_HERO nhưng giữ roster mới (không đưa r3-b-5 quay lại).
    const afterUndo = lineupDraftReducer(afterReconcile, { type: 'UNDO' })
    expect(afterUndo.draft.slots.find(s => s.memberId === 'r3-a-1')?.hero).toBe('Florentino')
    expect(afterUndo.draft.slots.map(s => s.memberId)).not.toContain('r3-b-5')
    expect(afterUndo.draft.slots.find(s => s.memberId === 'r4-b-5-sub')).toEqual({
      memberId: 'r4-b-5-sub',
      lane: null,
      hero: null,
    })
  })

  it('RECONCILE lặp lại giữ nguyên tham chiếu state; replacedMemberIds cộng dồn và chỉ hết khi đủ ô, rời đội hoặc RESET', () => {
    let state = createLineupDraftState(FIXTURE_R3.draft)
    state = lineupDraftReducer(state, { type: 'RECONCILE', members: FIXTURE_R4.members })
    expect(state.replacedMemberIds).toEqual(['r4-b-5-sub'])

    // Chạy lại RECONCILE với cùng đội hình: trả đúng tham chiếu cũ, không mất cảnh báo.
    const repeated = lineupDraftReducer(state, { type: 'RECONCILE', members: FIXTURE_R4.members })
    expect(repeated).toBe(state)
    expect(repeated.replacedMemberIds).toEqual(['r4-b-5-sub'])

    // Lần thay thứ 2: cộng dồn cảnh báo.
    const membersSecondSwap: ControlMember[] = [
      { memberId: 'r5-a-1-sub', side: 'a', slot: 1, name: 'Người Thay 2' },
      ...FIXTURE_R4.members.slice(1),
    ]
    state = lineupDraftReducer(state, { type: 'RECONCILE', members: membersSecondSwap })
    expect(state.replacedMemberIds).toEqual(['r4-b-5-sub', 'r5-a-1-sub'])

    // Chỉ gán tướng (chưa có đường) vẫn giữ cảnh báo.
    state = lineupDraftReducer(state, { type: 'ASSIGN_HERO', memberId: 'r4-b-5-sub', hero: 'Thane' })
    expect(state.replacedMemberIds).toEqual(['r4-b-5-sub', 'r5-a-1-sub'])

    // Đủ cả đường và tướng -> hết cảnh báo cho ô đó, giữ ô còn lại.
    state = lineupDraftReducer(state, { type: 'ASSIGN_LANE', memberId: 'r4-b-5-sub', lane: 'support' })
    expect(state.replacedMemberIds).toEqual(['r5-a-1-sub'])

    // Người đang có cảnh báo rời đội -> cảnh báo tự xóa.
    const membersLeft: ControlMember[] = [
      { memberId: 'r6-a-1-sub', side: 'a', slot: 1, name: 'Người Thay 3' },
      ...FIXTURE_R4.members.slice(1),
    ]
    state = lineupDraftReducer(state, { type: 'RECONCILE', members: membersLeft })
    expect(state.replacedMemberIds).toEqual(['r6-a-1-sub'])

    // RESET xóa hết cảnh báo.
    state = lineupDraftReducer(state, { type: 'RESET', draft: FIXTURE_R3.draft })
    expect(state.replacedMemberIds).toEqual([])
  })

  it('đếm còn thiếu theo đội, báo lỗi thiếu/trùng người và cảnh báo trùng tướng/trùng đường', () => {
    const incompleteDraft: LineupDraft = {
      ...FIXTURE_R3.draft,
      slots: FIXTURE_R3.draft.slots.map((slot, index) => {
        if (index === 0) return { ...slot, hero: 'Krixi', lane: 'mid' } // trùng tướng với b-3 và trùng đường với a-3
        if (index === 9) return { ...slot, hero: null, lane: null }
        return slot
      }),
    }

    const missing = countMissingByTeam(incompleteDraft, FIXTURE_R3.members)
    expect(missing.a).toEqual({ incompleteSlots: 0, missingHeroes: 0, missingLanes: 0, missingMembers: 0 })
    expect(missing.b).toEqual({ incompleteSlots: 1, missingHeroes: 1, missingLanes: 1, missingMembers: 0 })

    const validation = validateLineupDraft(incompleteDraft, FIXTURE_R3.members)
    expect(validation.valid).toBe(false)
    expect(validation.errors).toContainEqual({
      code: 'INCOMPLETE_LINEUP',
      memberId: 'r3-b-5',
      missing: ['lane', 'hero'],
    })
    expect(validation.warnings).toContain('DUPLICATE_HERO')
    expect(validation.warnings).toContain('DUPLICATE_LANE')

    // Trùng người phải báo lỗi INVALID_LINEUP.
    const dupMemberDraft: LineupDraft = {
      ...FIXTURE_R3.draft,
      slots: [...FIXTURE_R3.draft.slots, FIXTURE_R3.draft.slots[0]],
    }
    const dupValidation = validateLineupDraft(dupMemberDraft, FIXTURE_R3.members)
    expect(dupValidation.valid).toBe(false)
    expect(dupValidation.errors).toContainEqual({ code: 'INVALID_LINEUP', memberId: 'r3-a-1' })
  })

  it('fixtures R0-R5 và T1-T4 ổn định theo contract bản 2, có phòng Từng ván và giữa hai ván BO3', () => {
    expect(Object.keys(EDITING_FIXTURES)).toEqual(['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'T1', 'T2', 'T3', 'T4'])
    expect(EDITING_FIXTURES.R0.waiting).toHaveLength(0)
    expect(EDITING_FIXTURES.R1.waiting).toHaveLength(1)
    expect(EDITING_FIXTURES.R2.waiting).toHaveLength(10)
    expect(EDITING_FIXTURES.R2.members).toHaveLength(0)
    expect(EDITING_FIXTURES.R3.waiting).toHaveLength(3)
    expect(EDITING_FIXTURES.R5.mode).toBe('NORMAL')
    expect(EDITING_FIXTURES.R5.bestOf).toBeNull()
    expect(EDITING_FIXTURES.R5.members).toHaveLength(10)
    expect(EDITING_FIXTURES.T2.gameNumber).toBe(2)
    expect(EDITING_FIXTURES.T2.context.gameRef).toBe('series-t2:2')
    expect(EDITING_FIXTURES.T2.result).toEqual({
      context: { roomId: 'room-t2', gameRef: 'series-t2:1' },
      gameNumber: 1,
      status: 'game_won',
      winner: 'a',
    })
    expect(FIXTURE_MATCHES.length).toBeGreaterThanOrEqual(4)
    expect(getHeroArt('Unknown').portrait).toBeNull()
  })
})
