/**
 * Saves the app on the device and keeps it up to date. It always opens from the saved copy, then
 * looks for a new version whenever it is opened or returned to with a connection.
 *
 * A new version needs a reload. That happens straight away if you have not touched anything since
 * opening the app, and otherwise the next time it is out of sight, so it never interrupts you.
 */
export function keepOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const workers = navigator.serviceWorker

  let touched = false
  const touch = () => (touched = true)
  for (const type of ['pointerdown', 'keydown', 'wheel']) addEventListener(type, touch, { once: true, passive: true })
  // Just after a release the server can hand out old and new by turns, so never reload in view twice.
  const justReloaded = history.state?.newVersion === true
  if (justReloaded) history.replaceState(null, '')
  const goodMoment = () => document.hidden || !(touched || justReloaded)

  // The first worker only saves the version already on screen. Later ones bring a new version.
  let saved = workers.controller !== null
  let replaced = false
  const reload = () => {
    if (!replaced || !goodMoment()) return
    history.replaceState({ newVersion: true }, '')
    location.reload()
  }
  workers.addEventListener('controllerchange', () => {
    replaced = saved
    saved = true
    reload()
  })

  workers
    .register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      const takeOver = () => {
        if (goodMoment()) registration.waiting?.postMessage('take-over')
      }
      registration.addEventListener('updatefound', () => {
        registration.installing?.addEventListener('statechange', takeOver)
      })
      document.addEventListener('visibilitychange', () => {
        takeOver()
        reload()
        // Fails without a connection, which is fine: the saved copy carries on.
        if (!document.hidden) registration.update().catch(() => {})
      })
      takeOver()
    })
    .catch(() => {
      /* Saving can be blocked, as in some private windows. The app then just needs a connection. */
    })
}
