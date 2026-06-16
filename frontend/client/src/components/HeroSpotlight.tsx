import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ShowSummary } from '../api/content'

interface Props {
  shows: ShowSummary[]
}

export function HeroSpotlight({ shows }: Props) {
  const [active, setActive] = useState(0)
  const [fading, setFading] = useState(false)

  useEffect(() => {
    if (shows.length <= 1) return
    const id = setInterval(() => {
      setFading(true)
      setTimeout(() => {
        setActive(i => (i + 1) % shows.length)
        setFading(false)
      }, 400)
    }, 7000)
    return () => clearInterval(id)
  }, [shows.length])

  if (!shows.length) return null
  const s = shows[active]

  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        height: '100svh',
        minHeight: 600,
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
      }}
    >
      {/* Banner background */}
      <div
        key={s.ID}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: s.BannerURL ? `url(${s.BannerURL})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center 20%',
          transition: 'opacity 0.6s var(--ease-theatre)',
          opacity: fading ? 0 : 1,
          backgroundColor: 'var(--ink-mid)',
        }}
      />

      {/* Layered gradients for depth */}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to right, rgba(10,10,15,0.92) 30%, rgba(10,10,15,0.4) 65%, rgba(10,10,15,0.15) 100%)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(10,10,15,1) 0%, transparent 35%)' }} />
      <div className="spotlight-bg" style={{ position: 'absolute', inset: 0 }} />

      {/* Poster — right side, portrait */}
      {s.PosterURL && (
        <div
          style={{
            position: 'absolute',
            right: '6vw',
            top: '50%',
            transform: `translateY(-50%) scale(${fading ? 0.96 : 1})`,
            transition: 'opacity 0.5s, transform 0.5s var(--ease-theatre)',
            opacity: fading ? 0 : 1,
            width: 'clamp(160px, 18vw, 280px)',
            aspectRatio: '2/3',
            borderRadius: 10,
            overflow: 'hidden',
            boxShadow: '0 0 60px rgba(212,175,55,0.15), 0 30px 80px rgba(0,0,0,0.7)',
            border: '1px solid rgba(212,175,55,0.2)',
          }}
        >
          <img src={s.PosterURL} alt={s.Title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      )}

      {/* Info — left side */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          maxWidth: 580,
          padding: '0 6vw',
          opacity: fading ? 0 : 1,
          transform: fading ? 'translateY(12px)' : 'translateY(0)',
          transition: 'opacity 0.45s var(--ease-theatre), transform 0.45s var(--ease-theatre)',
        }}
      >
        {/* Genre tags */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          {s.Genres?.slice(0, 3).map(g => (
            <span
              key={g}
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                padding: '3px 10px',
                borderRadius: 2,
                border: '1px solid rgba(212,175,55,0.35)',
                color: 'var(--gold)',
              }}
            >
              {g}
            </span>
          ))}
          <span style={{ fontSize: 11, color: 'var(--text-muted)', alignSelf: 'center' }}>
            {s.Year} · {s.AgeRating}
          </span>
        </div>

        {/* Title */}
        <h1
          className="serif"
          style={{
            fontSize: 'clamp(32px, 5vw, 68px)',
            fontWeight: 700,
            lineHeight: 1.05,
            color: 'var(--text-primary)',
            marginBottom: 16,
            letterSpacing: '-0.01em',
          }}
        >
          {s.Title}
        </h1>

        {/* Tagline */}
        {s.Tagline && (
          <p
            style={{
              fontSize: 'clamp(14px, 1.6vw, 18px)',
              color: 'var(--text-secondary)',
              fontStyle: 'italic',
              marginBottom: 20,
              maxWidth: 460,
              lineHeight: 1.55,
            }}
          >
            "{s.Tagline}"
          </p>
        )}

        {/* Episode count */}
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 32, letterSpacing: '0.05em' }}>
          {s.EpisodeCount} {s.EpisodeCount === 1 ? 'episode' : 'episodes'} available
        </p>

        {/* CTAs */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link
            to={`/shows/${s.ID}`}
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '12px 28px',
              borderRadius: 4,
              background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
              color: '#0a0a0f',
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: '0.06em',
              transition: 'transform 0.15s, box-shadow 0.15s',
            }}
            onMouseEnter={e => {
              const el = e.currentTarget as HTMLElement
              el.style.transform = 'translateY(-1px)'
              el.style.boxShadow = '0 8px 30px rgba(212,175,55,0.4)'
            }}
            onMouseLeave={e => {
              const el = e.currentTarget as HTMLElement
              el.style.transform = 'translateY(0)'
              el.style.boxShadow = 'none'
            }}
          >
            <PlayIcon /> Watch Now
          </Link>
          <Link
            to={`/shows/${s.ID}`}
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '12px 28px',
              borderRadius: 4,
              background: 'rgba(244,240,232,0.1)',
              backdropFilter: 'blur(8px)',
              color: 'var(--text-primary)',
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: '0.04em',
              border: '1px solid rgba(244,240,232,0.15)',
              transition: 'background 0.2s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(244,240,232,0.18)' }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(244,240,232,0.1)' }}
          >
            More Info
          </Link>
        </div>
      </div>

      {/* Carousel dots */}
      {shows.length > 1 && (
        <div
          style={{
            position: 'absolute',
            bottom: 32,
            left: '6vw',
            display: 'flex',
            gap: 8,
            zIndex: 3,
          }}
        >
          {shows.map((_, i) => (
            <button
              key={i}
              onClick={() => { setFading(true); setTimeout(() => { setActive(i); setFading(false) }, 300) }}
              style={{
                width: i === active ? 24 : 6,
                height: 6,
                borderRadius: 3,
                background: i === active ? 'var(--gold)' : 'rgba(212,175,55,0.3)',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
                transition: 'width 0.3s var(--ease-theatre), background 0.3s',
              }}
              aria-label={`Show ${i + 1}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5,3 19,12 5,21" />
    </svg>
  )
}
