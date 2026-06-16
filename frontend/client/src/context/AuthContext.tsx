import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { authApi, type MeResult } from '../api/auth'

interface AuthState {
  user: MeResult | null
  accessToken: string | null
  loading: boolean
}

interface AuthContextValue extends AuthState {
  login(email: string, password: string): Promise<void>
  register(email: string, password: string, firstName: string, lastName: string): Promise<void>
  logout(): Promise<void>
  getToken(): Promise<string | null>
  refreshToken(): Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Access token lives in memory only (XSS-safe). Refresh token is httpOnly cookie.
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, accessToken: null, loading: true })
  const tokenRef = useRef<string | null>(null)

  const setToken = (t: string | null) => {
    tokenRef.current = t
    setState(s => ({ ...s, accessToken: t }))
  }

  // On mount: try to restore session via refresh token cookie
  useEffect(() => {
    authApi.refresh()
      .then(async res => {
        setToken(res.access_token)
        const me = await authApi.me(res.access_token)
        setState({ user: me, accessToken: res.access_token, loading: false })
      })
      .catch(() => {
        setState({ user: null, accessToken: null, loading: false })
      })
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password })
    setToken(res.access_token)
    const me = await authApi.me(res.access_token)
    setState({ user: me, accessToken: res.access_token, loading: false })
  }, [])

  const register = useCallback(async (email: string, password: string, firstName: string, lastName: string) => {
    await authApi.register({ email, password, first_name: firstName, last_name: lastName })
    // auto-login after register
    await login(email, password)
  }, [login])

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {})
    setToken(null)
    setState({ user: null, accessToken: null, loading: false })
  }, [])

  // Returns a valid token, refreshing silently if expired
  const getToken = useCallback(async (): Promise<string | null> => {
    if (tokenRef.current) return tokenRef.current
    try {
      const res = await authApi.refresh()
      setToken(res.access_token)
      return res.access_token
    } catch {
      return null
    }
  }, [])

  // Forces a token refresh — call after subscription payment so the new JWT
  // includes subscribed: true
  const refreshToken = useCallback(async (): Promise<void> => {
    try {
      const res = await authApi.refresh()
      setToken(res.access_token)
      const me = await authApi.me(res.access_token)
      setState(s => ({ ...s, user: me, accessToken: res.access_token }))
    } catch { /* ignore — user will just need to log in again */ }
  }, [])

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, getToken, refreshToken }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
