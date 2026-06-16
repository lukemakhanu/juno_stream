import { useRef } from 'react'
import { ShowCard } from './ShowCard'
import type { ShowSummary } from '../api/content'

interface Props {
  title: string
  shows: ShowSummary[]
}

export function ShowCarousel({ title, shows }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)

  if (!shows.length) return null

  const scroll = (dir: -1 | 1) => {
    if (!trackRef.current) return
    trackRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }

  return (
    <section style={{ marginBottom: 48 }}>
      {/* Rail header */}
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '0 6vw', marginBottom: 18 }}>
        <h2
          className="serif"
          style={{ fontSize: 'clamp(18px, 2.2vw, 24px)', fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}
        >
          {title}
        </h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <ArrowBtn dir="left" onClick={() => scroll(-1)} />
          <ArrowBtn dir="right" onClick={() => scroll(1)} />
        </div>
      </div>

      {/* Scrollable track with fade edges */}
      <div style={{ position: 'relative' }}>
        <div
          style={{
            position: 'absolute', top: 0, left: 0, bottom: 0, width: '6vw', zIndex: 2, pointerEvents: 'none',
            background: 'linear-gradient(to right, var(--ink) 10%, transparent 100%)',
          }}
        />
        <div
          style={{
            position: 'absolute', top: 0, right: 0, bottom: 0, width: '6vw', zIndex: 2, pointerEvents: 'none',
            background: 'linear-gradient(to left, var(--ink) 10%, transparent 100%)',
          }}
        />

        <div
          ref={trackRef}
          style={{
            display: 'flex',
            gap: 14,
            overflowX: 'auto',
            paddingInline: '6vw',
            paddingBottom: 8,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {shows.map(s => (
            <div
              key={s.ID}
              style={{ flexShrink: 0, width: 'clamp(130px, 14vw, 180px)' }}
            >
              <ShowCard show={s} />
            </div>
          ))}
        </div>
      </div>

      <style>{`div::-webkit-scrollbar { display: none; }`}</style>
    </section>
  )
}

function ArrowBtn({ dir, onClick }: { dir: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: 32,
        height: 32,
        borderRadius: '50%',
        border: '1px solid var(--ink-border)',
        background: 'rgba(28,28,40,0.7)',
        color: 'var(--text-secondary)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'border-color 0.2s, color 0.2s',
      }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLElement
        el.style.borderColor = 'var(--gold-dim)'
        el.style.color = 'var(--gold)'
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLElement
        el.style.borderColor = 'var(--ink-border)'
        el.style.color = 'var(--text-secondary)'
      }}
      aria-label={dir === 'left' ? 'Scroll left' : 'Scroll right'}
    >
      {dir === 'left' ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15,18 9,12 15,6" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9,18 15,12 9,6" />
        </svg>
      )}
    </button>
  )
}
