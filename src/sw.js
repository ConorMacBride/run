// Keeps the whole app on the device, so it opens and refreshes without a connection.
// The build puts `const APP = { version, html, files }` in front of this file (see vite.config.ts).
//
// The page itself travels inside this worker and its files have hashed names, so a saved version
// is always complete: if any file fails to download, the install fails and the old version stays.

const CACHE = `pace-chart-${APP.version}`
const HOME = self.registration.scope
const FILES = APP.files.map((file) => new URL(file, HOME).href)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        FILES.map(async (file) => {
          // The same name means the same contents, so reuse what the last version saved.
          const response = (await caches.match(file)) ?? (await fetch(file))
          if (!response.ok) throw new Error(`${response.status} for ${file}`)
          await cache.put(file, response)
        }),
      ),
    ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => names.filter((name) => name.startsWith('pace-chart-') && name !== CACHE))
      .then((old) => Promise.all(old.map((name) => caches.delete(name))))
      // Look after the page that is already open too, so that it hears about later versions.
      .then(() => self.clients.claim()),
  )
})

// A new version waits until the page says it is a good moment (see src/lib/offline.ts).
self.addEventListener('message', (event) => {
  if (event.data === 'take-over') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = request.url.replace(/[?#].*/, '')
  if (request.mode === 'navigate') {
    if (url !== HOME && url !== `${HOME}index.html`) return
    event.respondWith(new Response(APP.html, { headers: { 'content-type': 'text/html; charset=utf-8' } }))
  } else if (FILES.includes(url)) {
    event.respondWith(caches.match(url, { cacheName: CACHE, ignoreVary: true }).then((saved) => saved ?? fetch(request)))
  }
})
