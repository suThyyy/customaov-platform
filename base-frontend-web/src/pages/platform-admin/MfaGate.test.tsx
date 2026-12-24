import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mfa = vi.hoisted(() => ({ getAuthenticatorAssuranceLevel: vi.fn(), listFactors: vi.fn(), enroll: vi.fn(), unenroll: vi.fn(), challengeAndVerify: vi.fn() }))
vi.mock('../../api', () => ({ DATA_SOURCE: 'supabase' }))
vi.mock('../../api/supabase/client', () => ({ getSupabaseClient: () => ({ auth: { mfa } }) }))
import { MfaGate } from './MfaGate'

const level = (currentLevel: string) => ({ data: { currentLevel }, error: null })
const show = () => render(<MfaGate><p>Trang quản trị</p></MfaGate>)
const enter = async (code: string) => { fireEvent.change(await screen.findByLabelText('Mã 6 số'), { target: { value: code } }); fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' })) }
beforeEach(() => {
  Object.values(mfa).forEach(f => f.mockReset())
  mfa.getAuthenticatorAssuranceLevel.mockResolvedValue(level('aal1'))
  mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'f1' }], all: [] }, error: null })
})
afterEach(cleanup)

it('opens at once for a session that already passed the second factor', async () => {
  mfa.getAuthenticatorAssuranceLevel.mockResolvedValue(level('aal2'))
  show()
  expect(screen.queryByText('Trang quản trị')).toBeNull()
  expect(await screen.findByText('Trang quản trị')).toBeTruthy()
})
it('stays closed until the right code is entered', async () => {
  show()
  await enter('12a')
  expect(screen.getByRole('alert').textContent).toBe('Nhập đủ 6 số.')
  mfa.challengeAndVerify.mockResolvedValueOnce({ error: { status: 422 } }).mockResolvedValueOnce({ error: { status: 429 } }).mockResolvedValueOnce({ error: null })
  await enter('111111')
  expect((await screen.findByRole('alert')).textContent).toContain('Mã chưa đúng')
  await enter('222222')
  expect(await screen.findByText(/Thử quá nhiều lần/)).toBeTruthy()
  expect(screen.queryByText('Trang quản trị')).toBeNull()
  await enter('333333')
  expect(await screen.findByText('Trang quản trị')).toBeTruthy()
})
it('sets up a new factor, clearing only its own abandoned attempt', async () => {
  mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [{ id: 'old', status: 'unverified', friendly_name: 'CustomAOV Super Admin' }, { id: 'other', status: 'unverified', friendly_name: 'Khác' }] }, error: null })
  mfa.enroll.mockResolvedValue({ data: { id: 'new', totp: { qr_code: 'data:image/svg+xml,x', secret: 'ABC' } }, error: null })
  mfa.challengeAndVerify.mockResolvedValue({ error: null })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Cài đặt' }))
  expect(await screen.findByText('ABC')).toBeTruthy()
  expect(mfa.unenroll.mock.calls).toEqual([[{ factorId: 'old' }]])
  await enter('123456')
  expect(await screen.findByText('Trang quản trị')).toBeTruthy()
  expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'new', code: '123456' })
})
it('closes again when the server asks for the second factor', async () => {
  mfa.getAuthenticatorAssuranceLevel.mockResolvedValueOnce(level('aal2'))
  show()
  await screen.findByText('Trang quản trị')
  await act(async () => { window.dispatchEvent(new Event('customaov:mfa-required')) })
  expect(screen.queryByText('Trang quản trị')).toBeNull()
  expect(await screen.findByLabelText('Mã 6 số')).toBeTruthy()
})
it('never opens when the check itself fails', async () => {
  mfa.getAuthenticatorAssuranceLevel.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: null, error: new Error('x') })
  show()
  expect((await screen.findByRole('alert')).textContent).toContain('Mất kết nối')
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Chưa kiểm tra được xác thực hai lớp.')).toBeTruthy()
  expect(screen.queryByText('Trang quản trị')).toBeNull()
})
