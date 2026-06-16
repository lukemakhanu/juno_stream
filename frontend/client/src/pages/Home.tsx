import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { contentApi, type ShowSummary, type ProgressItem, type WatchlistItem, type TrendingShow, type BecauseYouWatchedRow } from '../api/content'
import { HeroSpotlight } from '../components/HeroSpotlight'
import { ShowCarousel } from '../components/ShowCarousel'
import { useAuth } from '../context/AuthContext'

const GENRES = ['Drama', 'Musical', 'Comedy', 'Thriller']

export function Home() {
  const { user, getToken } = useAuth()
  const [featured, setFeatured] = useState<ShowSummary[]>([])
  const [all, setAll] = useState<ShowSummary[]>([])
  const [genreShows, setGenreShows] = useState<Record<string, ShowSummary[]>>({})
  const [continueWatching, setContinueWatching] = useState<ProgressItem[]>([])
  const [myList, setMyList] = useState<WatchlistItem[]>([])
  const [trending, setTrending] = useState<TrendingShow[]>([])
  const [becauseRows, setBecauseRows] = useState<BecauseYouWatchedRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const [featRes, allRes, trendRes] = await Promise.all([
          contentApi.featured(),
          contentApi.list({ limit: 40 }),
          contentApi.trending().catch(() => ({ shows: [] })),
        ])
        setFeatured(featRes.shows ?? [])
        setAll(allRes.shows ?? [])
        setTrending(trendRes.shows ?? [])

        const byGenre: Record<string, ShowSummary[]> = {}
        for (const genre of GENRES) {
          const res = await contentApi.list({ genre, limit: 12 })
          if (res.shows?.length) byGenre[genre] = res.shows
        }
        setGenreShows(byGenre)

        // Load continue watching + watchlist for logged-in users (independent — one failure must not block the other)
        const token = await getToken()
        if (token) {
          await Promise.allSettled([
            contentApi.listProgress(token)
              .then(res => {
                const inProgress = (res.items ?? []).filter(i => i.ProgressPct >= 5 && i.ProgressPct < 95)
                setContinueWatching(inProgress)
              })
              .catch(() => {}),
            contentApi.watchlistList(token)
              .then(res => setMyList(res.items ?? []))
              .catch(() => {}),
            contentApi.becauseYouWatched(token)
              .then(res => setBecauseRows(res.rows ?? []))
              .catch(() => {}),
          ])
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user])

  if (loading) return <PageSkeleton />

  return (
    <div style={{ background: 'var(--ink)', minHeight: '100svh' }}>
      <HeroSpotlight shows={featured.length ? featured : all.slice(0, 3)} />

      <div style={{ paddingTop: 40 }}>
        {continueWatching.length > 0 && (
          <ContinueWatchingRail items={continueWatching} />
        )}

        {myList.length > 0 && (
          <ShowCarousel
            title="My List"
            shows={myList.map(it => ({
              ID: it.show_id,
              Title: it.title,
              Tagline: '',
              Genres: it.genres ? it.genres.split(',').map(g => g.trim()) : [],
              Year: it.year,
              AgeRating: it.age_rating,
              PosterURL: it.poster_url,
              BannerURL: '',
              EpisodeCount: 0,
              IsFeatured: false,
            }))}
          />
        )}

        {all.length > 0 && (
          <ShowCarousel title="On Stage Now" shows={all.slice(0, 16)} />
        )}

        {trending.length > 0 && (
          <ShowCarousel
            title="Trending This Week"
            shows={trending.map(t => ({
              ID: t.ShowID,
              Type: '',
              Title: t.Title,
              Tagline: t.Tagline,
              Genres: [],
              Year: 0,
              AgeRating: '',
              PosterURL: t.PosterURL,
              BannerURL: t.BannerURL,
              EpisodeCount: 0,
              IsFeatured: false,
            }))}
          />
        )}

        {Object.entries(genreShows).map(([genre, shows]) => (
          <ShowCarousel key={genre} title={genre} shows={shows} />
        ))}

        {becauseRows.map(row => (
          <ShowCarousel
            key={row.because_of + row.genre}
            title={`Because you watched ${row.because_of}`}
            shows={row.shows}
          />
        ))}
      </div>
    </div>
  )
}

