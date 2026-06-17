import { useEffect, useRef, useState, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'
import { profilesApi } from '../api/profiles'
import { contentApi, type EpisodeDetail, type Caption } from '../api/content'

const AGE_RATING_ORDER = ['', 'G', 'PG', 'PG-13', 'R', 'NC-17']

function isRatingBlocked(episodeRating: string, profileMax: string): boolean {
  if (!profileMax) return false // no restriction set
  const epIdx = AGE_RATING_ORDER.indexOf(episodeRating)
  const maxIdx = AGE_RATING_ORDER.indexOf(profileMax)
  if (epIdx === -1 || maxIdx === -1) return false
  return epIdx > maxIdx
}

function useSaveProgress(episode: EpisodeDetail | null, getToken: () => Promise<string | null>) {
  const save = useCallback(async (positionSecs: number, durationSecs: number, completed: boolean) => {
    const token = await getToken()
    if (!token || !episode) return
    contentApi.saveProgress(episode.ID, token, positionSecs, durationSecs, completed).catch(() => {})
  }, [episode, getToken])
  return save
}

type Gate = 'loading' | 'ok' | 'need-login' | 'need-sub' | 'age-blocked' | 'error'

export function Watch() {
  const { episodeId } = useParams<{ episodeId: string }>()
  const navigate = useNavigate()
  const { user, loading: authLoading, getToken } = useAuth()
  const { activeProfile } = useProfile()

  const [gate, setGate] = useState<Gate>('loading')
  const [episode, setEpisode] = useState<EpisodeDetail | null>(null)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinBusy, setPinBusy] = useState(false)

  // Must be called unconditionally before any early returns (Rules of Hooks)
  const saveProgress = useSaveProgress(episode, getToken)

  useEffect(() => {
    if (authLoading) return
    if (!user) { setGate('need-login'); return }

    ;(async () => {
      const token = await getToken()
      if (!token) { setGate('need-login'); return }

      try {
        const ep = await contentApi.getEpisode(episodeId!, token)
        setEpisode(ep)
        if (activeProfile && isRatingBlocked(ep.AgeRating, activeProfile.max_age_rating)) {
          setGate('age-blocked')
        } else {
          setGate('ok')
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : ''
        if (msg.includes('403') || msg.includes('subscription')) {
          setGate('need-sub')
        } else {
          setGate('error')
        }
      }
    })()
  }, [authLoading, user, episodeId, getToken])

  if (gate === 'loading') return <FullScreenMessage>Loading…</FullScreenMessage>

  if (gate === 'need-login') return (
    <FullScreenMessage>
      <p className="serif" style={{ fontSize: 22, color: 'var(--text-primary)', marginBottom: 12 }}>Sign in to watch</p>
      <button
        onClick={() => navigate('/login', { state: { from: `/watch/${episodeId}` } })}
        style={goldBtn}
      >
        Sign in
      </button>
    </FullScreenMessage>
  )

  if (gate === 'need-sub') return (
    <FullScreenMessage>
      <p className="serif" style={{ fontSize: 22, color: 'var(--text-primary)', marginBottom: 8 }}>Subscribe to watch</p>
      <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 20 }}>A Juno Stage subscription unlocks all shows and episodes.</p>
      <button onClick={() => navigate('/subscribe')} style={goldBtn}>See plans</button>
    </FullScreenMessage>
  )

  if (gate === 'age-blocked') return (
    <FullScreenMessage>
      <p className="serif" style={{ fontSize: 22, color: 'var(--text-primary)', marginBottom: 8 }}>
        Content restricted
      </p>
      <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 20 }}>
        This content is rated {episode?.AgeRating || 'restricted'} and exceeds the limit for the active profile.
        {activeProfile?.has_pin ? ' Enter the profile PIN to continue.' : ''}
      </p>
      {activeProfile?.has_pin ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pinInput}
            onChange={e => { setPinInput(e.target.value); setPinError('') }}
            placeholder="Profile PIN"
            style={{
              background: 'var(--ink-lift)', border: '1px solid var(--gold-dim)', borderRadius: 8,
              padding: '10px 16px', color: 'var(--text-primary)', fontSize: 18,
              letterSpacing: '0.2em', textAlign: 'center', width: 140, outline: 'none',
            }}
          />
          {pinError && <p style={{ fontSize: 13, color: '#ef4444', margin: 0 }}>{pinError}</p>}
          <button
            disabled={pinBusy || pinInput.length === 0}
            onClick={async () => {
              if (!activeProfile || !episode) return
              setPinBusy(true)
              try {
                const res = await profilesApi.verifyPIN(activeProfile.id, pinInput)
                if (res.valid) { setGate('ok') } else { setPinError('Incorrect PIN'); setPinInput('') }
              } catch { setPinError('Could not verify PIN') }
              finally { setPinBusy(false) }
            }}
            style={goldBtn}
          >
            {pinBusy ? 'Verifying…' : 'Unlock'}
          </button>
        </div>
      ) : (
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: 'var(--gold)', cursor: 'pointer', fontSize: 14 }}>← Go back</button>
      )}
    </FullScreenMessage>
  )

  if (gate === 'error' || !episode) return (
    <FullScreenMessage>
      <p style={{ color: 'var(--text-muted)', marginBottom: 12 }}>Could not load episode.</p>
      <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: 'var(--gold)', cursor: 'pointer', fontSize: 14 }}>← Go back</button>
    </FullScreenMessage>
  )

  return <VideoPlayer episode={episode} saveProgress={saveProgress} />
}

