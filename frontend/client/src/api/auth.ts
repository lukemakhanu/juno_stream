const BASE = '/auth'

export interface LoginResult {
  access_token: string
  user_id: string
}

export interface MeResult {
  UserID: string
  Email: string
  FirstName: string
  LastName: string
  Status: string
  CreatedAt: string
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? 'Request failed')
  return data
}

export const authApi = {
  register(payload: { email: string; password: string; first_name: string; last_name: string }) {
    return post<{ user_id: string }>('/register', payload)
  },
  login(payload: { email: string; password: string }): Promise<LoginResult> {
    return post('/login', payload)
  },
  refresh(): Promise<{ access_token: string }> {
    return post('/refresh', {})
  },
  logout(): Promise<void> {
    return post('/logout', {})
  },
  async me(accessToken: string): Promise<MeResult> {
    const res = await fetch(BASE + '/me', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Unauthorized')
    return data
  },
  forgotPassword(email: string): Promise<void> {
    return post('/forgot-password', { email }).then(() => undefined).catch(() => undefined)
  },
  resetPassword(token: string, password: string): Promise<void> {
    return post('/reset-password', { token, password }).then(() => undefined)
  },
  async updateProfile(accessToken: string, firstName: string, lastName: string): Promise<void> {
    const res = await fetch(`${BASE}/me`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      credentials: 'include',
      body: JSON.stringify({ first_name: firstName, last_name: lastName }),
    })
    if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error((d as { error?: string }).error ?? 'Update failed') }
  },
  async changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<void> {
    const res = await fetch(`${BASE}/me/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      credentials: 'include',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    })
    if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error((d as { error?: string }).error ?? 'Password change failed') }
  },
  async lookupUser(email: string, accessToken: string): Promise<{ UserID: string; FirstName: string; LastName: string }> {
    const res = await fetch(`${BASE}/users/lookup?email=${encodeURIComponent(email)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'User not found')
    return data
  },
}
