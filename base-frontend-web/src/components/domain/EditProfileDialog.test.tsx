import { useCallback, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { profile } from '../../mocks'
import { AppProviders } from '../../context/AppContext'
import * as api from '../../api'
import { squareImage } from '../../lib/squareImage'
import { EditProfileDialog } from './EditProfileDialog'

vi.mock('../../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api')>()
  return { ...actual, profileAdapter: { ...actual.profileAdapter, persistsWrites: true }, updateProfile: vi.fn(), uploadAvatar: vi.fn() }
})
vi.mock('../../lib/squareImage', () => ({ squareImage: vi.fn() }))

function Harness({ onSaved = vi.fn() }: { onSaved?: () => void }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <AppProviders>
      <button type="button" onClick={() => setOpen(true)}>Mở chỉnh sửa</button>
      <EditProfileDialog open={open} onClose={close} profile={profile} onSaved={onSaved} />
    </AppProviders>
  )
}

beforeEach(() => {
  vi.mocked(api.updateProfile).mockReset().mockResolvedValue(undefined)
})

afterEach(cleanup)

describe('EditProfileDialog', () => {
  it('validate giới thiệu quá dài tại chỗ', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Mở chỉnh sửa' }))

    const bio = screen.getByLabelText('Giới thiệu')
    fireEvent.change(bio, { target: { value: 'a'.repeat(281) } })
    await user.click(screen.getByRole('button', { name: 'Lưu' }))

    expect(bio.getAttribute('aria-invalid')).toBe('true')
    expect(bio.getAttribute('aria-describedby')).toBe('edit-profile-bio-error')
    expect(api.updateProfile).not.toHaveBeenCalled()
  })

  it('lưu thành công, làm mới hồ sơ và trả focus về nút mở', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<Harness onSaved={onSaved} />)
    const opener = screen.getByRole('button', { name: 'Mở chỉnh sửa' })
    await user.click(opener)
    await user.clear(screen.getByLabelText('Tên hiển thị'))
    await user.type(screen.getByLabelText('Tên hiển thị'), 'Tên mới')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledTimes(1))
    expect(vi.mocked(api.updateProfile).mock.calls[0][0]).not.toHaveProperty('avatarUrl')
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Đã cập nhật hồ sơ')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('chọn ảnh có sẵn thì lưu mã, bỏ chọn thì lưu null', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Mở chỉnh sửa' }))
    await user.click(screen.getByRole('radio', { name: 'Murad' }))
    await user.click(screen.getByRole('radio', { name: 'Chibi' }))
    expect(screen.queryByRole('radio', { name: 'Batman' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ avatarUrl: 'avatar:tuong-murad' })))

    await user.click(screen.getByRole('button', { name: 'Mở chỉnh sửa' }))
    await user.click(screen.getByRole('radio', { name: 'Tướng pixel' }))
    await user.click(screen.getByRole('radio', { name: 'Murad' }))
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh mặc định' }))
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(api.updateProfile).toHaveBeenLastCalledWith(expect.objectContaining({ avatarUrl: null })))
  })

  it('tải ảnh từ máy chỉ khi bấm Lưu, ảnh hỏng thì báo ngay', async () => {
    const image = new Blob(['x'], { type: 'image/jpeg' })
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:anh', revokeObjectURL: vi.fn() }))
    vi.mocked(squareImage).mockRejectedValueOnce(new Error('Không đọc được ảnh này.')).mockResolvedValueOnce(image)
    const code = 'upload:00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002.jpg'
    vi.mocked(api.uploadAvatar).mockReset().mockRejectedValueOnce(new Error('Không tải được ảnh lên.')).mockResolvedValueOnce(code)
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Mở chỉnh sửa' }))
    await user.click(screen.getByRole('radio', { name: 'Ảnh của bạn' }))
    const input = screen.getByLabelText('Chọn ảnh từ máy')
    await user.upload(input, new File(['x'], 'a.png', { type: 'image/png' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Không đọc được ảnh này.')
    await user.upload(input, new File(['x'], 'b.png', { type: 'image/png' }))
    await waitFor(() => expect(document.querySelector('[role=dialog] img[src="blob:anh"]')).toBeTruthy())
    expect(api.uploadAvatar).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Không tải được ảnh lên.')
    expect(api.updateProfile).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ avatarUrl: code })))
    expect(api.uploadAvatar).toHaveBeenCalledWith(image)
  })

  it('hiện lỗi server trong vùng alert và giữ dialog mở', async () => {
    vi.mocked(api.updateProfile).mockRejectedValueOnce(new Error('Máy chủ bận'))
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Mở chỉnh sửa' }))
    await user.click(screen.getByRole('button', { name: 'Lưu' }))

    expect((await screen.findByRole('alert')).textContent).toContain('Máy chủ bận')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
