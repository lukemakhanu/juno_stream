import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { listsApi, type UserList, type ListItem } from '../api/lists'

export function Collections() {
  const { user, getToken } = useAuth()
  const [lists, setLists] = useState<UserList[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [items, setItems] = useState<ListItem[]>([])
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)

  const fetchLists = async () => {
    const token = await getToken()
    if (!token) return
    const res = await listsApi.getLists(token)
    setLists(res.lists ?? [])
    setLoading(false)
  }

  useEffect(() => { fetchLists() }, [])

  useEffect(() => {
    if (!selected) { setItems([]); return }
    ;(async () => {
      const token = await getToken()
      if (!token) return
      const res = await listsApi.getItems(token, selected)
      setItems(res.items ?? [])
    })()
  }, [selected])

  const createList = async () => {
    if (!newName.trim()) return
    const token = await getToken()
    if (!token) return
    await listsApi.createList(token, newName.trim())
    setNewName('')
    setCreating(false)
    fetchLists()
  }

  const deleteList = async (id: string) => {
    const token = await getToken()
    if (!token) return
    await listsApi.deleteList(token, id)
    if (selected === id) setSelected(null)
    fetchLists()
  }

  const removeFromList = async (showID: string) => {
    if (!selected) return
    const token = await getToken()
    if (!token) return
    await listsApi.removeItem(token, selected, showID)
    setItems(prev => prev.filter(it => it.show_id !== showID))
  }

  if (!user) return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ color: 'var(--text-muted)' }}>Please sign in to view your collections.</p>
    </div>
  )

  const activeList = lists.find(l => l.id === selected)

  return (
    <div style={{ minHeight: '100svh', background: 'var(--ink)', paddingTop: 'calc(var(--nav-h) + 32px)' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 6vw', display: 'grid', gridTemplateColumns: '260px 1fr', gap: 32, alignItems: 'start' }}>

        {/* Sidebar — list of collections */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <h2 className="serif" style={{ fontSize: 20, color: 'var(--text-primary)', fontWeight: 700 }}>Collections</h2>
            <button
              onClick={() => setCreating(true)}
              style={{ background: 'none', border: '1px solid var(--gold-dim)', color: 'var(--gold)', borderRadius: 6, padding: '5px 12px', fontSize: 13, cursor: 'pointer' }}
            >
              + New
            </button>
          </div>

          {creating && (
            <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
              <input
                autoFocus
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') createList(); if (e.key === 'Escape') setCreating(false) }}
                placeholder="Collection name…"
                style={{ flex: 1, padding: '7px 10px', background: 'var(--ink-lift)', border: '1px solid var(--gold-dim)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 13, outline: 'none' }}
              />
              <button onClick={createList} style={{ background: 'var(--gold)', border: 'none', borderRadius: 6, color: '#0a0a0f', padding: '7px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Add</button>
            </div>
          )}

          {loading ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading…</div>
          ) : lists.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>No collections yet. Create one to start saving shows.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {lists.map(l => (
                <div
                  key={l.id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '9px 12px', borderRadius: 8, cursor: 'pointer',
                    background: selected === l.id ? 'rgba(212,175,55,0.1)' : 'transparent',
                    border: selected === l.id ? '1px solid rgba(212,175,55,0.25)' : '1px solid transparent',
                    transition: 'all 0.15s',
                  }}
                  onClick={() => setSelected(l.id === selected ? null : l.id)}
                >
                  <FolderIcon active={selected === l.id} />
                  <span style={{ flex: 1, fontSize: 14, color: selected === l.id ? 'var(--gold)' : 'var(--text-secondary)', fontWeight: selected === l.id ? 600 : 400 }}>
                    {l.name}
                  </span>
                  <button
                    onClick={e => { e.stopPropagation(); deleteList(l.id) }}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 14, padding: '2px 4px', lineHeight: 1 }}
                    title="Delete collection"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Main content — items in selected list */}
        <div>
          {!selected ? (
            <div style={{ paddingTop: 48, textAlign: 'center' }}>
              <p className="serif" style={{ fontSize: 22, color: 'var(--text-muted)', marginBottom: 8 }}>Select a collection</p>
              <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>Choose a collection from the sidebar to view its shows.</p>
            </div>
          ) : (
            <>
              <h2 className="serif" style={{ fontSize: 24, color: 'var(--text-primary)', fontWeight: 700, marginBottom: 24 }}>{activeList?.name}</h2>
              {items.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 15 }}>
                  No shows in this collection yet.{' '}
                  <Link to="/browse" style={{ color: 'var(--gold)', textDecoration: 'none' }}>Browse shows</Link>
                  {' '}and use the Collections button on any show to add it here.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 16 }}>
                  {items.map(it => (
                    <div key={it.show_id} style={{ position: 'relative' }}>
                      <Link to={`/shows/${it.show_id}`} style={{ textDecoration: 'none' }}>
                        <div style={{ aspectRatio: '2/3', borderRadius: 8, overflow: 'hidden', background: 'var(--ink-lift)', marginBottom: 8 }}>
                          {it.poster_url ? (
                            <img src={it.poster_url} alt={it.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{it.title}</span>
                            </div>
                          )}
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.title}</p>
                      </Link>
                      <button
                        onClick={() => removeFromList(it.show_id)}
                        style={{
                          position: 'absolute', top: 6, right: 6,
                          background: 'rgba(0,0,0,0.7)', border: 'none', borderRadius: '50%',
                          width: 24, height: 24, color: 'var(--text-secondary)', cursor: 'pointer',
                          fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                        title="Remove from collection"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function FolderIcon({ active }: { active: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={active ? 'var(--gold)' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: active ? 1 : 0.6 }}>
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  )
}
