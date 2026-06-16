import { useEffect, useState } from 'react'
import { contentApi, type AnalyticsStats } from '../../api/content'

const ADMIN_KEY = 'juno-admin-dev'

// ── Broadcast section ────────────────────────────────────────────────────────

function BroadcastSection() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const handleSend = async () => {
    if (!title.trim() || !message.trim()) return
    setSending(true)
    setFeedback(null)
    try {
      const res = await fetch('/v1/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_KEY },
        body: JSON.stringify({ title: title.trim(), message: message.trim() }),
      })
      if (res.ok) {
        setFeedback({ ok: true, text: 'Broadcast sent to all connected users.' })
        setTitle('')
        setMessage('')
      } else {
        const data = await res.json().catch(() => ({}))
        setFeedback({ ok: false, text: data.error ?? `Failed (HTTP ${res.status})` })
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error — could not reach service.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div style={{
      background: 'var(--ink-mid)', border: '1px solid var(--ink-border)',
      borderRadius: 10, padding: '24px 28px', marginTop: 40,
    }}>
      <h2 className="serif" style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
        Broadcast Notification
      </h2>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>
        ⚠ This will appear as a notification bell alert for all connected users.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
        <div>
          <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 6 }}>
            Title <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Notification title…"
            maxLength={100}
            style={{
              width: '100%', padding: '9px 12px',
              background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
              borderRadius: 8, color: 'var(--text-primary)', fontSize: 13,
              outline: 'none', boxSizing: 'border-box',
            }}
            onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
            onBlur={e => (e.target.style.borderColor = 'var(--ink-border)')}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 6 }}>
            Message <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <textarea
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder="Notification message…"
            rows={4}
            maxLength={500}
            style={{
              width: '100%', padding: '9px 12px',
              background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
              borderRadius: 8, color: 'var(--text-primary)', fontSize: 13,
              outline: 'none', boxSizing: 'border-box', resize: 'vertical',
              fontFamily: 'inherit',
            }}
            onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
            onBlur={e => (e.target.style.borderColor = 'var(--ink-border)')}
          />
        </div>

        {feedback && (
          <div style={{
            padding: '10px 14px', borderRadius: 8, fontSize: 13,
            background: feedback.ok ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
            border: `1px solid ${feedback.ok ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`,
            color: feedback.ok ? '#22c55e' : '#ef4444',
          }}>
            {feedback.text}
          </div>
        )}

        <div>
          <button
            onClick={handleSend}
            disabled={sending || !title.trim() || !message.trim()}
            style={{
              padding: '10px 24px',
              background: sending || !title.trim() || !message.trim() ? 'rgba(212,175,55,0.3)' : 'var(--gold)',
              border: 'none', borderRadius: 8,
              color: sending || !title.trim() || !message.trim() ? 'rgba(0,0,0,0.5)' : '#000',
              fontSize: 13, fontWeight: 700, cursor: sending || !title.trim() || !message.trim() ? 'default' : 'pointer',
              transition: 'background 0.15s',
            }}
          >
            {sending ? 'Sending…' : 'Send to all users'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function AdminOverview() {
  const [stats, setStats] = useState<AnalyticsStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    contentApi.getAnalytics(ADMIN_KEY)
      .then(s => setStats(s))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingState />
  if (error || !stats) return (
    <div style={{ padding: 40, color: 'var(--text-muted)' }}>
      Failed to load analytics. Check admin key and content service.
    </div>
  )

  return (
    <div style={{ padding: 'clamp(24px, 4vw, 48px)' }}>
      <h1 className="serif" style={{ fontSize: 28, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Overview</h1>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 40 }}>Platform analytics</p>

      {/* Stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16, marginBottom: 48 }}>
        <StatCard label="Published Shows" value={stats.published_shows} />
        <StatCard label="Ready Episodes" value={stats.ready_episodes} />
        <StatCard label="Unique Viewers" value={stats.unique_viewers} />
        <StatCard label="Total Views" value={stats.total_views} />
      </div>

      {/* Top shows table */}
      {stats.top_shows.length > 0 && (
        <div>
          <h2 className="serif" style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16 }}>Top Shows</h2>
          <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--ink-border)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--ink-mid)' }}>
                  {['Show', 'Views', 'Avg Completion'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.top_shows.map((s, i) => (
                  <tr
                    key={s.show_id}
                    style={{ borderTop: '1px solid var(--ink-border)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}
                  >
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {s.poster_url && (
                          <img src={s.poster_url} alt="" style={{ width: 36, height: 54, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                        )}
                        <span style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500 }}>{s.title}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 14, color: 'var(--text-secondary)' }}>{s.view_count.toLocaleString()}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ flex: 1, maxWidth: 120, height: 4, borderRadius: 2, background: 'var(--ink-border)' }}>
                          <div style={{ height: '100%', width: `${Math.min(s.avg_completion_pct, 100)}%`, background: 'var(--gold)', borderRadius: 2 }} />
                        </div>
                        <span style={{ fontSize: 13, color: 'var(--text-muted)', flexShrink: 0 }}>{Math.round(s.avg_completion_pct)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <BroadcastSection />
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div style={{
      background: 'var(--ink-mid)', border: '1px solid var(--ink-border)',
      borderRadius: 10, padding: '20px 24px',
    }}>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10 }}>{label}</p>
      <p className="serif" style={{ fontSize: 36, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{value.toLocaleString()}</p>
    </div>
  )
}

function LoadingState() {
  return (
    <div style={{ padding: 'clamp(24px, 4vw, 48px)' }}>
      <div style={{ height: 36, width: 180, borderRadius: 6, background: 'var(--ink-lift)', marginBottom: 40 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 48 }}>
        {[...Array(4)].map((_, i) => (
          <div key={i} style={{ height: 100, borderRadius: 10, background: 'var(--ink-lift)' }} />
        ))}
      </div>
    </div>
  )
}
