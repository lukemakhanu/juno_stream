import { useEffect, useState } from 'react'

const ADMIN_KEY = 'juno-admin-dev'

// ── Types ─────────────────────────────────────────────────────────────────────

interface DailyPoint { day: string; value: number }
interface PlanRow {
  plan_id: string; plan_name: string; billing_interval: string
  price_kes: number; count: number; revenue_kes: number
}
interface SubReport {
  active_subs: number; trialing_subs: number; past_due_subs: number
  cancelled_subs: number; expired_subs: number
  total_revenue_kes: number; new_subs_in_period: number; cancelled_in_period: number
  by_plan: PlanRow[]; revenue_by_day: DailyPoint[]; new_subs_by_day: DailyPoint[]
}
interface UserReport {
  total_users: number; active_users: number; suspended_users: number
  new_users_in_period: number; registrations_by_day: DailyPoint[]
}

// ── Date-range helpers ────────────────────────────────────────────────────────

type Preset = '7d' | '30d' | '90d' | '1y' | 'all' | 'custom'

function presetRange(p: Preset): { from: Date; to: Date } {
  const to = new Date(); to.setHours(23, 59, 59, 999)
  const from = new Date()
  if (p === '7d')  from.setDate(from.getDate() - 6)
  if (p === '30d') from.setDate(from.getDate() - 29)
  if (p === '90d') from.setDate(from.getDate() - 89)
  if (p === '1y')  from.setFullYear(from.getFullYear() - 1)
  if (p === 'all') from.setFullYear(2020, 0, 1)
  from.setHours(0, 0, 0, 0)
  return { from, to }
}

