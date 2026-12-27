// Keeps the whole app on the device, so it opens and refreshes without a connection.
// The build puts `const APP = { version, html, files }` in front of this file (see vite.config.ts).
//
// The page travels inside this worker, with its script and styles in it, so a version always opens whole. Only the
// font is saved beside it. If that fails to download, the install fails and the old version stays.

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

// Look after the page that is already open too, so that it hears about later versions.
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

/**
 * Deletes what was saved for other versions. Not while one is on its way in, as that needs what it saved. It may well
 * be an older one: just after a release, the last one can be handed out again.
 */
async function tidy() {
  const names = await caches.keys()
  if (self.registration.installing || self.registration.waiting) return
  await Promise.all(names.filter((name) => name.startsWith('pace-chart-') && name !== CACHE).map((name) => caches.delete(name)))
}

// A new version waits until the page says it is a good moment (see src/lib/offline.ts). The page also
// sends its own version, to hear if that is another one.
self.addEventListener('message', (event) => {
  if (event.data === 'take-over') self.skipWaiting()
  else if (event.data !== APP.version) event.source.postMessage('old')
  // Now that a page of this version is running, the older ones are done with.
  else event.waitUntil(tidy())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = request.url.replace(/[?#].*/, '')
  if (request.mode === 'navigate') {
    if (url !== HOME && url !== `${HOME}index.html`) return
    event.respondWith(new Response(APP.html, { headers: { 'content-type': 'text/html; charset=utf-8' } }))
  } else if (url.startsWith(`${HOME}assets/`)) {
    // From whichever version has it, as the page may be an older one.
    event.respondWith(caches.match(url, { ignoreVary: true }).then((saved) => saved ?? fetch(request)))
  }
})
