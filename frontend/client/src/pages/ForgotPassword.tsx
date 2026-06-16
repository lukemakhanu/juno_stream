import { useState } from 'react'
import { Link } from 'react-router-dom'
import { authApi } from '../api/auth'

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    await authApi.forgotPassword(email)
    setSent(true)
    setLoading(false)
  }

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
          {sent ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 40, marginBottom: 16 }}>✉️</div>
              <h2 className="serif" style={{ fontSize: 22, color: 'var(--text-primary)', marginBottom: 10 }}>Check your email</h2>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 24 }}>
                If <strong style={{ color: 'var(--text-primary)' }}>{email}</strong> is registered, you'll receive a reset link shortly.
              </p>
              <Link to="/login" style={{ fontSize: 14, color: 'var(--gold)', textDecoration: 'none' }}>
                ← Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <h1 className="serif" style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                Reset password
              </h1>
              <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 28, lineHeight: 1.5 }}>
                Enter your email and we'll send you a reset link.
              </p>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div>
                  <label style={labelStyle}>Email address</label>
                  <input
                    type="email" value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com" required autoFocus
                    style={inputStyle}
                    onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
                    onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }}
                  />
                </div>

                <button type="submit" disabled={loading} style={goldBtn}>
                  {loading ? 'Sending…' : 'Send reset link'}
                </button>
              </form>

              <p style={{ textAlign: 'center', marginTop: 20, fontSize: 14, color: 'var(--text-muted)' }}>
                <Link to="/login" style={{ color: 'var(--gold)', textDecoration: 'none' }}>← Back to sign in</Link>
              </p>
            </>
          )}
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
