import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const ADMIN_KEY = 'juno-admin-dev'

interface CalendarShow {
  id: string
  title: string
  status: string
  publish_at?: string | null
}

async function fetchScheduled(): Promise<CalendarShow[]> {
  const res = await fetch('/v1/admin/shows/scheduled', {
    headers: { 'X-Admin-Key': ADMIN_KEY },
  })
  if (!res.ok) return []
  const data = await res.json()
  return (data.shows ?? []) as CalendarShow[]
}

// Returns an array of Date objects for every day in the given month
function getDaysInMonth(year: number, month: number): Date[] {
  const days: Date[] = []
  const d = new Date(year, month, 1)
  while (d.getMonth() === month) {
    days.push(new Date(d))
    d.setDate(d.getDate() + 1)
  }
  return days
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December']
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function AdminCalendar() {
  const navigate = useNavigate()
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [allShows, setAllShows] = useState<CalendarShow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchScheduled().then(shows => {
      if (!cancelled) setAllShows(shows)
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [])

  const prevMonth = () => {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }

  const days = getDaysInMonth(viewYear, viewMonth)
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay() // 0=Sun

  // 30 days ago threshold for "recently published"
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

  // Map date string → shows for the current view
  type ShowChip = { id: string; title: string; type: 'scheduled' | 'published' }
  const chipsByDay = new Map<string, ShowChip[]>()

  for (const show of allShows) {
    if (!show.publish_at) continue
    const d = new Date(show.publish_at)
    const chipType: 'scheduled' | 'published' =
      show.status === 'published' ? 'published' : 'scheduled'
    // For published shows only include the last 30 days
    if (chipType === 'published' && d < thirtyDaysAgo) continue
    if (d.getFullYear() === viewYear && d.getMonth() === viewMonth) {
      const key = d.getDate().toString()
      if (!chipsByDay.has(key)) chipsByDay.set(key, [])
      chipsByDay.get(key)!.push({ id: show.id, title: show.title, type: chipType })
    }
  }

  // Build the 6-row grid (filling leading/trailing empty cells)
  const totalCells = Math.ceil((firstDayOfWeek + days.length) / 7) * 7
  const cells: (Date | null)[] = [
    ...Array(firstDayOfWeek).fill(null),
    ...days,
    ...Array(totalCells - firstDayOfWeek - days.length).fill(null),
  ]

  return (
    <div style={{ padding: '0 0 64px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="serif" style={{ fontSize: 26, color: 'var(--text-primary)', fontWeight: 700, marginBottom: 3 }}>Content Calendar</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Scheduled and recently published shows</p>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--gold)', display: 'inline-block' }} />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Scheduled</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: '#22c55e', display: 'inline-block' }} />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Published (last 30d)</span>
          </div>
        </div>
      </div>

      {/* Month navigation */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 16,
      }}>
        <button
          onClick={prevMonth}
          style={{
            padding: '8px 16px', background: 'var(--ink-lift)',
            border: '1px solid var(--ink-border)', borderRadius: 8,
            color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'var(--ink-lift)')}
        >
          ‹
        </button>
        <h2 className="serif" style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>
          {MONTH_NAMES[viewMonth]} {viewYear}
        </h2>
        <button
          onClick={nextMonth}
          style={{
            padding: '8px 16px', background: 'var(--ink-lift)',
            border: '1px solid var(--ink-border)', borderRadius: 8,
            color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'var(--ink-lift)')}
        >
          ›
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-muted)', fontSize: 13 }}>
          Loading shows…
        </div>
      ) : (
        <div style={{
          background: 'var(--ink-card, var(--ink-lift))',
          border: '1px solid var(--ink-border)',
          borderRadius: 12, overflow: 'hidden',
        }}>
          {/* Day-of-week headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid var(--ink-border)' }}>
            {DAY_NAMES.map(d => (
              <div key={d} style={{
                padding: '10px 0', textAlign: 'center',
                fontSize: 11, fontWeight: 600,
                color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase',
                background: 'rgba(255,255,255,0.02)',
              }}>
                {d}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {cells.map((cellDate, idx) => {
              const isToday = cellDate ? isSameDay(cellDate, today) : false
              const isCurrentMonth = cellDate !== null
              const dayKey = cellDate ? cellDate.getDate().toString() : null
              const chips = dayKey ? (chipsByDay.get(dayKey) ?? []) : []

              return (
                <div
                  key={idx}
                  style={{
                    minHeight: 90, padding: '8px 10px',
                    borderRight: (idx % 7 !== 6) ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    borderBottom: idx < cells.length - 7 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    background: isToday ? 'rgba(212,175,55,0.05)' : 'transparent',
                  }}
                >
                  {cellDate && (
                    <>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: 24, height: 24, borderRadius: '50%',
                        fontSize: 12, fontWeight: isToday ? 700 : 400,
                        color: isToday ? 'var(--gold)' : isCurrentMonth ? 'var(--text-secondary)' : 'var(--text-muted)',
                        background: isToday ? 'rgba(212,175,55,0.15)' : 'transparent',
                        marginBottom: chips.length > 0 ? 4 : 0,
                      }}>
                        {cellDate.getDate()}
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {chips.map(chip => (
                          <button
                            key={chip.id}
                            onClick={() => navigate(`/admin/shows/${chip.id}`)}
                            title={chip.title}
                            style={{
                              display: 'block', width: '100%',
                              padding: '2px 6px', borderRadius: 4,
                              background: chip.type === 'published'
                                ? 'rgba(34,197,94,0.18)'
                                : 'rgba(212,175,55,0.18)',
                              border: `1px solid ${chip.type === 'published' ? 'rgba(34,197,94,0.35)' : 'rgba(212,175,55,0.35)'}`,
                              color: chip.type === 'published' ? '#22c55e' : 'var(--gold)',
                              fontSize: 10, fontWeight: 600,
                              cursor: 'pointer', textAlign: 'left',
                              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            }}
                            onMouseEnter={e => (e.currentTarget.style.opacity = '0.75')}
                            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
                          >
                            {chip.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
