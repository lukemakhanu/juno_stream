import { useEffect, useRef, useState } from 'react'

const ADMIN_KEY = 'juno-admin-dev'
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

interface AdminComment {
  id: string
  episode_id: string
  show_id: string
  show_title: string
  episode_title: string
  user_id: string
  body: string
  is_spoiler: boolean
  flagged: boolean
  flag_reason: string
  moderation_status: string
  created_at: string
}

function SpoilerBadge() {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700,
      letterSpacing: '0.05em', textTransform: 'uppercase',
      background: 'rgba(245,158,11,0.12)',
      color: '#f59e0b',
      border: '1px solid rgba(245,158,11,0.25)',
    }}>
      SPOILER
    </span>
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

export function AdminComments() {
  const [comments, setComments] = useState<AdminComment[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [query, setQuery] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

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
    const load = async () => {
      setLoading(true)
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      })
      if (debouncedQ) params.set('q', debouncedQ)
      if (flaggedOnly) params.set('flagged', 'true')
      try {
        const res = await fetch(`/v1/admin/comments?${params}`, {
          headers: { 'X-Admin-Key': ADMIN_KEY },
        })
        const data = await res.json()
        if (!cancelled) {
          setComments(data.comments ?? [])
          setTotal(data.total ?? 0)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, pageSize, debouncedQ, flaggedOnly])

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this comment? This cannot be undone.')) return
    await fetch(`/v1/admin/comments/${id}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Key': ADMIN_KEY },
    })
    setComments(prev => prev.filter(c => c.id !== id))
    setTotal(prev => prev - 1)
  }

  const handleModerate = async (id: string, status: string) => {
    await fetch(`/v1/admin/comments/${id}/moderate`, {
      method: 'PUT',
      headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    setComments(prev => prev.map(c => c.id === id ? { ...c, moderation_status: status } : c))
  }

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

  const thStyle: React.CSSProperties = {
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
          <h1 className="serif" style={{ fontSize: 26, color: 'var(--text-primary)', fontWeight: 700, marginBottom: 3 }}>Comments</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {loading ? 'Loading…' : `${total.toLocaleString()} ${debouncedQ ? 'result' + (total !== 1 ? 's' : '') : 'comment' + (total !== 1 ? 's' : '')}`}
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
            placeholder="Search comment body…"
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
        <button
          onClick={() => { setFlaggedOnly(v => !v); setPage(0) }}
          style={{
            padding: '8px 16px', borderRadius: 8, fontSize: 13, cursor: 'pointer',
            background: flaggedOnly ? 'rgba(239,68,68,0.12)' : 'var(--ink-lift)',
            border: `1px solid ${flaggedOnly ? '#ef4444' : 'var(--ink-border)'}`,
            color: flaggedOnly ? '#ef4444' : 'var(--text-secondary)',
          }}
        >
          🚩 Flagged{flaggedOnly ? ' (active)' : ''}
        </button>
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
                <th style={thStyle}>Show</th>
                <th style={thStyle}>Episode</th>
                <th style={thStyle}>User ID</th>
                <th style={thStyle}>Comment</th>
                <th style={thStyle}>Spoiler</th>
                <th style={thStyle}>Date</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && comments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '40px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    Loading…
                  </td>
                </tr>
              ) : comments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '48px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    {debouncedQ ? `No comments matching "${debouncedQ}"` : 'No comments yet'}
                  </td>
                </tr>
              ) : comments.map((c, i) => (
                <tr
                  key={c.id}
                  onMouseEnter={() => setHoveredRow(c.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                  style={{
                    borderBottom: i < comments.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    background: hoveredRow === c.id ? 'rgba(255,255,255,0.025)' : 'transparent',
                    transition: 'background 0.1s',
                  }}
                >
                  <td style={{ padding: '13px 14px', color: 'var(--text-primary)', fontWeight: 500, maxWidth: 140, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {c.show_title}
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-secondary)', maxWidth: 140, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {c.episode_title}
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: 11 }}>
                    {c.user_id.slice(0, 8)}…
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-secondary)', maxWidth: 260 }}>
                    <span title={c.body} style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>
                      {c.body.length > 100 ? c.body.slice(0, 100) + '…' : c.body}
                    </span>
                  </td>
                  <td style={{ padding: '13px 14px' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {c.is_spoiler && <SpoilerBadge />}
                      {c.flagged && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', background: 'rgba(239,68,68,0.12)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.25)' }}>
                          🚩 {c.flag_reason || 'Flagged'}
                        </span>
                      )}
                      {c.moderation_status === 'removed' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', background: 'rgba(100,100,100,0.12)', color: '#888', border: '1px solid #333' }}>Removed</span>
                      )}
                      {c.moderation_status === 'approved' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', background: 'rgba(74,222,128,0.12)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.25)' }}>✓ Approved</span>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(c.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      {c.flagged && c.moderation_status === 'ok' && (
                        <>
                          <button onClick={() => handleModerate(c.id, 'approved')} style={{ padding: '4px 10px', background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 5, color: '#4ade80', fontSize: 11, cursor: 'pointer' }}>Approve</button>
                          <button onClick={() => handleModerate(c.id, 'removed')} style={{ padding: '4px 10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 5, color: '#ef4444', fontSize: 11, cursor: 'pointer' }}>Remove</button>
                        </>
                      )}
                      <button
                        onClick={() => handleDelete(c.id)}
                        style={{ padding: '5px 14px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 6, color: '#ef4444', fontSize: 12, cursor: 'pointer', fontWeight: 500 }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(239,68,68,0.15)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'rgba(239,68,68,0.08)')}
                      >Delete</button>
                    </div>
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