function ContinueWatchingRail({ items }: { items: ProgressItem[] }) {
  return (
    <div style={{ marginBottom: 52, padding: '0 6vw' }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 20 }}>
        <h2 className="serif" style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
          Continue Watching
        </h2>
        <Link
          to="/history"
          style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.2s' }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--gold)' }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)' }}
        >
          See all →
        </Link>
      </div>

      {/* Horizontally scrollable cards */}
      <div style={{
        display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8,
        scrollbarWidth: 'none', msOverflowStyle: 'none',
      }}>
        {items.map(item => {
          const pct = Math.min(item.ProgressPct, 100)
          const remaining = item.DurationSecs > 0
            ? Math.round((item.DurationSecs - item.PositionSecs) / 60)
            : 0

          return (
            <Link
              key={item.EpisodeID}
              to={`/watch/${item.EpisodeID}`}
              style={{ textDecoration: 'none', flexShrink: 0, width: 'clamp(200px, 22vw, 280px)' }}
            >
              <div
                style={{
                  borderRadius: 10, overflow: 'hidden',
                  background: 'var(--ink-mid)', border: '1px solid var(--ink-border)',
                  transition: 'border-color 0.2s, transform 0.18s, box-shadow 0.18s',
                }}
                onMouseEnter={e => {
                  const el = e.currentTarget as HTMLElement
                  el.style.borderColor = 'rgba(212,175,55,0.4)'
                  el.style.transform = 'translateY(-4px)'
                  el.style.boxShadow = '0 12px 32px rgba(0,0,0,0.5)'
                }}
                onMouseLeave={e => {
                  const el = e.currentTarget as HTMLElement
                  el.style.borderColor = 'var(--ink-border)'
                  el.style.transform = 'translateY(0)'
                  el.style.boxShadow = 'none'
                }}
              >
                {/* Thumbnail */}
                <div style={{ width: '100%', aspectRatio: '16/9', background: 'var(--ink-lift)', position: 'relative' }}>
                  {item.ThumbnailURL
                    ? <img src={item.ThumbnailURL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ink-lift)' }}>
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="rgba(212,175,55,0.3)"><polygon points="5,3 19,12 5,21" /></svg>
                      </div>
                    )
                  }

                  {/* Hover play button */}
                  <div style={{
                    position: 'absolute', inset: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'rgba(0,0,0,0.25)',
                  }}>
                    <div style={{
                      width: 44, height: 44, borderRadius: '50%',
                      background: 'rgba(0,0,0,0.65)', border: '2px solid rgba(212,175,55,0.7)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--gold)"><polygon points="5,3 19,12 5,21" /></svg>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(0,0,0,0.5)' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: 'var(--gold)' }} />
                  </div>
                </div>

                {/* Info */}
                <div style={{ padding: '10px 14px 14px' }}>
                  <p style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
                    {item.ShowTitle}
                  </p>
                  <p style={{ fontSize: 13, color: 'var(--text-primary)', marginBottom: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    S{item.SeasonNumber} E{item.EpisodeNum} · {item.EpisodeTitle}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    {/* Progress bar (text) */}
                    <div style={{ flex: 1, height: 2, background: 'var(--ink-border)', borderRadius: 1, marginRight: 8 }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: 'var(--gold)', borderRadius: 1 }} />
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {remaining > 0 ? `${remaining}m left` : `${pct}%`}
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          )
        })}
      </div>

      <style>{`
        div::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  )
}

function PageSkeleton() {
  return (
    <div style={{ background: 'var(--ink)', minHeight: '100svh' }}>
      {/* Hero skeleton */}
      <div style={{ width: '100%', height: '100svh', background: 'linear-gradient(135deg, var(--ink-mid), var(--ink))' }}>
        <div style={{ padding: '35vh 6vw', maxWidth: 500 }}>
          <Skel width="40%" height={14} mb={20} />
          <Skel width="80%" height={56} mb={12} />
          <Skel width="90%" height={56} mb={20} />
          <Skel width="60%" height={16} mb={36} />
          <div style={{ display: 'flex', gap: 12 }}>
            <Skel width={130} height={46} radius={4} />
            <Skel width={110} height={46} radius={4} />
          </div>
        </div>
      </div>
      {/* Rail skeletons */}
      <div style={{ paddingTop: 40 }}>
        {[1, 2].map(i => (
          <div key={i} style={{ marginBottom: 48, padding: '0 6vw' }}>
            <Skel width={200} height={24} mb={20} />
            <div style={{ display: 'flex', gap: 14 }}>
              {Array.from({ length: 6 }).map((_, j) => (
                <Skel key={j} width={150} height={225} radius={8} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Skel({ width, height, mb = 0, radius = 4 }: { width: number | string; height: number; mb?: number; radius?: number }) {
  return (
    <div style={{
      width, height, marginBottom: mb, borderRadius: radius,
      background: 'linear-gradient(90deg, var(--ink-lift) 25%, var(--ink-border) 50%, var(--ink-lift) 75%)',
      backgroundSize: '400% 100%',
      animation: 'shimmer 1.8s ease infinite',
    }} />
  )
}
