import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string })?.from ?? '/'
  const message = (location.state as { message?: string })?.message ?? ''

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate(from, { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100svh',
      background: 'var(--ink)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Ambient glow */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse 60% 50% at 50% 40%, rgba(212,175,55,0.06) 0%, transparent 70%)',
      }} />

      <div style={{ width: '100%', maxWidth: 420, position: 'relative', zIndex: 1 }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <span className="serif" style={{
              fontSize: 26, fontWeight: 700, letterSpacing: '0.08em',
              background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
            }}>
              JUNO ✦ STAGE
            </span>
          </Link>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 8 }}>
            Sign in to your account
          </p>
        </div>

        {/* Card */}
        <div style={{
          background: 'var(--ink-mid)',
          border: '1px solid var(--ink-border)',
          borderRadius: 12,
          padding: '36px 32px',
        }}>
          {message && (
            <div style={{
              background: 'rgba(76,175,80,0.1)',
              border: '1px solid rgba(76,175,80,0.35)',
              borderRadius: 6,
              padding: '10px 14px',
              marginBottom: 20,
              fontSize: 14,
              color: '#81c784',
            }}>
              {message}
            </div>
          )}

          {error && (
            <div style={{
              background: 'rgba(155,28,28,0.15)',
              border: '1px solid rgba(155,28,28,0.4)',
              borderRadius: 6,
              padding: '10px 14px',
              marginBottom: 20,
              fontSize: 14,
              color: '#e57373',
            }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="you@example.com"
              autoComplete="email"
            />
            <Field
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
              placeholder="••••••••"
              autoComplete="current-password"
            />

            <button
              type="submit"
              disabled={loading}
              style={{
                marginTop: 4,
                padding: '13px',
                background: loading ? 'var(--gold-dim)' : 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                border: 'none',
                borderRadius: 6,
                color: '#0a0a0f',
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: '0.05em',
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'opacity 0.2s',
              }}
            >
              {loading ? 'Signing in…' : 'Sign In'}
            </button>

            <div style={{ textAlign: 'center' }}>
              <Link to="/forgot-password" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>
                Forgot password?
              </Link>
            </div>
          </form>
        </div>

        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 14, color: 'var(--text-muted)' }}>
          Don't have an account?{' '}
          <Link to="/register" state={{ from }} style={{ color: 'var(--gold)', textDecoration: 'none', fontWeight: 500 }}>
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}

function Field({ label, type, value, onChange, placeholder, autoComplete }: {
  label: string
  type: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  autoComplete?: string
}) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 7, letterSpacing: '0.03em' }}>
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
        style={{
          width: '100%',
          padding: '11px 14px',
          background: 'var(--ink-lift)',
          border: '1px solid var(--ink-border)',
          borderRadius: 6,
          color: 'var(--text-primary)',
          fontSize: 15,
          outline: 'none',
          transition: 'border-color 0.2s',
          boxSizing: 'border-box',
        }}
        onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
        onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }}
      />
    </div>
  )
}
