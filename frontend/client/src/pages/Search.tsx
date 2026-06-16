import { useEffect, useRef, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { ShowCard } from '../components/ShowCard'
import type { ShowSummary } from '../api/content'

export function Search() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const query = searchParams.get('q') ?? ''
  const [inputValue, setInputValue] = useState(query)
  const [shows, setShows] = useState<ShowSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [fetched, setFetched] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Sync input when URL param changes externally
  useEffect(() => {
    setInputValue(query)
  }, [query])

  useEffect(() => {
    if (!query.trim()) {
      setShows([])
      setFetched(false)
      return
    }

    setLoading(true)
    setFetched(false)

    fetch(`/v1/browse?q=${encodeURIComponent(query.trim())}&limit=40`)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<{ shows: ShowSummary[] }>
      })
      .then(data => {
        setShows(data.shows ?? [])
      })
      .catch(() => {
        setShows([])
      })
      .finally(() => {
        setLoading(false)
        setFetched(true)
      })
  }, [query])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = inputValue.trim()
    if (q) {
      setSearchParams({ q })
    }
  }

  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', paddingTop: 'calc(var(--nav-h) + 40px)' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 6vw 72px' }}>

        {/* Search bar */}
        <form onSubmit={handleSubmit} style={{ marginBottom: 36 }}>
          <div style={{ position: 'relative', maxWidth: 560 }}>
            <div style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }}>
              <SearchIcon />
            </div>
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              placeholder="Search shows, cast, director…"
              autoFocus
              style={{
                width: '100%',
                padding: '14px 48px 14px 48px',
                background: 'var(--ink-lift)',
                border: '1px solid var(--ink-border)',
                borderRadius: 10,
                color: 'var(--text-primary)',
                fontSize: 16,
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'border-color 0.2s',
              }}
              onFocus={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(212,175,55,0.4)' }}
              onBlur={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--ink-border)' }}
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => {
                  setInputValue('')
                  setSearchParams({})
                  inputRef.current?.focus()
                }}
                style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 4 }}
              >
                ✕
              </button>
            )}
          </div>
        </form>

        {/* Status line */}
        {!loading && fetched && query.trim() && (
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 24 }}>
            {shows.length > 0
              ? <>{shows.length} result{shows.length !== 1 ? 's' : ''} for <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>"{query}"</span></>
              : null
            }
          </p>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 'clamp(10px, 1.5vw, 18px)',
          }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                style={{
                  aspectRatio: '2/3',
                  borderRadius: 8,
                  background: 'var(--ink-lift)',
                  animation: 'shimmer 1.5s ease-in-out infinite',
                }}
              />
            ))}
            <style>{`
              @keyframes shimmer {
                0%, 100% { opacity: 0.4; }
                50% { opacity: 0.7; }
              }
              @media (max-width: 1024px) {
                .search-grid { grid-template-columns: repeat(3, 1fr) !important; }
              }
              @media (max-width: 640px) {
                .search-grid { grid-template-columns: repeat(2, 1fr) !important; }
              }
            `}</style>
          </div>
        )}

        {/* Empty state */}
        {!loading && fetched && shows.length === 0 && query.trim() && (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p className="serif" style={{ fontSize: 26, color: 'var(--text-muted)', marginBottom: 12 }}>No results found</p>
            <p style={{ color: 'var(--text-muted)', fontSize: 15 }}>
              No results for <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>"{query}"</span>
            </p>
            <button
              onClick={() => { navigate('/browse'); }}
              style={{ marginTop: 24, padding: '9px 22px', background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}
            >
              Browse all shows
            </button>
          </div>
        )}

        {/* No query prompt */}
        {!loading && !query.trim() && (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p className="serif" style={{ fontSize: 22, color: 'var(--text-muted)' }}>Type something to search</p>
          </div>
        )}

        {/* Results grid */}
        {!loading && shows.length > 0 && (
          <div
            className="search-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 'clamp(10px, 1.5vw, 18px)',
            }}
          >
            {shows.map(s => <ShowCard key={s.ID} show={s} />)}
          </div>
        )}
      </div>
    </div>
  )
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}
