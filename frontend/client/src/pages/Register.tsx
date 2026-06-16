import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string })?.from ?? '/'

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    setLoading(true)
    try {
      await register(email, password, firstName, lastName)
      navigate(from, { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed')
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
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse 60% 50% at 50% 40%, rgba(155,28,28,0.06) 0%, transparent 70%)',
      }} />

      <div style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}>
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
            Start your theatrical journey
          </p>
        </div>

        <div style={{
          background: 'var(--ink-mid)',
          border: '1px solid var(--ink-border)',
          borderRadius: 12,
          padding: '36px 32px',
        }}>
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="First name" type="text" value={firstName} onChange={setFirstName}
                placeholder="Amara" autoComplete="given-name" />
              <Field label="Last name" type="text" value={lastName} onChange={setLastName}
                placeholder="Osei" autoComplete="family-name" />
            </div>
            <Field label="Email" type="email" value={email} onChange={setEmail}
              placeholder="you@example.com" autoComplete="email" />
            <div>
              <Field label="Password" type="password" value={password} onChange={setPassword}
                placeholder="Min. 8 characters" autoComplete="new-password" />
              {password.length > 0 && (
                <PasswordStrength password={password} />
              )}
            </div>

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
              {loading ? 'Creating account…' : 'Create Account'}
            </button>
          </form>
        </div>

        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 14, color: 'var(--text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" state={{ from }} style={{ color: 'var(--gold)', textDecoration: 'none', fontWeight: 500 }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}

function Field({ label, type, value, onChange, placeholder, autoComplete }: {
  label: string; type: string; value: string
  onChange: (v: string) => void; placeholder: string; autoComplete?: string
}) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 7, letterSpacing: '0.03em' }}>
        {label}
      </label>
      <input
        type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} autoComplete={autoComplete} required
        style={{
          width: '100%', padding: '11px 14px',
          background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
          borderRadius: 6, color: 'var(--text-primary)', fontSize: 15,
          outline: 'none', transition: 'border-color 0.2s', boxSizing: 'border-box',
        }}
        onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
        onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }}
      />
    </div>
  )
}

function PasswordStrength({ password }: { password: string }) {
  const score = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length

  const labels = ['Weak', 'Fair', 'Good', 'Strong']
  const colors = ['#e57373', '#ffb74d', '#aed581', '#81c784']

  return (
    <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ display: 'flex', gap: 4, flex: 1 }}>
        {[1, 2, 3, 4].map(i => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 2,
            background: i <= score ? colors[score - 1] : 'var(--ink-border)',
            transition: 'background 0.3s',
          }} />
        ))}
      </div>
      <span style={{ fontSize: 11, color: score > 0 ? colors[score - 1] : 'var(--text-muted)', minWidth: 40 }}>
        {score > 0 ? labels[score - 1] : ''}
      </span>
    </div>
  )
}
