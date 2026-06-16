import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ShowSummary } from '../api/content'

interface Props {
  show: ShowSummary
}

export function ShowCard({ show }: Props) {
  const [hovered, setHovered] = useState(false)

  return (
    <Link
      to={`/shows/${show.ID}`}
      style={{ textDecoration: 'none', display: 'block' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        style={{
          position: 'relative',
          aspectRatio: '2/3',
          borderRadius: 8,
          overflow: 'hidden',
          background: 'var(--ink-lift)',
          cursor: 'pointer',
          transform: hovered ? 'translateY(-6px) scale(1.02)' : 'translateY(0) scale(1)',
          transition: 'transform 0.3s var(--ease-theatre), box-shadow 0.3s var(--ease-theatre)',
          boxShadow: hovered
            ? '0 0 0 1.5px var(--gold), 0 20px 60px rgba(0,0,0,0.7), 0 0 40px rgba(212,175,55,0.18)'
            : '0 4px 20px rgba(0,0,0,0.4)',
        }}
      >
        {/* Poster image */}
        {show.PosterURL ? (
          <img
            src={show.PosterURL}
            alt={show.Title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            loading="lazy"
          />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, var(--ink-lift), var(--ink-mid))' }}>
            <span className="serif" style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '0 12px' }}>{show.Title}</span>
          </div>
        )}

        {/* Hover overlay — slides up */}
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: '24px 14px 14px',
            background: 'linear-gradient(to top, rgba(10,10,15,0.98) 0%, rgba(10,10,15,0.7) 60%, transparent 100%)',
            transform: hovered ? 'translateY(0)' : 'translateY(60%)',
            transition: 'transform 0.35s var(--ease-theatre)',
          }}
        >
          <p style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            {show.Genres?.[0] ?? ''}
          </p>
          <h3
            className="serif"
            style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4, lineHeight: 1.2 }}
          >
            {show.Title}
          </h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {show.Year} · {show.EpisodeCount} ep
          </p>
        </div>

        {/* Age rating badge */}
        {show.AgeRating && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: '0.06em',
              padding: '2px 6px',
              borderRadius: 2,
              background: 'rgba(10,10,15,0.7)',
              border: '1px solid var(--ink-border)',
              color: 'var(--text-secondary)',
              backdropFilter: 'blur(4px)',
            }}
          >
            {show.AgeRating}
          </div>
        )}
      </div>
    </Link>
  )
}
