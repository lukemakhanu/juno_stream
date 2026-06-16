import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

const ADMIN_KEY = 'juno-admin-dev'

interface AdminUserFull {
  id: string
  email: string
  first_name: string
  last_name: string
  status: string
  created_at: string
  updated_at: string
}

function StatusBadge({ status }: { status: string }) {
  const active = status === 'active'
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600,
      letterSpacing: '0.04em', textTransform: 'uppercase',
      background: active ? 'rgba(34,197,94,0.10)' : 'rgba(239,68,68,0.10)',
      color: active ? '#22c55e' : '#ef4444',
      border: `1px solid ${active ? 'rgba(34,197,94,0.22)' : 'rgba(239,68,68,0.22)'}`,
    }}>
      <span style={{
        width: 6, height: 6, borderRadius: '50%',
        background: active ? '#22c55e' : '#ef4444',
        flexShrink: 0,
      }} />
      {status}
    </span>
  )
}

export function AdminUserDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [user, setUser] = useState<AdminUserFull | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const res = await fetch(`/auth/admin/users/${id}`, {
          headers: { 'X-Admin-Key': ADMIN_KEY },
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (!cancelled) setUser(data)
      } catch {
        if (!cancelled) setError('Failed to load user')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [id])

  const handleToggleStatus = async () => {
    if (!user) return
    const newStatus = user.status === 'active' ? 'suspended' : 'active'
    setActionLoading(true)
    try {
      await fetch(`/auth/admin/users/${user.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_KEY },
        body: JSON.stringify({ status: newStatus }),
      })
      setUser(prev => prev ? { ...prev, status: newStatus } : prev)
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div style={{ padding: 'clamp(24px, 4vw, 48px)' }}>
        <div style={{ height: 20, width: 80, borderRadius: 4, background: 'var(--ink-lift)', marginBottom: 32 }} />
        <div style={{ height: 160, borderRadius: 12, background: 'var(--ink-lift)' }} />
      </div>
    )
  }

  if (error || !user) {
    return (
      <div style={{ padding: 'clamp(24px, 4vw, 48px)' }}>
        <button onClick={() => navigate('/admin/users')} style={backBtnStyle}>← Back to Users</button>
        <div style={{ padding: '20px 24px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, color: '#ef4444', fontSize: 14, marginTop: 24 }}>
          {error || 'User not found'}
        </div>
      </div>
    )
  }

  const initials = ((user.first_name[0] ?? '') + (user.last_name[0] ?? '')).toUpperCase() || '?'
  const avatarHue = (user.id.charCodeAt(0) * 47) % 360
  const fullName = `${user.first_name} ${user.last_name}`.trim() || 'Unknown'
  const joinedDate = new Date(user.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const updatedDate = new Date(user.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div style={{ padding: 'clamp(24px, 4vw, 48px)', maxWidth: 800 }}>
      {/* Back */}
      <button onClick={() => navigate('/admin/users')} style={backBtnStyle}>← Back to Users</button>

      {/* User info card */}
      <div style={{
        background: 'var(--ink-card, var(--ink-lift))',
        border: '1px solid var(--ink-border)',
        borderRadius: 14, padding: '28px 32px',
        display: 'flex', alignItems: 'flex-start', gap: 24,
        flexWrap: 'wrap', marginBottom: 20,
      }}>
        {/* Avatar */}
        <div style={{
          width: 72, height: 72, borderRadius: '50%', flexShrink: 0,
          background: `hsl(${avatarHue}, 45%, 38%)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 24, fontWeight: 700, color: '#fff',
        }}>
          {initials}
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
            <h1 className="serif" style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>
              {fullName}
            </h1>
            <StatusBadge status={user.status} />
          </div>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 16 }}>{user.email}</p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 16 }}>
            <InfoField label="User ID" value={user.id} mono />
            <InfoField label="Joined" value={joinedDate} />
            <InfoField label="Last Updated" value={updatedDate} />
          </div>
        </div>

        {/* Action */}
        <div style={{ flexShrink: 0 }}>
          {user.status === 'active' ? (
            <button
              onClick={handleToggleStatus}
              disabled={actionLoading}
              style={{
                padding: '9px 20px', background: 'rgba(239,68,68,0.08)',
                border: '1px solid rgba(239,68,68,0.30)', borderRadius: 8,
                color: '#ef4444', fontSize: 13, cursor: actionLoading ? 'default' : 'pointer',
                fontWeight: 600, opacity: actionLoading ? 0.6 : 1,
              }}
              onMouseEnter={e => { if (!actionLoading) e.currentTarget.style.background = 'rgba(239,68,68,0.15)' }}
              onMouseLeave={e => (e.currentTarget.style.background = 'rgba(239,68,68,0.08)')}
            >
              {actionLoading ? 'Suspending…' : 'Suspend Account'}
            </button>
          ) : (
            <button
              onClick={handleToggleStatus}
              disabled={actionLoading}
              style={{
                padding: '9px 20px', background: 'rgba(34,197,94,0.08)',
                border: '1px solid rgba(34,197,94,0.30)', borderRadius: 8,
                color: '#22c55e', fontSize: 13, cursor: actionLoading ? 'default' : 'pointer',
                fontWeight: 600, opacity: actionLoading ? 0.6 : 1,
              }}
              onMouseEnter={e => { if (!actionLoading) e.currentTarget.style.background = 'rgba(34,197,94,0.15)' }}
              onMouseLeave={e => (e.currentTarget.style.background = 'rgba(34,197,94,0.08)')}
            >
              {actionLoading ? 'Activating…' : 'Activate Account'}
            </button>
          )}
        </div>
      </div>

      {/* Subscription section */}
      <div style={{
        background: 'var(--ink-card, var(--ink-lift))',
        border: '1px solid var(--ink-border)',
        borderRadius: 14, padding: '24px 28px',
        marginBottom: 20,
      }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 14, letterSpacing: '0.02em' }}>
          Subscription
        </h2>
        <div style={{
          padding: '16px 20px',
          background: 'rgba(212,175,55,0.05)',
          border: '1px solid rgba(212,175,55,0.15)',
          borderRadius: 8,
        }}>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            Subscription data is available via{' '}
            <a href="/admin/reports" style={{ color: 'var(--gold)', textDecoration: 'none' }}>
              Reports
            </a>
            . Per-user subscription history requires a direct account lookup endpoint.
          </p>
        </div>
      </div>

      {/* Recent activity placeholder */}
      <div style={{
        background: 'var(--ink-card, var(--ink-lift))',
        border: '1px solid var(--ink-border)',
        borderRadius: 14, padding: '24px 28px',
      }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 14, letterSpacing: '0.02em' }}>
          Recent Activity
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[
            { icon: '▶', label: 'Watch history', desc: 'Episodes watched by this user' },
            { icon: '💬', label: 'Comments', desc: 'Comments posted by this user' },
            { icon: '⭐', label: 'Ratings', desc: 'Shows rated by this user' },
          ].map(item => (
            <div key={item.label} style={{
              display: 'flex', alignItems: 'center', gap: 14,
              padding: '14px 16px', background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8,
            }}>
              <span style={{ fontSize: 18 }}>{item.icon}</span>
              <div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500, marginBottom: 2 }}>{item.label}</p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.desc}</p>
              </div>
              <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>Coming soon</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function InfoField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 4 }}>{label}</p>
      <p style={{
        fontSize: 13, color: 'var(--text-secondary)',
        fontFamily: mono ? 'monospace' : undefined,
        wordBreak: 'break-all',
      }}>{value}</p>
    </div>
  )
}

const backBtnStyle: React.CSSProperties = {
  background: 'none', border: 'none',
  color: 'var(--text-muted)', fontSize: 13,
  cursor: 'pointer', padding: '0 0 24px', display: 'block',
  letterSpacing: '0.02em',
}
