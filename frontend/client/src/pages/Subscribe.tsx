import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { subApi, type Plan } from '../api/subscription'

const INTERVAL_LABEL: Record<string, string> = {
  monthly: 'per month',
  quarterly: 'per 3 months',
  half_yearly: 'per 6 months',
  yearly: 'per year',
}

const SAVINGS: Record<string, string | null> = {
  monthly: null,
  quarterly: 'Save 13%',
  half_yearly: 'Save 20%',
  yearly: 'Save 42%',
}

export function Subscribe() {
  const { user, getToken } = useAuth()
  const navigate = useNavigate()
  const [plans, setPlans] = useState<Plan[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [checkingOut, setCheckingOut] = useState(false)
  const [error, setError] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [promoResult, setPromoResult] = useState<{ id: string; discount_pct: number; description: string } | null>(null)
  const [promoError, setPromoError] = useState('')
  const [promoChecking, setPromoChecking] = useState(false)

  useEffect(() => {
    subApi.listPlans()
      .then(r => {
        setPlans(r.plans)
        // default to yearly
        const yearly = r.plans.find(p => p.billing_interval === 'yearly')
        if (yearly) setSelected(yearly.id)
      })
      .catch(() => setError('Could not load plans'))
      .finally(() => setLoading(false))
  }, [])

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) return
    setPromoChecking(true)
    setPromoError('')
    setPromoResult(null)
    try {
      const res = await fetch('/svc/subscription/v1/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoCode.trim().toUpperCase() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Invalid code')
      setPromoResult(data)
    } catch (e: unknown) {
      setPromoError(e instanceof Error ? e.message : 'Invalid promo code')
    } finally {
      setPromoChecking(false)
    }
  }

  const handleSubscribe = async () => {
    if (!selected) return
    if (!user) { navigate('/login', { state: { from: '/subscribe' } }); return }

    setCheckingOut(true)
    setError('')
    try {
      const token = await getToken()
      if (!token) { navigate('/login'); return }

      // Ensure account exists
      let accountID: string
      try {
        const acc = await subApi.getMyAccount(token)
        accountID = acc.AccountID
      } catch {
        const created = await subApi.createAccount(token)
        accountID = created.account_id
      }

      const { checkout_url } = await subApi.checkout(token, accountID, selected)
      window.location.href = checkout_url
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Checkout failed')
      setCheckingOut(false)
    }
  }

  return (
    <div style={{
      minHeight: '100svh',
      background: 'var(--ink)',
      paddingTop: 'calc(var(--nav-h) + 48px)',
      paddingBottom: 80,
    }}>
      {/* Ambient radial */}
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', background: 'radial-gradient(ellipse 70% 40% at 50% 20%, rgba(212,175,55,0.05) 0%, transparent 70%)' }} />

      <div style={{ maxWidth: 960, margin: '0 auto', padding: '0 24px', position: 'relative' }}>
        {/* Demo pay banner */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          background: 'rgba(129,200,132,0.08)', border: '1px solid rgba(129,200,132,0.25)',
          borderRadius: 10, padding: '14px 20px', marginBottom: 40,
        }}>
          <span style={{ fontSize: 20 }}>🧪</span>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: '#81c784', marginBottom: 2 }}>Demo mode — no payment required</p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Stripe is not connected. Clicking "Continue to checkout" activates your subscription instantly with no card needed.</p>
          </div>
        </div>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 56 }}>
          <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 14 }}>
            Choose your plan
          </p>
          <h1 className="serif" style={{ fontSize: 'clamp(32px, 5vw, 54px)', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.1, marginBottom: 16 }}>
            Curtain up on world-class theatre
          </h1>
          <p style={{ fontSize: 16, color: 'var(--text-secondary)', maxWidth: 480, margin: '0 auto', lineHeight: 1.6 }}>
            Unlimited access to every show in our archive. Watch on up to 4 screens. Cancel anytime.
          </p>
        </div>

        {loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            {[1,2,3,4].map(i => <div key={i} style={{ height: 280, borderRadius: 12, background: 'var(--ink-lift)' }} />)}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 40 }}>
            {plans.map(plan => {
              const isSelected = selected === plan.id
              const isYearly = plan.billing_interval === 'yearly'
              const savings = SAVINGS[plan.billing_interval]
              return (
                <button
                  key={plan.id}
                  onClick={() => setSelected(plan.id)}
                  style={{
                    background: isSelected ? 'rgba(212,175,55,0.08)' : 'var(--ink-mid)',
                    border: isSelected ? '2px solid var(--gold)' : '2px solid var(--ink-border)',
                    borderRadius: 12,
                    padding: '28px 24px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.2s var(--ease-theatre)',
                    position: 'relative',
                    transform: isSelected ? 'translateY(-2px)' : 'none',
                    boxShadow: isSelected ? '0 12px 40px rgba(212,175,55,0.12)' : 'none',
                  }}
                >
                  {isYearly && (
                    <div style={{
                      position: 'absolute', top: -1, right: 16,
                      background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                      color: '#0a0a0f', fontSize: 10, fontWeight: 700,
                      padding: '3px 10px', borderRadius: '0 0 6px 6px',
                      letterSpacing: '0.08em', textTransform: 'uppercase',
                    }}>
                      Best value
                    </div>
                  )}

                  <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: isSelected ? 'var(--gold)' : 'var(--text-muted)', marginBottom: 10 }}>
                    {plan.name}
                  </p>

                  <div style={{ marginBottom: 12 }}>
                    <span className="serif" style={{ fontSize: 36, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>
                      KES {plan.price_kes.toLocaleString()}
                    </span>
                  </div>

                  <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
                    {INTERVAL_LABEL[plan.billing_interval]}
                  </p>

                  {savings && (
                    <span style={{
                      fontSize: 11, fontWeight: 600, color: '#81c784',
                      background: 'rgba(129,200,132,0.1)', border: '1px solid rgba(129,200,132,0.3)',
                      padding: '2px 8px', borderRadius: 12,
                    }}>
                      {savings}
                    </span>
                  )}

                  {isSelected && (
                    <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 16, height: 16, borderRadius: '50%', background: 'var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                          <polyline points="2,6 5,9 10,3" stroke="#0a0a0f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--gold)' }}>Selected</span>
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Promo code */}
        <div style={{ maxWidth: 360, margin: '0 auto 28px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={promoCode}
              onChange={e => { setPromoCode(e.target.value.toUpperCase()); setPromoResult(null); setPromoError('') }}
              onKeyDown={e => e.key === 'Enter' && handleApplyPromo()}
              placeholder="Promo code"
              style={{
                flex: 1, padding: '10px 14px',
                background: 'var(--ink-lift)', border: `1px solid ${promoResult ? '#4ade80' : 'var(--ink-border)'}`,
                borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none',
                letterSpacing: '0.08em',
              }}
            />
            <button
              onClick={handleApplyPromo}
              disabled={promoChecking || !promoCode.trim()}
              style={{
                padding: '10px 18px', background: 'transparent',
                border: '1px solid var(--gold-dim)', borderRadius: 6,
                color: 'var(--gold)', fontSize: 13, cursor: 'pointer',
                opacity: promoChecking || !promoCode.trim() ? 0.5 : 1,
              }}
            >
              {promoChecking ? '…' : 'Apply'}
            </button>
          </div>
          {promoResult && (
            <p style={{ fontSize: 13, color: '#4ade80', margin: 0 }}>
              ✓ {promoResult.discount_pct}% off applied{promoResult.description ? ` — ${promoResult.description}` : ''}
            </p>
          )}
          {promoError && <p style={{ fontSize: 13, color: '#ef4444', margin: 0 }}>{promoError}</p>}
        </div>

        {error && (
          <p style={{ textAlign: 'center', color: '#e57373', fontSize: 14, marginBottom: 20 }}>{error}</p>
        )}

        {/* CTA */}
        <div style={{ textAlign: 'center' }}>
          <button
            onClick={handleSubscribe}
            disabled={!selected || checkingOut || loading}
            style={{
              padding: '15px 48px',
              background: selected && !checkingOut ? 'linear-gradient(135deg, var(--gold-light), var(--gold))' : 'var(--gold-dim)',
              border: 'none', borderRadius: 6,
              color: '#0a0a0f', fontSize: 16, fontWeight: 700,
              letterSpacing: '0.06em', cursor: selected && !checkingOut ? 'pointer' : 'not-allowed',
              transition: 'transform 0.15s, box-shadow 0.15s',
            }}
            onMouseEnter={e => { if (selected) { const el = e.currentTarget as HTMLElement; el.style.transform = 'translateY(-1px)'; el.style.boxShadow = '0 8px 30px rgba(212,175,55,0.35)' }}}
            onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'none'; el.style.boxShadow = 'none' }}
          >
            {checkingOut ? 'Redirecting to checkout…' : user ? 'Continue to checkout' : 'Sign in to subscribe'}
          </button>

          <p style={{ marginTop: 16, fontSize: 13, color: 'var(--text-muted)' }}>
            Demo mode: activates instantly · Cancel anytime · Up to 4 family screens
          </p>
        </div>

        {/* Features */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 24, marginTop: 72 }}>
          {[
            { icon: '🎭', title: 'Full archive', desc: 'Every recorded show, past and present' },
            { icon: '👨‍👩‍👧‍👦', title: 'Family plan', desc: 'Up to 4 screens on one account' },
            { icon: '📱', title: 'Any device', desc: 'Web now, mobile app coming soon' },
            { icon: '✕', title: 'No commitment', desc: 'Cancel or change plan at any time' },
          ].map(f => (
            <div key={f.title} style={{ textAlign: 'center', padding: '20px 12px' }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>{f.icon}</div>
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>{f.title}</p>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
