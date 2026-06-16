import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '../api/auth'

export function ResetPassword() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const strength = password.length === 0 ? 0
    : password.length < 8 ? 1
    : password.length < 12 ? 2
    : /[A-Z]/.test(password) && /[0-9]/.test(password) ? 4 : 3

  const strengthLabel = ['', 'Too short', 'Weak', 'Good', 'Strong']
  const strengthColor = ['', '#e57373', '#ffb74d', '#81c784', '#4caf50']

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) { setError('Passwords do not match'); return }
    if (!token) { setError('Invalid or missing reset token'); return }
    setLoading(true); setError('')
    try {
      await authApi.resetPassword(token, password)
      navigate('/login', { state: { message: 'Password updated — please sign in.' } })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reset failed. The link may have expired.')
    } finally {
      setLoading(false)
    }
  }

  if (!token) return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>Invalid reset link.</p>
        <Link to="/forgot-password" style={{ color: 'var(--gold)', textDecoration: 'none', fontSize: 14 }}>Request a new one →</Link>
      </div>
    </div>
  )

  return (
    <div style={{
      minHeight: '100svh', background: 'var(--ink)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <span className="serif" style={{
              fontSize: 22, fontWeight: 700, letterSpacing: '0.08em',
              background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
            }}>JUNO ✦ STAGE</span>
          </Link>
        </div>

        <div style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '32px 28px' }}>
          <h1 className="serif" style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 24 }}>
            Choose a new password
          </h1>

          {error && (
            <div style={{ background: 'rgba(155,28,28,0.12)', border: '1px solid rgba(155,28,28,0.3)', borderRadius: 6, padding: '10px 14px', marginBottom: 20, fontSize: 13, color: '#e57373' }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <label style={labelStyle}>New password</label>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="At least 8 characters" required minLength={8} autoFocus
                style={inputStyle}
                onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
                onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }}
              />
              {password.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ height: 3, borderRadius: 2, background: 'var(--ink-border)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${strength * 25}%`, background: strengthColor[strength], transition: 'width 0.3s, background 0.3s' }} />
                  </div>
                  <p style={{ fontSize: 11, color: strengthColor[strength], marginTop: 4 }}>{strengthLabel[strength]}</p>
                </div>
              )}
            </div>

            <div>
              <label style={labelStyle}>Confirm password</label>
              <input
                type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
                placeholder="Repeat password" required
                style={{ ...inputStyle, borderColor: confirm && confirm !== password ? '#e5737388' : undefined }}
                onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
                onBlur={e => { (e.target as HTMLElement).style.borderColor = confirm && confirm !== password ? '#e5737388' : 'var(--ink-border)' }}
              />
            </div>

            <button type="submit" disabled={loading || strength < 2} style={{ ...goldBtn, opacity: strength < 2 ? 0.5 : 1 }}>
              {loading ? 'Updating…' : 'Set new password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.05em',
  color: 'var(--text-secondary)', marginBottom: 8, textTransform: 'uppercase',
}
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '11px 14px', boxSizing: 'border-box',
  background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
  borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none',
}
const goldBtn: React.CSSProperties = {
  padding: '12px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
  border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 14, fontWeight: 700,
  cursor: 'pointer', letterSpacing: '0.05em',
}