// ── Video Player ──────────────────────────────────────────────────────────────

function VideoPlayer({ episode, saveProgress }: { episode: EpisodeDetail; saveProgress: (pos: number, dur: number, completed: boolean) => Promise<void> }) {
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [progress, setProgress] = useState(0)   // 0–1
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [showControls, setShowControls] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [countdown, setCountdown] = useState<number | null>(null)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [captions, setCaptions] = useState<Caption[]>([])
  const [activeCaptionLang, setActiveCaptionLang] = useState<string | null>(null)
  const [ccOpen, setCcOpen] = useState(false)

  type Quality = 'auto' | 'hd' | 'sd'
  const [quality, setQuality] = useState<Quality>('auto')

  const hasHD = !!(episode.StreamURLHD)
  const hasSD = !!(episode.StreamURLSD)
  const hasQualityOptions = hasHD || hasSD

  const qualityURL = (q: Quality): string => {
    if (q === 'hd' && episode.StreamURLHD) return episode.StreamURLHD
    if (q === 'sd' && episode.StreamURLSD) return episode.StreamURLSD
    return episode.StreamURL
  }

  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]

  // Auto-hide controls after 3s of inactivity
  const resetHideTimer = useCallback(() => {
    setShowControls(true)
    if (hideTimer.current) clearTimeout(hideTimer.current)
    if (playing) {
      hideTimer.current = setTimeout(() => setShowControls(false), 3000)
    }
  }, [playing])

  // Auto-play countdown
  useEffect(() => {
    if (countdown === null) return
    if (countdown === 0) {
      navigate(`/watch/${episode.NextEpisodeID}`)
      return
    }
    countdownRef.current = setInterval(() => setCountdown(n => (n !== null ? n - 1 : null)), 1000)
    return () => { if (countdownRef.current) clearInterval(countdownRef.current) }
  }, [countdown, episode.NextEpisodeID, navigate])

  // Load captions whenever episode changes
  useEffect(() => {
    if (!episode.ID) return
    contentApi.getCaptions(episode.ID).then(r => setCaptions(r.captions ?? [])).catch(() => {})
  }, [episode.ID])

  useEffect(() => {
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
      if (saveTimer.current) clearInterval(saveTimer.current)
      if (countdownRef.current) clearInterval(countdownRef.current)
      // Save on unmount (navigating away)
      const v = videoRef.current
      if (v && v.duration > 0) {
        saveProgress(Math.floor(v.currentTime), Math.floor(v.duration), v.currentTime / v.duration > 0.9)
      }
    }
  }, [saveProgress])

  useEffect(() => {
    resetHideTimer()
  }, [playing, resetHideTimer])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = videoRef.current
      if (!v) return
      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault()
          v.paused ? v.play() : v.pause()
          break
        case 'ArrowRight':
          e.preventDefault()
          v.currentTime = Math.min(v.currentTime + 10, v.duration)
          break
        case 'ArrowLeft':
          e.preventDefault()
          v.currentTime = Math.max(v.currentTime - 10, 0)
          break
        case 'ArrowUp':
          e.preventDefault()
          v.volume = Math.min(v.volume + 0.1, 1)
          setVolume(v.volume)
          break
        case 'ArrowDown':
          e.preventDefault()
          v.volume = Math.max(v.volume - 0.1, 0)
          setVolume(v.volume)
          break
        case 'f':
          e.preventDefault()
          toggleFullscreen()
          break
        case 'm':
          e.preventDefault()
          v.muted = !v.muted
          setMuted(v.muted)
          break
        case '>':
          e.preventDefault()
          setSpeed(s => {
            const idx = SPEEDS.indexOf(s)
            const next = SPEEDS[(idx + 1) % SPEEDS.length]
            v.playbackRate = next
            return next
          })
          break
        case '<':
          e.preventDefault()
          setSpeed(s => {
            const idx = SPEEDS.indexOf(s)
            const prev = SPEEDS[(idx - 1 + SPEEDS.length) % SPEEDS.length]
            v.playbackRate = prev
            return prev
          })
          break
      }
      resetHideTimer()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [resetHideTimer])

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      v.play().catch(() => {})
    } else {
      v.pause()
    }
    resetHideTimer()
  }

  const toggleFullscreen = async () => {
    const el = containerRef.current
    if (!el) return
    if (!document.fullscreenElement) {
      await el.requestFullscreen()
      setFullscreen(true)
    } else {
      await document.exitFullscreen()
      setFullscreen(false)
    }
  }

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = videoRef.current
    if (!v || !v.duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = (e.clientX - rect.left) / rect.width
    v.currentTime = ratio * v.duration
    resetHideTimer()
  }

  const activeStreamURL = qualityURL(quality)
  const isEmbed = activeStreamURL.includes('youtube.com') || activeStreamURL.includes('youtu.be') || activeStreamURL.includes('vimeo.com')

  return (
    <div
      ref={containerRef}
      style={{
        minHeight: '100svh', background: '#000',
        display: 'flex', flexDirection: 'column',
        position: 'relative', overflow: 'hidden',
        cursor: showControls ? 'default' : 'none',
      }}
      onMouseMove={resetHideTimer}
      onMouseLeave={() => playing && setShowControls(false)}
    >
      {/* Video / embed */}
      {isEmbed ? (
        <iframe
          src={toEmbedURL(activeStreamURL)}
          style={{ flex: 1, border: 'none', width: '100%' }}
          allowFullScreen
          allow="autoplay; encrypted-media"
          title={episode.Title}
        />
      ) : (
        <video
          ref={videoRef}
          src={qualityURL(quality)}
          style={{ flex: 1, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
          crossOrigin="anonymous"
          onClick={togglePlay}
          onPlay={() => {
            setPlaying(true)
            if (saveTimer.current) clearInterval(saveTimer.current)
            saveTimer.current = setInterval(() => {
              const v = videoRef.current
              if (v && v.duration > 0) saveProgress(Math.floor(v.currentTime), Math.floor(v.duration), false)
            }, 15000)
          }}
          onPause={() => {
            setPlaying(false)
            if (saveTimer.current) { clearInterval(saveTimer.current); saveTimer.current = null }
            const v = videoRef.current
            if (v && v.duration > 0) saveProgress(Math.floor(v.currentTime), Math.floor(v.duration), false)
          }}
          onTimeUpdate={() => {
            const v = videoRef.current
            if (!v) return
            setCurrentTime(v.currentTime)
            setProgress(v.duration ? v.currentTime / v.duration : 0)
          }}
          onDurationChange={() => setDuration(videoRef.current?.duration ?? 0)}
          onWaiting={() => setBuffering(true)}
          onCanPlay={() => setBuffering(false)}
          onEnded={() => {
            setPlaying(false)
            setShowControls(true)
            if (saveTimer.current) { clearInterval(saveTimer.current); saveTimer.current = null }
            const v = videoRef.current
            if (v) saveProgress(Math.floor(v.duration), Math.floor(v.duration), true)
            if (episode.NextEpisodeID) setCountdown(10)
          }}
        >
          {captions.map(c => (
            <track
              key={c.id}
              kind="subtitles"
              src={c.vtt_url}
              srcLang={c.language}
              label={c.label}
              default={c.language === (activeCaptionLang ?? '')}
            />
          ))}
        </video>
      )}

      {/* Watch Party button */}
      {user && (
        <WatchPartyButton episodeId={episode.ID} getToken={getToken} navigate={navigate} />
      )}

      {/* Skip Intro button */}
      {episode.IntroEnd > 0 && currentTime >= episode.IntroStart && currentTime < episode.IntroEnd && (
        <div style={{ position: 'absolute', bottom: 90, right: 28, zIndex: 15 }}>
          <button
            onClick={() => {
              const v = videoRef.current
              if (v) v.currentTime = episode.IntroEnd
            }}
            style={{
              padding: '10px 22px',
              background: 'rgba(10,10,15,0.85)',
              border: '2px solid rgba(212,175,55,0.7)',
              borderRadius: 4, color: 'var(--gold)',
              fontSize: 14, fontWeight: 700, cursor: 'pointer',
              backdropFilter: 'blur(8px)',
              letterSpacing: '0.06em',
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(212,175,55,0.18)' }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(10,10,15,0.85)' }}
          >
            Skip Intro →
          </button>
        </div>
      )}

      {/* Buffering spinner */}
      {buffering && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ width: 48, height: 48, border: '3px solid rgba(212,175,55,0.3)', borderTopColor: 'var(--gold)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      )}

      {/* Auto-play countdown overlay */}
      {countdown !== null && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.75)', zIndex: 20 }}>
          <div style={{ textAlign: 'center', padding: 32, background: 'rgba(10,10,15,0.9)', borderRadius: 12, border: '1px solid rgba(212,175,55,0.2)', minWidth: 260 }}>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Next episode</p>
            <div style={{ position: 'relative', width: 72, height: 72, margin: '0 auto 16px' }}>
              <svg viewBox="0 0 72 72" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
                <circle cx="36" cy="36" r="30" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                <circle cx="36" cy="36" r="30" fill="none" stroke="var(--gold)" strokeWidth="4"
                  strokeDasharray={`${2 * Math.PI * 30}`}
                  strokeDashoffset={`${2 * Math.PI * 30 * (1 - countdown / 10)}`}
                  style={{ transition: 'stroke-dashoffset 0.9s linear' }}
                />
              </svg>
              <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>
                {countdown}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button
                onClick={() => navigate(`/watch/${episode.NextEpisodeID}`)}
                style={{ padding: '9px 20px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))', border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                Play now
              </button>
              <button
                onClick={() => { setCountdown(null); if (countdownRef.current) clearInterval(countdownRef.current) }}
                style={{ padding: '9px 20px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overlay gradient + controls */}
      <div
        style={{
          position: 'absolute', inset: 0, pointerEvents: showControls ? 'auto' : 'none',
          opacity: showControls ? 1 : 0, transition: 'opacity 0.3s',
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        }}
      >
        {/* Top bar */}
        <div style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, transparent 100%)', padding: '20px 28px', display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            onClick={() => navigate(`/shows/${episode.ShowID}`)}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: 0 }}
          >
            ←
          </button>
          <div>
            <Link to={`/shows/${episode.ShowID}`} style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>
              {episode.ShowTitle}
            </Link>
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>
              S{episode.SeasonNumber} E{episode.EpisodeNumber} — {episode.Title}
            </p>
          </div>
        </div>

        {/* Center play/pause overlay */}
        {!isEmbed && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={togglePlay}>
            {!playing && (
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(0,0,0,0.6)', border: '2px solid rgba(212,175,55,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="var(--gold)"><polygon points="5,3 19,12 5,21" /></svg>
              </div>
            )}
          </div>
        )}

        {/* Bottom controls */}
        {!isEmbed && (
          <div style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 100%)', padding: '0 24px 20px' }}>
            {/* Progress bar */}
            <div
              style={{ height: 4, background: 'rgba(255,255,255,0.2)', borderRadius: 2, cursor: 'pointer', marginBottom: 14, position: 'relative' }}
              onClick={seek}
            >
              <div style={{ height: '100%', width: `${progress * 100}%`, background: 'var(--gold)', borderRadius: 2 }} />
              <div style={{
                position: 'absolute', top: '50%', left: `${progress * 100}%`,
                transform: 'translate(-50%, -50%)',
                width: 12, height: 12, borderRadius: '50%', background: 'var(--gold)',
              }} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              {/* Play/pause */}
              <button onClick={togglePlay} style={iconBtn}>
                {playing ? <PauseIcon /> : <PlayIcon />}
              </button>

              {/* Skip back/forward */}
              <button onClick={() => { const v = videoRef.current; if (v) v.currentTime = Math.max(v.currentTime - 10, 0) }} style={iconBtn}>
                <SkipBackIcon />
              </button>
              <button onClick={() => { const v = videoRef.current; if (v) v.currentTime = Math.min(v.currentTime + 10, v.duration) }} style={iconBtn}>
                <SkipFwdIcon />
              </button>

              {/* Volume */}
              <button onClick={() => { const v = videoRef.current; if (!v) return; v.muted = !v.muted; setMuted(v.muted) }} style={iconBtn}>
                {muted || volume === 0 ? <MuteIcon /> : <VolumeIcon />}
              </button>
              <input
                type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
                onChange={e => {
                  const v = videoRef.current
                  if (!v) return
                  const val = Number(e.target.value)
                  v.volume = val; v.muted = val === 0
                  setVolume(val); setMuted(val === 0)
                }}
                style={{ width: 80, accentColor: 'var(--gold)', cursor: 'pointer' }}
              />

              {/* Time */}
              <span style={{ fontSize: 13, color: 'var(--text-secondary)', marginLeft: 4 }}>
                {fmtTime(currentTime)} / {fmtTime(duration)}
              </span>

              <div style={{ flex: 1 }} />

              {/* Speed selector */}
              <button
                onClick={() => {
                  const v = videoRef.current
                  if (!v) return
                  setSpeed(s => {
                    const idx = SPEEDS.indexOf(s)
                    const next = SPEEDS[(idx + 1) % SPEEDS.length]
                    v.playbackRate = next
                    return next
                  })
                }}
                style={{ ...iconBtn, fontSize: 12, fontWeight: 700, minWidth: 38, color: speed !== 1 ? 'var(--gold)' : 'var(--text-secondary)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 4, padding: '3px 8px' }}
                title="Playback speed (> / <)"
              >
                {speed}×
              </button>

              {/* Quality selector */}
              {hasQualityOptions && !isEmbed && (
                <div style={{ display: 'flex', alignItems: 'center', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 4, overflow: 'hidden' }}>
                  {(['auto', 'hd', 'sd'] as Quality[]).map((q, idx) => {
                    const available = q === 'auto' || (q === 'hd' && hasHD) || (q === 'sd' && hasSD)
                    if (!available) return null
                    const active = quality === q
                    return (
                      <button
                        key={q}
                        onClick={() => {
                          const v = videoRef.current
                          if (!v) { setQuality(q); return }
                          const savedTime = v.currentTime
                          const wasPlaying = !v.paused
                          v.pause()
                          setQuality(q)
                          // src will update via React re-render; restore position after load
                          const onLoaded = () => {
                            v.currentTime = savedTime
                            if (wasPlaying) v.play().catch(() => {})
                            v.removeEventListener('loadedmetadata', onLoaded)
                          }
                          v.addEventListener('loadedmetadata', onLoaded)
                        }}
                        title={q === 'auto' ? 'Auto quality' : q === 'hd' ? 'High Definition' : 'Standard Definition'}
                        style={{
                          background: active ? 'rgba(212,175,55,0.2)' : 'none',
                          border: 'none',
                          borderLeft: idx > 0 ? '1px solid rgba(255,255,255,0.1)' : 'none',
                          color: active ? 'var(--gold)' : 'var(--text-secondary)',
                          fontSize: 11, fontWeight: 700,
                          padding: '4px 8px', cursor: 'pointer',
                          letterSpacing: '0.04em', textTransform: 'uppercase',
                          transition: 'background 0.15s, color 0.15s',
                        }}
                      >
                        {q === 'auto' ? 'Auto' : q.toUpperCase()}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Next episode */}
              {episode.NextEpisodeID && (
                <button
                  onClick={() => navigate(`/watch/${episode.NextEpisodeID}`)}
                  style={{ ...iconBtn, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', padding: '4px 10px', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 4 }}
                >
                  Next <NextIcon />
                </button>
              )}

              {/* CC / Subtitles */}
              {captions.length > 0 && (
                <div style={{ position: 'relative' }}>
                  <button
                    onClick={() => setCcOpen(o => !o)}
                    style={{
                      ...iconBtn,
                      fontSize: 11, fontWeight: 700, padding: '3px 7px',
                      border: '1px solid rgba(255,255,255,0.15)', borderRadius: 4,
                      color: activeCaptionLang ? 'var(--gold)' : 'var(--text-secondary)',
                    }}
                    title="Subtitles / Captions"
                  >
                    CC
                  </button>
                  {ccOpen && (
                    <div style={{
                      position: 'absolute', bottom: '130%', right: 0,
                      background: 'rgba(10,10,15,0.95)', border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: 8, minWidth: 140, overflow: 'hidden',
                      boxShadow: '0 4px 20px rgba(0,0,0,0.6)',
                    }}>
                      <button
                        onClick={() => { setActiveCaptionLang(null); setCcOpen(false) }}
                        style={{
                          display: 'block', width: '100%', padding: '9px 14px', background: 'none',
                          border: 'none', textAlign: 'left', fontSize: 13, cursor: 'pointer',
                          color: activeCaptionLang === null ? 'var(--gold)' : 'var(--text-secondary)',
                          borderBottom: '1px solid rgba(255,255,255,0.06)',
                        }}
                      >
                        Off
                      </button>
                      {captions.map(c => (
                        <button
                          key={c.id}
                          onClick={() => { setActiveCaptionLang(c.language); setCcOpen(false) }}
                          style={{
                            display: 'block', width: '100%', padding: '9px 14px', background: 'none',
                            border: 'none', textAlign: 'left', fontSize: 13, cursor: 'pointer',
                            color: activeCaptionLang === c.language ? 'var(--gold)' : 'var(--text-secondary)',
                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                          }}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Fullscreen */}
              <button onClick={toggleFullscreen} style={iconBtn}>
                {fullscreen ? <ExitFsIcon /> : <FsIcon />}
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function toEmbedURL(url: string): string {
  // YouTube
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]+)/)
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1`
  // Vimeo
  const vmMatch = url.match(/vimeo\.com\/(\d+)/)
  if (vmMatch) return `https://player.vimeo.com/video/${vmMatch[1]}?autoplay=1`
  return url
}

function fmtTime(secs: number): string {
  if (!secs || isNaN(secs)) return '0:00'
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function FullScreenMessage({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0, textAlign: 'center', padding: 24 }}>
      {children}
    </div>
  )
}

const iconBtn: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--text-primary)',
  cursor: 'pointer', padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center',
  opacity: 0.85, transition: 'opacity 0.15s',
}

const goldBtn: React.CSSProperties = {
  padding: '11px 28px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
  border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 14, fontWeight: 700, cursor: 'pointer',
}

// ── Watch Party Button ────────────────────────────────────────────────────────

function WatchPartyButton({ episodeId, getToken, navigate }: {
  episodeId: string
  getToken: () => Promise<string | null>
  navigate: (path: string) => void
}) {
  const [busy, setBusy] = useState(false)

  const start = async () => {
    const token = await getToken()
    if (!token) return
    setBusy(true)
    try {
      const res = await fetch('/v1/party', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ episode_id: episodeId }),
      })
      if (!res.ok) throw new Error('failed')
      const data = await res.json()
      navigate(`/party/${data.code}`)
    } catch { setBusy(false) }
  }

  return (
    <div style={{ position: 'absolute', top: 18, right: 72, zIndex: 15 }}>
      <button
        onClick={start}
        disabled={busy}
        title="Start a Watch Party"
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '7px 14px',
          background: 'rgba(10,10,15,0.75)',
          border: '1px solid rgba(212,175,55,0.4)',
          borderRadius: 6, color: 'var(--gold)',
          fontSize: 13, fontWeight: 600, cursor: 'pointer',
          backdropFilter: 'blur(8px)',
          transition: 'background 0.15s',
          opacity: busy ? 0.6 : 1,
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(212,175,55,0.14)' }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(10,10,15,0.75)' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
        </svg>
        {busy ? 'Starting…' : 'Watch Party'}
      </button>
    </div>
  )
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function PlayIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21" /></svg> }
function PauseIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></svg> }
function SkipBackIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><text x="3" y="16" fontSize="10" fontFamily="sans-serif">-10</text></svg> }
function SkipFwdIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><text x="3" y="16" fontSize="10" fontFamily="sans-serif">+10</text></svg> }
function VolumeIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" /></svg> }
function MuteIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" /></svg> }
function FsIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" /></svg> }
function ExitFsIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" /></svg> }
function NextIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zm2-8.14L11.03 12 8 14.14V9.86zM16 6h2v12h-2z" /></svg> }
