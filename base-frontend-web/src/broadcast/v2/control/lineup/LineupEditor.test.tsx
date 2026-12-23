import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlState, LineupDraft } from '../../contract'
import { BroadcastApiError } from '../../errors'
import { FIXTURE_R3, FIXTURE_R4 } from '../../fixtures'
import { LineupEditor } from './LineupEditor'

type Editing = NonNullable<ControlState['editing']>

function makeEditingWithTwoMissing(): Editing {
  return {
    ...FIXTURE_R3,
    draft: {
      ...FIXTURE_R3.draft,
      slots: FIXTURE_R3.draft.slots.map((slot, index) => {
        if (index === 0) return { ...slot, hero: null }
        if (index === 2) return { ...slot, hero: null }
        return slot
      }),
    },
  }
}

describe('LineupEditor & HeroPicker', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('chọn tướng và tự nhảy sang ô còn thiếu kế tiếp, đủ 10 ô thì đóng bảng chọn', async () => {
    const onSave = vi.fn(async (draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft> => ({
      ...draft,
      version: draft.version + 1,
      updatedAt: '2026-12-24T12:01:00.000Z',
    }))
    const onDirtyChange = vi.fn()

    render(
      <LineupEditor
        editing={makeEditingWithTwoMissing()}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={onDirtyChange}
      />,
    )

    expect(screen.getByText('Còn thiếu 2 ô')).toBeTruthy()

    // Mở ô đầu tiên đang thiếu tướng (slot 0).
    const slot0 = screen.getByRole('button', { name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh/i })
    fireEvent.click(slot0)
    expect(screen.getByRole('region', { name: /Chọn tướng/i })).toBeTruthy()

    // Chọn tướng Krixi -> tự nhảy sang ô thiếu kế tiếp (slot 2: <script>alert(1)</script>).
    const picker = screen.getByRole('region', { name: /Chọn tướng/i })
    fireEvent.click(within(picker).getByRole('button', { name: /Krixi/i }))
    expect(screen.getByRole('heading', { name: /<script>alert\(1\)<\/script>/i })).toBeTruthy()
    expect(screen.getByText('Còn thiếu 1 ô')).toBeTruthy()

    // Chọn tướng Violet cho ô thiếu cuối cùng -> đủ 10 ô, tự đóng bảng chọn.
    fireEvent.click(within(picker).getByRole('button', { name: /Violet/i }))
    expect(screen.queryByRole('region', { name: /Chọn tướng/i })).toBeNull()
    expect(screen.getByText('Đủ 10 ô')).toBeTruthy()

    expect(onDirtyChange).toHaveBeenCalledWith(true)
    await act(async () => {
      vi.advanceTimersByTime(350)
      await Promise.resolve()
    })
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
    expect(screen.getByText('Đã lưu')).toBeTruthy()
  })

  it('đổi hai ô chỉ đổi tướng và hoàn tác khôi phục trạng thái trước', () => {
    const onSave = vi.fn(async (draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft> => ({
      ...draft,
      version: draft.version + 1,
      updatedAt: '2026-12-24T12:01:00.000Z',
    }))

    render(
      <LineupEditor
        editing={FIXTURE_R3}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={vi.fn()}
      />,
    )

    const undoBtn = screen.getByRole('button', { name: /Hoàn tác/i }) as HTMLButtonElement
    expect(undoBtn.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Đổi hai ô/i }))
    fireEvent.click(screen.getByRole('button', { name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh/i }))
    fireEvent.click(screen.getByRole('button', { name: /Rồng Lửa/i }))

    // Ô 1 (đường Caesar) nhận Nakroth, ô 2 (đường Rừng) nhận Florentino.
    expect(
      screen.getByRole('button', {
        name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh, đường Caesar, Nakroth/i,
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: /Rồng Lửa.*, đường Rừng, Florentino/i }),
    ).toBeTruthy()
    expect(undoBtn.disabled).toBe(false)

    // Hoàn tác trả lại đúng Florentino và Nakroth.
    fireEvent.click(undoBtn)
    expect(
      screen.getByRole('button', {
        name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh, đường Caesar, Florentino/i,
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: /Rồng Lửa.*, đường Rừng, Nakroth/i }),
    ).toBeTruthy()
  })

  it('lưu lỗi hiện Chưa lưu được + Thử lại, và REVISION_CONFLICT giữ phần đang soạn để hỏi lấy bản mới', async () => {
    let attempt = 0
    const onSave = vi.fn(async (draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft> => {
      attempt += 1
      if (attempt === 1) throw new Error('Mất kết nối mạng')
      if (attempt === 2) {
        return { ...draft, version: draft.version + 1, updatedAt: '2026-12-24T12:02:00.000Z' }
      }
      throw new BroadcastApiError('REVISION_CONFLICT', { revision: 9 })
    })
    const onDirtyChange = vi.fn()

    const { rerender } = render(
      <LineupEditor
        editing={FIXTURE_R3}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={onDirtyChange}
      />,
    )

    // Sửa ô 1 sang Krixi -> lần lưu 1 lỗi mạng.
    fireEvent.click(screen.getByRole('button', { name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh/i }))
    fireEvent.click(
      within(screen.getByRole('region', { name: /Chọn tướng/i })).getByRole('button', { name: /Krixi/i }),
    )

    await act(async () => {
      vi.advanceTimersByTime(350)
      await Promise.resolve()
    })

    expect(screen.getByText('Chưa lưu được')).toBeTruthy()
    const retryBtn = screen.getByRole('button', { name: 'Thử lại' })

    // Bấm Thử lại -> lần lưu 2 thành công.
    await act(async () => {
      fireEvent.click(retryBtn)
      await Promise.resolve()
    })
    expect(screen.getByText('Đã lưu')).toBeTruthy()
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)

    // Sửa tiếp ô 1 sang Alice -> lần lưu 3 dính REVISION_CONFLICT.
    fireEvent.click(screen.getByRole('button', { name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh/i }))
    fireEvent.click(
      within(screen.getByRole('region', { name: /Chọn tướng/i })).getByRole('button', { name: /Alice/i }),
    )

    await act(async () => {
      vi.advanceTimersByTime(350)
      await Promise.resolve()
    })

    // Vẫn giữ Alice đang soạn và hiện hộp cảnh báo hỏi lấy bản mới.
    expect(
      screen.getByRole('button', {
        name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh, đường Caesar, Alice/i,
      }),
    ).toBeTruthy()
    expect(screen.getByRole('alert')).toBeTruthy()

    // Cập nhật bản mới nhất từ server (version 5) rồi bấm Lấy bản mới.
    const latestFromServer: Editing = {
      ...FIXTURE_R3,
      draft: { ...FIXTURE_R3.draft, version: 5 },
    }
    rerender(
      <LineupEditor
        editing={latestFromServer}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={onDirtyChange}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Lấy bản mới' }))

    expect(
      screen.getByRole('button', {
        name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh, đường Caesar, Florentino/i,
      }),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
  })

  it('reconcile khi đội hình đổi giữa lúc soạn và mở đúng ô bị thay', () => {
    const onSave = vi.fn(async (draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft> => ({
      ...draft,
      version: draft.version + 1,
      updatedAt: '2026-12-24T12:03:00.000Z',
    }))

    const { rerender } = render(
      <LineupEditor
        editing={FIXTURE_R3}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={vi.fn()}
      />,
    )

    rerender(
      <LineupEditor
        editing={FIXTURE_R4}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Đội hình trong phòng vừa đổi')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Xem ô cần sửa' }))
    expect(screen.getByRole('heading', { name: /Dự Bị Một/i })).toBeTruthy()
  })

  it('bàn phím: Enter chọn tướng đầu tiên khi tìm, Escape đóng bảng chọn và trả focus về ô', async () => {
    const onSave = vi.fn(async (draft: Pick<LineupDraft, 'gameRef' | 'version' | 'slots'>): Promise<LineupDraft> => ({
      ...draft,
      version: draft.version + 1,
      updatedAt: '2026-12-24T12:04:00.000Z',
    }))

    render(
      <LineupEditor
        editing={makeEditingWithTwoMissing()}
        swapSides={false}
        saving={false}
        onSave={onSave}
        onDirtyChange={vi.fn()}
      />,
    )

    const slot0 = screen.getByRole('button', { name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh/i })
    fireEvent.click(slot0)

    const searchInput = screen.getByLabelText('Tìm tướng')
    fireEvent.change(searchInput, { target: { value: 'florent' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })

    // Đã chọn Florentino cho ô 0 và tự nhảy sang ô 2.
    expect(
      screen.getByRole('button', {
        name: /Chiến Thần Đường Giữa Không Ngại Giao Tranh, đường Caesar, Florentino/i,
      }),
    ).toBeTruthy()
    expect(screen.getByRole('heading', { name: /<script>alert\(1\)<\/script>/i })).toBeTruthy()

    // Nhấn Escape -> đóng bảng chọn và trả focus về nút ô 2.
    const slot2 = screen.getByRole('button', { name: /<script>alert\(1\)<\/script>/i })
    fireEvent.keyDown(screen.getByLabelText('Tìm tướng'), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: /Chọn tướng/i })).toBeNull()

    await act(async () => {
      await Promise.resolve()
    })
    expect(document.activeElement).toBe(slot2)
  })
})
