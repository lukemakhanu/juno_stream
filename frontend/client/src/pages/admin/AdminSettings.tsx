import { useEffect, useState, useCallback } from 'react'

const ADMIN_KEY = sessionStorage.getItem('admin_key') ?? ''

interface Plan {
  ID: string
  Name: string
  Description: string
  PriceKES: number
  BillingInterval: string
  IntervalMonths: number
  MaxSeats: number
  IsActive: boolean
}

interface SettingsData {
  settings: Record<string, string>
  plans: Plan[]
}

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`/svc/subscription${path}`, {
    ...options,
    headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json', ...options?.headers },
  })
  if (!res.ok) throw new Error(await res.text())
  return res
}

async function saveSetting(key: string, value: string) {
  await apiFetch('/v1/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ [key]: value }),
  })
}

export function AdminSettings() {
  const [data, setData] = useState<SettingsData | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<Record<string, boolean>>({})
  const [planDrafts, setPlanDrafts] = useState<Record<string, Plan>>({})
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }, [])

  useEffect(() => {
    apiFetch('/v1/admin/settings')
      .then(r => r.json())
      .then((d: SettingsData) => {
        setData(d)
        setSettings(d.settings ?? {})
        setPlans(d.plans ?? [])
        const drafts: Record<string, Plan> = {}
        for (const p of d.plans ?? []) drafts[p.ID] = { ...p }
        setPlanDrafts(drafts)
      })
      .catch(console.error)
  }, [])

  async function toggleSetting(key: string, current: string) {
    const next = current === 'true' ? 'false' : 'true'
    setSettings(s => ({ ...s, [key]: next }))
    try {
      await saveSetting(key, next)
      showToast('Saved')
    } catch {
      setSettings(s => ({ ...s, [key]: current }))
      showToast('Save failed')
    }
  }

  async function saveTextSetting(key: string) {
    setSaving(s => ({ ...s, [key]: true }))
    try {
      await saveSetting(key, settings[key] ?? '')
      showToast('Saved')
    } catch {
      showToast('Save failed')
    } finally {
      setSaving(s => ({ ...s, [key]: false }))
    }
  }

  async function savePlan(id: string) {
    const p = planDrafts[id]
    if (!p) return
    setSaving(s => ({ ...s, [id]: true }))
    try {
      await apiFetch(`/v1/admin/plans/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: p.Name,
          description: p.Description,
          price_kes: p.PriceKES,
          max_seats: p.MaxSeats,
          is_active: p.IsActive,
        }),
      })
      setPlans(pl => pl.map(x => x.ID === id ? { ...x, ...p } : x))
      showToast('Plan saved')
    } catch {
      showToast('Save failed')
    } finally {
      setSaving(s => ({ ...s, [id]: false }))
    }
  }

  function updatePlanDraft(id: string, field: keyof Plan, value: unknown) {
    setPlanDrafts(d => ({ ...d, [id]: { ...d[id], [field]: value } }))
  }

  if (!data) return (
    <div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading settings…</div>
  )

  const bool = (key: string) => settings[key] === 'true'

  return (
    <div style={{ padding: '32px 40px', maxWidth: 900 }}>
      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', top: 24, right: 24, zIndex: 9999,
          background: '#1a2a1a', border: '1px solid #2d5a2d', borderRadius: 8,
          padding: '10px 20px', color: '#4ade80', fontSize: 14,
        }}>{toast}</div>
      )}

      <h1 className="serif" style={{ fontSize: 22, color: 'var(--gold)', marginBottom: 8 }}>Settings</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 40 }}>
        Configure platform behaviour, pricing, and feature flags.
      </p>

      {/* ── Subscription Plans ─────────────────────────── */}
      <Section title="Subscription Plans">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {plans.map(plan => {
            const draft = planDrafts[plan.ID] ?? plan
            return (
              <div key={plan.ID} style={{
                background: '#0a0a10', border: '1px solid var(--ink-border)',
                borderRadius: 10, padding: '20px 24px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                  <Toggle
                    checked={draft.IsActive}
                    onChange={v => updatePlanDraft(plan.ID, 'IsActive', v)}
                    label={draft.IsActive ? 'Active' : 'Inactive'}
                  />
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    {plan.BillingInterval.replace('_', ' ')}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 120px 100px', gap: 12, marginBottom: 12 }}>
                  <Field label="Name" value={draft.Name} onChange={v => updatePlanDraft(plan.ID, 'Name', v)} />
                  <Field label="Description" value={draft.Description} onChange={v => updatePlanDraft(plan.ID, 'Description', v)} />
                  <Field label="Price (KES)" value={String(draft.PriceKES)} type="number" onChange={v => updatePlanDraft(plan.ID, 'PriceKES', Number(v))} />
                  <Field label="Max seats" value={String(draft.MaxSeats)} type="number" onChange={v => updatePlanDraft(plan.ID, 'MaxSeats', Number(v))} />
                </div>
                <button
                  onClick={() => savePlan(plan.ID)}
                  disabled={saving[plan.ID]}
                  style={btnStyle(saving[plan.ID])}
                >
                  {saving[plan.ID] ? 'Saving…' : 'Save plan'}
                </button>
              </div>
            )
          })}
        </div>
      </Section>

      {/* ── Payment Methods ────────────────────────────── */}
      <Section title="Payment Methods">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ToggleRow
            label="M-Pesa"
            description="Accept M-Pesa STK Push payments (Kenya)"
            checked={bool('mpesa_enabled')}
            onChange={() => toggleSetting('mpesa_enabled', settings['mpesa_enabled'] ?? 'true')}
          />
          <ToggleRow
            label="Stripe"
            description="Accept card payments via Stripe (requires STRIPE_SECRET_KEY)"
            checked={bool('stripe_enabled')}
            onChange={() => toggleSetting('stripe_enabled', settings['stripe_enabled'] ?? 'false')}
          />
        </div>
      </Section>

      {/* ── Platform ──────────────────────────────────── */}
      <Section title="Platform">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ToggleRow
            label="Allow sign-ups"
            description="When off, new user registrations are blocked"
            checked={bool('allow_signups')}
            onChange={() => toggleSetting('allow_signups', settings['allow_signups'] ?? 'true')}
          />
          <ToggleRow
            label="Maintenance mode"
            description="Show a maintenance banner to all visitors"
            checked={bool('maintenance_mode')}
            onChange={() => toggleSetting('maintenance_mode', settings['maintenance_mode'] ?? 'false')}
          />
        </div>
        <div style={{ marginTop: 20 }}>
          <label style={labelStyle}>Platform tagline</label>
          <input
            value={settings['platform_tagline'] ?? ''}
            onChange={e => setSettings(s => ({ ...s, platform_tagline: e.target.value }))}
            placeholder="e.g. Kenya's premier streaming platform"
            style={inputStyle}
          />
          <button
            onClick={() => saveTextSetting('platform_tagline')}
            disabled={saving['platform_tagline']}
            style={{ ...btnStyle(saving['platform_tagline']), marginTop: 8 }}
          >
            {saving['platform_tagline'] ? 'Saving…' : 'Save tagline'}
          </button>
        </div>
      </Section>

      {/* ── Content ───────────────────────────────────── */}
      <Section title="Content Features">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ToggleRow
            label="Comments"
            description="Allow viewers to post comments on shows"
            checked={bool('comments_enabled')}
            onChange={() => toggleSetting('comments_enabled', settings['comments_enabled'] ?? 'true')}
          />
          <ToggleRow
            label="Watch Party"
            description="Enable synchronized watch party rooms"
            checked={bool('watch_party_enabled')}
            onChange={() => toggleSetting('watch_party_enabled', settings['watch_party_enabled'] ?? 'true')}
          />
        </div>
      </Section>

      {/* ── Announcement Banner ───────────────────────── */}
      <AnnouncementSection />

      {/* ── Promo Codes ───────────────────────────────── */}
      <PromoSection />

      {/* ── Terms & Conditions ────────────────────────── */}
      <Section title="Terms & Conditions">
        <textarea
          value={settings['terms_and_conditions'] ?? ''}
          onChange={e => setSettings(s => ({ ...s, terms_and_conditions: e.target.value }))}
          placeholder="Enter your platform terms and conditions (markdown supported)"
          rows={16}
          style={{ ...inputStyle, resize: 'vertical', fontFamily: 'monospace', fontSize: 13, lineHeight: 1.6 }}
        />
        <button
          onClick={() => saveTextSetting('terms_and_conditions')}
          disabled={saving['terms_and_conditions']}
          style={{ ...btnStyle(saving['terms_and_conditions']), marginTop: 12 }}
        >
          {saving['terms_and_conditions'] ? 'Saving…' : 'Save terms'}
        </button>
      </Section>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 40 }}>
      <h2 style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: 16 }}>
        {title}
      </h2>
      {children}
    </div>
  )
}

function ToggleRow({ label, description, checked, onChange }: {
  label: string; description: string; checked: boolean; onChange: () => void
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      background: '#0a0a10', border: '1px solid var(--ink-border)',
      borderRadius: 10, padding: '14px 20px',
    }}>
      <div>
        <div style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500 }}>{label}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }} onClick={() => onChange(!checked)}>
      {label && <span style={{ fontSize: 12, color: checked ? '#4ade80' : 'var(--text-muted)' }}>{label}</span>}
      <div style={{
        width: 40, height: 22, borderRadius: 11,
        background: checked ? '#166534' : '#1a1a2e',
        border: `1px solid ${checked ? '#4ade80' : 'var(--ink-border)'}`,
        position: 'relative', transition: 'background 0.2s, border-color 0.2s',
        flexShrink: 0,
      }}>
        <div style={{
          position: 'absolute', top: 3, left: checked ? 20 : 3,
          width: 14, height: 14, borderRadius: '50%',
          background: checked ? '#4ade80' : 'var(--text-muted)',
          transition: 'left 0.2s',
        }} />
      </div>
    </div>
  )
}

function Field({ label, value, onChange, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void; type?: string
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        style={inputStyle}
      />
    </div>
  )
}

// ── Announcement section ───────────────────────────────────────────────────────

function AnnouncementSection() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  const send = async () => {
    if (!title.trim()) return
    setSending(true)
    try {
      await fetch('/v1/admin/broadcast', {
        method: 'POST',
        headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), message: message.trim() }),
      })
      setSent(true)
      setTitle(''); setMessage('')
      setTimeout(() => setSent(false), 3000)
    } catch { /* ignore */ }
    finally { setSending(false) }
  }

  return (
    <Section title="Announcement Banner">
      <div style={{ background: '#0a0a10', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '20px 24px' }}>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
          Broadcast a dismissable banner to all active visitors via the SSE stream.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={labelStyle}>Title</label>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Maintenance tonight at 22:00" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Message (optional)</label>
            <input value={message} onChange={e => setMessage(e.target.value)} placeholder="Additional details" style={inputStyle} />
          </div>
          <button onClick={send} disabled={sending || !title.trim()} style={btnStyle(sending || !title.trim())}>
            {sent ? '✓ Sent' : sending ? 'Sending…' : 'Broadcast'}
          </button>
        </div>
      </div>
    </Section>
  )
}

// ── Promo Codes section ────────────────────────────────────────────────────────

interface PromoRow {
  id: string; code: string; description: string; discount_pct: number
  max_uses: number; uses: number; expires_at: string | null; is_active: boolean
}

function PromoSection() {
  const [promos, setPromos] = useState<PromoRow[]>([])
  const [newCode, setNewCode] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPct, setNewPct] = useState('10')
  const [newMax, setNewMax] = useState('0')
  const [newExp, setNewExp] = useState('')
  const [creating, setCreating] = useState(false)

  const load = () => apiFetch('/v1/admin/promo-codes')
    .then(r => r.json())
    .then((d: { promo_codes: PromoRow[] }) => setPromos(d.promo_codes ?? []))
    .catch(() => {})

  useEffect(() => { load() }, [])

  const create = async () => {
    if (!newCode.trim() || !newPct) return
    setCreating(true)
    try {
      await apiFetch('/v1/admin/promo-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: newCode.trim().toUpperCase(),
          description: newDesc.trim(),
          discount_pct: parseInt(newPct),
          max_uses: parseInt(newMax) || 0,
          expires_at: newExp || undefined,
        }),
      })
      setNewCode(''); setNewDesc(''); setNewPct('10'); setNewMax('0'); setNewExp('')
      load()
    } catch { /* ignore */ }
    finally { setCreating(false) }
  }

  const deactivate = async (id: string) => {
    await apiFetch(`/v1/admin/promo-codes/${id}`, { method: 'DELETE' })
    load()
  }

  return (
    <Section title="Promo Codes">
      <div style={{ background: '#0a0a10', border: '1px solid var(--ink-border)', borderRadius: 10, padding: '20px 24px', marginBottom: 16 }}>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>Create a new code:</p>
        <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr 80px 80px 140px', gap: 10, marginBottom: 12, alignItems: 'end' }}>
          <div>
            <label style={labelStyle}>Code</label>
            <input value={newCode} onChange={e => setNewCode(e.target.value.toUpperCase())} placeholder="LAUNCH20" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Description</label>
            <input value={newDesc} onChange={e => setNewDesc(e.target.value)} placeholder="Launch offer" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>% Off</label>
            <input type="number" min={1} max={100} value={newPct} onChange={e => setNewPct(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Max uses (0=∞)</label>
            <input type="number" min={0} value={newMax} onChange={e => setNewMax(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Expires (optional)</label>
            <input type="date" value={newExp} onChange={e => setNewExp(e.target.value)} style={inputStyle} />
          </div>
        </div>
        <button onClick={create} disabled={creating || !newCode.trim()} style={btnStyle(creating || !newCode.trim())}>
          {creating ? 'Creating…' : '+ Create code'}
        </button>
      </div>

      {promos.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {promos.map(p => (
            <div key={p.id} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              background: '#0a0a10', border: `1px solid ${p.is_active ? 'var(--ink-border)' : '#1a1a1a'}`,
              borderRadius: 8, padding: '12px 16px',
              opacity: p.is_active ? 1 : 0.45,
            }}>
              <code style={{ fontSize: 14, color: 'var(--gold)', fontWeight: 700, minWidth: 120 }}>{p.code}</code>
              <span style={{ fontSize: 13, color: '#4ade80', minWidth: 60 }}>{p.discount_pct}% off</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', flex: 1 }}>{p.description || '—'}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 80 }}>{p.uses}/{p.max_uses === 0 ? '∞' : p.max_uses} used</span>
              {p.expires_at && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>exp {p.expires_at.slice(0, 10)}</span>}
              {p.is_active && (
                <button onClick={() => deactivate(p.id)} style={{ background: 'none', border: '1px solid #333', borderRadius: 4, color: 'var(--text-muted)', fontSize: 11, padding: '3px 8px', cursor: 'pointer' }}>
                  Deactivate
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 11, color: 'var(--text-muted)',
  textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5,
}

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box',
  background: '#0d0d1a', border: '1px solid var(--ink-border)',
  borderRadius: 6, padding: '8px 12px',
  color: 'var(--text-primary)', fontSize: 14, outline: 'none',
}

const btnStyle = (disabled?: boolean): React.CSSProperties => ({
  padding: '7px 18px', borderRadius: 6,
  background: disabled ? '#1a1a2e' : 'rgba(212,175,55,0.12)',
  border: '1px solid var(--gold)',
  color: disabled ? 'var(--text-muted)' : 'var(--gold)',
  fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.6 : 1,
})
