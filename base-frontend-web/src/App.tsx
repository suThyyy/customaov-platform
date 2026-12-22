import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppProviders } from './context/AppContext'
import { AppShell } from './components/layout/AppShell'
import { RequireAuth } from './components/layout/RequireAuth'
import HomeGuest from './pages/HomeGuest'
import HomeUser from './pages/HomeUser'
import Rooms from './pages/Rooms'
import { PageHeader } from './components/layout/PageHeader'
import RoomDetail from './pages/RoomDetail'
import CreateRoom from './pages/CreateRoom'
import JoinRoom from './pages/JoinRoom'
import {Tournaments,TournamentDetail,CreateTournament} from './competition/Events'
import {TournamentRoom} from './competition/Room'
import Profile from './pages/Profile'
import Activities from './pages/Activities'
import Communities from './pages/Communities'
import { RequireRole } from './components/layout/RequireRole'
import { MockPersonaSelector } from './components/layout/MockPersonaSelector'
import NotFound from './pages/NotFound'
import QuickTeam from './pages/QuickTeam'
import About from './pages/About'
import { DATA_SOURCE } from './api'

export default function App() {
  if (DATA_SOURCE === 'invalid') return <main className="p-8"><h1 className="text-2xl">Chưa cấu hình nguồn dữ liệu</h1><p>Đặt VITE_DATA_SOURCE thành supabase hoặc mock rồi khởi động lại ứng dụng. Chế độ API cũ đã ngừng hỗ trợ.</p></main>
  return (
    <AppProviders>
      {DATA_SOURCE === 'mock' && <div role="status" className="bg-surface-2 p-2 text-center text-sm">Chế độ demo · Dữ liệu mẫu, không lưu lên máy chủ</div>}
      {DATA_SOURCE === 'supabase' && <div role="status" className="bg-surface-2 p-2 text-center text-sm">Giải đấu, hoạt động, tìm kiếm và chat đang là dữ liệu mẫu.</div>}
      <BrowserRouter>
        <MockPersonaSelector />
        <Routes>
          <Route path="/" element={<HomeGuest />} />
          <Route element={<AppShell />}>
            <Route path="/quick-team" element={<QuickTeam />} />
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/gioi-thieu" element={<About />} />
            <Route element={<RequireRole superAdmin />}>
              <Route path="/platform-admin" element={<PageHeader art="admin" title="Quản trị nền tảng" description="Quản lý quyền đang được phát triển. Chưa có thao tác quản trị tại đây." />} />
            </Route>
            <Route path="/communities" element={<Communities />} />
            <Route path="/communities/:communityId" element={<Communities />} />
            {/* Công khai: khách xem được */}
            <Route path="/tournaments" element={<Tournaments />} />
            <Route element={<RequireRole />}>
              <Route path="/rooms/new" element={<CreateRoom />} />
              <Route path="/communities/new" element={<Communities create />} />
            </Route>
            <Route path="/tournaments/:slug" element={<TournamentDetail />} />
            {/* Nội bộ: cần session (mock) — khách bị chuyển tới /?login=login&next=<route> */}
            <Route element={<RequireAuth />}>
              <Route path="/tournaments/new" element={<CreateTournament />} />
              <Route path="/tournaments/:slug/rooms/:roomId" element={<TournamentRoom />} />
              <Route path="/dashboard" element={<HomeUser />} />
              <Route path="/activities" element={<Activities />} />
              <Route path="/rooms/:roomId" element={<RoomDetail />} />
              <Route path="/join/:inviteCode" element={<JoinRoom />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/profile/:userId" element={<Profile />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProviders>
  )
}
