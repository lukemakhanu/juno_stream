import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { contentApi, type ProgressItem } from '../api/content'
import { useAuth } from '../context/AuthContext'

export function History() {
  const { user, getToken } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<ProgressItem[]>([])
  const [loading, setLoading] = useState(true)
  const [noSub, setNoSub] = useState(false)

  useEffect(() => {
    const load = async () => {
      const token = await getToken()
      if (!token) { navigate('/login', { state: { from: '/history' } }); return }
      try {
        const res = await contentApi.listProgress(token, { all: true, limit: 100 })
        setItems(res.items ?? [])
      } catch (e) {
        if (e instanceof Error && e.message.includes('403')) setNoSub(true)
      } finally { setLoading(false) }
    }
    load()
  }, [getToken, navigate])

  if (!user) return null

  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', paddingTop: 'calc(var(--nav-h) + 48px)', paddingBottom: 80 }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 24px' }}>
        <div style={{ marginBottom: 36 }}>
          <h1 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
            Watch History
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>
            Everything you've watched — in-progress and completed.
          </p>
        </div>

        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ height: 88, borderRadius: 10, background: 'var(--ink-lift)', animation: 'shimmer 1.4s ease-in-out infinite' }} />
            ))}
          </div>
        )}

        {!loading && noSub && (
          <div style={{ textAlign: 'center', padding: '64px 0' }}>
            <p className="serif" style={{ fontSize: 22, color: 'var(--text-muted)', marginBottom: 16 }}>Subscription required</p>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 24 }}>Subscribe to start watching and tracking your history.</p>
            <Link to="/subscribe" style={{
              display: 'inline-block', padding: '11px 28px',
              background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
              color: '#0a0a0f', borderRadius: 6, textDecoration: 'none',
              fontSize: 14, fontWeight: 700,
            }}>
              Choose a plan
            </Link>
          </div>
        )}

        {!loading && !noSub && items.length === 0 && (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <div style={{ fontSize: 48, marginBottom: 20 }}>🎭</div>
            <p className="serif" style={{ fontSize: 22, color: 'var(--text-muted)', marginBottom: 12 }}>Nothing watched yet</p>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 24 }}>
              Start watching a show and your history will appear here.
            </p>
            <Link to="/browse" style={{
              display: 'inline-block', padding: '11px 28px',
              background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
              color: '#0a0a0f', borderRadius: 6, textDecoration: 'none',
              fontSize: 14, fontWeight: 700,
            }}>
              Browse shows
            </Link>
          </div>
        )}

        {!loading && items.length > 0 && (
          <>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
              {items.length} {items.length === 1 ? 'episode' : 'episodes'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {items.map(item => (
                <HistoryRow key={item.EpisodeID} item={item} onPlay={() => navigate(`/watch/${item.EpisodeID}`)} />
              ))}
            </div>
          </>
        )}
      </div>

      <style>{`
        @keyframes shimmer {
          0%, 100% { opacity: 0.5; }
          50%       { opacity: 1; }
        }
      `}</style>
    </div>
  )
}

function HistoryRow({ item, onPlay }: { item: ProgressItem; onPlay: () => void }) {
  const completed = item.ProgressPct >= 95
  const pct = Math.min(item.ProgressPct, 100)
  const mins = item.DurationSecs > 0 ? Math.round(item.DurationSecs / 60) : 0
  const remaining = item.DurationSecs > 0 && !completed
    ? Math.round((item.DurationSecs - item.PositionSecs) / 60)
    : 0

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: 16,
        background: 'var(--ink-mid)', border: '1px solid var(--ink-border)',
        borderRadius: 10, padding: '14px 16px',
        transition: 'border-color 0.2s',
        position: 'relative', overflow: 'hidden',
      }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(212,175,55,0.2)' }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--ink-border)' }}
    >
      {/* Thumbnail */}
      <div style={{
        width: 90, height: 60, borderRadius: 6, overflow: 'hidden',
        background: 'var(--ink-lift)', flexShrink: 0, position: 'relative',
      }}>
        {item.ThumbnailURL ? (
          <img src={item.ThumbnailURL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 22, opacity: 0.4 }}>🎬</span>
          </div>
        )}
        {/* Progress bar on thumbnail */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(0,0,0,0.5)' }}>
          <div style={{ height: '100%', width: `${pct}%`, background: completed ? '#81c784' : 'var(--gold)', borderRadius: 1 }} />
        </div>
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link
          to={`/shows/${item.ShowID}`}
          style={{ fontSize: 13, fontWeight: 600, color: 'var(--gold)', textDecoration: 'none', letterSpacing: '0.02em', display: 'block', marginBottom: 2 }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.textDecoration = 'underline' }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.textDecoration = 'none' }}
        >
          {item.ShowTitle}
        </Link>
        <p style={{ fontSize: 14, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 3 }}>
          <span style={{ color: 'var(--text-muted)', fontSize: 12, marginRight: 6 }}>
            S{item.SeasonNumber} E{item.EpisodeNum}
          </span>
          {item.EpisodeTitle}
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {completed ? (
            <span style={{
              fontSize: 11, fontWeight: 600, color: '#81c784',
              background: 'rgba(129,200,132,0.1)', border: '1px solid rgba(129,200,132,0.3)',
              padding: '1px 7px', borderRadius: 10, letterSpacing: '0.06em', textTransform: 'uppercase',
            }}>
              Completed
            </span>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {pct}% · {remaining > 0 ? `${remaining}m left` : `${mins}m`}
            </span>
          )}
        </div>
      </div>

      {/* Resume / replay button */}
      <button
        onClick={onPlay}
        style={{
          flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6,
          padding: '8px 16px', borderRadius: 6, fontSize: 13, fontWeight: 600,
          background: completed ? 'rgba(244,240,232,0.06)' : 'rgba(212,175,55,0.1)',
          border: completed ? '1px solid var(--ink-border)' : '1px solid rgba(212,175,55,0.3)',
          color: completed ? 'var(--text-secondary)' : 'var(--gold)',
          cursor: 'pointer', transition: 'all 0.15s',
          letterSpacing: '0.04em',
        }}
        onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.background = completed ? 'rgba(244,240,232,0.1)' : 'rgba(212,175,55,0.18)' }}
        onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.background = completed ? 'rgba(244,240,232,0.06)' : 'rgba(212,175,55,0.1)' }}
      >
        <PlayIcon />
        {completed ? 'Watch again' : 'Resume'}
      </button>
    </div>
  )
}

function PlayIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5,3 19,12 5,21" />
    </svg>
  )
}