function toISO(d: Date) { return d.toISOString().slice(0, 10) }
function fmtKES(n: number) {
  if (n >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `KES ${(n / 1_000).toFixed(1)}K`
  return `KES ${n.toLocaleString()}`
}
function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// ── Bar chart (pure SVG, no library) ─────────────────────────────────────────

function BarChart({ data, color, label }: { data: DailyPoint[]; color: string; label: string }) {
  if (!data || data.length === 0) {
    return <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '32px 0', textAlign: 'center' }}>No data for this period</div>
  }
  const max = Math.max(...data.map(d => d.value), 1)
  const H = 120, barW = Math.max(6, Math.min(32, Math.floor(560 / data.length) - 3))
  const gap = Math.max(2, barW / 4)
  const totalW = data.length * (barW + gap) - gap
  const showEvery = Math.ceil(data.length / 8)

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${Math.max(totalW + 20, 400)} ${H + 36}`} style={{ width: '100%', minWidth: 320, display: 'block' }}>
        {/* Grid lines */}
        {[0.25, 0.5, 0.75, 1].map(f => (
          <line key={f} x1={0} y1={H * (1 - f)} x2={totalW + 20} y2={H * (1 - f)}
            stroke="rgba(255,255,255,0.05)" strokeWidth={1} />
        ))}
        {data.map((d, i) => {
          const h = Math.max(3, (d.value / max) * H)
          const x = i * (barW + gap)
          return (
            <g key={d.day}>
              <rect x={x} y={H - h} width={barW} height={h} rx={3} fill={color} opacity={0.85}>
                <title>{d.day}: {d.value.toLocaleString()} {label}</title>
              </rect>
              {i % showEvery === 0 && (
                <text x={x + barW / 2} y={H + 16} textAnchor="middle"
                  fontSize={9} fill="rgba(255,255,255,0.35)">
                  {fmtDate(d.day)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ── Donut chart ───────────────────────────────────────────────────────────────

function Donut({ slices }: { slices: { label: string; value: number; color: string }[] }) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  if (total === 0) return <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No data</div>
  const R = 50, r = 30, cx = 60, cy = 60
  let angle = -Math.PI / 2
  const paths: JSX.Element[] = []
  slices.forEach(({ label, value, color }) => {
    if (value === 0) return
    const sweep = (value / total) * 2 * Math.PI
    const x1 = cx + R * Math.cos(angle), y1 = cy + R * Math.sin(angle)
    const x2 = cx + R * Math.cos(angle + sweep), y2 = cy + R * Math.sin(angle + sweep)
    const ix1 = cx + r * Math.cos(angle), iy1 = cy + r * Math.sin(angle)
    const ix2 = cx + r * Math.cos(angle + sweep), iy2 = cy + r * Math.sin(angle + sweep)
    const large = sweep > Math.PI ? 1 : 0
    paths.push(
      <path key={label} d={`M${x1},${y1} A${R},${R} 0 ${large},1 ${x2},${y2} L${ix2},${iy2} A${r},${r} 0 ${large},0 ${ix1},${iy1} Z`}
        fill={color} opacity={0.9}>
        <title>{label}: {value}</title>
      </path>
    )
    angle += sweep
  })
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
      <svg viewBox="0 0 120 120" style={{ width: 100, flexShrink: 0 }}>
        {paths}
        <text x={cx} y={cy + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="white">{total}</text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {slices.filter(s => s.value > 0).map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color, flexShrink: 0 }} />
            <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
            <span style={{ color: 'var(--text-muted)', marginLeft: 'auto', paddingLeft: 12 }}>{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── KPI card ──────────────────────────────────────────────────────────────────

function KpiCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: string }) {
  return (
    <div style={{
      background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
      borderRadius: 12, padding: '20px 22px',
      borderTop: accent ? `3px solid ${accent}` : '1px solid var(--ink-border)',
    }}>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10 }}>{label}</p>
      <p className="serif" style={{ fontSize: 32, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</p>
      {sub && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>{sub}</p>}
    </div>
  )
}

// ── Section card ──────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--ink-lift)', border: '1px solid var(--ink-border)', borderRadius: 12, padding: '22px 24px' }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 20, letterSpacing: '0.02em' }}>{title}</h3>
      {children}
    </div>
  )
}

// ── CSV export ────────────────────────────────────────────────────────────────

function csvRow(...cells: (string | number)[]): string {
  return cells.map(c => {
    const s = String(c ?? '')
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
  }).join(',')
}

function generateCSV(
  fromStr: string,
  toStr: string,
  subs: SubReport,
  users: UserReport,
): string {
  const rows: string[] = []

  // Header
  rows.push(csvRow('Juno Stage Report', `${fromStr} to ${toStr}`))
  rows.push('')

  // KPI Summary
  rows.push(csvRow('KPI Summary'))
  rows.push(csvRow('Metric', 'Value'))
  rows.push(csvRow('Total Revenue (KES)', subs.total_revenue_kes))
  rows.push(csvRow('Active Subscriptions', subs.active_subs))
  rows.push(csvRow('New Subs in Period', subs.new_subs_in_period))
  rows.push(csvRow('Total Users', users.total_users))
  rows.push(csvRow('New Users', users.new_users_in_period))
  rows.push(csvRow('Suspended Accounts', users.suspended_users))
  rows.push('')

  // Subscriptions by Plan
  rows.push(csvRow('Subscriptions by Plan'))
  rows.push(csvRow('Plan Name', 'Billing Interval', 'Subscribers', 'Revenue KES'))
  for (const p of subs.by_plan ?? []) {
    rows.push(csvRow(p.plan_name, p.billing_interval, p.count, p.revenue_kes))
  }
  rows.push('')

  // Revenue by Day
  rows.push(csvRow('Revenue by Day'))
  rows.push(csvRow('Day', 'Revenue KES'))
  for (const d of subs.revenue_by_day ?? []) {
    rows.push(csvRow(d.day, d.value))
  }
  rows.push('')

  // Registrations by Day
  rows.push(csvRow('Registrations by Day'))
  rows.push(csvRow('Day', 'Count'))
  for (const d of users.registrations_by_day ?? []) {
    rows.push(csvRow(d.day, d.value))
  }

  return rows.join('\n')
}

function downloadCSV(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

// ── Main component ────────────────────────────────────────────────────────────

export function AdminReports() {
  const [preset, setPreset] = useState<Preset>('30d')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [subs, setSubs] = useState<SubReport | null>(null)
  const [users, setUsers] = useState<UserReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { from, to } = preset === 'custom'
    ? { from: customFrom ? new Date(customFrom) : new Date(), to: customTo ? new Date(customTo) : new Date() }
    : presetRange(preset)

  const load = async () => {
    if (preset === 'custom' && (!customFrom || !customTo)) return
    setLoading(true); setError('')
    const fromStr = toISO(from)
    const toStr = toISO(to)
    try {
      const [subsRes, usersRes] = await Promise.all([
        fetch(`/svc/subscription/v1/admin/reports?from=${fromStr}&to=${toStr}`, { headers: { 'X-Admin-Key': ADMIN_KEY } }),
        fetch(`/auth/admin/reports?from=${fromStr}&to=${toStr}`, { headers: { 'X-Admin-Key': ADMIN_KEY } }),
      ])
      if (!subsRes.ok || !usersRes.ok) { setError('Failed to load reports'); return }
      setSubs(await subsRes.json())
      setUsers(await usersRes.json())
    } catch {
      setError('Failed to reach services')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [preset, customFrom, customTo])

  const presets: { key: Preset; label: string }[] = [
    { key: '7d', label: '7 days' },
    { key: '30d', label: '30 days' },
    { key: '90d', label: '90 days' },
    { key: '1y', label: '1 year' },
    { key: 'all', label: 'All time' },
    { key: 'custom', label: 'Custom' },
  ]

  const planColors = ['#d4af37', '#a78bfa', '#34d399', '#60a5fa', '#f87171']
  const maxPlanRev = subs ? Math.max(...(subs.by_plan ?? []).map(p => p.revenue_kes), 1) : 1

  return (
    <div style={{ padding: '32px 32px 72px' }}>
      {/* Header + range controls */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="serif" style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Reports</h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {preset !== 'custom'
              ? `${toISO(from)} → ${toISO(to)}`
              : 'Select a custom range below'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          {/* Preset pills + Export CSV */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
            {presets.map(p => (
              <button key={p.key} onClick={() => setPreset(p.key)}
                style={{
                  padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                  background: preset === p.key ? 'var(--gold)' : 'var(--ink-lift)',
                  color: preset === p.key ? '#000' : 'var(--text-secondary)',
                  border: `1px solid ${preset === p.key ? 'var(--gold)' : 'var(--ink-border)'}`,
                  transition: 'all 0.15s',
                }}>
                {p.label}
              </button>
            ))}
            {subs && users && (
              <button
                onClick={() => {
                  const fromStr = toISO(from)
                  const toStr = toISO(to)
                  const csv = generateCSV(fromStr, toStr, subs, users)
                  downloadCSV(csv, `juno-report-${fromStr}-${toStr}.csv`)
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  background: 'rgba(212,175,55,0.12)',
                  color: 'var(--gold)',
                  border: '1px solid var(--gold)',
                  transition: 'all 0.15s',
                  marginLeft: 4,
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(212,175,55,0.22)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(212,175,55,0.12)' }}
              >
                <DownloadIcon /> Export CSV
              </button>
            )}
          </div>
          {/* Custom range inputs */}
          {preset === 'custom' && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)}
                style={inputStyle} max={customTo || undefined} />
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>→</span>
              <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)}
                style={inputStyle} min={customFrom || undefined} />
            </div>
          )}
        </div>
      </div>

      {error && (
        <div style={{ padding: '14px 18px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, color: '#ef4444', fontSize: 13, marginBottom: 24 }}>
          {error}
        </div>
      )}

      {loading && !subs && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 16, marginBottom: 32 }}>
          {[...Array(6)].map((_, i) => <div key={i} style={{ height: 100, borderRadius: 12, background: 'var(--ink-lift)', opacity: 0.5 }} />)}
        </div>
      )}

      {subs && users && (
        <>
          {/* ── KPI row ─────────────────────────────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 16, marginBottom: 32 }}>
            <KpiCard label="Total Revenue" value={fmtKES(subs.total_revenue_kes)} sub="Active subscriptions" accent="#d4af37" />
            <KpiCard label="Active Subscriptions" value={subs.active_subs.toLocaleString()} sub={`${subs.trialing_subs} trialing`} accent="#34d399" />
            <KpiCard label="New Subs (period)" value={subs.new_subs_in_period.toLocaleString()} sub={`${subs.cancelled_in_period} cancelled`} accent="#60a5fa" />
            <KpiCard label="Total Users" value={users.total_users.toLocaleString()} sub={`${users.new_users_in_period} new this period`} accent="#a78bfa" />
            <KpiCard label="Active Users" value={users.active_users.toLocaleString()} accent="#34d399" />
            <KpiCard label="Suspended Accounts" value={users.suspended_users.toLocaleString()} accent="#f87171" />
          </div>

          {/* ── Revenue + new subs chart row ─────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <Section title="Revenue by Day (KES)">
              <BarChart data={subs.revenue_by_day} color="#d4af37" label="KES" />
            </Section>
            <Section title="New Subscriptions by Day">
              <BarChart data={subs.new_subs_by_day} color="#34d399" label="subscriptions" />
            </Section>
          </div>

          {/* ── User registrations chart ─────────────────────────────── */}
          <div style={{ marginBottom: 16 }}>
            <Section title="User Registrations by Day">
              <BarChart data={users.registrations_by_day} color="#a78bfa" label="registrations" />
            </Section>
          </div>

          {/* ── Plan breakdown + subscription status row ──────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 16 }}>
            <Section title="Revenue by Plan (Active Subscriptions)">
              {(subs.by_plan ?? []).length === 0
                ? <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No active subscriptions</p>
                : (subs.by_plan ?? []).map((p, i) => (
                  <div key={p.plan_id} style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 2, background: planColors[i % planColors.length], flexShrink: 0 }} />
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{p.plan_name}</span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{p.billing_interval}</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>{fmtKES(p.revenue_kes)}</span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>{p.count} sub{p.count !== 1 ? 's' : ''}</span>
                      </div>
                    </div>
                    <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.06)' }}>
                      <div style={{ height: '100%', borderRadius: 3, background: planColors[i % planColors.length], width: `${(p.revenue_kes / maxPlanRev) * 100}%`, transition: 'width 0.4s' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 3 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>KES {p.price_kes.toLocaleString()} / {p.billing_interval.replace('_', ' ')}</span>
                    </div>
                  </div>
                ))}
            </Section>

            <Section title="Subscription Status">
              <Donut slices={[
                { label: 'Active',    value: subs.active_subs,    color: '#34d399' },
                { label: 'Trialing',  value: subs.trialing_subs,  color: '#60a5fa' },
                { label: 'Past due',  value: subs.past_due_subs,  color: '#f59e0b' },
                { label: 'Cancelled', value: subs.cancelled_subs, color: '#f87171' },
                { label: 'Expired',   value: subs.expired_subs,   color: '#6b7280' },
              ]} />
            </Section>
          </div>

          {/* ── Period summary ────────────────────────────────────────── */}
          <Section title={`Period Summary  ·  ${toISO(from)}  →  ${toISO(to)}`}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 20 }}>
              {[
                { label: 'New subscriptions', value: subs.new_subs_in_period },
                { label: 'Cancellations', value: subs.cancelled_in_period },
                { label: 'New users', value: users.new_users_in_period },
                { label: 'Net subscription change', value: subs.new_subs_in_period - subs.cancelled_in_period },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 6 }}>{label}</p>
                  <p className="serif" style={{ fontSize: 28, fontWeight: 700, color: value < 0 ? '#f87171' : 'var(--text-primary)' }}>{value >= 0 ? '+' : ''}{value}</p>
                </div>
              ))}
            </div>
          </Section>
        </>
      )}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  padding: '7px 10px', background: 'var(--ink-lift)',
  border: '1px solid var(--ink-border)', borderRadius: 7,
  color: 'var(--text-primary)', fontSize: 13,
  colorScheme: 'dark',
}

function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7,10 12,15 17,10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  )
}
