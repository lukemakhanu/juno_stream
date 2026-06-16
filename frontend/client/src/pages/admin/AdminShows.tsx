import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, type AdminShow } from '../../api/admin'

const STATUS_COLOR: Record<string, string> = {
  draft: '#a0a0b8',
  published: '#81c784',
  archived: '#e57373',
}

export function AdminShows() {
  const [shows, setShows] = useState<AdminShow[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'draft' | 'published' | 'archived'>('all')

  useEffect(() => {
    adminApi.listShows()
      .then(r => setShows(r.shows ?? []))
      .finally(() => setLoading(false))
  }, [])

  const filtered = filter === 'all' ? shows : shows.filter(s => s.Status === filter)

  const counts = {
    all: shows.length,
    draft: shows.filter(s => s.Status === 'draft').length,
    published: shows.filter(s => s.Status === 'published').length,
    archived: shows.filter(s => s.Status === 'archived').length,
  }

  return (
    <div style={{ padding: '32px 36px', maxWidth: 1100 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <h1 className="serif" style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Shows</h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{shows.length} total</p>
        </div>
        <Link
          to="/admin/shows/new"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '10px 20px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
            color: '#0a0a0f', borderRadius: 6, textDecoration: 'none',
            fontSize: 14, fontWeight: 700, letterSpacing: '0.04em',
          }}
        >
          + New show
        </Link>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid var(--ink-border)', paddingBottom: 0 }}>
        {(['all', 'published', 'draft', 'archived'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: '8px 16px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: filter === f ? 600 : 400, letterSpacing: '0.03em',
              color: filter === f ? 'var(--gold)' : 'var(--text-secondary)',
              borderBottom: filter === f ? '2px solid var(--gold)' : '2px solid transparent',
              marginBottom: -1, transition: 'color 0.15s',
              textTransform: 'capitalize',
            }}
          >
            {f} <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 4 }}>({counts[f]})</span>
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1,2,3].map(i => <div key={i} style={{ height: 60, background: 'var(--ink-lift)', borderRadius: 8 }} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
          No shows yet. <Link to="/admin/shows/new" style={{ color: 'var(--gold)' }}>Create the first one.</Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map(show => (
            <Link
              key={show.ID}
              to={`/admin/shows/${show.ID}`}
              style={{ textDecoration: 'none' }}
            >
              <div style={{
                display: 'grid',
                gridTemplateColumns: '48px 1fr auto auto auto',
                alignItems: 'center',
                gap: 16,
                padding: '12px 16px',
                background: 'var(--ink-mid)',
                border: '1px solid var(--ink-border)',
                borderRadius: 8,
                transition: 'border-color 0.15s, background 0.15s',
              }}
                onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'rgba(212,175,55,0.25)'; el.style.background = 'var(--ink-lift)' }}
                onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--ink-border)'; el.style.background = 'var(--ink-mid)' }}
              >
                {/* Poster thumbnail */}
                <div style={{ width: 48, height: 64, borderRadius: 4, overflow: 'hidden', background: 'var(--ink-lift)', flexShrink: 0 }}>
                  {show.PosterURL
                    ? <img src={show.PosterURL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🎭</div>
                  }
                </div>

                {/* Title + meta */}
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {show.Title}
                    </p>
                    {show.IsFeatured && (
                      <span style={{ fontSize: 10, color: 'var(--gold)', border: '1px solid rgba(212,175,55,0.4)', padding: '1px 6px', borderRadius: 10, flexShrink: 0 }}>Featured</span>
                    )}
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {show.Genres?.join(', ')} · {show.Year}
                  </p>
                </div>

                {/* Episode count */}
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>{show.EpisodeCount}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>episodes</p>
                </div>

                {/* Status badge */}
                <div style={{ flexShrink: 0 }}>
                  <span style={{
                    fontSize: 11, fontWeight: 600, textTransform: 'capitalize', letterSpacing: '0.06em',
                    color: STATUS_COLOR[show.Status] ?? 'var(--text-muted)',
                    background: `${STATUS_COLOR[show.Status] ?? '#888'}18`,
                    border: `1px solid ${STATUS_COLOR[show.Status] ?? '#888'}44`,
                    padding: '2px 8px', borderRadius: 10,
                  }}>
                    {show.Status}
                  </span>
                </div>

                {/* Arrow */}
                <span style={{ color: 'var(--text-muted)', fontSize: 16, flexShrink: 0 }}>›</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
