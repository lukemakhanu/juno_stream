import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { adminApi, type ShowDetail, type Episode } from '../../api/admin'

const GENRES = ['Drama', 'Musical', 'Comedy', 'Thriller', 'Romance', 'Documentary', 'Literary', 'Biographical']
const AGE_RATINGS = ['G', 'PG', 'PG-13', 'R']

type Mode = 'create' | 'edit'

export function ShowEditor() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const mode: Mode = id === 'new' ? 'create' : 'edit'

  const [show, setShow] = useState<ShowDetail | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Form state
  const [showType, setShowType] = useState<'series' | 'movie'>('series')
  const [title, setTitle] = useState('')
  const [tagline, setTagline] = useState('')
  const [description, setDescription] = useState('')
  const [genres, setGenres] = useState<string[]>([])
  const [year, setYear] = useState(new Date().getFullYear())
  const [ageRating, setAgeRating] = useState('PG')
  const [director, setDirector] = useState('')
  const [castInput, setCastInput] = useState('')
  const [posterURL, setPosterURL] = useState('')
  const [bannerURL, setBannerURL] = useState('')
  const [trailerURL, setTrailerURL] = useState('')
  const [publishAt, setPublishAt] = useState('')
  const [scheduling, setScheduling] = useState(false)

  useEffect(() => {
    if (mode === 'edit' && id) {
      adminApi.getShow(id).then(s => {
        setShow(s)
        setShowType((s.Type === 'movie' ? 'movie' : 'series') as 'movie' | 'series')
        setTitle(s.Title)
        setTagline(s.Tagline)
        setDescription(s.Description)
        setGenres(s.Genres ?? [])
        setYear(s.Year)
        setAgeRating(s.AgeRating)
        setDirector(s.Director)
        setCastInput(s.Cast?.join(', ') ?? '')
        setPosterURL(s.PosterURL)
        setBannerURL(s.BannerURL)
        setTrailerURL(s.TrailerURL)
      }).catch(() => setError('Could not load show'))
    }
  }, [id, mode])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setError(''); setSuccess('')
    try {
      const cast = castInput.split(',').map(s => s.trim()).filter(Boolean)
      const payload = {
        show_type: showType, title, tagline, description, genres, year,
        age_rating: ageRating, director, cast,
        poster_url: posterURL, banner_url: bannerURL, trailer_url: trailerURL,
      }
      if (mode === 'create') {
        const res = await adminApi.createShow(payload)
        setSuccess('Show created')
        navigate(`/admin/shows/${res.ShowID}`)
      } else if (id) {
        await adminApi.updateShow(id, payload)
        setSuccess('Saved')
        const updated = await adminApi.getShow(id)
        setShow(updated)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleSchedule = async () => {
    if (!id || !publishAt) return
    setScheduling(true); setError(''); setSuccess('')
    try {
      await adminApi.scheduleShow(id, publishAt)
      setSuccess(`Scheduled to publish at ${new Date(publishAt).toLocaleString()}`)
      const updated = await adminApi.getShow(id)
      setShow(updated)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Schedule failed')
    } finally {
      setScheduling(false)
    }
  }

  const handlePublish = async (featured: boolean) => {
    if (!id) return
    try {
      await adminApi.publishShow(id, featured)
      const updated = await adminApi.getShow(id)
      setShow(updated)
      setSuccess('Published')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Publish failed')
    }
  }

  const toggleGenre = (g: string) =>
    setGenres(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])

  return (
    <div style={{ padding: '32px 36px', maxWidth: 900 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
        <Link to="/admin/shows" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: 22, lineHeight: 1 }}>←</Link>
        <div>
          <h1 className="serif" style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>
            {mode === 'create' ? 'New show' : title || 'Edit show'}
          </h1>
          {show && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <StatusBadge status={show.Status} />
              {show.IsFeatured && <span style={{ fontSize: 11, color: 'var(--gold)', border: '1px solid rgba(212,175,55,0.3)', padding: '1px 6px', borderRadius: 10 }}>Featured</span>}
            </div>
          )}
        </div>

        {/* Publish actions */}
        {mode === 'edit' && show?.Status === 'draft' && (
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="datetime-local"
              value={publishAt}
              onChange={e => setPublishAt(e.target.value)}
              style={{ padding: '6px 10px', background: 'var(--ink-lift)', border: '1px solid var(--ink-border)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 13, outline: 'none' }}
            />
            <button onClick={handleSchedule} disabled={!publishAt || scheduling} style={{ ...outlineBtn, opacity: publishAt ? 1 : 0.5 }}>
              {scheduling ? 'Scheduling…' : 'Schedule'}
            </button>
            <button onClick={() => handlePublish(false)} style={outlineBtn}>Publish now</button>
            <button onClick={() => handlePublish(true)} style={goldBtn}>Publish + Feature</button>
          </div>
        )}
      </div>

      {error && <Alert type="error" msg={error} />}
      {success && <Alert type="success" msg={success} />}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 28, alignItems: 'start' }}>
        {/* Main form */}
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Movie / Series toggle */}
          <div>
            <label style={labelStyle}>Type</label>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              {(['series', 'movie'] as const).map(t => (
                <button
                  key={t} type="button"
                  onClick={() => setShowType(t)}
                  style={{
                    padding: '7px 18px', borderRadius: 4, fontSize: 13, cursor: 'pointer', fontWeight: 600,
                    background: showType === t ? 'rgba(212,175,55,0.12)' : 'transparent',
                    border: showType === t ? '1px solid var(--gold)' : '1px solid var(--ink-border)',
                    color: showType === t ? 'var(--gold)' : 'var(--text-secondary)',
                    textTransform: 'capitalize', transition: 'all 0.15s',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {showType === 'movie' && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                A movie has a single episode (the film itself). The episode list and season tabs are hidden from viewers.
              </p>
            )}
          </div>

          <Field label="Title *" value={title} onChange={setTitle} placeholder="The Midnight Soliloquy" required />
          <Field label="Tagline" value={tagline} onChange={setTagline} placeholder="Short hook for cards and search" />
          <TextareaField label="Description" value={description} onChange={setDescription} placeholder="Synopsis shown on the show page…" rows={5} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label="Director" value={director} onChange={setDirector} placeholder="Director name" />
            <div>
              <label style={labelStyle}>Year</label>
              <input type="number" value={year} min={1900} max={2099}
                onChange={e => setYear(Number(e.target.value))}
                style={inputStyle} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={labelStyle}>Age rating</label>
              <select value={ageRating} onChange={e => setAgeRating(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                {AGE_RATINGS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <Field label="Cast (comma-separated)" value={castInput} onChange={setCastInput} placeholder="Actor A, Actor B" />
          </div>

          {/* Genres */}
          <div>
            <label style={labelStyle}>Genres</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              {GENRES.map(g => (
                <button type="button" key={g} onClick={() => toggleGenre(g)} style={{
                  padding: '5px 12px', borderRadius: 4, fontSize: 13, cursor: 'pointer',
                  border: genres.includes(g) ? '1px solid var(--gold)' : '1px solid var(--ink-border)',
                  background: genres.includes(g) ? 'rgba(212,175,55,0.1)' : 'transparent',
                  color: genres.includes(g) ? 'var(--gold)' : 'var(--text-secondary)',
                  transition: 'all 0.15s',
                }}>
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Media URLs */}
          <div style={{ borderTop: '1px solid var(--ink-border)', paddingTop: 20 }}>
            <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 16 }}>Media</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label="Poster URL (portrait 2:3) *" value={posterURL} onChange={setPosterURL} placeholder="https://…" />
              <Field label="Banner URL (landscape 16:9)" value={bannerURL} onChange={setBannerURL} placeholder="https://…" />
              <Field label="Trailer URL" value={trailerURL} onChange={setTrailerURL} placeholder="https://…" />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, paddingTop: 4 }}>
            <button type="submit" disabled={saving} style={goldBtn}>
              {saving ? 'Saving…' : mode === 'create' ? 'Create show' : 'Save changes'}
            </button>
          </div>
        </form>

        {/* Right sidebar — poster preview + episodes */}
        <div>
          {posterURL && (
            <div style={{ borderRadius: 8, overflow: 'hidden', aspectRatio: '2/3', background: 'var(--ink-lift)', marginBottom: 20 }}>
              <img src={posterURL} alt="Poster preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}

          {mode === 'edit' && show && (
            <EpisodePanel showID={show.ID} episodes={show.Episodes ?? []} onRefresh={async () => {
              const updated = await adminApi.getShow(show.ID)
              setShow(updated)
            }} />
          )}
        </div>
      </div>
    </div>
  )
}

function EpisodePanel({ showID, episodes, onRefresh }: { showID: string; episodes: Episode[]; onRefresh: () => void }) {
  const [adding, setAdding] = useState(false)
  const [addForm, setAddForm] = useState({ title: '', description: '', season_number: 1, episode_number: 1, duration_mins: 0, video_key: '', thumbnail_url: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editingID, setEditingID] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ title: '', description: '', duration_mins: 0, video_key: '', thumbnail_url: '' })
  const [editSaving, setEditSaving] = useState(false)

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setError('')
    try {
      await adminApi.addEpisode(showID, addForm)
      setAdding(false)
      setAddForm({ title: '', description: '', season_number: 1, episode_number: (addForm.episode_number + 1), duration_mins: 0, video_key: '', thumbnail_url: '' })
      onRefresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (ep: Episode) => {
    setEditingID(ep.ID)
    setEditForm({ title: ep.Title, description: ep.Description, duration_mins: ep.DurationMins, video_key: ep.VideoKey ?? '', thumbnail_url: ep.ThumbnailURL ?? '' })
  }

  const handleEditSave = async (epID: string) => {
    setEditSaving(true)
    try {
      await adminApi.updateEpisode(epID, {
        title: editForm.title, description: editForm.description,
        duration_mins: editForm.duration_mins, video_key: editForm.video_key,
        thumbnail_url: editForm.thumbnail_url,
      })
      setEditingID(null)
      onRefresh()
    } catch {
      // leave form open so user can retry
    } finally {
      setEditSaving(false)
    }
  }

  const handleMarkReady = async (epID: string) => {
    await adminApi.markEpisodeReady(epID)
    onRefresh()
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
          Episodes ({episodes.length})
        </p>
        <button onClick={() => setAdding(a => !a)} style={{ ...outlineBtn, fontSize: 12, padding: '4px 10px' }}>
          {adding ? 'Cancel' : '+ Add'}
        </button>
      </div>

      {adding && (
        <form onSubmit={handleAdd} style={{ background: 'var(--ink-mid)', border: '1px solid var(--ink-border)', borderRadius: 8, padding: 16, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {error && <p style={{ fontSize: 12, color: '#e57373' }}>{error}</p>}
          <MiniField label="Title" value={addForm.title} onChange={v => setAddForm(f => ({ ...f, title: v }))} />
          <MiniField label="Description" value={addForm.description} onChange={v => setAddForm(f => ({ ...f, description: v }))} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <MiniField label="Season" type="number" value={String(addForm.season_number)} onChange={v => setAddForm(f => ({ ...f, season_number: Number(v) }))} />
            <MiniField label="Episode" type="number" value={String(addForm.episode_number)} onChange={v => setAddForm(f => ({ ...f, episode_number: Number(v) }))} />
            <MiniField label="Duration (min)" type="number" value={String(addForm.duration_mins)} onChange={v => setAddForm(f => ({ ...f, duration_mins: Number(v) }))} />
          </div>
          <MiniField label="Video key (storage path)" value={addForm.video_key} onChange={v => setAddForm(f => ({ ...f, video_key: v }))} placeholder="shows/my-show/s01e01.mp4" />
          <button type="submit" disabled={saving} style={{ ...goldBtn, width: '100%', fontSize: 13 }}>
            {saving ? 'Adding…' : 'Add episode'}
          </button>
        </form>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {episodes.map(ep => (
          <div key={ep.ID}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px',
              background: editingID === ep.ID ? 'var(--ink-lift)' : 'var(--ink-mid)',
              border: editingID === ep.ID ? '1px solid rgba(212,175,55,0.3)' : '1px solid var(--ink-border)',
              borderRadius: editingID === ep.ID ? '6px 6px 0 0' : 6,
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  S{ep.SeasonNumber}E{ep.EpisodeNumber} — {ep.Title}
                </p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, textTransform: 'capitalize' }}>{ep.Status}</p>
              </div>
              <button
                onClick={() => editingID === ep.ID ? setEditingID(null) : startEdit(ep)}
                style={{ fontSize: 11, padding: '3px 8px', background: 'transparent', border: '1px solid var(--ink-border)', borderRadius: 4, color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                {editingID === ep.ID ? 'Cancel' : 'Edit'}
              </button>
              {ep.Status === 'draft' && (
                <button
                  onClick={() => handleMarkReady(ep.ID)}
                  style={{ fontSize: 11, padding: '3px 8px', background: 'rgba(129,200,132,0.1)', border: '1px solid rgba(129,200,132,0.3)', borderRadius: 4, color: '#81c784', cursor: 'pointer' }}
                >
                  Mark ready
                </button>
              )}
              {ep.Status === 'ready' && editingID !== ep.ID && <span style={{ fontSize: 11, color: '#81c784' }}>✓</span>}
            </div>
            {editingID === ep.ID && (
              <div style={{ background: 'var(--ink-lift)', border: '1px solid rgba(212,175,55,0.3)', borderTop: 'none', borderRadius: '0 0 6px 6px', padding: '12px 12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <MiniField label="Title" value={editForm.title} onChange={v => setEditForm(f => ({ ...f, title: v }))} />
                <MiniField label="Description" value={editForm.description} onChange={v => setEditForm(f => ({ ...f, description: v }))} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <MiniField label="Duration (min)" type="number" value={String(editForm.duration_mins)} onChange={v => setEditForm(f => ({ ...f, duration_mins: Number(v) }))} />
                  <MiniField label="Thumbnail URL" value={editForm.thumbnail_url} onChange={v => setEditForm(f => ({ ...f, thumbnail_url: v }))} placeholder="https://…" />
                </div>
                <MiniField label="Video key / URL" value={editForm.video_key} onChange={v => setEditForm(f => ({ ...f, video_key: v }))} placeholder="https://… or storage/path.mp4" />
                <button
                  disabled={editSaving}
                  onClick={() => handleEditSave(ep.ID)}
                  style={{ ...goldBtn, width: '100%', fontSize: 12, padding: '8px', marginTop: 4 }}
                >
                  {editSaving ? 'Saving…' : 'Save episode'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Field({ label, value, onChange, placeholder, required, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean; type?: string }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} required={required} style={inputStyle} />
    </div>
  )
}

function TextareaField({ label, value, onChange, placeholder, rows }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows ?? 4}
        style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6 }} />
    </div>
  )
}

function MiniField({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <div>
      <label style={{ ...labelStyle, fontSize: 10 }}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        style={{ ...inputStyle, fontSize: 12, padding: '6px 10px' }} />
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = { draft: '#a0a0b8', published: '#81c784', archived: '#e57373' }
  const c = colors[status] ?? '#888'
  return (
    <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'capitalize', letterSpacing: '0.06em', color: c, background: `${c}18`, border: `1px solid ${c}44`, padding: '2px 8px', borderRadius: 10 }}>
      {status}
    </span>
  )
}

function Alert({ type, msg }: { type: 'error' | 'success'; msg: string }) {
  const isErr = type === 'error'
  return (
    <div style={{
      background: isErr ? 'rgba(155,28,28,0.12)' : 'rgba(129,200,132,0.1)',
      border: `1px solid ${isErr ? 'rgba(155,28,28,0.3)' : 'rgba(129,200,132,0.3)'}`,
      borderRadius: 6, padding: '10px 14px', marginBottom: 18, fontSize: 13,
      color: isErr ? '#e57373' : '#81c784',
    }}>
      {msg}
    </div>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.05em',
  color: 'var(--text-secondary)', marginBottom: 7, textTransform: 'uppercase',
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 12px', boxSizing: 'border-box',
  background: 'var(--ink-lift)', border: '1px solid var(--ink-border)',
  borderRadius: 6, color: 'var(--text-primary)', fontSize: 14, outline: 'none',
}

const goldBtn: React.CSSProperties = {
  padding: '10px 20px', background: 'linear-gradient(135deg, var(--gold-light), var(--gold))',
  border: 'none', borderRadius: 6, color: '#0a0a0f', fontSize: 14,
  fontWeight: 700, cursor: 'pointer', letterSpacing: '0.04em',
}

const outlineBtn: React.CSSProperties = {
  padding: '10px 16px', background: 'transparent',
  border: '1px solid var(--ink-border)', borderRadius: 6,
  color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer',
}
