import { useEffect, useState } from 'react'

const ADMIN_KEY = 'juno-admin-dev'

interface AdminUser {
  id: string
  email: string
  first_name: string
  last_name: string
  status: string
  created_at: string
}

export function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const limit = 50

  const fetchUsers = async (offset = 0) => {
    setLoading(true)
    try {
      const res = await fetch(`/auth/admin/users?limit=${limit}&offset=${offset}`, {
        headers: { 'X-Admin-Key': ADMIN_KEY },
      })
      const data = await res.json()
      setUsers(data.users ?? [])
      setTotal(data.total ?? 0)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchUsers(page * limit) }, [page])

  const setStatus = async (userID: string, status: 'active' | 'suspended') => {
    await fetch(`/auth/admin/users/${userID}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_KEY },
      body: JSON.stringify({ status }),
    })
    setUsers(prev => prev.map(u => u.id === userID ? { ...u, status } : u))
  }

  return (
    <div style={{ padding: '0 0 48px' }}>
      <div style={{ marginBottom: 28 }}>
        <h1 className="serif" style={{ fontSize: 28, color: 'var(--text-primary)', fontWeight: 700, marginBottom: 4 }}>Users</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>{total} registered users</p>
      </div>

      {loading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading…</div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--ink-border)' }}>
                  {['Name', 'Email', 'Status', 'Joined', 'Actions'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 500, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '12px', color: 'var(--text-primary)', fontWeight: 500 }}>
                      {u.first_name} {u.last_name}
                    </td>
                    <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>{u.email}</td>
                    <td style={{ padding: '12px' }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
                        background: u.status === 'active' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                        color: u.status === 'active' ? '#22c55e' : '#ef4444',
                        border: `1px solid ${u.status === 'active' ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`,
                      }}>
                        {u.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px', color: 'var(--text-muted)' }}>
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {u.status === 'active' ? (
                        <button
                          onClick={() => setStatus(u.id, 'suspended')}
                          style={{ padding: '5px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 6, color: '#ef4444', fontSize: 12, cursor: 'pointer' }}
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          onClick={() => setStatus(u.id, 'active')}
                          style={{ padding: '5px 14px', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 6, color: '#22c55e', fontSize: 12, cursor: 'pointer' }}
                        >
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {total > limit && (
            <div style={{ display: 'flex', gap: 8, marginTop: 24, alignItems: 'center' }}>
              <button
                disabled={page === 0}
                onClick={() => setPage(p => p - 1)}
                style={{ padding: '7px 16px', background: 'var(--ink-lift)', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 13, cursor: page === 0 ? 'default' : 'pointer', opacity: page === 0 ? 0.4 : 1 }}
              >
                ← Prev
              </button>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {page * limit + 1}–{Math.min((page + 1) * limit, total)} of {total}
              </span>
              <button
                disabled={(page + 1) * limit >= total}
                onClick={() => setPage(p => p + 1)}
                style={{ padding: '7px 16px', background: 'var(--ink-lift)', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 13, cursor: (page + 1) * limit >= total ? 'default' : 'pointer', opacity: (page + 1) * limit >= total ? 0.4 : 1 }}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
