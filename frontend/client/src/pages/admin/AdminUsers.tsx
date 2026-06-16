import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

const ADMIN_KEY = 'juno-admin-dev'

interface AdminUser {
  id: string
  email: string
  first_name: string
  last_name: string
  status: string
  created_at: string
}

type SortKey = 'name' | 'email' | 'status' | 'joined'
type SortDir = 'asc' | 'desc'

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

function Badge({ status }: { status: string }) {
  const active = status === 'active'
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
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

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <span style={{ opacity: 0.25, fontSize: 10 }}>⇅</span>
  return <span style={{ fontSize: 10 }}>{dir === 'asc' ? '↑' : '↓'}</span>
}

export function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [query, setQuery] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('joined')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Debounce search input
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current)
    debounceTimer.current = setTimeout(() => {
      setDebouncedQ(query)
      setPage(0)
    }, 300)
    return () => { if (debounceTimer.current) clearTimeout(debounceTimer.current) }
  }, [query])

  useEffect(() => {
    let cancelled = false
    const fetch_ = async () => {
      setLoading(true)
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      })
      if (debouncedQ) params.set('q', debouncedQ)
      try {
        const res = await fetch(`/auth/admin/users?${params}`, {
          headers: { 'X-Admin-Key': ADMIN_KEY },
        })
        const data = await res.json()
        if (!cancelled) {
          setUsers(data.users ?? [])
          setTotal(data.total ?? 0)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetch_()
    return () => { cancelled = true }
  }, [page, pageSize, debouncedQ])

  const setStatus = async (userID: string, status: 'active' | 'suspended') => {
    await fetch(`/auth/admin/users/${userID}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_KEY },
      body: JSON.stringify({ status }),
    })
    setUsers(prev => prev.map(u => u.id === userID ? { ...u, status } : u))
  }

  const handleSort = (col: SortKey) => {
    if (col === sortKey) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(col)
      setSortDir('asc')
    }
  }

  const sorted = [...users].sort((a, b) => {
    let va = '', vb = ''
    if (sortKey === 'name') { va = `${a.first_name} ${a.last_name}`; vb = `${b.first_name} ${b.last_name}` }
    else if (sortKey === 'email') { va = a.email; vb = b.email }
    else if (sortKey === 'status') { va = a.status; vb = b.status }
    else { va = a.created_at; vb = b.created_at }
    const cmp = va.localeCompare(vb)
    return sortDir === 'asc' ? cmp : -cmp
  })

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const pageStart = total === 0 ? 0 : page * pageSize + 1
  const pageEnd = Math.min((page + 1) * pageSize, total)

  const pageNumbers = (() => {
    const pages: (number | '…')[] = []
    if (totalPages <= 7) {
      for (let i = 0; i < totalPages; i++) pages.push(i)
    } else {
      pages.push(0)
      if (page > 2) pages.push('…')
      for (let i = Math.max(1, page - 1); i <= Math.min(totalPages - 2, page + 1); i++) pages.push(i)
      if (page < totalPages - 3) pages.push('…')
      pages.push(totalPages - 1)
    }
    return pages
  })()

  const thStyle = (col: SortKey): React.CSSProperties => ({
    textAlign: 'left', padding: '11px 14px',
    color: sortKey === col ? 'var(--text-secondary)' : 'var(--text-muted)',
    fontWeight: 600, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.07em',
    userSelect: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
    borderBottom: '1px solid var(--ink-border)',
    transition: 'color 0.15s',
  })
  const thPlainStyle: React.CSSProperties = {
    textAlign: 'left', padding: '11px 14px',
    color: 'var(--text-muted)', fontWeight: 600, fontSize: 11,
    textTransform: 'uppercase', letterSpacing: '0.07em',
    whiteSpace: 'nowrap', borderBottom: '1px solid var(--ink-border)',
  }

  return (
    <div style={{ padding: '0 0 64px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="serif" style={{ fontSize: 26, color: 'var(--text-primary)', fontWeight: 700, marginBottom: 3 }}>Users</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {loading ? 'Loading…' : `${total.toLocaleString()} ${debouncedQ ? 'result' + (total !== 1 ? 's' : '') : 'registered user' + (total !== 1 ? 's' : '')}`}
          </p>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', width: 280 }}>
          <span style={{
            position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: 14, pointerEvents: 'none',
          }}>⌕</span>
          <input
            type="text"
            placeholder="Search name or email…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            style={{
              width: '100%', padding: '9px 12px 9px 32px',
              background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
              borderRadius: 8, color: 'var(--text-primary)', fontSize: 13,
              outline: 'none', boxSizing: 'border-box',
            }}
            onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
            onBlur={e => (e.target.style.borderColor = 'var(--ink-border)')}
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              style={{
                position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
                fontSize: 16, lineHeight: 1, padding: 2,
              }}
            >×</button>
          )}
        </div>
      </div>

      {/* Table */}
      <div style={{
        background: 'var(--ink-card, var(--ink-lift))',
        border: '1px solid var(--ink-border)', borderRadius: 12,
        overflow: 'hidden',
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead style={{ background: 'rgba(255,255,255,0.02)' }}>
              <tr>
                <th style={thStyle('name')} onClick={() => handleSort('name')}>
                  Name <SortIcon col="name" sortKey={sortKey} dir={sortDir} />
                </th>
                <th style={thStyle('email')} onClick={() => handleSort('email')}>
                  Email <SortIcon col="email" sortKey={sortKey} dir={sortDir} />
                </th>
                <th style={thStyle('status')} onClick={() => handleSort('status')}>
                  Status <SortIcon col="status" sortKey={sortKey} dir={sortDir} />
                </th>
                <th style={thStyle('joined')} onClick={() => handleSort('joined')}>
                  Joined <SortIcon col="joined" sortKey={sortKey} dir={sortDir} />
                </th>
                <th style={{ ...thPlainStyle, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '40px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    Loading…
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '48px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    {debouncedQ ? `No users matching "${debouncedQ}"` : 'No users yet'}
                  </td>
                </tr>
              ) : sorted.map((u, i) => (
                <tr
                  key={u.id}
                  onMouseEnter={() => setHoveredRow(u.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                  style={{
                    borderBottom: i < sorted.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    background: hoveredRow === u.id ? 'rgba(255,255,255,0.025)' : 'transparent',
                    transition: 'background 0.1s',
                  }}
                >
                  <td style={{ padding: '13px 14px' }}>
                    <Link to={`/admin/users/${u.id}`} style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
                        background: `hsl(${(u.id.charCodeAt(0) * 47) % 360}, 45%, 38%)`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 11, fontWeight: 700, color: '#fff',
                      }}>
                        {(u.first_name[0] ?? '?').toUpperCase()}
                        {(u.last_name[0] ?? '').toUpperCase()}
                      </div>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                        {u.first_name} {u.last_name}
                      </span>
                    </Link>
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-secondary)' }}>{u.email}</td>
                  <td style={{ padding: '13px 14px' }}><Badge status={u.status} /></td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(u.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                    {u.status === 'active' ? (
                      <button
                        onClick={() => setStatus(u.id, 'suspended')}
                        style={{
                          padding: '5px 14px', background: 'rgba(239,68,68,0.08)',
                          border: '1px solid rgba(239,68,68,0.25)', borderRadius: 6,
                          color: '#ef4444', fontSize: 12, cursor: 'pointer', fontWeight: 500,
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(239,68,68,0.15)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'rgba(239,68,68,0.08)')}
                      >Suspend</button>
                    ) : (
                      <button
                        onClick={() => setStatus(u.id, 'active')}
                        style={{
                          padding: '5px 14px', background: 'rgba(34,197,94,0.08)',
                          border: '1px solid rgba(34,197,94,0.25)', borderRadius: 6,
                          color: '#22c55e', fontSize: 12, cursor: 'pointer', fontWeight: 500,
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(34,197,94,0.15)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'rgba(34,197,94,0.08)')}
                      >Activate</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer: page size + pagination */}
        {total > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px', borderTop: '1px solid var(--ink-border)',
            flexWrap: 'wrap', gap: 12,
          }}>
            {/* Left: rows per page + range */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Rows per page:</span>
              <select
                value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setPage(0) }}
                style={{
                  padding: '4px 8px', background: 'var(--ink-lift)',
                  border: '1px solid var(--ink-border)', borderRadius: 6,
                  color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer',
                }}
              >
                {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {pageStart}–{pageEnd} of {total.toLocaleString()}
              </span>
            </div>

            {/* Right: page buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <PageBtn disabled={page === 0} onClick={() => setPage(0)} label="«" />
              <PageBtn disabled={page === 0} onClick={() => setPage(p => p - 1)} label="‹" />
              {pageNumbers.map((p, i) =>
                p === '…'
                  ? <span key={`ellipsis-${i}`} style={{ padding: '0 4px', color: 'var(--text-muted)', fontSize: 13 }}>…</span>
                  : <PageBtn
                      key={p}
                      active={p === page}
                      onClick={() => setPage(p as number)}
                      label={String((p as number) + 1)}
                    />
              )}
              <PageBtn disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)} label="›" />
              <PageBtn disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)} label="»" />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function PageBtn({ label, onClick, disabled, active }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        minWidth: 32, height: 32, padding: '0 8px',
        background: active ? 'var(--accent)' : 'var(--ink-lift)',
        border: `1px solid ${active ? 'var(--accent)' : 'var(--ink-border)'}`,
        borderRadius: 6, fontSize: 12, fontWeight: active ? 700 : 400,
        color: active ? '#fff' : disabled ? 'var(--text-muted)' : 'var(--text-secondary)',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.35 : 1,
        transition: 'background 0.12s, color 0.12s',
      }}
    >
      {label}
    </button>
  )
}
