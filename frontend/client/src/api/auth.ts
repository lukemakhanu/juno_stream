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
  async getNotifyPrefs(token: string): Promise<{ notify_new_shows: boolean; notify_digest: boolean }> {
    const res = await fetch(`${BASE}/me/notify-prefs`, { headers: { Authorization: `Bearer ${token}` } })
    return res.json()
  },
  async setNotifyPrefs(token: string, newShows: boolean, digest: boolean): Promise<void> {
    await fetch(`${BASE}/me/notify-prefs`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ notify_new_shows: newShows, notify_digest: digest }),
    })
  },
  async totpSetup(token: string): Promise<{ secret: string; otpauth: string }> {
    const res = await fetch(`${BASE}/me/totp/setup`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` },
    })
    return res.json()
  },
  async totpVerify(token: string, code: string): Promise<{ enabled: boolean }> {
    const res = await fetch(`${BASE}/me/totp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Invalid code')
    return data
  },
  async totpDisable(token: string): Promise<void> {
    await fetch(`${BASE}/me/totp`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
  },
  async invalidateSessions(token: string): Promise<void> {
    await fetch(`${BASE}/me/sessions/invalidate`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
  },
  async deleteAccount(token: string): Promise<void> {
    const res = await fetch(`${BASE}/me`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) throw new Error('Failed to delete account')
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
