import { useCallback, useEffect, useRef, useState } from 'react'

export interface ContentNotification {
  id: string
  showId: string
  title: string
  tagline: string
  posterUrl: string
  receivedAt: number
}

export interface Announcement {
  id: string
  title: string
  message: string
  receivedAt: number
  dismissed: boolean
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<ContentNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const seenRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const es = new EventSource('/v1/notifications/stream')

    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data)

        if (data.type === 'new_show') {
          if (seenRef.current.has(data.show_id)) return
          seenRef.current.add(data.show_id)
          const n: ContentNotification = {
            id: `${data.show_id}-${Date.now()}`,
            showId: data.show_id,
            title: data.title ?? '',
            tagline: data.tagline ?? '',
            posterUrl: data.poster_url ?? '',
            receivedAt: Date.now(),
          }
          setNotifications(prev => [n, ...prev].slice(0, 20))
          setUnreadCount(c => c + 1)
          // Browser notification if permission granted
          if (Notification.permission === 'granted') {
            new Notification(`New on Juno Stage: ${n.title}`, {
              body: n.tagline || 'Now streaming',
              icon: '/favicon.svg',
            })
          }
          return
        }

        if (data.type === 'content_notification') {
          const id = `ann-${Date.now()}`
          setAnnouncements(prev => [{
            id,
            title: data.title ?? 'Announcement',
            message: data.tagline ?? '',
            receivedAt: Date.now(),
            dismissed: false,
          }, ...prev].slice(0, 5))
        }
      } catch {
        // malformed event — ignore
      }
    }

    return () => es.close()
  }, [])

  const markAllRead = () => setUnreadCount(0)

  const dismissAnnouncement = useCallback((id: string) => {
    setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, dismissed: true } : a))
  }, [])

  return { notifications, unreadCount, markAllRead, announcements, dismissAnnouncement }
}
