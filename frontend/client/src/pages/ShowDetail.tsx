import { useEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { contentApi, type ShowDetail as ShowDetailType, type ShowSummary, type RatingSummary, type ReviewItem } from '../api/content'
import { listsApi, type UserList } from '../api/lists'
import { useAuth } from '../context/AuthContext'
import { ShowCarousel } from '../components/ShowCarousel'

export function ShowDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, getToken } = useAuth()
  const [show, setShow] = useState<ShowDetailType | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [expandedSeason, setExpandedSeason] = useState<number | null>(1)
  const [progressMap, setProgressMap] = useState<Record<string, number>>({})
  const [similar, setSimilar] = useState<ShowSummary[]>([])
  const [inList, setInList] = useState(false)
  const [listBusy, setListBusy] = useState(false)
  const [rating, setRating] = useState<RatingSummary | null>(null)
  const [hoverStar, setHoverStar] = useState(0)
  const [ratingBusy, setRatingBusy] = useState(false)
  const [reviewText, setReviewText] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [userLists, setUserLists] = useState<UserList[]>([])
  const [inListIDs, setInListIDs] = useState<Set<string>>(new Set())
  const [listsOpen, setListsOpen] = useState(false)
  const [newListName, setNewListName] = useState('')
  const [trailerOpen, setTrailerOpen] = useState(false)
  const [seasonDropdownOpen, setSeasonDropdownOpen] = useState(false)
  const [comments, setComments] = useState<{id:string;user_id:string;display_name:string;body:string;spoiler:boolean;created_at:string}[]>([])
  const [commentBody, setCommentBody] = useState('')
  const [commentSpoiler, setCommentSpoiler] = useState(false)
  const [commentBusy, setCommentBusy] = useState(false)
  const listsDropdownRef = useRef<HTMLDivElement>(null)
  const seasonDropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdowns on outside click
  useEffect(() => {
    if (!listsOpen && !seasonDropdownOpen) return
    const handler = (e: MouseEvent) => {
      if (listsDropdownRef.current && !listsDropdownRef.current.contains(e.target as Node)) {
        setListsOpen(false)
      }
      if (seasonDropdownRef.current && !seasonDropdownRef.current.contains(e.target as Node)) {
        setSeasonDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [listsOpen, seasonDropdownOpen])

  // Close trailer modal on Escape
  useEffect(() => {
    if (!trailerOpen) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setTrailerOpen(false) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [trailerOpen])

  useEffect(() => {
    if (!id) return
    setLoading(true)
    contentApi.getShow(id)
      .then(s => setShow(s))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    if (!id) return
    contentApi.getSimilar(id).then(r => setSimilar(r.shows ?? [])).catch(() => {})
  }, [id])

  useEffect(() => {
    if (!id) return
    getToken().then(token => {
      contentApi.getRating(id, token ?? undefined).then(r => {
        setRating(r)
        if (r.user_review) setReviewText(r.user_review)
      }).catch(() => {})
    })
  }, [id, getToken])

  useEffect(() => {
    if (!id) return
    contentApi.listReviews(id).then(r => setReviews(r.reviews ?? [])).catch(() => {})
  }, [id])

  const loadComments = (episodeID: string) => {
    fetch(`/v1/episodes/${episodeID}/comments`)
      .then(r => r.json())
      .then(d => setComments(d.comments ?? []))
      .catch(() => {})
  }

  useEffect(() => {
    if (!show?.Episodes?.length) return
    loadComments(show.Episodes[0].ID)
  }, [show])

  useEffect(() => {
    getToken().then(token => {
      if (!token || !id) return
      Promise.all([
        contentApi.listProgress(token).then(res => {
          const map: Record<string, number> = {}
          res.items.forEach(item => { map[item.EpisodeID] = item.ProgressPct })
          setProgressMap(map)
        }).catch(() => {}),
        contentApi.watchlistCheck(id, token).then(r => setInList(r.in_list)).catch(() => {}),
        listsApi.getLists(token).then(r => setUserLists(r.lists ?? [])).catch(() => {}),
        listsApi.showInLists(token, id).then(r => setInListIDs(new Set(r.list_ids ?? []))).catch(() => {}),
      ])
    })
  }, [getToken, id])

  if (loading) return <DetailSkeleton />
  if (error || !show) return (
    <div style={{ minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ink)' }}>
      <div style={{ textAlign: 'center' }}>
        <p className="serif" style={{ fontSize: 28, color: 'var(--text-muted)', marginBottom: 16 }}>Show not found</p>
        <Link to="/" style={{ color: 'var(--gold)', fontSize: 14 }}>← Back to home</Link>
      </div>
    </div>
  )

  const handleShare = async () => {
    const url = window.location.href
    if (navigator.share) {
      await navigator.share({ title: show.Title, url }).catch(() => {})
    } else {
      await navigator.clipboard.writeText(url).catch(() => {})
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const seasons = [...new Set(show.Episodes.map(e => e.SeasonNumber))].sort()

  // Find the most advanced in-progress episode (5–98% watched)
  const continueEp = show.Episodes
    .filter(e => e.Status === 'ready' && (progressMap[e.ID] ?? 0) > 5 && (progressMap[e.ID] ?? 0) < 98)
    .sort((a, b) => a.SeasonNumber !== b.SeasonNumber ? a.SeasonNumber - b.SeasonNumber : a.EpisodeNumber - b.EpisodeNumber)
    .at(-1) ?? null

  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)' }}>
      {/* Trailer modal */}
      {trailerOpen && show.TrailerURL && (
        <div
          onClick={() => setTrailerOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 100,
            background: 'rgba(0,0,0,0.88)', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ position: 'relative', width: 'min(90vw, 900px)', aspectRatio: '16/9' }}
          >
            {show.TrailerURL.includes('youtube.com') || show.TrailerURL.includes('youtu.be') || show.TrailerURL.includes('vimeo.com') ? (
              <iframe
                src={toTrailerEmbedURL(show.TrailerURL)}
                style={{ width: '100%', height: '100%', border: 'none', borderRadius: 8 }}
                allowFullScreen
                allow="autoplay; encrypted-media"
                title={`${show.Title} trailer`}
              />
            ) : (
              <video
                src={show.TrailerURL}
                autoPlay
                controls
                style={{ width: '100%', height: '100%', borderRadius: 8, background: '#000' }}
              />
            )}
            <button
              onClick={() => setTrailerOpen(false)}
              style={{
                position: 'absolute', top: -40, right: 0,
                background: 'none', border: 'none', color: 'var(--text-secondary)',
                fontSize: 28, cursor: 'pointer', lineHeight: 1,
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Banner */}
      <div style={{ position: 'relative', height: '60svh', minHeight: 340, overflow: 'hidden' }}>
        {show.BannerURL && (
          <img src={show.BannerURL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }} />
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(10,10,15,0.3) 0%, rgba(10,10,15,1) 100%)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to right, rgba(10,10,15,0.6) 0%, transparent 50%)' }} />

        {/* Back */}
        <Link
          to="/"
          style={{
            position: 'absolute',
            top: 'calc(var(--nav-h) + 16px)',
            left: '6vw',
            color: 'var(--text-secondary)',
            textDecoration: 'none',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            transition: 'color 0.2s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--gold)' }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)' }}
        >
          ← Back
        </Link>
      </div>

      {/* Main content */}
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 6vw', marginTop: -120, position: 'relative', zIndex: 2 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 'clamp(24px, 4vw, 48px)', alignItems: 'start' }}>
          {/* Poster */}
          <div
            style={{
              width: 'clamp(120px, 16vw, 220px)',
              aspectRatio: '2/3',
              borderRadius: 10,
              overflow: 'hidden',
              border: '2px solid rgba(212,175,55,0.25)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.7), 0 0 0 1px rgba(212,175,55,0.1)',
              background: 'var(--ink-lift)',
              flexShrink: 0,
            }}
          >
            {show.PosterURL ? (
              <img src={show.PosterURL} alt={show.Title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : null}
          </div>

          {/* Info */}
          <div style={{ paddingTop: 80 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {show.Genres?.map(g => (
                <span key={g} style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gold)', border: '1px solid rgba(212,175,55,0.3)', padding: '3px 10px', borderRadius: 2 }}>
                  {g}
                </span>
              ))}
            </div>

            <h1 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 52px)', fontWeight: 700, lineHeight: 1.08, color: 'var(--text-primary)', marginBottom: 10 }}>
              {show.Title}
            </h1>

            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{show.Year}</span>
              <span style={{ fontSize: 13, color: 'var(--text-muted)', border: '1px solid var(--ink-border)', padding: '1px 6px', borderRadius: 2 }}>{show.AgeRating}</span>
              {show.Type === 'movie'
                ? show.Episodes[0]?.DurationMins > 0 && (
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{show.Episodes[0].DurationMins} min</span>
                  )
                : <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{show.EpisodeCount} episodes</span>
              }
              {show.Director && <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Dir. {show.Director}</span>}
              {rating && rating.rating_count > 0 && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--text-muted)' }}>
                  <StarFilled color="var(--gold)" size={13} />
                  {rating.avg_stars.toFixed(1)} <span style={{ color: 'var(--text-muted)', opacity: 0.6 }}>({rating.rating_count})</span>
                </span>
              )}
            </div>

            {show.Tagline && (
              <p style={{ fontSize: 'clamp(14px, 1.5vw, 17px)', color: 'var(--text-secondary)', fontStyle: 'italic', marginBottom: 16, lineHeight: 1.6 }}>
                "{show.Tagline}"
              </p>
            )}

            <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, maxWidth: 600, marginBottom: 24 }}>
              {show.Description}
            </p>

            {show.Cast?.length > 0 && (
              <div style={{ marginBottom: 28 }}>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>Cast</p>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{show.Cast.join(', ')}</p>
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              {continueEp ? (
                <button
                  onClick={() => navigate(`/watch/${continueEp.ID}`)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 28px',
                    background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                    color: '#0a0a0f', border: 'none', borderRadius: 4, fontSize: 14, fontWeight: 700,
                    letterSpacing: '0.06em', cursor: 'pointer',
                  }}
                >
                  <PlayIcon />
                  {show.Type === 'movie'
                    ? `Resume · ${progressMap[continueEp.ID]}%`
                    : `Resume S${continueEp.SeasonNumber} E${continueEp.EpisodeNumber} · ${progressMap[continueEp.ID]}%`}
                </button>
              ) : show.Episodes.find(e => e.Status === 'ready') && (
                <button
                  onClick={() => {
                    const first = show.Episodes.find(e => e.Status === 'ready')
                    if (first) navigate(`/watch/${first.ID}`)
                  }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 28px',
                    background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                    color: '#0a0a0f', border: 'none', borderRadius: 4, fontSize: 14, fontWeight: 700,
                    letterSpacing: '0.06em', cursor: 'pointer',
                  }}
                >
                  <PlayIcon /> {show.Type === 'movie' ? 'Watch' : 'Play S1 E1'}
                </button>
              )}
              {show.TrailerURL && (
                <button
                  onClick={() => setTrailerOpen(true)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px',
                    background: 'rgba(244,240,232,0.08)', border: '1px solid rgba(244,240,232,0.15)',
                    color: 'var(--text-primary)', borderRadius: 4, fontSize: 14, fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  ▶ Trailer
                </button>
              )}
              {user && (
                <button
                  disabled={listBusy}
                  onClick={async () => {
                    const token = await getToken()
                    if (!token || !id) return
                    setListBusy(true)
                    try {
                      if (inList) {
                        await contentApi.watchlistRemove(id, token)
                        setInList(false)
                      } else {
                        await contentApi.watchlistAdd(id, token)
                        setInList(true)
                      }
                    } finally { setListBusy(false) }
                  }}
                  title={inList ? 'Remove from My List' : 'Add to My List'}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px',
                    background: inList ? 'rgba(212,175,55,0.12)' : 'rgba(244,240,232,0.08)',
                    border: inList ? '1px solid var(--gold-dim)' : '1px solid rgba(244,240,232,0.15)',
                    color: inList ? 'var(--gold)' : 'var(--text-primary)',
                    borderRadius: 4, fontSize: 14, fontWeight: 500, cursor: 'pointer',
                    opacity: listBusy ? 0.6 : 1, transition: 'all 0.2s',
                  }}
                >
                  {inList ? '✓ My List' : '+ My List'}
                </button>
              )}
            </div>
              {/* Share button */}
              <button
                onClick={handleShare}
                title="Share this show"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px',
                  background: copied ? 'rgba(212,175,55,0.08)' : 'rgba(244,240,232,0.08)',
                  border: copied ? '1px solid var(--gold-dim)' : '1px solid rgba(244,240,232,0.15)',
                  color: copied ? 'var(--gold)' : 'var(--text-primary)',
                  borderRadius: 4, fontSize: 14, fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s',
                }}
              >
                {copied ? '✓ Copied!' : <><ShareIcon /> Share</>}
              </button>

              {/* Collections dropdown */}
              {user && (
                <div ref={listsDropdownRef} style={{ position: 'relative' }}>
                  <button
                    onClick={() => setListsOpen(o => !o)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px',
                      background: listsOpen ? 'rgba(212,175,55,0.08)' : 'rgba(244,240,232,0.08)',
                      border: listsOpen ? '1px solid var(--gold-dim)' : '1px solid rgba(244,240,232,0.15)',
                      color: listsOpen ? 'var(--gold)' : 'var(--text-primary)',
                      borderRadius: 4, fontSize: 14, fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s',
                    }}
                  >
                    ☰ Collections
                  </button>
                  {listsOpen && (
                    <div style={{
                      position: 'absolute', top: '110%', left: 0, zIndex: 30, minWidth: 220,
                      background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
                      borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.5)', overflow: 'hidden',
                    }}>
                      {userLists.length === 0 && (
                        <p style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text-muted)' }}>No collections yet.</p>
                      )}
                      {userLists.map(l => {
                        const inIt = inListIDs.has(l.id)
                        return (
                          <button
                            key={l.id}
                            onClick={async () => {
                              const token = await getToken()
                              if (!token || !id) return
                              if (inIt) {
                                await listsApi.removeItem(token, l.id, id)
                                setInListIDs(prev => { const s = new Set(prev); s.delete(l.id); return s })
                              } else {
                                await listsApi.addItem(token, l.id, id)
                                setInListIDs(prev => new Set([...prev, l.id]))
                              }
                            }}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                              padding: '10px 16px', background: 'none', border: 'none',
                              color: inIt ? 'var(--gold)' : 'var(--text-secondary)', fontSize: 14, cursor: 'pointer',
                              borderBottom: '1px solid rgba(255,255,255,0.04)', textAlign: 'left',
                            }}
                          >
                            <span style={{ fontSize: 16 }}>{inIt ? '✓' : '+'}</span>
                            {l.name}
                          </button>
                        )
                      })}
                      <div style={{ padding: '10px 16px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <input
                          value={newListName}
                          onChange={e => setNewListName(e.target.value)}
                          onKeyDown={async e => {
                            if (e.key !== 'Enter' || !newListName.trim()) return
                            const token = await getToken()
                            if (!token || !id) return
                            const res = await listsApi.createList(token, newListName.trim())
                            await listsApi.addItem(token, res.id, id)
                            const updated = await listsApi.getLists(token)
                            setUserLists(updated.lists ?? [])
                            setInListIDs(prev => new Set([...prev, res.id]))
                            setNewListName('')
                          }}
                          placeholder="New collection… (Enter)"
                          style={{
                            width: '100%', padding: '7px 0', background: 'none',
                            border: 'none', borderBottom: '1px solid var(--ink-border)',
                            color: 'var(--text-primary)', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

          {/* Star rating widget — only for logged-in users */}
          {user && (
            <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  {rating?.user_stars ? 'Your rating' : 'Rate this show'}
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[1, 2, 3, 4, 5].map(n => {
                    const filled = n <= (hoverStar || (rating?.user_stars ?? 0))
                    return (
                      <button
                        key={n}
                        disabled={ratingBusy}
                        onMouseEnter={() => setHoverStar(n)}
                        onMouseLeave={() => setHoverStar(0)}
                        onClick={async () => {
                          const token = await getToken()
                          if (!token || !id) return
                          setRatingBusy(true)
                          setReviewOpen(true)
                          try {
                            const displayName = user.FirstName + ' ' + user.LastName
                            await contentApi.rateShow(id, token, n, reviewText, displayName)
                            const updated = await contentApi.getRating(id, token)
                            setRating(updated)
                          } finally { setRatingBusy(false) }
                        }}
                        style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', transition: 'transform 0.1s', transform: filled ? 'scale(1.1)' : 'scale(1)' }}
                      >
                        <StarFilled color={filled ? 'var(--gold)' : 'var(--ink-border)'} size={22} />
                      </button>
                    )
                  })}
                </div>
                {rating?.user_stars ? (
                  <button
                    onClick={() => setReviewOpen(o => !o)}
                    style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    {reviewOpen ? 'Hide review' : (rating.user_review ? 'Edit review' : 'Add review')}
                  </button>
                ) : null}
              </div>
              {reviewOpen && rating?.user_stars && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 480 }}>
                  <textarea
                    value={reviewText}
                    onChange={e => setReviewText(e.target.value)}
                    placeholder="Share your thoughts about this show…"
                    rows={3}
                    style={{
                      width: '100%', padding: '10px 12px', boxSizing: 'border-box',
                      background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
                      borderRadius: 6, color: 'var(--text-primary)', fontSize: 14,
                      resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6, outline: 'none',
                    }}
                  />
                  <button
                    disabled={ratingBusy}
                    onClick={async () => {
                      const token = await getToken()
                      if (!token || !id || !rating?.user_stars) return
                      setRatingBusy(true)
                      try {
                        const displayName = user.FirstName + ' ' + user.LastName
                        await contentApi.rateShow(id, token, rating.user_stars, reviewText, displayName)
                        const updated = await contentApi.getRating(id, token)
                        setRating(updated)
                        setReviewOpen(false)
                      } finally { setRatingBusy(false) }
                    }}
                    style={{
                      alignSelf: 'flex-start', padding: '8px 20px',
                      background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                      border: 'none', borderRadius: 4, color: '#0a0a0f', fontSize: 13,
                      fontWeight: 700, cursor: 'pointer', opacity: ratingBusy ? 0.6 : 1,
                    }}
                  >
                    {ratingBusy ? 'Saving…' : 'Save review'}
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* More Like This */}
        {similar.length > 0 && (
          <div style={{ marginTop: 56 }}>
            <ShowCarousel title="More Like This" shows={similar} />
          </div>
        )}

        {/* Community reviews */}
        {reviews.length > 0 && (
          <div style={{ marginTop: 56 }}>
            <h2 className="serif" style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 20 }}>
              Community Reviews
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {reviews.map((rv, i) => (
                <div key={i} style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 8, padding: '16px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'linear-gradient(135deg, var(--gold-dim), var(--gold))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#0a0a0f', flexShrink: 0 }}>
                      {rv.display_name.charAt(0).toUpperCase()}
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{rv.display_name}</span>
                    <div style={{ display: 'flex', gap: 2 }}>
                      {[1,2,3,4,5].map(n => (
                        <StarFilled key={n} color={n <= rv.stars ? 'var(--gold)' : 'var(--ink-border)'} size={13} />
                      ))}
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                      {new Date(rv.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{rv.review}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Episodes — hidden for movies (single-episode; viewers just hit Watch) */}
        {show.Type !== 'movie' && show.Episodes.length > 0 && (
          <div style={{ marginTop: 56, marginBottom: 64 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24, borderBottom: '1px solid var(--ink-border)', paddingBottom: 16, flexWrap: 'wrap' }}>
              <h2 className="serif" style={{ fontSize: 22, fontWeight: 600, color: 'var(--text-primary)' }}>Episodes</h2>
              {seasons.length > 1 && (() => {
                const episodeCountBySeason = seasons.reduce<Record<number, number>>((acc, s) => {
                  acc[s] = show.Episodes.filter(e => e.SeasonNumber === s).length
                  return acc
                }, {})
                const visibleSeasons = seasons.slice(0, 4)
                const overflowSeasons = seasons.slice(4)
                const activeInOverflow = expandedSeason !== null && overflowSeasons.includes(expandedSeason)

                const tabBtn = (s: number | null) => {
                  const active = expandedSeason === s
                  const label = s === null ? 'All' : `S${s} (${episodeCountBySeason[s]})`
                  return (
                    <button
                      key={s ?? 'all'}
                      onClick={() => setExpandedSeason(s)}
                      style={{
                        padding: '5px 14px', borderRadius: 4, fontSize: 13, cursor: 'pointer', fontWeight: 500,
                        background: active ? 'rgba(212,175,55,0.12)' : 'transparent',
                        border: active ? '1px solid var(--gold-dim)' : '1px solid var(--ink-border)',
                        color: active ? 'var(--gold)' : 'var(--text-muted)',
                        transition: 'all 0.2s', whiteSpace: 'nowrap',
                      }}
                    >
                      {label}
                    </button>
                  )
                }

                return (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {tabBtn(null)}
                    {visibleSeasons.map(s => tabBtn(s))}
                    {overflowSeasons.length > 0 && (
                      <div ref={seasonDropdownRef} style={{ position: 'relative' }}>
                        <button
                          onClick={() => setSeasonDropdownOpen(o => !o)}
                          style={{
                            padding: '5px 14px', borderRadius: 4, fontSize: 13, cursor: 'pointer', fontWeight: 500,
                            background: activeInOverflow ? 'rgba(212,175,55,0.12)' : 'transparent',
                            border: activeInOverflow ? '1px solid var(--gold-dim)' : '1px solid var(--ink-border)',
                            color: activeInOverflow ? 'var(--gold)' : 'var(--text-muted)',
                            transition: 'all 0.2s',
                          }}
                        >
                          {activeInOverflow ? `S${expandedSeason}` : `More ▾`}
                        </button>
                        {seasonDropdownOpen && (
                          <div style={{
                            position: 'absolute', top: '110%', left: 0, zIndex: 20, minWidth: 130,
                            background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
                            borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.5)', overflow: 'hidden',
                          }}>
                            {overflowSeasons.map(s => {
                              const active = expandedSeason === s
                              return (
                                <button
                                  key={s}
                                  onClick={() => { setExpandedSeason(s); setSeasonDropdownOpen(false) }}
                                  style={{
                                    display: 'block', width: '100%', padding: '9px 16px', background: 'none',
                                    border: 'none', textAlign: 'left', fontSize: 13, cursor: 'pointer',
                                    color: active ? 'var(--gold)' : 'var(--text-secondary)',
                                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                                  }}
                                >
                                  S{s} ({episodeCountBySeason[s]} eps)
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {show.Episodes
                .filter(e => expandedSeason === null || seasons.length <= 1 || e.SeasonNumber === expandedSeason)
                .map(ep => (
                  <EpisodeRow key={ep.ID} ep={ep} onPlay={() => navigate(`/watch/${ep.ID}`)} progressPct={progressMap[ep.ID]} />
                ))}
            </div>
          </div>
        )}

        {/* Episode discussions */}
        {show.Episodes.length > 0 && (
          <div style={{ marginTop: 56, paddingBottom: 64 }}>
            <h2 className="serif" style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 20 }}>
              Discussion
            </h2>

            {/* Post a comment */}
            {user ? (
              <form
                onSubmit={async e => {
                  e.preventDefault()
                  if (!commentBody.trim()) return
                  setCommentBusy(true)
                  const token = await getToken()
                  if (token) {
                    const ep = show.Episodes[0]
                    await fetch(`/v1/episodes/${ep.ID}/comments`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify({ display_name: `${user.FirstName} ${user.LastName}`.trim(), body: commentBody.trim(), spoiler: commentSpoiler }),
                    })
                    setCommentBody('')
                    setCommentSpoiler(false)
                    loadComments(ep.ID)
                  }
                  setCommentBusy(false)
                }}
                style={{ marginBottom: 24 }}
              >
                <textarea
                  value={commentBody}
                  onChange={e => setCommentBody(e.target.value)}
                  placeholder="Share your thoughts…"
                  rows={3}
                  style={{
                    width: '100%', padding: '10px 14px', background: 'var(--ink-mid)',
                    border: '1px solid var(--ink-border)', borderRadius: 8,
                    color: 'var(--text-primary)', fontSize: 14, resize: 'vertical', outline: 'none', boxSizing: 'border-box',
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={commentSpoiler} onChange={e => setCommentSpoiler(e.target.checked)} />
                    Mark as spoiler
                  </label>
                  <button
                    type="submit"
                    disabled={commentBusy || !commentBody.trim()}
                    style={{
                      marginLeft: 'auto', padding: '8px 20px',
                      background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                      border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 13, fontWeight: 700,
                      cursor: commentBody.trim() ? 'pointer' : 'default',
                      opacity: commentBody.trim() ? 1 : 0.5,
                    }}
                  >
                    {commentBusy ? 'Posting…' : 'Post'}
                  </button>
                </div>
              </form>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
                <Link to="/login" style={{ color: 'var(--gold)' }}>Sign in</Link> to join the discussion.
              </p>
            )}

            {/* Comment list */}
            {comments.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No comments yet. Be the first!</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {comments.map(c => (
                  <div key={c.id} style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 8, padding: '14px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, var(--gold-dim), var(--gold))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#0a0a0f', flexShrink: 0 }}>
                        {(c.display_name || '?').charAt(0).toUpperCase()}
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{c.display_name || 'Anonymous'}</span>
                      {c.spoiler && (
                        <span style={{ fontSize: 11, color: '#ffb74d', background: 'rgba(255,183,77,0.12)', border: '1px solid rgba(255,183,77,0.3)', borderRadius: 4, padding: '1px 6px' }}>
                          Spoiler
                        </span>
                      )}
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                        {new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      {user?.UserID === c.user_id && (
                        <button
                          onClick={async () => {
                            const token = await getToken()
                            if (!token) return
                            await fetch(`/v1/comments/${c.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
                            setComments(prev => prev.filter(x => x.id !== c.id))
                          }}
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', padding: 0 }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                    {c.spoiler ? (
                      <details style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                        <summary style={{ cursor: 'pointer', color: 'var(--text-muted)' }}>Show spoiler</summary>
                        <p style={{ marginTop: 6, lineHeight: 1.6 }}>{c.body}</p>
                      </details>
                    ) : (
                      <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{c.body}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function EpisodeRow({ ep, onPlay, progressPct }: { ep: ShowDetailType['Episodes'][number]; onPlay: () => void; progressPct?: number }) {
  const ready = ep.Status === 'ready'
  return (
    <div
      onClick={ready ? onPlay : undefined}
      style={{
        position: 'relative',
        display: 'flex', alignItems: 'center', gap: 16,
        padding: '16px', borderRadius: 8,
        background: 'var(--ink-mid)',
        border: '1px solid var(--ink-border)',
        opacity: ready ? 1 : 0.5,
        transition: 'background 0.2s, border-color 0.2s',
        cursor: ready ? 'pointer' : 'default',
        overflow: 'hidden',
      }}
      onMouseEnter={e => { if (ready) { (e.currentTarget as HTMLElement).style.background = 'var(--ink-lift)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(212,175,55,0.2)' } }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--ink-mid)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--ink-border)' }}
    >
      {/* Thumbnail or number */}
      <div style={{ width: 80, height: 54, borderRadius: 4, overflow: 'hidden', background: 'var(--ink-lift)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        {ep.ThumbnailURL ? (
          <img src={ep.ThumbnailURL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>E{ep.EpisodeNumber}</span>
        )}
        {progressPct != null && progressPct > 0 && (
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(0,0,0,0.5)' }}>
            <div style={{ height: '100%', width: `${Math.min(progressPct, 100)}%`, background: 'var(--gold)', borderRadius: 1 }} />
          </div>
        )}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, flexShrink: 0 }}>
            E{ep.EpisodeNumber}
          </span>
          <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {ep.Title}
          </span>
        </div>
        {ep.Description && (
          <p style={{ fontSize: 13, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 500 }}>
            {ep.Description}
          </p>
        )}
      </div>

      {/* Duration */}
      <div style={{ flexShrink: 0, textAlign: 'right' }}>
        {ep.DurationMins > 0 && (
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{ep.DurationMins}m</span>
        )}
        {!ready && (
          <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {ep.Status}
          </span>
        )}
      </div>

      {/* Play button */}
      {ready && (
        <div style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid rgba(212,175,55,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--gold)' }}>
          <PlayIcon />
        </div>
      )}
    </div>
  )
}

function toTrailerEmbedURL(url: string): string {
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]+)/)
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1`
  const vmMatch = url.match(/vimeo\.com\/(\d+)/)
  if (vmMatch) return `https://player.vimeo.com/video/${vmMatch[1]}?autoplay=1`
  return url
}

function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5,3 19,12 5,21" />
    </svg>
  )
}

function ShareIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  )
}

function StarFilled({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ display: 'block' }}>
      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
    </svg>
  )
}

function DetailSkeleton() {
  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)' }}>
      <div style={{ height: '60svh', background: 'var(--ink-mid)' }} />
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 6vw', marginTop: -100 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 40 }}>
          <div style={{ aspectRatio: '2/3', borderRadius: 10, background: 'var(--ink-lift)' }} />
          <div style={{ paddingTop: 80 }}>
            <div style={{ height: 16, width: 120, borderRadius: 4, background: 'var(--ink-lift)', marginBottom: 20 }} />
            <div style={{ height: 56, width: '60%', borderRadius: 4, background: 'var(--ink-lift)', marginBottom: 14 }} />
            <div style={{ height: 16, width: '40%', borderRadius: 4, background: 'var(--ink-lift)', marginBottom: 20 }} />
            <div style={{ height: 72, width: '80%', borderRadius: 4, background: 'var(--ink-lift)' }} />
          </div>
        </div>
      </div>
    </div>
  )
}
