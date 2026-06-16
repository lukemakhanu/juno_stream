import { useEffect, useRef, useState } from 'react'

export interface ContentNotification {
  id: string
  showId: string
  title: string
  tagline: string
  posterUrl: string
  receivedAt: number
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<ContentNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const seenRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const es = new EventSource('/v1/notifications/stream')

    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data)
        if (data.type !== 'new_show') return
        // deduplicate by show_id in case the same event arrives twice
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
      } catch {
        // malformed event — ignore
      }
    }

    // EventSource reconnects automatically on error
    return () => es.close()
  }, [])

  const markAllRead = () => setUnreadCount(0)

  return { notifications, unreadCount, markAllRead }
}
