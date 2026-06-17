import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { subApi, type AccountView, type Plan } from '../api/subscription'
import { authApi } from '../api/auth'

function ProfileSection({ user, getToken, onUpdate }: {
  user: { FirstName: string; LastName: string; Email: string }
  getToken: () => Promise<string | null> | string | null
  onUpdate: (firstName: string, lastName: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [firstName, setFirstName] = useState(user.FirstName)
  const [lastName, setLastName] = useState(user.LastName)
  const [saving, setSaving] = useState(false)
  const [profileError, setProfileError] = useState('')

  const [changingPw, setChangingPw] = useState(false)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSuccess, setPwSuccess] = useState(false)

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setProfileError('')
    try {
      const token = await getToken()
      if (!token) throw new Error('Not signed in')
      await authApi.updateProfile(token, firstName.trim(), lastName.trim())
      onUpdate(firstName.trim(), lastName.trim())
      setEditing(false)
    } catch (err: unknown) {
      setProfileError(err instanceof Error ? err.message : 'Update failed')
    } finally { setSaving(false) }
  }

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPw !== confirmPw) { setPwError('Passwords do not match'); return }
    if (newPw.length < 8) { setPwError('New password must be at least 8 characters'); return }
    setPwSaving(true); setPwError(''); setPwSuccess(false)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not signed in')
      await authApi.changePassword(token, currentPw, newPw)
      setPwSuccess(true)
      setCurrentPw(''); setNewPw(''); setConfirmPw('')
      setTimeout(() => { setChangingPw(false); setPwSuccess(false) }, 2000)
    } catch (err: unknown) {
      setPwError(err instanceof Error ? err.message : 'Failed to change password')
    } finally { setPwSaving(false) }
  }

  return (
    <Section title="Profile">
      {/* Name */}
      {!editing ? (
        <div style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <p style={{ fontSize: 15, color: 'var(--text-primary)', marginBottom: 2 }}>{user.FirstName} {user.LastName}</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{user.Email}</p>
          </div>
          <button
            onClick={() => { setFirstName(user.FirstName); setLastName(user.LastName); setEditing(true) }}
            style={{ fontSize: 13, color: 'var(--gold)', background: 'none', border: '1px solid var(--gold-dim)', borderRadius: 6, padding: '6px 14px', cursor: 'pointer' }}
          >
            Edit name
          </button>
        </div>
      ) : (
        <form onSubmit={handleSaveName} style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '16px 20px', marginBottom: 10 }}>
          {profileError && <p style={{ fontSize: 12, color: '#e57373', marginBottom: 10 }}>{profileError}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
            <input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="First name" required
              style={inputStyle} onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }} onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }} />
            <input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Last name" required
              style={inputStyle} onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }} onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={saving} style={primaryBtnStyle}>{saving ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setEditing(false)} style={ghostBtnStyle}>Cancel</button>
          </div>
        </form>
      )}

      {/* Password */}
      {!changingPw ? (
        <button
          onClick={() => setChangingPw(true)}
          style={{ fontSize: 13, color: 'var(--text-secondary)', background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6, padding: '8px 14px', cursor: 'pointer' }}
        >
          Change password
        </button>
      ) : (
        <form onSubmit={handleChangePw} style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '16px 20px', marginTop: 10 }}>
          {pwError && <p style={{ fontSize: 12, color: '#e57373', marginBottom: 10 }}>{pwError}</p>}
          {pwSuccess && <p style={{ fontSize: 12, color: '#81c784', marginBottom: 10 }}>Password changed successfully.</p>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            <input type="password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} placeholder="Current password" required
              style={inputStyle} onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }} onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }} />
            <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="New password (min 8 chars)" required
              style={inputStyle} onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }} onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }} />
            <input type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} placeholder="Confirm new password" required
              style={inputStyle} onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }} onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={pwSaving} style={primaryBtnStyle}>{pwSaving ? 'Saving…' : 'Change password'}</button>
            <button type="button" onClick={() => { setChangingPw(false); setPwError(''); setCurrentPw(''); setNewPw(''); setConfirmPw('') }} style={ghostBtnStyle}>Cancel</button>
          </div>
        </form>
      )}
    </Section>
  )
}

