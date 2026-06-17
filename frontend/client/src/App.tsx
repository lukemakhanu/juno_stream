import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { Nav } from './components/Nav'
import { Home } from './pages/Home'
import { Browse } from './pages/Browse'
import { ShowDetail } from './pages/ShowDetail'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { Subscribe } from './pages/Subscribe'
import { SubscribeSuccess } from './pages/SubscribeSuccess'
import { Account } from './pages/Account'
import { History } from './pages/History'
import { Watch } from './pages/Watch'
import { WatchParty, CreateParty } from './pages/WatchParty'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminLogin } from './pages/admin/AdminLogin'
import { AdminShows } from './pages/admin/AdminShows'
import { ShowEditor } from './pages/admin/ShowEditor'
import { AdminOverview } from './pages/admin/AdminOverview'
import { AdminUsers } from './pages/admin/AdminUsers'
import { AdminReports } from './pages/admin/AdminReports'
import { AdminComments } from './pages/admin/AdminComments'
import { AdminPayments } from './pages/admin/AdminPayments'
import { AdminUserDetail } from './pages/admin/AdminUserDetail'
import { AdminCalendar } from './pages/admin/AdminCalendar'
import { AdminSettings } from './pages/admin/AdminSettings'
import { Collections } from './pages/Collections'
import { ForgotPassword } from './pages/ForgotPassword'
import { ResetPassword } from './pages/ResetPassword'
import { Search } from './pages/Search'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }) }, [pathname])
  return null
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return null
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  return <>{children}</>
}

function AppRoutes() {
  const { loading } = useAuth()
  if (loading) return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span className="serif" style={{ fontSize: 18, color: 'var(--gold)', letterSpacing: '0.1em' }}>JUNO ✦ STAGE</span>
    </div>
  )

  return (
    <>
    <ScrollToTop />
    <Routes>
      {/* Watch — full-screen, no Nav */}
      <Route path="/watch/:episodeId" element={<Watch />} />

      {/* Watch party — full-screen, no Nav */}
      <Route path="/party/new" element={<CreateParty />} />
      <Route path="/party/:code" element={<WatchParty />} />

      {/* Admin — own layout, no public Nav */}
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<AdminOverview />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="shows" element={<AdminShows />} />
        <Route path="shows/:id" element={<ShowEditor />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="users/:id" element={<AdminUserDetail />} />
        <Route path="comments" element={<AdminComments />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="calendar" element={<AdminCalendar />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>

      {/* Public / subscriber routes */}
      <Route path="*" element={
        <>
          <Nav />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/shows/:id" element={<ShowDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/subscribe" element={<Subscribe />} />
            <Route path="/subscribe/success" element={<SubscribeSuccess />} />
            <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
            <Route path="/history" element={<RequireAuth><History /></RequireAuth>} />
            <Route path="/collections" element={<RequireAuth><Collections /></RequireAuth>} />
            <Route path="/search" element={<Search />} />
          </Routes>
        </>
      } />
    </Routes>
    </>
  )
}

function App() {
  return (
    <AuthProvider>
      <ProfileProvider>
        <div style={{ minHeight: '100svh', background: 'var(--ink)' }}>
          <AppRoutes />
        </div>
      </ProfileProvider>
    </AuthProvider>
  )
}

export default App
