import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { contentApi, type ShowSummary } from '../api/content'
import { ShowCard } from '../components/ShowCard'

const GENRES = ['All', 'Drama', 'Musical', 'Comedy', 'Thriller', 'Romance', 'Documentary']
const AGE_RATINGS = ['All', 'G', 'PG', 'PG-13', 'R', 'TV-MA', 'TV-14', 'TV-G']
const CURRENT_YEAR = new Date().getFullYear()

const HISTORY_KEY = 'juno_search_history'
const MAX_HISTORY = 8

function getHistory(): string[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') } catch { return [] }
}
function addToHistory(q: string) {
  if (!q.trim()) return
  const prev = getHistory().filter(h => h !== q.trim())
  localStorage.setItem(HISTORY_KEY, JSON.stringify([q.trim(), ...prev].slice(0, MAX_HISTORY)))
}
function clearHistory() {
  localStorage.removeItem(HISTORY_KEY)
}

export function Browse() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [shows, setShows] = useState<ShowSummary[]>([])
  const [genre, setGenre] = useState(searchParams.get('genre') ?? 'All')
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [showType, setShowType] = useState<'' | 'movie' | 'series'>('')
  const [yearFrom, setYearFrom] = useState(0)
  const [yearTo, setYearTo] = useState(0)
  const [ageRating, setAgeRating] = useState('All')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [searchFocused, setSearchFocused] = useState(false)
  const [searchHistory, setSearchHistory] = useState<string[]>(() => getHistory())
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()

  const hasActiveFilters = showType !== '' || yearFrom > 0 || yearTo > 0 || ageRating !== 'All'

  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        if (query.trim()) {
          addToHistory(query.trim())
          setSearchHistory(getHistory())
          const res = await contentApi.search(query)
          setShows(res.shows ?? [])
        } else {
          const res = await contentApi.list({
            genre: genre === 'All' ? undefined : genre,
            showType: showType || undefined,
            yearFrom: yearFrom || undefined,
            yearTo: yearTo || undefined,
            ageRating: ageRating === 'All' ? undefined : ageRating,
            limit: 60,
          })
          setShows(res.shows ?? [])
        }
      } finally {
        setLoading(false)
      }
    }, 300)
    return () => clearTimeout(debounceRef.current)
  }, [query, genre, showType, yearFrom, yearTo, ageRating])

  const updateGenre = (g: string) => {
    setGenre(g)
    setQuery('')
    const params: Record<string, string> = {}
    if (g !== 'All') params.genre = g
    setSearchParams(params)
  }

  const clearFilters = () => {
    setShowType('')
    setYearFrom(0)
    setYearTo(0)
    setAgeRating('All')
  }

  const showHistoryDropdown = searchFocused && !query && searchHistory.length > 0

  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', paddingTop: 'calc(var(--nav-h) + 32px)' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 6vw' }}>
        {/* Page title */}
        <div style={{ marginBottom: 32 }}>
          <h1 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 48px)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
            The Repertoire
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 15 }}>
            Every show in our archive. Search, filter, discover.
          </p>
        </div>

        {/* Search bar + filter toggle */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 28 }}>
          {/* Search */}
          <div style={{ position: 'relative', flex: 1, maxWidth: 480 }}>
            <div style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }}>
              <SearchIcon />
            </div>
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setSearchParams(e.target.value ? { q: e.target.value } : {}) }}
              placeholder="Search by title, cast, director…"
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              style={{
                width: '100%',
                padding: '12px 16px 12px 42px',
                background: 'var(--ink-lift)',
                border: `1px solid ${searchFocused ? 'var(--gold-dim)' : 'var(--ink-border)'}`,
                borderRadius: showHistoryDropdown ? '8px 8px 0 0' : 8,
                color: 'var(--text-primary)',
                fontSize: 15,
                outline: 'none',
                transition: 'border-color 0.2s',
                boxSizing: 'border-box',
              }}
            />
            {query && (
              <button
                onClick={() => { setQuery(''); setSearchParams({}) }}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16 }}
              >
                ✕
              </button>
            )}
            {showHistoryDropdown && (
              <div style={{
                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                background: 'var(--ink-lift)', border: '1px solid var(--gold-dim)',
                borderTop: 'none', borderRadius: '0 0 8px 8px', overflow: 'hidden',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 14px 6px' }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Recent</span>
                  <button
                    onClick={() => { clearHistory(); setSearchHistory([]) }}
                    style={{ fontSize: 11, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                  >
                    Clear
                  </button>
                </div>
                {searchHistory.map(h => (
                  <button
                    key={h}
                    onMouseDown={() => { setQuery(h); setSearchParams({ q: h }); setSearchFocused(false) }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                      padding: '9px 14px', background: 'none', border: 'none',
                      color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer', textAlign: 'left',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(212,175,55,0.06)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'none' }}
                  >
                    <ClockIcon />{h}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Filter toggle button */}
          <button
            onClick={() => setFiltersOpen(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '12px 16px',
              background: filtersOpen || hasActiveFilters ? 'rgba(212,175,55,0.12)' : 'var(--ink-lift)',
              border: `1px solid ${filtersOpen || hasActiveFilters ? 'var(--gold)' : 'var(--ink-border)'}`,
              borderRadius: 8, color: filtersOpen || hasActiveFilters ? 'var(--gold)' : 'var(--text-secondary)',
              fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s',
            }}
          >
            <FilterIcon />
            Filters
            {hasActiveFilters && <span style={{ background: 'var(--gold)', color: '#0a0a0f', borderRadius: '50%', width: 16, height: 16, fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>!</span>}
          </button>
        </div>

        {/* Filter panel */}
        {filtersOpen && (
          <div style={{
            background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
            borderRadius: 10, padding: '20px 24px', marginBottom: 28,
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20,
          }}>
            {/* Type */}
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'block', marginBottom: 10 }}>Type</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['', 'series', 'movie'] as const).map(t => (
                  <button
                    key={t || 'all'}
                    onClick={() => setShowType(t)}
                    style={{
                      padding: '6px 14px', borderRadius: 20, fontSize: 13, cursor: 'pointer',
                      border: showType === t ? '1px solid var(--gold)' : '1px solid var(--ink-border)',
                      background: showType === t ? 'rgba(212,175,55,0.12)' : 'transparent',
                      color: showType === t ? 'var(--gold)' : 'var(--text-secondary)',
                      transition: 'all 0.15s',
                    }}
                  >
                    {t === '' ? 'All' : t === 'series' ? 'Series' : 'Movie'}
                  </button>
                ))}
              </div>
            </div>

            {/* Year range */}
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'block', marginBottom: 10 }}>Year Range</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number" min={1900} max={CURRENT_YEAR} placeholder="From"
                  value={yearFrom || ''}
                  onChange={e => setYearFrom(Number(e.target.value) || 0)}
                  style={{ width: 80, padding: '6px 10px', background: 'var(--ink)', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 13, outline: 'none' }}
                />
                <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>—</span>
                <input
                  type="number" min={1900} max={CURRENT_YEAR} placeholder="To"
                  value={yearTo || ''}
                  onChange={e => setYearTo(Number(e.target.value) || 0)}
                  style={{ width: 80, padding: '6px 10px', background: 'var(--ink)', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 13, outline: 'none' }}
                />
              </div>
            </div>

            {/* Age rating */}
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'block', marginBottom: 10 }}>Age Rating</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {AGE_RATINGS.map(r => (
                  <button
                    key={r}
                    onClick={() => setAgeRating(r)}
                    style={{
                      padding: '5px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
                      border: ageRating === r ? '1px solid var(--gold)' : '1px solid var(--ink-border)',
                      background: ageRating === r ? 'rgba(212,175,55,0.12)' : 'transparent',
                      color: ageRating === r ? 'var(--gold)' : 'var(--text-secondary)',
                      transition: 'all 0.15s',
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Clear filters */}
            {hasActiveFilters && (
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button
                  onClick={clearFilters}
                  style={{ padding: '7px 16px', background: 'none', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* Genre filter pills */}
        {!query && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 36, flexWrap: 'wrap' }}>
            {GENRES.map(g => {
              const active = genre === g
              return (
                <button
                  key={g}
                  onClick={() => updateGenre(g)}
                  style={{
                    padding: '7px 18px', borderRadius: 24,
                    border: active ? '1px solid var(--gold)' : '1px solid var(--ink-border)',
                    background: active ? 'rgba(212,175,55,0.12)' : 'transparent',
                    color: active ? 'var(--gold)' : 'var(--text-secondary)',
                    fontSize: 13, fontWeight: active ? 600 : 400,
                    cursor: 'pointer', transition: 'all 0.2s', letterSpacing: '0.03em',
                  }}
                >
                  {g}
                </button>
              )
            })}
          </div>
        )}

        {/* Results */}
        {loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 16 }}>
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} style={{ aspectRatio: '2/3', borderRadius: 8, background: 'var(--ink-lift)' }} />
            ))}
          </div>
        ) : shows.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p className="serif" style={{ fontSize: 24, color: 'var(--text-muted)', marginBottom: 12 }}>No shows found</p>
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
              {query ? `No results for "${query}"` : 'Nothing in this category yet.'}
            </p>
          </div>
        ) : (
          <>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
              {shows.length} {shows.length === 1 ? 'show' : 'shows'}{query ? ` for "${query}"` : ''}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 'clamp(10px, 1.5vw, 18px)' }}>
              {shows.map(s => <ShowCard key={s.ID} show={s} />)}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function FilterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="6" x2="20" y2="6" /><line x1="8" y1="12" x2="16" y2="12" /><line x1="11" y1="18" x2="13" y2="18" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.5 }}>
      <circle cx="12" cy="12" r="10" /><polyline points="12,6 12,12 16,14" />
    </svg>
  )
}