const inputStyle: React.CSSProperties = {
  padding: '9px 12px', background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
  borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none', width: '100%', boxSizing: 'border-box',
}
const primaryBtnStyle: React.CSSProperties = {
  padding: '9px 20px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
  border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 13, fontWeight: 700, cursor: 'pointer',
}
const ghostBtnStyle: React.CSSProperties = {
  padding: '9px 16px', background: 'none', border: '1px solid var(--ink-border)',
  borderRadius: 6, color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer',
}

export function Account() {
  const { user, logout, getToken, refreshToken } = useAuth()
  const navigate = useNavigate()
  const [account, setAccount] = useState<AccountView | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [loadingAcc, setLoadingAcc] = useState(true)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const token = await getToken()
      if (!token) { navigate('/login'); return }
      const [accRes, plansRes] = await Promise.allSettled([
        subApi.getMyAccount(token),
        subApi.listPlans(),
      ])
      if (accRes.status === 'fulfilled') setAccount(accRes.value)
      if (plansRes.status === 'fulfilled') setPlans(plansRes.value.plans)
      setLoadingAcc(false)
    }
    load()
  }, [getToken, navigate])

  const handleCancel = async () => {
    if (!account?.Subscription) return
    if (!confirm('Cancel your subscription at the end of the current period?')) return
    setCancelling(true)
    try {
      const token = await getToken()
      if (!token) return
      await subApi.cancelSubscription(token, account.AccountID)
      setAccount(prev => prev && prev.Subscription
        ? { ...prev, Subscription: { ...prev.Subscription, CancelAtPeriodEnd: true } }
        : prev
      )
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to cancel')
    } finally {
      setCancelling(false)
    }
  }

  const planName = (planID: string) => plans.find(p => p.id === planID)?.name ?? planID

  if (!user) return null

  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', paddingTop: 'calc(var(--nav-h) + 48px)', paddingBottom: 80 }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '0 24px' }}>
        {/* Header */}
        <div style={{ marginBottom: 40 }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--gold-dim), var(--gold))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, fontWeight: 700, color: '#0a0a0f', marginBottom: 16,
          }}>
            {user.FirstName.charAt(0).toUpperCase()}
          </div>
          <h1 className="serif" style={{ fontSize: 'clamp(24px, 3.5vw, 36px)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
            {user.FirstName} {user.LastName}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>{user.Email}</p>
        </div>

        {error && (
          <div style={{ background: 'rgba(155,28,28,0.12)', border: '1px solid rgba(155,28,28,0.3)', borderRadius: 8, padding: '12px 16px', marginBottom: 24, fontSize: 14, color: '#e57373' }}>
            {error}
          </div>
        )}

        {/* Profile editing */}
        <ProfileSection
          user={user}
          getToken={getToken}
          onUpdate={() => refreshToken()}
        />

        {/* Subscription card */}
        <Section title="Subscription">
          {loadingAcc ? (
            <div style={{ height: 80, background: 'var(--ink-lift)', borderRadius: 8 }} />
          ) : !account?.Subscription ? (
            <div style={{ padding: '24px', border: '1px dashed var(--ink-border)', borderRadius: 8, textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)', marginBottom: 16, fontSize: 15 }}>
                No active subscription
              </p>
              <Link to="/subscribe" style={{
                display: 'inline-block', padding: '10px 24px',
                background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                color: '#0a0a0f', borderRadius: 6, textDecoration: 'none',
                fontSize: 14, fontWeight: 700, letterSpacing: '0.05em',
              }}>
                Choose a plan
              </Link>
            </div>
          ) : (
            <div style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '20px 24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <span className="serif" style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {planName(account.Subscription.PlanID)}
                    </span>
                    <StatusBadge status={account.Subscription.Status} cancelAtPeriodEnd={account.Subscription.CancelAtPeriodEnd} />
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    {account.Subscription.CancelAtPeriodEnd
                      ? `Access until ${formatDate(account.Subscription.CurrentPeriodEnd)}`
                      : `Renews ${formatDate(account.Subscription.CurrentPeriodEnd)}`
                    }
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <Link to="/subscribe" style={{ fontSize: 13, color: 'var(--gold)', textDecoration: 'none', padding: '7px 14px', border: '1px solid var(--gold-dim)', borderRadius: 6 }}>
                    Change plan
                  </Link>
                  {!account.Subscription.CancelAtPeriodEnd && (
                    <button
                      onClick={handleCancel}
                      disabled={cancelling}
                      style={{ fontSize: 13, color: 'var(--text-muted)', background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6, padding: '7px 14px', cursor: 'pointer' }}
                    >
                      {cancelling ? 'Cancelling…' : 'Cancel'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </Section>

        {/* Notification preferences */}
        <NotifyPrefsSection getToken={getToken} />

        {/* 2FA */}
        <TwoFASection getToken={getToken} />

        {/* Profiles */}
        <ProfilesSection getToken={getToken} />

        {/* Family members */}
        {account && (
          <FamilySection
            account={account}
            currentUserID={user.UserID}
            currentUserName={`${user.FirstName} ${user.LastName}`}
            onRefresh={async () => {
              const token = getToken()
              if (token) setAccount(await subApi.getMyAccount(token))
            }}
            getToken={getToken}
          />
        )}

        {/* Sign out */}
        <div style={{ marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--ink-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={async () => { await logout(); navigate('/') }}
              style={{ background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-muted)', padding: '10px 20px', cursor: 'pointer', fontSize: 14, transition: 'border-color 0.2s, color 0.2s' }}
              onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = '#e5737344'; el.style.color = '#e57373' }}
              onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--ink-border)'; el.style.color = 'var(--text-muted)' }}
            >
              Sign out
            </button>
            <button
              onClick={async () => {
                const token = await getToken()
                if (token) await authApi.invalidateSessions(token).catch(() => {})
                await logout(); navigate('/')
              }}
              style={{ background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-muted)', padding: '10px 20px', cursor: 'pointer', fontSize: 14 }}
            >
              Sign out from all devices
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            "Sign out from all devices" signs you out here. Other active sessions will expire within 15 minutes.
          </p>
        </div>

        {/* Danger zone */}
        <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid rgba(239,68,68,0.2)' }}>
          <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#ef4444', marginBottom: 14, opacity: 0.7 }}>Danger zone</p>
          <div style={{ background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.18)', borderRadius: 10, padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <p style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 3 }}>Delete account</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Permanently delete your account and all your data. This cannot be undone.</p>
            </div>
            <button
              onClick={async () => {
                if (!confirm('This will permanently delete your account and all your data. This cannot be undone. Are you sure?')) return
                const token = await getToken()
                if (!token) return
                await authApi.deleteAccount(token).catch(() => {})
                await logout(); navigate('/')
              }}
              style={{ padding: '9px 18px', background: 'none', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 6, color: '#ef4444', fontSize: 13, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.08)' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'none' }}
            >
              Delete my account
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function NotifyPrefsSection({ getToken }: { getToken: () => Promise<string | null> | string | null }) {
  const [newShows, setNewShows] = useState(true)
  const [digest, setDigest] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    ;(async () => {
      const token = await getToken()
      if (!token) return
      try {
        const p = await authApi.getNotifyPrefs(token)
        setNewShows(p.notify_new_shows)
        setDigest(p.notify_digest)
        setLoaded(true)
      } catch { setLoaded(true) }
    })()
  }, [])

  const save = async (ns: boolean, dg: boolean) => {
    setSaving(true)
    const token = await getToken()
    if (token) await authApi.setNotifyPrefs(token, ns, dg).catch(() => {})
    setSaving(false)
  }

  const toggle = (field: 'newShows' | 'digest') => {
    if (field === 'newShows') { const v = !newShows; setNewShows(v); save(v, digest) }
    else { const v = !digest; setDigest(v); save(newShows, v) }
  }

  if (!loaded) return null

  return (
    <Section title="Notifications">
      <div style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, overflow: 'hidden' }}>
        {[
          { key: 'newShows' as const, label: 'New titles', desc: 'Email me when new shows are published', value: newShows },
          { key: 'digest' as const, label: 'Weekly digest', desc: 'A weekly roundup of new content', value: digest },
        ].map((row, i) => (
          <div key={row.key} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 20px', borderTop: i > 0 ? '1px solid var(--ink-border)' : 'none',
          }}>
            <div>
              <p style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 2 }}>{row.label}</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{row.desc}</p>
            </div>
            <button
              onClick={() => !saving && toggle(row.key)}
              aria-pressed={row.value}
              style={{
                width: 44, height: 24, borderRadius: 12, border: 'none', cursor: 'pointer',
                background: row.value ? 'var(--gold)' : 'var(--ink-lift)',
                transition: 'background 0.2s', position: 'relative', flexShrink: 0,
              }}
            >
              <span style={{
                position: 'absolute', top: 3, left: row.value ? 22 : 3, width: 18, height: 18,
                borderRadius: '50%', background: row.value ? '#0a0a0f' : 'var(--text-muted)',
                transition: 'left 0.2s',
              }} />
            </button>
          </div>
        ))}
      </div>
    </Section>
  )
}

function TwoFASection({ getToken }: { getToken: () => Promise<string | null> | string | null }) {
  const [enabled, setEnabled] = useState(false)
  const [otpauth, setOtpauth] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'idle' | 'setup' | 'done'>('idle')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const startSetup = async () => {
    setBusy(true); setErr('')
    const token = await getToken()
    if (!token) { setBusy(false); return }
    try {
      const res = await authApi.totpSetup(token)
      setSecret(res.secret)
      setOtpauth(res.otpauth)
      setStep('setup')
    } catch { setErr('Could not start setup') }
    setBusy(false)
  }

  const verify = async () => {
    setBusy(true); setErr('')
    const token = await getToken()
    if (!token) { setBusy(false); return }
    try {
      await authApi.totpVerify(token, code.trim())
      setEnabled(true); setStep('done')
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Invalid code')
    }
    setBusy(false)
  }

  const disable = async () => {
    if (!confirm('Disable two-factor authentication?')) return
    setBusy(true)
    const token = await getToken()
    if (token) await authApi.totpDisable(token).catch(() => {})
    setEnabled(false); setStep('idle'); setSecret(''); setOtpauth(''); setCode('')
    setBusy(false)
  }

  return (
    <Section title="Two-factor authentication">
      <div style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '16px 20px' }}>
        {enabled || step === 'done' ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ fontSize: 14, color: '#81c784', marginBottom: 2, fontWeight: 600 }}>2FA enabled</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Your account is protected with an authenticator app.</p>
            </div>
            <button onClick={disable} disabled={busy} style={ghostBtnStyle}>Disable</button>
          </div>
        ) : step === 'setup' ? (
          <div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              Scan this code in your authenticator app (Google Authenticator, Authy, etc.), then enter the 6-digit code to confirm.
            </p>
            <div style={{ background: 'white', display: 'inline-block', padding: 8, borderRadius: 8, marginBottom: 12 }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(otpauth)}`} alt="QR code" width={160} height={160} />
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12, fontFamily: 'monospace', letterSpacing: '0.05em' }}>
              Manual key: {secret}
            </p>
            {err && <p style={{ fontSize: 12, color: '#e57373', marginBottom: 8 }}>{err}</p>}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                maxLength={6}
                style={{ ...inputStyle, width: 140 }}
              />
              <button onClick={verify} disabled={busy || code.length < 6} style={primaryBtnStyle}>
                {busy ? 'Verifying…' : 'Confirm'}
              </button>
              <button onClick={() => { setStep('idle'); setErr('') }} style={ghostBtnStyle}>Cancel</button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 2 }}>Authenticator app</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Add an extra layer of security to your account.</p>
            </div>
            <button onClick={startSetup} disabled={busy} style={primaryBtnStyle}>{busy ? '…' : 'Set up'}</button>
          </div>
        )}
      </div>
    </Section>
  )
}

function FamilySection({ account, currentUserID, currentUserName, onRefresh, getToken }: {
  account: AccountView
  currentUserID: string
  currentUserName: string
  onRefresh: () => void
  getToken: () => string | null
}) {
  const [email, setEmail] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setAdding(true); setAddError('')
    try {
      const token = getToken()
      if (!token) throw new Error('Not signed in')
      const found = await authApi.lookupUser(email.trim(), token)
      await subApi.addMember(token, account.AccountID, found.UserID)
      setEmail('')
      onRefresh()
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : 'Could not add member')
    } finally {
      setAdding(false)
    }
  }

  const handleRemove = async (memberID: string) => {
    if (!confirm('Remove this family member?')) return
    setRemoving(memberID)
    try {
      const token = getToken()
      if (!token) return
      await subApi.removeMember(token, account.AccountID, memberID)
      onRefresh()
    } finally {
      setRemoving(null)
    }
  }

  const totalSeats = 4
  const usedSeats = account.Seats?.length ?? 0
  const canAdd = account.AvailableSeats > 0

  return (
    <Section title={`Family members · ${usedSeats} / ${totalSeats} seats`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {account.Seats?.map(seat => {
          const isOwner = seat.Role === 'owner'
          const isYou = seat.UserID === currentUserID
          return (
            <div key={seat.UserID} style={{
              display: 'flex', alignItems: 'center', gap: 14,
              background: 'var(--ink-mid)', border: '1px solid var(--ink-border)',
              borderRadius: 8, padding: '12px 16px',
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                background: isOwner ? 'linear-gradient(135deg, var(--gold-dim), var(--gold))' : 'var(--ink-lift)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 14, fontWeight: 600,
                color: isOwner ? '#0a0a0f' : 'var(--text-muted)',
              }}>
                {isYou ? currentUserName.charAt(0).toUpperCase() : seat.UserID.slice(0, 2).toUpperCase()}
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 2 }}>
                  {isYou ? `${currentUserName} (you)` : seat.UserID}
                </p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'capitalize' }}>{seat.Role}</p>
              </div>
              {!isOwner && !isYou && (
                <button
                  onClick={() => handleRemove(seat.UserID)}
                  disabled={removing === seat.UserID}
                  style={{
                    background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6,
                    color: 'var(--text-muted)', fontSize: 12, padding: '5px 10px', cursor: 'pointer',
                    transition: 'border-color 0.15s, color 0.15s',
                  }}
                  onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = '#e5737344'; el.style.color = '#e57373' }}
                  onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--ink-border)'; el.style.color = 'var(--text-muted)' }}
                >
                  {removing === seat.UserID ? '…' : 'Remove'}
                </button>
              )}
            </div>
          )
        })}

        {/* Add member form */}
        {canAdd && (
          <form onSubmit={handleAdd} style={{
            border: '1px dashed var(--ink-border)', borderRadius: 8, padding: '14px 16px',
          }}>
            {addError && (
              <p style={{ fontSize: 12, color: '#e57373', marginBottom: 10 }}>{addError}</p>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={`Add by email · ${account.AvailableSeats} seat${account.AvailableSeats > 1 ? 's' : ''} left`}
                required
                style={{
                  flex: 1, padding: '9px 12px',
                  background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
                  borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none',
                }}
                onFocus={e => { (e.target as HTMLElement).style.borderColor = 'var(--gold-dim)' }}
                onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--ink-border)' }}
              />
              <button
                type="submit"
                disabled={adding}
                style={{
                  padding: '9px 18px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                  border: 'none', borderRadius: 6, color: '#0a0a0f',
                  fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                }}
              >
                {adding ? 'Adding…' : 'Add'}
              </button>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
              The person must already have a Juno Stage account.
            </p>
          </form>
        )}

        {!canAdd && (
          <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '10px 0' }}>
            All 4 seats are in use. Remove a member to add someone new.
          </p>
        )}
      </div>
    </Section>
  )
}

const AVATAR_COLORS = ['#d4af37', '#3b82f6', '#22c55e', '#ec4899', '#8b5cf6']

interface UserProfile { id: string; name: string; avatar_color: string; is_kids: boolean }

function ProfilesSection({ getToken }: { getToken: () => Promise<string | null> | string | null }) {
  const [profiles, setProfiles] = useState<UserProfile[]>([])
  const [loaded, setLoaded] = useState(false)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(AVATAR_COLORS[0])
  const [isKids, setIsKids] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const load = async () => {
    const token = await getToken()
    if (!token) return
    const res = await fetch('/v1/profiles', { headers: { Authorization: `Bearer ${token}` } })
    if (res.ok) { const d = await res.json(); setProfiles(d.profiles ?? []) }
    setLoaded(true)
  }

  useEffect(() => { load() }, [])

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true); setErr('')
    const token = await getToken()
    if (!token) { setSaving(false); return }
    const res = await fetch('/v1/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: name.trim(), avatar_color: color, is_kids: isKids }),
    })
    if (res.ok) {
      setName(''); setColor(AVATAR_COLORS[0]); setIsKids(false); setAdding(false)
      load()
    } else {
      const d = await res.json()
      setErr(d.error ?? 'Failed to create profile')
    }
    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this profile?')) return
    const token = await getToken()
    if (!token) return
    await fetch(`/v1/profiles/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    load()
  }

  if (!loaded) return null

  return (
    <Section title="Profiles">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {profiles.map(p => (
          <div key={p.id} style={{
            display: 'flex', alignItems: 'center', gap: 14,
            background: 'var(--ink-mid)', border: '1px solid var(--ink-border)',
            borderRadius: 8, padding: '12px 16px',
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
              background: p.avatar_color,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 15, fontWeight: 700, color: '#fff',
            }}>
              {p.name.charAt(0).toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 14, color: 'var(--text-primary)' }}>{p.name}</p>
              {p.is_kids && <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Kids profile</p>}
            </div>
            <button
              onClick={() => handleDelete(p.id)}
              style={{ background: 'none', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-muted)', fontSize: 12, padding: '5px 10px', cursor: 'pointer' }}
              onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = '#e5737344'; el.style.color = '#e57373' }}
              onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--ink-border)'; el.style.color = 'var(--text-muted)' }}
            >
              Delete
            </button>
          </div>
        ))}

        {profiles.length < 5 && !adding && (
          <button
            onClick={() => setAdding(true)}
            style={{ padding: '10px', border: '1px dashed var(--ink-border)', borderRadius: 8, background: 'none', color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer' }}
          >
            + Add profile
          </button>
        )}

        {adding && (
          <form onSubmit={handleAdd} style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 8, padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {err && <p style={{ fontSize: 12, color: '#e57373' }}>{err}</p>}
            <input
              value={name} onChange={e => setName(e.target.value)}
              placeholder="Profile name" required
              style={inputStyle}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Color:</span>
              {AVATAR_COLORS.map(c => (
                <button key={c} type="button" onClick={() => setColor(c)} style={{
                  width: 24, height: 24, borderRadius: '50%', background: c, border: color === c ? '2px solid #fff' : '2px solid transparent', cursor: 'pointer',
                }} />
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={isKids} onChange={e => setIsKids(e.target.checked)} />
              Kids profile
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={saving} style={primaryBtnStyle}>{saving ? 'Creating…' : 'Create'}</button>
              <button type="button" onClick={() => { setAdding(false); setErr('') }} style={ghostBtnStyle}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </Section>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 14 }}>
        {title}
      </h2>
      {children}
    </div>
  )
}

function StatusBadge({ status, cancelAtPeriodEnd }: { status: string; cancelAtPeriodEnd: boolean }) {
  const label = cancelAtPeriodEnd ? 'Cancelling' : status
  const color = cancelAtPeriodEnd ? '#ffb74d' : status === 'active' ? '#81c784' : '#e57373'
  return (
    <span style={{
      fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em',
      color, background: `${color}18`, border: `1px solid ${color}44`,
      padding: '2px 8px', borderRadius: 12,
    }}>
      {label}
    </span>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}
