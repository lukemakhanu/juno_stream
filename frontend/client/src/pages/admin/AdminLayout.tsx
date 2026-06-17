import { Link, useLocation, Outlet, Navigate } from 'react-router-dom'

const ADMIN_KEY = 'juno-admin-dev'

function isAuthed(): boolean {
  return sessionStorage.getItem('admin_key') === ADMIN_KEY
}

export function AdminLayout() {
  if (!isAuthed()) return <Navigate to="/admin/login" replace />

  return (
    <div style={{ minHeight: '100svh', background: '#0d0d14', display: 'flex' }}>
      {/* Sidebar */}
      <aside style={{
        width: 220, flexShrink: 0, background: '#0a0a10',
        borderRight: '1px solid var(--ink-border)',
        display: 'flex', flexDirection: 'column',
        position: 'fixed', top: 0, bottom: 0, left: 0, zIndex: 10,
      }}>
        <div style={{ padding: '24px 20px', borderBottom: '1px solid var(--ink-border)' }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <span className="serif" style={{
              fontSize: 15, fontWeight: 700, letterSpacing: '0.06em',
              background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
            }}>JUNO ✦ STAGE</span>
          </Link>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Back Office</p>
        </div>

        <nav style={{ flex: 1, padding: '16px 12px' }}>
          <NavItem to="/admin/overview" icon="◈" label="Overview" />
          <NavItem to="/admin/reports" icon="📊" label="Reports" />
          <NavItem to="/admin/shows" icon="🎭" label="Shows" />
          <NavItem to="/admin/users" icon="👤" label="Users" />
          <NavItem to="/admin/comments" icon="💬" label="Comments" />
          <NavItem to="/admin/payments" icon="💳" label="Payments" />
          <NavItem to="/admin/calendar" icon="📅" label="Calendar" />
          <NavItem to="/admin/settings" icon="⚙" label="Settings" />
          <NavItem to="/" icon="↗" label="View site" />
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid var(--ink-border)' }}>
          <button
            onClick={() => { sessionStorage.removeItem('admin_key'); window.location.href = '/admin/login' }}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer', padding: 0 }}
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex: 1, marginLeft: 220, minHeight: '100svh' }}>
        <Outlet />
      </main>
    </div>
  )
}

function NavItem({ to, icon, label }: { to: string; icon: string; label: string }) {
  const { pathname } = useLocation()
  const active = pathname.startsWith(to) && to !== '/'
  return (
    <Link to={to} style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '9px 10px', borderRadius: 6, marginBottom: 2,
      textDecoration: 'none', fontSize: 14,
      background: active ? 'rgba(212,175,55,0.08)' : 'transparent',
      color: active ? 'var(--gold)' : 'var(--text-secondary)',
      transition: 'background 0.15s, color 0.15s',
    }}>
      <span style={{ fontSize: 16 }}>{icon}</span>
      {label}
    </Link>
  )
}

export { isAuthed }
