import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const BASE = '/v1'

interface PartyEvent {
  kind: 'play' | 'pause' | 'seek' | 'chat' | 'join' | 'leave'
  user_id: string
  name?: string
  position?: number
  message?: string
  ts: string
}

interface RoomInfo {
  code: string
  episode_id: string
  host_id: string
  member_count: number
}

export function WatchParty() {
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const { user, getToken } = useAuth()

  const [room, setRoom] = useState<RoomInfo | null>(null)
  const [events, setEvents] = useState<PartyEvent[]>([])
  const [chatMsg, setChatMsg] = useState('')
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const videoRef = useRef<HTMLVideoElement>(null)
  const eventsEndRef = useRef<HTMLDivElement>(null)
  const ignoreRemote = useRef(false)

  const myName = user ? `${user.FirstName} ${user.LastName}`.trim() : 'Guest'

  // Load room info
  useEffect(() => {
    if (!code) return
    fetch(`${BASE}/party/${code}`, { headers: { Authorization: '' } })
      .then(r => { if (!r.ok) throw new Error('Room not found'); return r.json() })
      .then(data => { setRoom(data); setLoading(false) })
      .catch(() => { setError('Room not found or expired.'); setLoading(false) })
  }, [code])

  // SSE stream
  useEffect(() => {
    if (!room || !user) return
    let es: EventSource
    getToken().then(token => {
      if (!token) return
      const url = `${BASE}/party/${room.code}/stream?token=${encodeURIComponent(token)}&name=${encodeURIComponent(myName)}`
      es = new EventSource(url)
      es.onmessage = e => {
        try {
          const ev: PartyEvent = JSON.parse(e.data)
          setEvents(prev => [...prev.slice(-199), ev])

          const v = videoRef.current
          if (!v) return
          ignoreRemote.current = true
          if (ev.kind === 'play') { v.currentTime = ev.position ?? v.currentTime; v.play().catch(() => {}); setPlaying(true) }
          if (ev.kind === 'pause') { v.pause(); setPlaying(false) }
          if (ev.kind === 'seek' && ev.position !== undefined) { v.currentTime = ev.position }
          setTimeout(() => { ignoreRemote.current = false }, 300)
        } catch { /* ignore parse errors */ }
      }
    })
    return () => es?.close()
  }, [room, user])

  useEffect(() => {
    eventsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [events])

  const sendEvent = async (ev: Partial<PartyEvent>) => {
    const token = await getToken()
    if (!token || !room) return
    await fetch(`${BASE}/party/${room.code}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...ev, ts: new Date().toISOString() }),
    })
  }

  const handlePlay = () => {
    if (ignoreRemote.current) return
    const v = videoRef.current
    setPlaying(true)
    sendEvent({ kind: 'play', position: v?.currentTime ?? 0 })
  }

  const handlePause = () => {
    if (ignoreRemote.current) return
    const v = videoRef.current
    setPlaying(false)
    sendEvent({ kind: 'pause', position: v?.currentTime ?? 0 })
  }

  const handleSeeked = () => {
    if (ignoreRemote.current) return
    const v = videoRef.current
    sendEvent({ kind: 'seek', position: v?.currentTime ?? 0 })
  }

  const handleChat = async () => {
    if (!chatMsg.trim()) return
    await sendEvent({ kind: 'chat', message: chatMsg.trim(), name: myName })
    setChatMsg('')
  }

  if (loading) return <Screen><p style={{ color: 'var(--text-muted)' }}>Loading room…</p></Screen>
  if (error) return (
    <Screen>
      <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>{error}</p>
      <Link to="/" style={{ color: 'var(--gold)', fontSize: 14 }}>← Home</Link>
    </Screen>
  )
  if (!user) return (
    <Screen>
      <p style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Sign in to join this watch party.</p>
      <button onClick={() => navigate('/login')} style={goldBtn}>Sign in</button>
    </Screen>
  )

  return (
    <div style={{ minHeight: '100svh', background: '#000', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <div style={{ padding: '10px 20px', background: 'rgba(10,10,15,0.9)', borderBottom: '1px solid var(--ink-border)', display: 'flex', alignItems: 'center', gap: 16 }}>
        <Link to="/" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: 13 }}>← Exit</Link>
        <span className="serif" style={{ color: 'var(--gold)', fontWeight: 700, letterSpacing: '0.06em' }}>Watch Party</span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--ink-lift)', padding: '3px 10px', borderRadius: 4, fontFamily: 'monospace', letterSpacing: '0.1em' }}>
          {room?.code.toUpperCase()}
        </span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{room?.member_count ?? 0} watching</span>
        <button
          onClick={() => { navigator.clipboard.writeText(window.location.href) }}
          style={{ marginLeft: 'auto', background: 'none', border: '1px solid var(--ink-border)', borderRadius: 4, color: 'var(--text-muted)', fontSize: 12, padding: '4px 12px', cursor: 'pointer' }}
        >
          Copy invite link
        </button>
      </div>

      {/* Main layout */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Video */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
          <video
            ref={videoRef}
            src={`https://media.w3.org/2010/05/sintel/trailer.mp4`}
            style={{ width: '100%', maxHeight: 'calc(100svh - 52px)', objectFit: 'contain' }}
            controls={false}
            onPlay={handlePlay}
            onPause={handlePause}
            onSeeked={handleSeeked}
            onTimeUpdate={() => setPosition(videoRef.current?.currentTime ?? 0)}
            onClick={() => {
              const v = videoRef.current
              if (!v) return
              v.paused ? v.play().catch(() => {}) : v.pause()
            }}
          />
          {/* Simple play/pause overlay */}
          <div style={{ position: 'absolute', bottom: 60, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 16 }}>
            <button
              onClick={() => { const v = videoRef.current; if (v) v.paused ? v.play().catch(() => {}) : v.pause() }}
              style={{ ...goldBtn, padding: '9px 24px' }}
            >
              {playing ? '⏸ Pause' : '▶ Play'}
            </button>
          </div>
        </div>

        {/* Chat sidebar */}
        <div style={{ width: 300, display: 'flex', flexDirection: 'column', background: 'var(--ink-mid)', borderLeft: '1px solid var(--ink-border)' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--ink-border)', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
            Live Chat
          </div>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {events.map((ev, i) => {
              if (ev.kind === 'chat') return (
                <div key={i}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)' }}>{ev.name ?? ev.user_id} </span>
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{ev.message}</span>
                </div>
              )
              if (ev.kind === 'join' || ev.kind === 'leave') return (
                <p key={i} style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  {ev.name ?? ev.user_id} {ev.kind === 'join' ? 'joined' : 'left'}
                </p>
              )
              if (ev.kind === 'play' || ev.kind === 'pause' || ev.kind === 'seek') return (
                <p key={i} style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  {ev.user_id === user?.ID ? 'You' : ev.user_id} {ev.kind === 'play' ? '▶ played' : ev.kind === 'pause' ? '⏸ paused' : `⏩ seeked to ${Math.floor(ev.position ?? 0)}s`}
                </p>
              )
              return null
            })}
            <div ref={eventsEndRef} />
          </div>

          {/* Input */}
          <div style={{ padding: 12, borderTop: '1px solid var(--ink-border)', display: 'flex', gap: 8 }}>
            <input
              value={chatMsg}
              onChange={e => setChatMsg(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleChat()}
              placeholder="Say something…"
              style={{
                flex: 1, padding: '7px 10px', background: 'var(--ink-lift)',
                border: '1px solid var(--ink-border)', borderRadius: 6,
                color: 'var(--text-primary)', fontSize: 13, outline: 'none',
              }}
            />
            <button onClick={handleChat} style={{ ...goldBtn, padding: '7px 14px', fontSize: 13 }}>Send</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Create party page ─────────────────────────────────────────────────────────

interface ShowOption { ID: string; Title: string; PosterURL: string }
interface EpOption  { ID: string; Title: string; EpisodeNumber: number; SeasonNumber: number }

export function CreateParty() {
  const navigate = useNavigate()
  const { user, getToken } = useAuth()
  const [shows, setShows] = useState<ShowOption[]>([])
  const [selectedShow, setSelectedShow] = useState<ShowOption | null>(null)
  const [episodes, setEpisodes] = useState<EpOption[]>([])
  const [selectedEp, setSelectedEp] = useState<EpOption | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    fetch(`${BASE}/shows?limit=40`)
      .then(r => r.json())
      .then(d => setShows(d.shows ?? []))
      .catch(() => {})
  }, [])

  const pickShow = async (show: ShowOption) => {
    setSelectedShow(show)
    setSelectedEp(null)
    try {
      const res = await fetch(`${BASE}/shows/${show.ID}`)
      const data = await res.json()
      const eps: EpOption[] = (data.Episodes ?? []).map((e: { ID: string; Title: string; EpisodeNumber: number; SeasonNumber: number; Status: string }) => ({
        ID: e.ID, Title: e.Title, EpisodeNumber: e.EpisodeNumber, SeasonNumber: e.SeasonNumber,
      }))
      setEpisodes(eps)
    } catch { setEpisodes([]) }
  }

  const create = async () => {
    if (!selectedEp) { setErr('Pick an episode first'); return }
    const token = await getToken()
    if (!token) { navigate('/login'); return }
    setBusy(true); setErr('')
    try {
      const res = await fetch(`${BASE}/party`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ episode_id: selectedEp.ID }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error((d as { error?: string }).error ?? `Server error ${res.status}`)
      }
      const data = await res.json()
      navigate(`/party/${data.code}`)
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Could not create room')
      setBusy(false)
    }
  }

  if (!user) return (
    <Screen>
      <p style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Sign in to start a watch party.</p>
      <button onClick={() => navigate('/login')} style={goldBtn}>Sign in</button>
    </Screen>
  )

  return (
    <Screen>
      <h2 className="serif" style={{ fontSize: 24, color: 'var(--text-primary)', marginBottom: 8 }}>Start a Watch Party</h2>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 28, maxWidth: 360, textAlign: 'center' }}>
        Pick a show and episode, then invite friends with the room link.
      </p>

      {/* Step 1 — pick show */}
      <div style={{ width: 360, marginBottom: 20 }}>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10 }}>1 · Choose a show</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {shows.map(s => (
            <button
              key={s.ID}
              onClick={() => pickShow(s)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                background: selectedShow?.ID === s.ID ? 'rgba(212,175,55,0.12)' : 'var(--ink-lift)',
                border: selectedShow?.ID === s.ID ? '1px solid var(--gold-dim)' : '1px solid var(--ink-border)',
                color: selectedShow?.ID === s.ID ? 'var(--gold)' : 'var(--text-secondary)',
                fontSize: 13, fontWeight: 500, transition: 'all 0.15s',
              }}
            >
              {s.PosterURL && <img src={s.PosterURL} alt="" style={{ width: 24, height: 34, objectFit: 'cover', borderRadius: 3 }} />}
              {s.Title}
            </button>
          ))}
        </div>
      </div>

      {/* Step 2 — pick episode */}
      {selectedShow && episodes.length > 0 && (
        <div style={{ width: 360, marginBottom: 20 }}>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10 }}>2 · Choose an episode</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
            {episodes.map(ep => (
              <button
                key={ep.ID}
                onClick={() => setSelectedEp(ep)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 14px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                  background: selectedEp?.ID === ep.ID ? 'rgba(212,175,55,0.12)' : 'var(--ink-lift)',
                  border: selectedEp?.ID === ep.ID ? '1px solid var(--gold-dim)' : '1px solid var(--ink-border)',
                  color: selectedEp?.ID === ep.ID ? 'var(--gold)' : 'var(--text-secondary)',
                  fontSize: 13, transition: 'all 0.15s',
                }}
              >
                <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                  S{ep.SeasonNumber}E{ep.EpisodeNumber}
                </span>
                {ep.Title}
              </button>
            ))}
          </div>
        </div>
      )}

      {err && <p style={{ fontSize: 12, color: '#e53935', marginBottom: 12, maxWidth: 360 }}>{err}</p>}

      <button
        onClick={create}
        disabled={busy || !selectedEp}
        style={{ ...goldBtn, opacity: selectedEp && !busy ? 1 : 0.45 }}
      >
        {busy ? 'Creating room…' : 'Start Watch Party'}
      </button>
    </Screen>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0, padding: 24 }}>
      {children}
    </div>
  )
}

const goldBtn: React.CSSProperties = {
  padding: '11px 28px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
  border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 14, fontWeight: 700, cursor: 'pointer',
}
