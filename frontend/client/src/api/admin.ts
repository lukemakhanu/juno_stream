const BASE = '/v1'

export interface AdminShow {
  ID: string
  Type: string
  Title: string
  Tagline: string
  Genres: string[]
  Year: number
  AgeRating: string
  PosterURL: string
  Status: string
  IsFeatured: boolean
  EpisodeCount: number
  CreatedAt: string
}

export interface ShowDetail {
  ID: string
  Type: string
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
  Episodes: Episode[]
}

export interface Episode {
  ID: string
  Title: string
  Description: string
  SeasonNumber: number
  EpisodeNumber: number
  DurationMins: number
  VideoKey: string
  ThumbnailURL: string
  Status: string
  PublishedAt: string | null
}

const ADMIN_KEY = 'juno-admin-dev' // in production, read from env/config

function headers(): HeadersInit {
  return { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_KEY }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: headers(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? 'Request failed')
  return data
}

export const adminApi = {
  listShows(): Promise<{ shows: AdminShow[] }> {
    return req('GET', '/admin/shows')
  },
  getShow(id: string): Promise<ShowDetail> {
    return req('GET', `/shows/${id}`)
  },
  createShow(data: {
    show_type: string; title: string; tagline: string; description: string; genres: string[]
    year: number; age_rating: string; director: string; cast: string[]
    poster_url: string; banner_url: string; trailer_url: string
  }): Promise<{ ShowID: string }> {
    return req('POST', '/shows', data)
  },
  setMedia(showID: string, data: { poster_url: string; banner_url: string; trailer_url: string }): Promise<void> {
    return req('PUT', `/shows/${showID}/media`, data)
  },
  publishShow(showID: string, featured: boolean): Promise<void> {
    return req('POST', `/shows/${showID}/publish`, { featured })
  },
  scheduleShow(showID: string, publishAt: string): Promise<void> {
    return req('PUT', `/shows/${showID}/schedule`, { publish_at: publishAt })
  },
  featureShow(showID: string): Promise<void> {
    return req('POST', `/shows/${showID}/feature`, {})
  },
  unfeatureShow(showID: string): Promise<void> {
    return req('POST', `/shows/${showID}/unfeature`, {})
  },
  addEpisode(showID: string, data: {
    title: string; description: string; season_number: number
    episode_number: number; duration_mins: number; video_key: string; thumbnail_url: string
  }): Promise<{ EpisodeID: string }> {
    return req('POST', `/shows/${showID}/episodes`, data)
  },
  markEpisodeReady(episodeID: string): Promise<void> {
    return req('POST', `/episodes/${episodeID}/ready`, {})
  },
  updateShow(showID: string, data: {
    show_type: string; title: string; tagline: string; description: string; genres: string[]
    year: number; age_rating: string; director: string; cast: string[]
    poster_url: string; banner_url: string; trailer_url: string
  }): Promise<void> {
    return req('PUT', `/shows/${showID}`, data)
  },
  updateEpisode(episodeID: string, data: {
    title: string; description: string; duration_mins: number
    video_key: string; thumbnail_url: string
  }): Promise<void> {
    return req('PUT', `/episodes/${episodeID}`, data)
  },
}
