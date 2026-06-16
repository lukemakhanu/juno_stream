import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

const ADMIN_KEY = 'juno-admin-dev'

export function AdminLogin() {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (key === ADMIN_KEY) {
      sessionStorage.setItem('admin_key', key)
      navigate('/admin/shows')
    } else {
      setError('Invalid admin key')
    }
  }

  return (
    <div style={{
      minHeight: '100svh', background: 'var(--ink)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }}>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <span className="serif" style={{
            fontSize: 22, fontWeight: 700, letterSpacing: '0.08em',
            background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}>
            JUNO ✦ STAGE
          </span>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>Back Office</p>
        </div>

        <div style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '28px 24px' }}>
          {error && (
            <div style={{ background: 'rgba(155,28,28,0.12)', border: '1px solid rgba(155,28,28,0.3)', borderRadius: 6, padding: '9px 14px', marginBottom: 18, fontSize: 13, color: '#e57373' }}>
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 7, textTransform: 'uppercase' }}>
                Admin key
              </label>
              <input
                type="password"
                value={key}
                onChange={e => setKey(e.target.value)}
                placeholder="Enter admin key"
                autoFocus
                required
                style={{
                  width: '100%', padding: '10px 14px', boxSizing: 'border-box',
                  background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
                  borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none',
                }}
                onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
                onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }}
              />
            </div>
            <button
              type="submit"
              style={{
                padding: '11px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 14,
                fontWeight: 700, cursor: 'pointer', letterSpacing: '0.05em',
              }}
            >
              Enter
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
