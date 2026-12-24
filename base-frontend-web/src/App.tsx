import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppProviders } from './context/AppContext'
import { AppShell } from './components/layout/AppShell'
import { RequireAuth } from './components/layout/RequireAuth'
import HomeGuest from './pages/HomeGuest'
import HomeUser from './pages/HomeUser'
import Rooms from './pages/Rooms'
import { SystemBars } from './components/layout/SystemBars'
import { FeatureGate } from './components/domain/FeatureOff'
import AcceptInvite from './pages/AcceptInvite'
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

const PlatformAdmin = lazy(() => import('./pages/platform-admin'))
const Wiki = lazy(() => import('./pages/wiki'))

export default function App() {
  if (DATA_SOURCE === 'invalid') return <main className="p-8"><h1 className="text-2xl">Chưa cấu hình nguồn dữ liệu</h1><p>Đặt VITE_DATA_SOURCE thành supabase hoặc mock rồi khởi động lại ứng dụng. Chế độ API cũ đã ngừng hỗ trợ.</p></main>
  return (
    <AppProviders>
      {DATA_SOURCE === 'mock' && <div role="status" className="relative z-10 bg-surface-2 p-2 text-center text-sm">Chế độ demo · Dữ liệu mẫu, không lưu lên máy chủ</div>}
      {DATA_SOURCE === 'supabase' && <div role="status" className="relative z-10 bg-surface-2 p-2 text-center text-sm">Giải đấu, hoạt động và chat đang là dữ liệu mẫu.</div>}
      <BrowserRouter>
        <MockPersonaSelector />
        <SystemBars />
        <Routes>
          <Route path="/" element={<HomeGuest />} />
          <Route element={<RequireRole superAdmin />}>
            <Route path="/platform-admin/*" element={<Suspense fallback={<p role="status" className="p-6 text-center">Đang tải trang quản trị…</p>}><PlatformAdmin /></Suspense>} />
          </Route>
          <Route element={<AppShell />}>
            <Route path="/quick-team" element={<FeatureGate feature="quick" title="Chia đội nhanh" art="quick-team" back={['/', 'Về trang chủ']}><QuickTeam /></FeatureGate>} />
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/gioi-thieu" element={<About />} />
            <Route path="/wiki/*" element={<Suspense fallback={<p role="status" className="p-6 text-center">Đang tải Bách khoa…</p>}><Wiki /></Suspense>} />
            <Route path="/nhan-quyen" element={<AcceptInvite />} />
            <Route path="/communities" element={<Communities />} />
            <Route path="/communities/:communityId" element={<Communities />} />
            {/* Công khai: khách xem được */}
            <Route path="/tournaments" element={<Tournaments />} />
            <Route element={<RequireRole />}>
              <Route path="/rooms/new" element={<FeatureGate feature="room" title="Tạo phòng" art="room-create" back={['/rooms', 'Xem các phòng']}><CreateRoom /></FeatureGate>} />
              <Route path="/communities/new" element={<FeatureGate feature="comm" title="Tạo cộng đồng" art="community-create" back={['/communities', 'Xem các cộng đồng']}><Communities create /></FeatureGate>} />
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
