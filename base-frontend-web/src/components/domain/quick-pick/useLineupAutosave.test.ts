import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLineupAutosave, type LineupSaveResult } from './useLineupAutosave'
import { mergeLineup } from './mergeLineup'
import type { QuickPickRow } from './QuickPick'

const PLAYERS = [{ id: '1', side: 'a' as const }, { id: '2', side: 'a' as const }, { id: '3', side: 'b' as const }]

const row = (id: string, hero: string): QuickPickRow => ({ member_id: id, hero, lane: 'mid' })
type Save = (gameId: string, rows: QuickPickRow[]) => Promise<LineupSaveResult>

const setup = (save: Save, serverRows: QuickPickRow[] = []) =>
  renderHook((props: { gameId: string; serverRows: QuickPickRow[] }) => useLineupAutosave({ ...props, players: PLAYERS, save }), {
    initialProps: { gameId: 'g1', serverRows },
  })
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('useLineupAutosave', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('gộp các lần bấm liền nhau thành một lần lưu', async () => {
    const save = vi.fn<Save>().mockResolvedValue('ok')
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    act(() => result.current.onChange([row('1', 'Tulen')]))
    expect(result.current.saveState).toBe('saving')
    await wait(400)
    expect(save).toHaveBeenCalledExactlyOnceWith('g1', [row('1', 'Tulen')])
    expect(result.current.saveState).toBe('saved')
  })

  it('lưu lần lượt, thay đổi giữa lúc lưu được gửi sau', async () => {
    let done!: (value: LineupSaveResult) => void
    const save = vi.fn<Save>().mockImplementationOnce(() => new Promise(resolve => { done = resolve })).mockResolvedValue('ok')
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    await wait(400)
    act(() => result.current.onChange([row('1', 'Tulen')]))
    await wait(400)
    expect(save).toHaveBeenCalledTimes(1)
    await act(async () => done('ok'))
    expect(save).toHaveBeenLastCalledWith('g1', [row('1', 'Tulen')])
    expect(result.current.saveState).toBe('saved')
  })

  it('xung đột thì gửi lại một lần, vẫn lỗi thì giữ bản đang soạn và thử lại được', async () => {
    const save = vi.fn<Save>().mockResolvedValue({ conflict: [] })
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    await wait(400)
    expect(save).toHaveBeenCalledTimes(2)
    expect(result.current.saveState).toBe('error')
    expect(result.current.value).toEqual([row('1', 'Airi')])
    save.mockResolvedValue('ok')
    await act(async () => result.current.retry())
    expect(result.current.saveState).toBe('saved')
  })

  it('giữ bản vừa lưu tới khi máy chủ trả bản mới', async () => {
    const { result, rerender } = setup(vi.fn<Save>().mockResolvedValue('ok'))
    act(() => result.current.onChange([row('1', 'Airi')]))
    await wait(400)
    expect(result.current.value).toEqual([row('1', 'Airi')])
    rerender({ gameId: 'g1', serverRows: [row('1', 'Violet')] })
    expect(result.current.value).toEqual([row('1', 'Violet')])
  })

  it('bản lưu trước về muộn trong lúc lưu bản sau thì không ghi đè', async () => {
    let done!: (value: LineupSaveResult) => void
    const save = vi.fn<Save>().mockResolvedValueOnce('ok').mockImplementationOnce(() => new Promise(resolve => { done = resolve }))
    const { result, rerender } = setup(save)
    const first = [row('1', 'Airi')]
    const second = [row('1', 'Airi'), { ...row('2', 'Tulen'), lane: 'top' as const }]
    act(() => result.current.onChange(first))
    await wait(400)
    act(() => result.current.onChange(second))
    await wait(400)
    rerender({ gameId: 'g1', serverRows: first })
    await act(async () => done('ok'))
    expect(result.current.saveState).toBe('saved')
    expect(result.current.value).toEqual(second)
    rerender({ gameId: 'g1', serverRows: second })
    rerender({ gameId: 'g1', serverRows: [row('1', 'Violet')] })
    expect(result.current.value).toEqual([row('1', 'Violet')])
  })

  it('hai máy cùng khai thì ghép, không xóa phần của máy kia', async () => {
    const theirs = [{ ...row('3', 'Murad'), lane: 'jungle' as const }]
    const save = vi.fn<Save>().mockResolvedValueOnce({ conflict: theirs }).mockResolvedValue('ok')
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    await wait(400)
    expect(save).toHaveBeenLastCalledWith('g1', [row('1', 'Airi'), theirs[0]])
    expect(result.current.value).toEqual([row('1', 'Airi'), theirs[0]])
    expect(result.current.saveState).toBe('saved')
  })

  it('chọn tiếp trong lúc đang ghép vẫn giữ phần của máy kia', async () => {
    let done!: (value: LineupSaveResult) => void
    const theirs = [row('3', 'Murad')]
    const save = vi.fn<Save>().mockResolvedValueOnce({ conflict: theirs })
      .mockImplementationOnce(() => new Promise(resolve => { done = resolve })).mockResolvedValue('ok')
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    await wait(400)
    const second = { ...row('2', 'Tulen'), lane: 'top' as const }
    act(() => result.current.onChange([row('1', 'Airi'), second]))
    await act(async () => done('ok'))
    expect(save).toHaveBeenLastCalledWith('g1', [row('1', 'Airi'), second, theirs[0]])
  })

  it('máy kia vừa khai và phòng đã cập nhật thì lần lưu sau cũng ghép', async () => {
    const save = vi.fn<Save>().mockResolvedValue('ok')
    const { result, rerender } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    rerender({ gameId: 'g1', serverRows: [row('3', 'Murad')] })
    await wait(400)
    expect(save).toHaveBeenCalledExactlyOnceWith('g1', [row('1', 'Airi'), row('3', 'Murad')])
  })

  it('ghép không tạo trùng tướng hoặc đường trong một đội, đổi và xóa vẫn được giữ', () => {
    const top = (id: string, hero: string): QuickPickRow => ({ member_id: id, hero, lane: 'top' })
    expect(mergeLineup([], [top('1', 'Airi')], [top('2', 'Airi')], PLAYERS)).toEqual([top('2', 'Airi')])
    expect(mergeLineup([], [top('1', 'Airi')], [top('3', 'Airi')], PLAYERS)).toEqual([top('1', 'Airi'), top('3', 'Airi')])
    const base = [row('1', 'Airi'), top('2', 'Tulen')]
    expect(mergeLineup(base, [top('1', 'Airi'), row('2', 'Tulen')], base, PLAYERS)).toEqual([top('1', 'Airi'), row('2', 'Tulen')])
    expect(mergeLineup(base, [row('1', 'Airi')], base, PLAYERS)).toEqual([row('1', 'Airi')])
  })

  it('đóng hoặc tải lại trang thì gửi ngay bản chưa lưu', async () => {
    const save = vi.fn<Save>().mockResolvedValue('ok')
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    await act(async () => { window.dispatchEvent(new Event('pagehide')) })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('flush lưu ngay và báo kết quả', async () => {
    const save = vi.fn<Save>().mockResolvedValue('ok')
    const { result } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    let saved = false
    await act(async () => { saved = await result.current.flush() })
    expect(saved).toBe(true)
    await wait(1000)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('sang ván mới thì bỏ bản chưa lưu của ván cũ', async () => {
    const save = vi.fn<Save>().mockResolvedValue('ok')
    const { result, rerender } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    rerender({ gameId: 'g2', serverRows: [] })
    await wait(1000)
    expect(save).not.toHaveBeenCalled()
    expect(result.current.value).toEqual([])
  })

  it('rời trang thì gửi nốt bản chưa lưu', async () => {
    const save = vi.fn<Save>().mockResolvedValue('ok')
    const { result, unmount } = setup(save)
    act(() => result.current.onChange([row('1', 'Airi')]))
    unmount()
    await wait(0)
    expect(save).toHaveBeenCalledTimes(1)
  })
})
