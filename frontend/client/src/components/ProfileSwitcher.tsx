import { useEffect, useRef, useState } from 'react'
import { useProfile } from '../context/ProfileContext'
import { profilesApi } from '../api/profiles'
import { useAuth } from '../context/AuthContext'

const COLORS = ['#d4af37', '#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#e67e22']

export function ProfileSwitcher() {
  const { profiles, activeProfile, setActiveProfile, reload } = useProfile()
  const { getToken } = useAuth()
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(COLORS[0])
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  if (!activeProfile) return null

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        title="Switch profile"
        style={{
          display: 'flex', alignItems: 'center', gap: 7,
          background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px',
          borderRadius: 6, transition: 'background 0.2s',
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.06)' }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'none' }}
      >
        <Avatar color={activeProfile.avatar_color} name={activeProfile.name} size={28} />
        <span style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {activeProfile.name}
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>▾</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: '110%', right: 0, zIndex: 50, minWidth: 200,
          background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
          borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.5)', overflow: 'hidden',
        }}>
          <p style={{ padding: '10px 16px 6px', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Profiles
          </p>
          {profiles.map(p => (
            <button
              key={p.id}
              onClick={() => { setActiveProfile(p); setOpen(false) }}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                padding: '9px 16px', background: 'none', border: 'none', cursor: 'pointer',
                color: p.id === activeProfile.id ? 'var(--gold)' : 'var(--text-secondary)',
                fontSize: 14, textAlign: 'left',
                borderBottom: '1px solid rgba(255,255,255,0.04)',
              }}
            >
              <Avatar color={p.avatar_color} name={p.name} size={24} />
              {p.name}
              {p.id === activeProfile.id && <span style={{ marginLeft: 'auto', fontSize: 12 }}>✓</span>}
            </button>
          ))}

          {profiles.length < 5 && (
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: '10px 16px' }}>
              {creating ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input
                    autoFocus
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="Profile name"
                    style={{
                      width: '100%', padding: '6px 0', background: 'none',
                      border: 'none', borderBottom: '1px solid var(--ink-border)',
                      color: 'var(--text-primary)', fontSize: 13, outline: 'none', boxSizing: 'border-box',
                    }}
                  />
                  <div style={{ display: 'flex', gap: 6 }}>
                    {COLORS.map(c => (
                      <button
                        key={c}
                        onClick={() => setNewColor(c)}
                        style={{
                          width: 18, height: 18, borderRadius: '50%', background: c,
                          border: newColor === c ? '2px solid white' : '2px solid transparent',
                          cursor: 'pointer', padding: 0,
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      disabled={!newName.trim()}
                      onClick={async () => {
                        if (!newName.trim()) return
                        const token = await getToken()
                        if (!token) return
                        await profilesApi.create(token, newName.trim(), newColor)
                        await reload()
                        setNewName(''); setCreating(false)
                      }}
                      style={{
                        padding: '5px 14px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
                        border: 'none', borderRadius: 4, color: '#0a0a0f', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                        opacity: newName.trim() ? 1 : 0.5,
                      }}
                    >
                      Create
                    </button>
                    <button
                      onClick={() => setCreating(false)}
                      style={{ padding: '5px 14px', background: 'none', border: '1px solid var(--ink-border)', borderRadius: 4, color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setCreating(true)}
                  style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 13, cursor: 'pointer', padding: 0 }}
                >
                  + Add profile
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Avatar({ color, name, size }: { color: string; name: string; size: number }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', background: color, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.42, fontWeight: 700, color: '#fff', userSelect: 'none',
    }}>
      {name.charAt(0).toUpperCase()}
    </div>
  )
}
