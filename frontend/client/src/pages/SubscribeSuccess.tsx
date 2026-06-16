import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function SubscribeSuccess() {
  const { refreshToken } = useAuth()
  const starsRef = useRef<HTMLDivElement>(null)

  // Refresh JWT so the new token includes subscribed: true
  useEffect(() => { refreshToken() }, [])

  // Simple particle burst effect
  useEffect(() => {
    const container = starsRef.current
    if (!container) return
    for (let i = 0; i < 24; i++) {
      const star = document.createElement('div')
      const angle = (i / 24) * 360
      const dist = 60 + Math.random() * 80
      star.style.cssText = `
        position:absolute; width:4px; height:4px; border-radius:50%;
        background:${Math.random() > 0.5 ? 'var(--gold)' : 'var(--gold-light)'};
        top:50%; left:50%; margin:-2px;
        transform:translate(${Math.cos((angle * Math.PI) / 180) * dist}px, ${Math.sin((angle * Math.PI) / 180) * dist}px);
        opacity:0;
        animation: starBurst 0.8s ${i * 0.025}s ease-out forwards;
      `
      container.appendChild(star)
    }
  }, [])

  return (
    <div style={{
      minHeight: '100svh', background: 'var(--ink)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '24px', position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 60% 50% at 50% 40%, rgba(212,175,55,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

      <div style={{ textAlign: 'center', maxWidth: 480, position: 'relative', zIndex: 1 }}>
        {/* Icon with burst */}
        <div ref={starsRef} style={{ position: 'relative', width: 100, height: 100, margin: '0 auto 32px' }}>
          <div style={{
            width: 100, height: 100, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--gold-dim), var(--gold))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 42,
          }}>
            🎭
          </div>
        </div>

        <h1 className="serif" style={{ fontSize: 'clamp(28px, 5vw, 48px)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16, lineHeight: 1.1 }}>
          Welcome to the stage
        </h1>
        <p style={{ fontSize: 16, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 36 }}>
          Your subscription is active. Every show in our archive is now yours to watch — whenever the curtain calls.
        </p>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/" style={{
            padding: '12px 28px',
            background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
            color: '#0a0a0f', borderRadius: 6, textDecoration: 'none',
            fontSize: 15, fontWeight: 700, letterSpacing: '0.05em',
          }}>
            Start watching
          </Link>
          <Link to="/account" style={{
            padding: '12px 22px',
            background: 'rgba(244,240,232,0.08)', border: '1px solid rgba(244,240,232,0.15)',
            color: 'var(--text-primary)', borderRadius: 6, textDecoration: 'none',
            fontSize: 15, fontWeight: 500,
          }}>
            My account
          </Link>
        </div>
      </div>

      <style>{`
        @keyframes starBurst {
          0%   { opacity: 0; transform: translate(0,0) scale(0); }
          60%  { opacity: 1; }
          100% { opacity: 0; }
        }
      `}</style>
    </div>
  )
}
