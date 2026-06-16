const BASE = '/v1'

export interface ShowSummary {
  ID: string
  Type: string   // 'movie' | 'series'
  Title: string
  Tagline: string
  Genres: string[]
  Year: number
  AgeRating: string
  PosterURL: string
  BannerURL: string
  EpisodeCount: number
  IsFeatured: boolean
}

export interface EpisodeView {
  ID: string
  Title: string
  Description: string
  SeasonNumber: number
  EpisodeNumber: number
  DurationMins: number
  ThumbnailURL: string
  Status: string
  PublishedAt: string | null
}

export interface ShowDetail {
  ID: string
  Type: string   // 'movie' | 'series'
  Title: string
  Tagline: string
  Description: string
  Genres: string[]
  Year: number
  AgeRating: string
  Director: string
  Cast: string[]
  PosterURL: string
  BannerURL: string
  TrailerURL: string
  IsFeatured: boolean
  Status: string
  EpisodeCount: number
  Episodes: EpisodeView[]
}

export interface EpisodeDetail {
  ID: string
  ShowID: string
  ShowTitle: string
  Title: string
  Description: string
  SeasonNumber: number
  EpisodeNumber: number
  DurationMins: number
  ThumbnailURL: string
  StreamURL: string
  StreamURLHD: string
  StreamURLSD: string
  IntroStart: number
  IntroEnd: number
  Status: string
  PrevEpisodeID: string
  NextEpisodeID: string
}

async function get<T>(path: string, token?: string): Promise<T> {
  const headers: Record<string, string> = {}
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(BASE + path, { headers })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export const contentApi = {
  featured(): Promise<{ shows: ShowSummary[] }> {
    return get('/shows/featured')
  },
  list(params?: { genre?: string; showType?: string; yearFrom?: number; yearTo?: number; ageRating?: string; limit?: number; offset?: number }): Promise<{ shows: ShowSummary[] }> {
    const q = new URLSearchParams()
    if (params?.genre) q.set('genre', params.genre)
    if (params?.showType) q.set('type', params.showType)
    if (params?.yearFrom) q.set('year_from', String(params.yearFrom))
    if (params?.yearTo) q.set('year_to', String(params.yearTo))
    if (params?.ageRating) q.set('age_rating', params.ageRating)
    if (params?.limit) q.set('limit', String(params.limit))
    if (params?.offset) q.set('offset', String(params.offset))
    const qs = q.toString()
    return get(`/shows${qs ? '?' + qs : ''}`)
  },
  search(query: string): Promise<{ shows: ShowSummary[] }> {
    return get(`/shows/search?q=${encodeURIComponent(query)}`)
  },
  getShow(id: string): Promise<ShowDetail> {
    return get(`/shows/${id}`)
  },
  getEpisode(id: string, token: string): Promise<EpisodeDetail> {
    return get(`/episodes/${id}`, token)
  },

  saveProgress(episodeId: string, token: string, positionSecs: number, durationSecs: number, completed: boolean): Promise<void> {
    return fetch(`${BASE}/watch-progress/${episodeId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ position_secs: positionSecs, duration_secs: durationSecs, completed }),
    }).then(() => undefined)
  },

  listProgress(token: string, opts?: { all?: boolean; limit?: number }): Promise<{ items: ProgressItem[] }> {
    const q = new URLSearchParams()
    if (opts?.all) q.set('all', 'true')
    if (opts?.limit) q.set('limit', String(opts.limit))
    const qs = q.toString()
    return get(`/watch-progress${qs ? '?' + qs : ''}`, token)
  },

  getSimilar(showId: string, limit = 8): Promise<{ shows: ShowSummary[] }> {
    return get(`/shows/${showId}/similar?limit=${limit}`)
  },

  watchlistAdd(showId: string, token: string): Promise<void> {
    return fetch(`${BASE}/watchlist/${showId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).then(() => undefined)
  },

  watchlistRemove(showId: string, token: string): Promise<void> {
    return fetch(`${BASE}/watchlist/${showId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).then(() => undefined)
  },

  watchlistCheck(showId: string, token: string): Promise<{ in_list: boolean }> {
    return get(`/watchlist/${showId}`, token)
  },

  watchlistList(token: string): Promise<{ items: WatchlistItem[] }> {
    return get('/watchlist', token)
  },

  getAnalytics(adminKey: string): Promise<AnalyticsStats> {
    return fetch(`${BASE}/admin/analytics`, {
      headers: { 'X-Admin-Key': adminKey },
    }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
  },

  getRating(showId: string, token?: string): Promise<RatingSummary> {
    return get(`/shows/${showId}/rating`, token)
  },

  rateShow(showId: string, token: string, stars: number, review = '', displayName = ''): Promise<void> {
    return fetch(`${BASE}/shows/${showId}/rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ stars, review, display_name: displayName }),
    }).then(() => undefined)
  },

  listReviews(showId: string, limit = 20): Promise<{ reviews: ReviewItem[] }> {
    return get(`/shows/${showId}/reviews?limit=${limit}`)
  },

  trending(days = 7, limit = 12): Promise<{ shows: TrendingShow[] }> {
    return get(`/shows/trending?days=${days}&limit=${limit}`)
  },

  becauseYouWatched(token: string): Promise<{ rows: BecauseYouWatchedRow[] }> {
    return get('/recommendations/because-you-watched', token)
  },

  getCaptions(episodeId: string): Promise<{ captions: Caption[] }> {
    return get(`/episodes/${episodeId}/captions`)
  },
}

export interface RatingSummary {
  avg_stars: number
  rating_count: number
  user_stars: number
  user_review: string
}

export interface ReviewItem {
  display_name: string
  stars: number
  review: string
  updated_at: string
}

export interface ProgressItem {
  EpisodeID: string
  ShowID: string
  ShowTitle: string
  EpisodeTitle: string
  SeasonNumber: number
  EpisodeNum: number
  ThumbnailURL: string
  PositionSecs: number
  DurationSecs: number
  ProgressPct: number
}

export interface WatchlistItem {
  show_id: string
  title: string
  poster_url: string
  genres: string
  year: number
  age_rating: string
}

export interface BecauseYouWatchedRow {
  because_of: string
  genre: string
  shows: ShowSummary[]
}

export interface TrendingShow {
  ShowID: string
  Title: string
  PosterURL: string
  BannerURL: string
  Tagline: string
  ViewCount: number
}

export interface Caption {
  id: string
  episode_id: string
  language: string
  label: string
  vtt_url: string
}

export interface AnalyticsStats {
  published_shows: number
  ready_episodes: number
  unique_viewers: number
  total_views: number
  top_shows: Array<{
    show_id: string
    title: string
    poster_url: string
    view_count: number
    avg_completion_pct: number
  }>
}
