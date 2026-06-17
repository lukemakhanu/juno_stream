import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useNotifications, type ContentNotification } from '../hooks/useNotifications'
import { ProfileSwitcher } from './ProfileSwitcher'
import { contentApi, type ShowSummary } from '../api/content'

const PUBLIC_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/browse', label: 'Browse' },
  { to: '/subscribe', label: 'Plans' },
]

const AUTH_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/browse', label: 'Browse' },
  { to: '/collections', label: 'Collections' },
  { to: '/history', label: 'History' },
  { to: '/party/new', label: 'Watch Party' },
  { to: '/subscribe', label: 'Plans' },
]

export function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState<ShowSummary[]>([])
  const searchRef = useRef<HTMLInputElement>(null)
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { notifications, unreadCount, markAllRead, announcements, dismissAnnouncement } = useNotifications()

  // Latest notification for the toast (cleared after display)
  const [toast, setToast] = useState<ContentNotification | null>(null)
  const prevCountRef = useRef(0)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    setSearchOpen(false)
    setNotifOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus()
    else { setSearchQuery(''); setSuggestions([]) }
  }, [searchOpen])

  // Debounced autocomplete
  useEffect(() => {
    if (suggestTimer.current) clearTimeout(suggestTimer.current)
    if (searchQuery.trim().length < 2) { setSuggestions([]); return }
    suggestTimer.current = setTimeout(async () => {
      try {
        const res = await contentApi.search(searchQuery.trim())
        setSuggestions((res.shows ?? []).slice(0, 6))
      } catch { setSuggestions([]) }
    }, 220)
    return () => { if (suggestTimer.current) clearTimeout(suggestTimer.current) }
  }, [searchQuery])

  // Show toast whenever a new notification arrives
  useEffect(() => {
    if (unreadCount > prevCountRef.current && notifications.length > 0) {
      setToast(notifications[0])
      const t = setTimeout(() => setToast(null), 5000)
      prevCountRef.current = unreadCount
      return () => clearTimeout(t)
    }
    prevCountRef.current = unreadCount
  }, [unreadCount, notifications])

  const activeAnnouncement = announcements.find(a => !a.dismissed)

  return (
    <>
      {activeAnnouncement && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 60,
          background: 'linear-gradient(90deg, #1a1200, #2a1e00)',
          borderBottom: '1px solid rgba(212,175,55,0.4)',
          padding: '10px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
        }}>
          <span style={{ fontSize: 13, color: 'var(--gold)', fontWeight: 600 }}>{activeAnnouncement.title}</span>
          {activeAnnouncement.message && (
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{activeAnnouncement.message}</span>
          )}
          <button
            onClick={() => dismissAnnouncement(activeAnnouncement.id)}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '0 4px' }}
            aria-label="Dismiss"
          >✕</button>
        </div>
      )}
      <header
        style={{
          position: 'fixed',
          top: activeAnnouncement ? 41 : 0,
          left: 0,
          right: 0,
          height: 'var(--nav-h)',
          zIndex: 50,
          transition: 'background 0.35s var(--ease-theatre), backdrop-filter 0.35s var(--ease-theatre), border-color 0.35s, top 0.2s',
          background: scrolled
            ? 'rgba(10, 10, 15, 0.82)'
            : 'linear-gradient(to bottom, rgba(10,10,15,0.7) 0%, transparent 100%)',
          backdropFilter: scrolled ? 'blur(18px) saturate(160%)' : 'none',
          WebkitBackdropFilter: scrolled ? 'blur(18px) saturate(160%)' : 'none',
          borderBottom: scrolled ? '1px solid rgba(212,175,55,0.12)' : '1px solid transparent',
        }}
      >
        <div style={{ maxWidth: 1400, margin: '0 auto', height: '100%', display: 'flex', alignItems: 'center', padding: '0 24px', gap: 40 }}>
          {/* Logo */}
          <Link to="/" style={{ textDecoration: 'none', flexShrink: 0 }}>
            <span
              className="serif"
              style={{
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: '0.08em',
                background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
              JUNO ✦ STAGE
            </span>
          </Link>

          {/* Desktop nav links */}
          <nav style={{ display: 'flex', gap: 32, flex: 1 }} className="hidden-mobile">
            {(user ? AUTH_LINKS : PUBLIC_LINKS).map(({ to, label }) => {
              const active = location.pathname === to
              return (
                <Link
                  key={to}
                  to={to}
                  style={{
                    textDecoration: 'none',
                    fontSize: 14,
                    fontWeight: 500,
                    letterSpacing: '0.04em',
                    color: active ? 'var(--gold)' : 'var(--text-secondary)',
                    transition: 'color 0.2s',
                    position: 'relative',
                  }}
                  onMouseEnter={e => { if (!active) (e.target as HTMLElement).style.color = 'var(--text-primary)' }}
                  onMouseLeave={e => { if (!active) (e.target as HTMLElement).style.color = 'var(--text-secondary)' }}
                >
                  {label}
                  {active && (
                    <span style={{
                      position: 'absolute',
                      bottom: -4,
                      left: 0,
                      right: 0,
                      height: 2,
                      background: 'linear-gradient(90deg, var(--gold), transparent)',
                      borderRadius: 1,
                    }} />
                  )}
                </Link>
              )
            })}
          </nav>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
            {/* Profile switcher — visible when logged in, before the bell */}
            {user && <ProfileSwitcher />}

            {/* Search */}
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              {searchOpen && (
                <div style={{ position: 'relative' }}>
                  <input
                    ref={searchRef}
                    type="text"
                    placeholder="Search shows…"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        const q = searchQuery.trim()
                        if (q) { navigate(`/search?q=${encodeURIComponent(q)}`); setSearchOpen(false) }
                      }
                      if (e.key === 'Escape') setSearchOpen(false)
                    }}
                    style={{
                      background: 'rgba(28,28,40,0.9)',
                      border: '1px solid var(--ink-border)',
                      borderRadius: suggestions.length > 0 ? '6px 6px 0 0' : 6,
                      color: 'var(--text-primary)',
                      fontSize: 14,
                      padding: '6px 36px 6px 12px',
                      width: 240,
                      outline: 'none',
                    }}
                  />
                  {suggestions.length > 0 && (
                    <div style={{
                      position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 60,
                      background: 'rgba(14,14,22,0.98)', border: '1px solid var(--ink-border)',
                      borderTop: 'none', borderRadius: '0 0 8px 8px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.6)', overflow: 'hidden',
                    }}>
                      {suggestions.map(s => (
                        <Link
                          key={s.ID}
                          to={`/shows/${s.ID}`}
                          onClick={() => setSearchOpen(false)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 10,
                            padding: '9px 12px', textDecoration: 'none',
                            borderBottom: '1px solid rgba(255,255,255,0.04)',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--ink-lift)' }}
                          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                        >
                          {s.PosterURL && (
                            <img src={s.PosterURL} alt="" style={{ width: 28, height: 40, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }} />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.Title}</p>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.Year} · {s.Genres?.[0]}</p>
                          </div>
                        </Link>
                      ))}
                      <button
                        onMouseDown={() => {
                          const q = searchQuery.trim()
                          if (q) { navigate(`/search?q=${encodeURIComponent(q)}`); setSearchOpen(false) }
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                          width: '100%', padding: '10px 12px',
                          background: 'none', border: 'none', borderTop: '1px solid rgba(255,255,255,0.06)',
                          color: 'var(--gold)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(212,175,55,0.06)' }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'none' }}
                      >
                        See all results for "{searchQuery.trim()}" →
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button
                onClick={() => setSearchOpen(o => !o)}
                aria-label="Search"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4, lineHeight: 0, position: searchOpen ? 'absolute' : 'static', right: 6 }}
              >
                <SearchIcon />
              </button>
            </div>

            {/* Notification bell */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => { if (!notifOpen) markAllRead(); setNotifOpen(o => !o) }}
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} new)` : ''}`}
                title={unreadCount > 0 ? `${unreadCount} new title${unreadCount > 1 ? 's' : ''}` : 'Notifications'}
                style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', color: notifOpen ? 'var(--gold)' : 'var(--text-secondary)', padding: 4, lineHeight: 0 }}
                onMouseEnter={e => { if (!notifOpen) (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)' }}
                onMouseLeave={e => { if (!notifOpen) (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)' }}
              >
                <BellIcon />
                {unreadCount > 0 && !notifOpen && (
                  <span style={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: '#e53935',
                    border: '1.5px solid var(--ink)',
                    animation: 'pulse 2s infinite',
                  }} />
                )}
              </button>
            </div>

            {/* Account area */}
            {user ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Link to="/account" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--gold-dim), var(--gold))',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: 700, color: '#0a0a0f',
                  }}>
                    {user.FirstName.charAt(0).toUpperCase()}
                  </div>
                </Link>
                <button
                  onClick={() => logout()}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', padding: '4px 8px' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)' }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)' }}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                style={{
                  textDecoration: 'none', fontSize: 13, fontWeight: 600,
                  letterSpacing: '0.06em', padding: '7px 18px', borderRadius: 24,
                  border: '1px solid var(--gold-dim)', color: 'var(--gold)',
                  transition: 'background 0.2s, color 0.2s',
                }}
                onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.background = 'rgba(212,175,55,0.12)'; el.style.color = 'var(--gold-light)' }}
                onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.background = 'transparent'; el.style.color = 'var(--gold)' }}
              >
                Sign In
              </Link>
            )}

            {/* Hamburger (mobile) */}
            <button
              className="show-mobile"
              onClick={() => setMenuOpen(o => !o)}
              aria-label="Menu"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)', padding: 4, lineHeight: 0 }}
            >
              <HamburgerIcon open={menuOpen} />
            </button>
          </div>
        </div>
      </header>

      {/* Notifications dropdown */}
      {notifOpen && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 48 }}
            onClick={() => setNotifOpen(false)}
          />
          <div style={{
            position: 'fixed',
            top: 'calc(var(--nav-h) + 8px)',
            right: 16,
            width: 340,
            maxHeight: 'min(480px, 70vh)',
            overflowY: 'auto',
            background: 'rgba(14,14,22,0.97)',
            border: '1px solid rgba(212,175,55,0.2)',
            borderRadius: 12,
            boxShadow: '0 20px 60px rgba(0,0,0,0.7)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            zIndex: 49,
            animation: 'slideDown 0.18s ease',
          }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--ink-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>What's new</span>
              <button onClick={() => setNotifOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 0 }}>×</button>
            </div>
            {notifications.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                No new titles yet
              </div>
            ) : (
              notifications.slice(0, 10).map((n, i) => (
                <Link
                  key={i}
                  to={n.showId ? `/shows/${n.showId}` : '/browse'}
                  onClick={() => setNotifOpen(false)}
                  style={{ display: 'flex', gap: 12, padding: '12px 16px', textDecoration: 'none', borderBottom: '1px solid var(--ink-border)', transition: 'background 0.15s' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--ink-lift)' }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                >
                  {n.posterUrl ? (
                    <img src={n.posterUrl} alt="" style={{ width: 36, height: 52, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 36, height: 52, borderRadius: 4, background: 'var(--ink-lift)', flexShrink: 0 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <p style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 3 }}>New on Juno Stage</p>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</p>
                    {n.tagline && <p style={{ fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>{n.tagline}</p>}
                  </div>
                </Link>
              ))
            )}
          </div>
        </>
      )}

      {/* Mobile drawer */}
      {menuOpen && (
        <div
          style={{
            position: 'fixed',
            top: 'var(--nav-h)',
            left: 0,
            right: 0,
            background: 'rgba(12,12,20,0.97)',
            backdropFilter: 'blur(20px)',
            zIndex: 49,
            padding: '24px',
            borderBottom: '1px solid var(--ink-border)',
          }}
        >
          {(user ? AUTH_LINKS : PUBLIC_LINKS).map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              style={{
                display: 'block',
                padding: '14px 0',
                fontSize: 18,
                fontWeight: 500,
                color: 'var(--text-primary)',
                textDecoration: 'none',
                borderBottom: '1px solid var(--ink-border)',
              }}
            >
              {label}
            </Link>
          ))}
        </div>
      )}

      {/* New content toast */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 'calc(var(--nav-h) + 12px)',
            right: 20,
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: 'rgba(14,14,22,0.96)',
            border: '1px solid rgba(212,175,55,0.35)',
            borderRadius: 10,
            padding: '12px 16px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(212,175,55,0.08)',
            backdropFilter: 'blur(16px)',
            maxWidth: 320,
            animation: 'slideInRight 0.3s ease',
          }}
        >
          {toast.posterUrl && (
            <img
              src={toast.posterUrl}
              alt=""
              style={{ width: 44, height: 60, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }}
            />
          )}
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 3 }}>
              New on Juno Stage
            </p>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {toast.title}
            </p>
            {toast.tagline && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                {toast.tagline}
              </p>
            )}
          </div>
          <button
            onClick={() => setToast(null)}
            aria-label="Dismiss"
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0 0 0 4px', flexShrink: 0, fontSize: 16, lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      )}

      <style>{`
        @media (max-width: 768px) {
          .hidden-mobile { display: none !important; }
        }
        @media (min-width: 769px) {
          .show-mobile { display: none !important; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        @keyframes slideInRight {
          from { transform: translateX(110%); opacity: 0; }
          to   { transform: translateX(0);   opacity: 1; }
        }
        @keyframes slideDown {
          from { transform: translateY(-8px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
      `}</style>
    </>
  )
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {open ? (
        <>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </>
      ) : (
        <>
          <line x1="3" y1="7" x2="21" y2="7" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="17" x2="21" y2="17" />
        </>
      )}
    </svg>
  )
}
