const CACHE = 'juno-shell-v1'
const SHELL = ['/', '/browse', '/subscribe']

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', e => {
  const { request } = e
  // Only cache GET requests for same-origin HTML/assets — never API calls
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.pathname.startsWith('/v1') || url.pathname.startsWith('/auth')) return

  e.respondWith(
    fetch(request)
      .then(res => {
        // Cache successful navigation responses
        if (res.ok && (request.mode === 'navigate' || url.origin === self.location.origin)) {
          const clone = res.clone()
          caches.open(CACHE).then(c => c.put(request, clone))
        }
        return res
      })
      .catch(() => caches.match(request).then(cached => cached ?? caches.match('/')))
  )
})
