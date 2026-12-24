import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLineupAutosave, type LineupSaveResult } from './useLineupAutosave'
import type { QuickPickRow } from './QuickPick'

const row = (id: string, hero: string): QuickPickRow => ({ member_id: id, hero, lane: 'mid' })
type Save = (gameId: string, rows: QuickPickRow[]) => Promise<LineupSaveResult>

const setup = (save: Save, serverRows: QuickPickRow[] = []) =>
  renderHook((props: { gameId: string; serverRows: QuickPickRow[] }) => useLineupAutosave({ ...props, save }), {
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
    const save = vi.fn<Save>().mockResolvedValue('conflict')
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
