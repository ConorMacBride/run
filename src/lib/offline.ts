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

  let old = false
  const reload = () => {
    if (!old || !goodMoment()) return
    history.replaceState({ newVersion: true }, '')
    location.reload()
  }
  // The worker answers only if this page is not of its own version. Asking at the start matters too: on a
  // refresh, the browser can open the old page and change workers before any of this runs.
  // After a forced refresh there is no worker to ask, which is right: that page is newer than what is saved.
  const ask = () => workers.controller?.postMessage(document.documentElement.dataset.version)
  workers.addEventListener('message', () => {
    old = true
    reload()
  })
  workers.addEventListener('controllerchange', ask)
  ask()

  workers
    .register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      const takeOver = () => {
        if (goodMoment()) registration.waiting?.postMessage('take-over')
      }
      registration.addEventListener('updatefound', () => {
        registration.installing?.addEventListener('statechange', takeOver)
      })
      let closing = false
      addEventListener('pagehide', () => (closing = true))
      document.addEventListener('visibilitychange', () => {
        // A closing page goes out of sight too. It leaves this to the next one, as Chrome can ignore both if both ask.
        if (closing && document.hidden) return
        closing = false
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
