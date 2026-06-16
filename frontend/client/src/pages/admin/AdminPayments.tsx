import { useEffect, useRef, useState } from 'react'

const ADMIN_KEY = 'juno-admin-dev'
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

interface Payment {
  id: string
  account_id: string
  plan_id: string
  plan_name: string
  phone_number: string
  amount_kes: number
  mpesa_receipt: string
  status: string
  created_at: string
}

type PaymentStatus = 'all' | 'pending' | 'completed' | 'failed' | 'cancelled'

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, { bg: string; color: string; border: string }> = {
    completed: { bg: 'rgba(34,197,94,0.10)', color: '#22c55e', border: 'rgba(34,197,94,0.22)' },
    pending:   { bg: 'rgba(245,158,11,0.10)', color: '#f59e0b', border: 'rgba(245,158,11,0.22)' },
    failed:    { bg: 'rgba(239,68,68,0.10)', color: '#ef4444', border: 'rgba(239,68,68,0.22)' },
    cancelled: { bg: 'rgba(239,68,68,0.10)', color: '#ef4444', border: 'rgba(239,68,68,0.22)' },
  }
  const c = colors[status] ?? { bg: 'rgba(107,114,128,0.10)', color: '#6b7280', border: 'rgba(107,114,128,0.22)' }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      letterSpacing: '0.04em', textTransform: 'uppercase',
      background: c.bg, color: c.color, border: `1px solid ${c.border}`,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.color, flexShrink: 0 }} />
      {status}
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

const inputStyle: React.CSSProperties = {
  padding: '7px 10px', background: 'var(--ink-lift)',
  border: '1px solid var(--ink-border)', borderRadius: 7,
  color: 'var(--text-primary)', fontSize: 13,
  colorScheme: 'dark',
}

export function AdminPayments() {
  const [payments, setPayments] = useState<Payment[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [statusFilter, setStatusFilter] = useState<PaymentStatus>('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [query, setQuery] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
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
    setPage(0)
  }, [statusFilter, fromDate, toDate])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      })
      if (debouncedQ) params.set('q', debouncedQ)
      if (statusFilter !== 'all') params.set('status', statusFilter)
      if (fromDate) params.set('from', fromDate)
      if (toDate) params.set('to', toDate)
      try {
        const res = await fetch(`/svc/subscription/v1/admin/payments?${params}`, {
          headers: { 'X-Admin-Key': ADMIN_KEY },
        })
        const data = await res.json()
        if (!cancelled) {
          setPayments(data.payments ?? [])
          setTotal(data.total ?? 0)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, pageSize, debouncedQ, statusFilter, fromDate, toDate])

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

  const totalCompleted = payments
    .filter(p => p.status === 'completed')
    .reduce((sum, p) => sum + p.amount_kes, 0)

  const thStyle: React.CSSProperties = {
    textAlign: 'left', padding: '11px 14px',
    color: 'var(--text-muted)', fontWeight: 600, fontSize: 11,
    textTransform: 'uppercase', letterSpacing: '0.07em',
    whiteSpace: 'nowrap', borderBottom: '1px solid var(--ink-border)',
  }

  const statusOptions: { value: PaymentStatus; label: string }[] = [
    { value: 'all', label: 'All statuses' },
    { value: 'pending', label: 'Pending' },
    { value: 'completed', label: 'Completed' },
    { value: 'failed', label: 'Failed' },
    { value: 'cancelled', label: 'Cancelled' },
  ]

  return (
    <div style={{ padding: '0 0 64px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="serif" style={{ fontSize: 26, color: 'var(--text-primary)', fontWeight: 700, marginBottom: 3 }}>Payments</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {loading ? 'Loading…' : `${total.toLocaleString()} ${debouncedQ ? 'result' + (total !== 1 ? 's' : '') : 'transaction' + (total !== 1 ? 's' : '')}`}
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
            placeholder="Search phone or receipt…"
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

      {/* Filters */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        {/* Status dropdown */}
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as PaymentStatus)}
          style={{
            padding: '8px 12px', background: 'var(--ink-lift)',
            border: '1px solid var(--ink-border)', borderRadius: 8,
            color: 'var(--text-primary)', fontSize: 13, cursor: 'pointer',
          }}
        >
          {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        {/* Date range */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="date"
            value={fromDate}
            onChange={e => setFromDate(e.target.value)}
            placeholder="From"
            style={inputStyle}
            max={toDate || undefined}
          />
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>→</span>
          <input
            type="date"
            value={toDate}
            onChange={e => setToDate(e.target.value)}
            placeholder="To"
            style={inputStyle}
            min={fromDate || undefined}
          />
          {(fromDate || toDate) && (
            <button
              onClick={() => { setFromDate(''); setToDate('') }}
              style={{
                padding: '7px 12px', background: 'transparent',
                border: '1px solid var(--ink-border)', borderRadius: 7,
                color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer',
              }}
            >
              Clear
            </button>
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
                <th style={thStyle}>Phone</th>
                <th style={thStyle}>Plan</th>
                <th style={thStyle}>Amount (KES)</th>
                <th style={thStyle}>Receipt</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Date</th>
              </tr>
            </thead>
            <tbody>
              {loading && payments.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '40px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    Loading…
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '48px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    {debouncedQ ? `No payments matching "${debouncedQ}"` : 'No payments found'}
                  </td>
                </tr>
              ) : payments.map((p, i) => (
                <tr
                  key={p.id}
                  onMouseEnter={() => setHoveredRow(p.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                  style={{
                    borderBottom: i < payments.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    background: hoveredRow === p.id ? 'rgba(255,255,255,0.025)' : 'transparent',
                    transition: 'background 0.1s',
                  }}
                >
                  <td style={{ padding: '13px 14px', color: 'var(--text-primary)', fontWeight: 500 }}>
                    {p.phone_number}
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-secondary)' }}>
                    {p.plan_name}
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-primary)', fontWeight: 600 }}>
                    {p.amount_kes.toLocaleString()}
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: 11 }}>
                    {p.mpesa_receipt || '—'}
                  </td>
                  <td style={{ padding: '13px 14px' }}>
                    <StatusBadge status={p.status} />
                  </td>
                  <td style={{ padding: '13px 14px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(p.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary + pagination footer */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 16px', borderTop: '1px solid var(--ink-border)',
          flexWrap: 'wrap', gap: 12,
        }}>
          {/* Left: total completed */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {total > 0 && (
              <>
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
                <span style={{ fontSize: 12, color: '#22c55e', fontWeight: 600 }}>
                  Total completed: KES {totalCompleted.toLocaleString()}
                </span>
              </>
            )}
          </div>

          {/* Right: page buttons */}
          {total > 0 && (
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
          )}
        </div>
      </div>
    </div>
  )
}
