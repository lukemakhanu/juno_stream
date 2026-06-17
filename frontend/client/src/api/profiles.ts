const BASE = '/v1'

export interface Profile {
  id: string
  name: string
  avatar_color: string
  max_age_rating: string
  has_pin: boolean
}

async function req<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  if (res.status === 204) return undefined as T
  return res.json()
}

export const profilesApi = {
  list(token: string): Promise<{ profiles: Profile[] }> {
    return req('/profiles', token)
  },
  create(token: string, name: string, avatarColor?: string): Promise<{ id: string }> {
    return req('/profiles', token, 'POST', { name, avatar_color: avatarColor ?? '#d4af37' })
  },
  delete(token: string, profileId: string): Promise<void> {
    return req(`/profiles/${profileId}`, token, 'DELETE')
  },
  setParentalControls(token: string, profileId: string, pin: string, maxAgeRating: string): Promise<void> {
    return req(`/profiles/${profileId}/parental-controls`, token, 'PUT', { pin, max_age_rating: maxAgeRating })
  },
  verifyPIN(profileId: string, pin: string): Promise<{ valid: boolean }> {
    return req(`/profiles/${profileId}/verify-pin`, '', 'POST', { pin })
  },
}
