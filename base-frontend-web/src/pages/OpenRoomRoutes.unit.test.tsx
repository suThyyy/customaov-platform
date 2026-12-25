import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RoomMutationError } from '../api/supabase/roomMutations'

const { createOpenRoomMock, createRoomWithConfigMock, joinOpenRoomMock, notifyMock, mockRoomsAdapter, authState, invitePreviewSpy } = vi.hoisted(() => ({
  createOpenRoomMock: vi.fn(),
  createRoomWithConfigMock: vi.fn(),
  joinOpenRoomMock: vi.fn(),
  notifyMock: vi.fn(),
  mockRoomsAdapter: {
    roomView: 'open-room' as string | undefined,
    persistsWrites: false,
  },
  authState: {
    canOrganize: true,
    loggedIn: true,
    loading: false,
    role: undefined as 'guest' | 'user' | 'admin' | 'super_admin' | undefined,
    user: {
      id: '00000000-0000-0000-0000-000000000001',
      username: 'suthy',
      displayName: 'Suthy Profile',
      avatarUrl: null,
      level: 10,
      crowned: false,
      uid: '102394',
    } as {
      id: string
      username: string
      displayName: string
      avatarUrl: null
      level: number
      crowned: boolean
      uid: string
    } | null,
  },
  invitePreviewSpy: vi.fn(),
}))

vi.mock('../api/roomModes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/roomModes')>()
  invitePreviewSpy.mockImplementation(actual.invitePreviewRoomV2)
  return {
    ...actual,
    invitePreviewRoomV2: invitePreviewSpy,
  }
})

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  Object.assign(mockRoomsAdapter, actual.roomsAdapter)
  return {
    ...actual,
    createOpenRoom: createOpenRoomMock,
    createRoomWithConfig: createRoomWithConfigMock,
    joinOpenRoom: joinOpenRoomMock,
    roomsAdapter: mockRoomsAdapter,
  }
})

vi.mock('../context/AppContext', () => ({
  useAuth: () => ({
    ...authState,
    login: vi.fn(),
    logout: vi.fn(),
  }),
  useToast: () => ({
    notify: notifyMock,
    comingSoon: vi.fn(),
  }),
}))

// These tests retain the v1 create adapter contract; capability/v2 routes have dedicated tests.
import { LegacyCreateRoom as CreateRoom } from './CreateRoom'
import JoinRoom from './JoinRoom'

function InviteStateProbe() {
  const location = useLocation()
  const inviteCode = (location.state as { inviteCode?: string } | null)?.inviteCode
  return <p>invite-state:{inviteCode ?? 'missing'}</p>
}

function ProtectedRoomProbe() {
  const location = useLocation()
  return <><p>protected-room:{location.pathname}</p><InviteStateProbe /></>
}

describe('Open Room routes (unit)', () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    const actual = await vi.importActual<typeof import('../api/roomModes')>('../api/roomModes')
    invitePreviewSpy.mockImplementation(actual.invitePreviewRoomV2)
    mockRoomsAdapter.roomView = 'open-room'
    authState.canOrganize = true
    authState.loggedIn = true
    authState.loading = false
    authState.role = undefined
    authState.user = {
      id: '00000000-0000-0000-0000-000000000001',
      username: 'suthy',
      displayName: 'Suthy Profile',
      avatarUrl: null,
      level: 10,
      crowned: false,
      uid: '102394',
    }
  })

  it('/join/:inviteCode mặc định tên hồ sơ, gọi joinOpenRoom và điều hướng tới phòng', async () => {
    joinOpenRoomMock.mockResolvedValue({
      ok: true,
      data: {
        id: 'member-1',
        room_id: 'room-xyz',
        user_id: '00000000-0000-0000-0000-000000000001',
        member_kind: 'account',
        display_name: 'Suthy Custom',
        status: 'active',
        joined_at: '2026-01-01',
        left_at: null,
      },
    })

    render(
      <MemoryRouter initialEntries={['/join/INV123']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
          <Route path="/rooms/:roomId" element={<div>Room Destination</div>} />
        </Routes>
      </MemoryRouter>,
    )

    const input = screen.getByLabelText('Tên hiển thị') as HTMLInputElement
    expect(input.value).toBe('Suthy Profile')
    fireEvent.change(input, { target: { value: 'Suthy Custom' } })
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }))

    await waitFor(() => {
      expect(joinOpenRoomMock).toHaveBeenCalledWith('INV123', 'Suthy Custom')
      expect(screen.getByText('Room Destination')).toBeTruthy()
    })
  })

  it('/join/:inviteCode hiển thị error.message khi joinOpenRoom thất bại', async () => {
    joinOpenRoomMock.mockResolvedValue({
      ok: false,
      error: new RoomMutationError('not_found', 'Không tìm thấy phòng hoặc người chơi cần thao tác.'),
    })

    render(
      <MemoryRouter initialEntries={['/join/BADCODE']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('Không tìm thấy phòng hoặc người chơi cần thao tác.')
      expect(notifyMock).toHaveBeenCalledWith('Không tìm thấy phòng hoặc người chơi cần thao tác.')
    })
  })

  it('redeems discovery invite once before entering Room and clears credential navigation state', async () => {
    joinOpenRoomMock.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ ok: true, data: { room_id: 'public-room' } }), 20)))
    render(
      <MemoryRouter initialEntries={[{ pathname: '/join/discovery', state: { inviteCode: 'SECRET-CODE' } }]}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
          <Route path="/rooms/:roomId" element={<ProtectedRoomProbe />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByText(/protected-room:/)).toBeNull()
    expect(notifyMock).not.toHaveBeenCalled()
    const submit = screen.getByRole('button', { name: 'Vào phòng' })
    fireEvent.click(submit)
    fireEvent.click(submit)
    expect(notifyMock).not.toHaveBeenCalled()
    expect(screen.queryByText(/protected-room:/)).toBeNull()
    await waitFor(() => expect(joinOpenRoomMock).toHaveBeenCalledExactlyOnceWith('SECRET-CODE', 'Suthy Profile'))
    expect(await screen.findByText('protected-room:/rooms/public-room')).toBeTruthy()
    expect(screen.getByText('invite-state:missing')).toBeTruthy()
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith('Đã tham gia phòng', expect.any(String))
  })

  it('keeps rejected discovery redemption outside Room and redacts the invite credential', async () => {
    joinOpenRoomMock.mockResolvedValue({ ok: false, error: new RoomMutationError('forbidden', 'SECRET-CODE rejected') })
    render(
      <MemoryRouter initialEntries={[{ pathname: '/join/discovery', state: { inviteCode: 'SECRET-CODE' } }]}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
          <Route path="/rooms/:roomId" element={<p>protected-room</p>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('[ẩn] rejected'))
    expect(joinOpenRoomMock).toHaveBeenCalledOnce()
    expect(screen.queryByText('protected-room')).toBeNull()
    expect(screen.queryByText('SECRET-CODE')).toBeNull()
    expect(notifyMock).not.toHaveBeenCalledWith('Đã tham gia phòng', expect.anything())
  })

  it('does not redeem the discovery sentinel without router state', () => {
    render(<MemoryRouter initialEntries={['/join/discovery']}><Routes><Route path="/join/:inviteCode" element={<JoinRoom />} /></Routes></MemoryRouter>)
    expect(screen.getByRole('alert').textContent).toContain('Không tìm thấy lời mời')
    expect(screen.queryByRole('button', { name: 'Vào phòng' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Chọn phòng' }).getAttribute('href')).toBe('/rooms')
    expect(joinOpenRoomMock).not.toHaveBeenCalled()
  })

  it.each(['queue_full', 'invalid_state', 'not_found', 'network', 'auth_required'] as const)('keeps a %s join failure on the confirmation page without success', async kind => {
    joinOpenRoomMock.mockResolvedValue({ ok: false, error: new RoomMutationError(kind, `Join failed: ${kind}`) })
    render(<MemoryRouter initialEntries={['/join/VALID-INVITE']}><Routes><Route path="/join/:inviteCode" element={<JoinRoom />} /><Route path="/rooms/:roomId" element={<p>Destination</p>} /></Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('Destination')).toBeNull()
    expect(notifyMock).not.toHaveBeenCalledWith('Đã tham gia phòng', expect.anything())
  })

  it('/rooms/new ở chế độ supabase dùng wizard 4 bước, gọi createRoomWithConfig và điều hướng tới /rooms/<id>', async () => {
    createRoomWithConfigMock.mockResolvedValue({
      roomId: 'open-room-99',
      status: 'OPEN',
      config: {
        name: 'Phòng mở 5v5',
        series: 'BO5',
        access: 'private',
        playStyle: 'fun',
        splitTool: 'random',
      },
      configPersisted: false,
    })

    render(
      <MemoryRouter initialEntries={['/rooms/new']}>
        <Routes>
          <Route path="/rooms/new" element={<CreateRoom />} />
          <Route path="/rooms/:roomId" element={<div>Created Room Page</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.queryByRole('button', { name: 'Tạo phòng mở' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Tạo phòng Custom' })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Tên phòng'), { target: { value: 'Phòng mở 5v5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo phòng' }))

    await waitFor(() => {
      expect(createRoomWithConfigMock).toHaveBeenCalledWith({
        name: 'Phòng mở 5v5',
        series: 'BO5',
        access: 'private',
        playStyle: 'fun',
        splitTool: 'random',
      })
      expect(screen.getByText('Created Room Page')).toBeTruthy()
    })
  })

  it('/rooms/new ngoài chế độ supabase cũng dùng cùng wizard 4 bước', () => {
    mockRoomsAdapter.roomView = undefined

    render(
      <MemoryRouter initialEntries={['/rooms/new']}>
        <Routes>
          <Route path="/rooms/new" element={<CreateRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Tạo phòng Custom' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Bước 1 — Thông tin phòng' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Tạo phòng mở' })).toBeNull()
    expect(createOpenRoomMock).not.toHaveBeenCalled()
  })

  it('khách xem trước lời mời phòng mở có trạng thái tải, thông tin phòng và nút đăng nhập quay lại đúng link', async () => {
    authState.canOrganize = false
    authState.loggedIn = false
    authState.role = 'guest'
    authState.user = null
    let finishPreview!: (value: unknown) => void
    invitePreviewSpy.mockReturnValue(new Promise((resolve) => { finishPreview = resolve }))

    render(
      <MemoryRouter initialEntries={['/join/BO3-INVITE?ref=1']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true')
    expect(invitePreviewSpy).toHaveBeenCalledWith({ id: '', role: 'guest' }, 'BO3-INVITE')

    finishPreview({
      room_id: 'room-1',
      room_name: 'Kèo tối thứ Sáu',
      room_mode: 'COMPETITIVE',
      best_of: 3,
      play_style: 'tryhard',
      visibility: 'private',
      status: 'open',
      phase: 'OPEN',
      host_name: 'Suthy',
      active_members: 8,
      my_status: null,
    })

    expect(await screen.findByRole('heading', { name: 'Kèo tối thứ Sáu' })).toBeTruthy()
    expect(screen.getByText('Suthy')).toBeTruthy()
    expect(screen.getByText('BO3')).toBeTruthy()
    expect(screen.getByText('Nghiêm túc')).toBeTruthy()
    expect(screen.getByText('8 người')).toBeTruthy()
    expect(screen.getByText('Đang chờ người')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Đăng nhập để vào phòng' }).getAttribute('href')).toBe(
      `/?login=login&next=${encodeURIComponent('/join/BO3-INVITE?ref=1')}`,
    )
    expect(screen.queryByLabelText('Tên hiển thị')).toBeNull()
  })

  it('khách mở lời mời phòng đã đóng chỉ thấy thông báo đã đóng, không có nút mời đăng nhập vào phòng', async () => {
    authState.canOrganize = false
    authState.loggedIn = false
    authState.role = 'guest'
    authState.user = null
    invitePreviewSpy.mockResolvedValue({
      room_id: 'room-closed',
      room_name: 'Kèo đã xong',
      room_mode: 'NORMAL',
      best_of: null,
      play_style: 'fun',
      visibility: 'private',
      status: 'closed',
      phase: 'CLOSED',
      host_name: 'Minh',
      active_members: 10,
      my_status: null,
    })

    render(
      <MemoryRouter initialEntries={['/join/CLOSED-CODE']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Kèo đã xong' })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Phòng đã đóng')
    expect(screen.queryByRole('link', { name: 'Đăng nhập để vào phòng' })).toBeNull()
  })

  it('khách gặp lỗi 42501 trước migration thấy lời mời trung tính và nút đăng nhập, không lộ lỗi kỹ thuật', async () => {
    authState.canOrganize = false
    authState.loggedIn = false
    authState.role = 'guest'
    authState.user = null
    invitePreviewSpy.mockRejectedValue(Object.assign(new Error('permission denied 42501'), { code: '42501' }))

    render(
      <MemoryRouter initialEntries={['/join/PRE-MIGRATION']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    const loginLink = await screen.findByRole('link', { name: 'Đăng nhập để vào phòng' })
    expect(loginLink.getAttribute('href')).toBe(`/?login=login&next=${encodeURIComponent('/join/PRE-MIGRATION')}`)
    expect(screen.queryByText(/42501|permission denied/i)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('khách nhập sai mã mời (P0002) thấy thông báo link mời không đúng hoặc đã hết hiệu lực', async () => {
    authState.canOrganize = false
    authState.loggedIn = false
    authState.role = 'guest'
    authState.user = null
    invitePreviewSpy.mockRejectedValue(Object.assign(new Error('Link mời không đúng hoặc đã hết hiệu lực.'), { code: 'P0002' }))

    render(
      <MemoryRouter initialEntries={['/join/WRONG']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    expect((await screen.findByRole('alert')).textContent).toBe('Link mời không đúng hoặc đã hết hiệu lực.')
    expect(screen.queryByRole('link', { name: 'Đăng nhập để vào phòng' })).toBeNull()
  })

  it('tài khoản đã đăng nhập vẫn vào được phòng v1 mà bản xem trước không tìm thấy', async () => {
    invitePreviewSpy.mockRejectedValue(Object.assign(new Error('Link mời không đúng hoặc đã hết hiệu lực.'), { code: 'P0002' }))
    joinOpenRoomMock.mockResolvedValue({ ok: true, data: { room_id: 'v1-room' } })

    render(
      <MemoryRouter initialEntries={['/join/V1-CODE']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
          <Route path="/rooms/:roomId" element={<p>v1-room</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => expect(invitePreviewSpy).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }))
    await waitFor(() => expect(joinOpenRoomMock).toHaveBeenCalledWith('V1-CODE', 'Suthy Profile'))
    expect(await screen.findByText('v1-room')).toBeTruthy()
  })

  it('thành viên của phòng đã đóng vẫn có nút vào phòng để xem lại', async () => {
    invitePreviewSpy.mockResolvedValue({
      room_id: 'room-closed',
      room_name: 'Kèo đã xong',
      room_mode: 'NORMAL',
      best_of: null,
      play_style: 'fun',
      visibility: 'private',
      status: 'closed',
      phase: 'CLOSED',
      host_name: 'Minh',
      active_members: 10,
      my_status: 'active',
    })

    render(
      <MemoryRouter initialEntries={['/join/CLOSED-CODE']}>
        <Routes>
          <Route path="/join/:inviteCode" element={<JoinRoom />} />
        </Routes>
      </MemoryRouter>,
    )

    expect((await screen.findByRole('link', { name: 'Vào phòng' })).getAttribute('href')).toBe('/rooms/room-closed')
  })
})
