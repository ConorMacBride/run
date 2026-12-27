import type { BrowserContext, Page } from '@playwright/test'
import { expect, expectSamePlace, test, type App } from './app'
import { labelIn, type Release } from './releases'
import type { Site } from './site'

/** Waits until the device has a version in this state. Not with waitForFunction, which does not wait for promises. */
const has = (page: Page, version: 'active' | 'waiting', state: ServiceWorkerState) =>
  expect
    .poll(() => page.evaluate(async (version) => (await navigator.serviceWorker.getRegistration())?.[version]?.state, version))
    .toBe(state)

/** Opens the app and waits until it is saved on the device. */
async function install(app: App) {
  await app.arrive()
  await has(app.page, 'active', 'activated')
}
async function openRow(app: App) {
  await app.jump('2:00')
  await app.toggle('1:59:55')
  return app.view()
}
const disconnect = async (context: BrowserContext, site: Site) => {
  site.down = true
  await context.setOffline(true)
}
const reconnect = async (context: BrowserContext, site: Site) => {
  site.down = false
  await context.setOffline(false)
}
const label = (page: Page) => page.locator('.columns span').first()
const runs = (page: Page, release: Release) => expect(label(page)).toHaveText(labelIn(release))
/**
 * Refreshes until this release is on screen. The app never refreshes itself twice in a row in view, so a version that
 * comes in just after it did that has to wait for the next time.
 */
async function refreshUntil(page: Page, release: Release) {
  for (let i = 0; i < 3; i++) {
    await page.reload().catch(() => {})
    const there = expect(label(page)).toHaveText(labelIn(release), { timeout: 3000 })
    if (await there.then(() => true, () => false)) return
  }
  await runs(page, release)
}
const hasFont = (page: Page) =>
  expect.poll(() => page.evaluate(() => [...document.fonts].map((font) => font.status))).toContain('loaded')

/** Counts page loads from now on. */
function countLoads(page: Page) {
  const count = { loads: 0 }
  page.on('load', () => count.loads++)
  return count
}

/** Puts the page out of sight or back, as switching apps does. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
    // A closing page is always out of sight. If one looks for a new version, WebKit does not look for any after that.
    addEventListener('pagehide', () => (hidden = true))
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

/** Looks for a new version, as returning to the app does, and says what came of saving it. */
const lookForUpdate = (page: Page) =>
  page.evaluate(async () => {
    const registration = (await navigator.serviceWorker.getRegistration())!
    await registration.update()
    const worker = registration.installing
    if (worker?.state === 'installing') await new Promise((resolve) => worker.addEventListener('statechange', resolve, { once: true }))
    return worker?.state
  })

test.describe('without a connection', () => {
  test('refreshing keeps the app, the open row and your place', async ({ app, context, site }) => {
    await install(app)
    const before = await openRow(app)
    await disconnect(context, site)
    for (let i = 0; i < 3; i++) {
      await app.reload()
      expectSamePlace(await app.view(), before)
    }
    await hasFont(app.page)
  })

  test('everything works: settings, units, distances and links', async ({ app, context, page, site }) => {
    await install(app)
    await disconnect(context, site)
    await app.settings()
    await app.switch('10 miles').click()
    await app.back()
    await app.distance('10 miles')
    await app.unit('mph')
    await app.reload()
    expect(await app.view()).toMatchObject({ title: '10 miles', unit: 'mph' })
    await page.goto('about:blank')
    await page.goto(`${site.url}#10k/12.0/kmh`)
    await app.ready()
    expect(await app.view()).toMatchObject({ title: '10K', open: '50:00 12.0 km/h' })
  })

  test('opens from nothing, and with extra text in the address', async ({ app, context, site }) => {
    await install(app)
    await disconnect(context, site)
    for (const address of ['', 'index.html', '?source=somewhere']) {
      const page = await context.newPage()
      await page.goto(site.url + address)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Half marathon')
      await page.close()
    }
  })

  test('on a connection too poor to answer, opens at once from the saved copy', async ({ app, page, site }) => {
    await install(app)
    site.held = ''
    const start = Date.now()
    await page.reload({ waitUntil: 'commit' })
    await expect(page.locator('.row').first()).toBeVisible()
    expect(Date.now() - start).toBeLessThan(3000)
  })
})

test.describe('a new version', () => {
  // It comes days later, when the browser no longer has its own copy of the old files. The site has none either.
  test.beforeEach(({ site }) => void (site.maxAge = 0))

  test('the first visit does not refresh itself', async ({ app, page }) => {
    const count = countLoads(page)
    await install(app)
    await page.waitForTimeout(500)
    expect(count.loads).toBe(1)
  })

  test('appears by itself on opening the app, keeps your place, and then works offline', async ({ app, context, page, site }) => {
    await install(app)
    const before = await openRow(app)
    site.live = 'v2'
    const count = countLoads(page)
    await page.reload()
    await runs(page, 'v2')
    await app.ready()
    expectSamePlace(await app.view(), before)
    await page.waitForTimeout(500)
    expect(count.loads).toBe(2)
    expect(await page.evaluate(() => caches.keys())).toHaveLength(1)
    await disconnect(context, site)
    await app.reload()
    await runs(page, 'v2')
  })

  test('never interrupts: it waits until the app is out of sight', async ({ app, page, site }) => {
    await install(app)
    const before = await openRow(app)
    site.live = 'v2'
    const count = countLoads(page)
    // Coming back to the app is what makes it look.
    await setHidden(page, true)
    await setHidden(page, false)
    await has(page, 'waiting', 'installed')
    await page.waitForTimeout(500)
    expect(count.loads).toBe(0)
    await runs(page, 'v1')
    await setHidden(page, true)
    await runs(page, 'v2')
    await app.ready()
    expectSamePlace(await app.view(), before)
  })

  // On a refresh, the browser can change to the new version while it is still opening the old page.
  test('leaves the old font for a page that is still opening', async ({ app, page, site }) => {
    await install(app)
    await openRow(app)
    const font = await page.evaluate(() => performance.getEntriesByType('resource').find(({ name }) => name.endsWith('.woff2'))!.name)
    site.live = 'v3'
    expect((await page.request.get(font)).status()).toBe(404)
    expect(await lookForUpdate(page)).toBe('installed')
    const status = await page.evaluate(async (font) => {
      const next = (await navigator.serviceWorker.getRegistration())!.waiting!
      const running = new Promise<void>((resolve) => next.addEventListener('statechange', () => next.state === 'activated' && resolve()))
      next.postMessage('take-over')
      await running
      return (await fetch(font)).status
    }, font)
    expect(status).toBe(200)
    // It goes once the new version is on screen.
    await setHidden(page, true)
    await runs(page, 'v3')
    await expect.poll(() => page.evaluate(() => caches.keys())).toHaveLength(1)
  })

  for (const [when, maxAge] of [
    ['days', 0],
    ['minutes', 600],
  ] as const)
    test(`already waiting, appears on a refresh, ${when} after the last one`, async ({ app, page, site }) => {
      site.maxAge = maxAge
      await install(app)
      await openRow(app)
      let shown: Release = 'v1'
      // It depends on who is quicker, so go round a few times.
      for (const next of ['v2', 'v3', 'v1'] as const) {
        await app.distance('10K')
        await app.distance('Half marathon')
        const before = await app.view()
        site.live = next
        expect(await lookForUpdate(page)).toBe('installed')
        await page.waitForTimeout(300)
        await runs(page, shown)
        await page.reload()
        await runs(page, next)
        await app.ready()
        expectSamePlace(await app.view(), before)
        shown = next
      }
    })

  // The page being closed goes out of sight too. If it asked for the new version as well, Chrome could ignore them both.
  test('already waiting, is asked for by the page that opens on a refresh, not the one that closes', async ({ app, page, site }) => {
    await page.addInitScript(() => {
      const send = ServiceWorker.prototype.postMessage
      ServiceWorker.prototype.postMessage = function (message: unknown) {
        if (message === 'take-over') sessionStorage.asked += `${document.visibilityState} `
        send.call(this, message)
      }
    })
    await install(app)
    await openRow(app)
    site.live = 'v2'
    expect(await lookForUpdate(page)).toBe('installed')
    await page.evaluate(() => (sessionStorage.asked = ''))
    await page.reload()
    await runs(page, 'v2')
    expect(await page.evaluate(() => sessionStorage.asked)).toBe('visible ')
  })

  test('saved in one tab, opens whole in another without a connection', async ({ app, context, page, site }) => {
    await install(app)
    await openRow(app)
    site.live = 'v2'
    expect(await lookForUpdate(page)).toBe('installed')
    await disconnect(context, site)
    const second = await context.newPage()
    for (let i = 0; i < 2; i++) {
      await second.goto(site.url)
      await runs(second, 'v2')
    }
    await runs(page, 'v1')
  })

  test('fetched by a forced refresh, is not swapped for the saved one', async ({ app, browserName, context, page, site }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can be told to do this')
    await install(app)
    site.live = 'v2'
    const count = countLoads(page)
    await (await context.newCDPSession(page)).send('Page.reload', { ignoreCache: true })
    await runs(page, 'v2')
    await page.waitForTimeout(700)
    await runs(page, 'v2')
    expect(count.loads).toBe(1)
    await page.reload()
    await runs(page, 'v2')
  })

  test('arriving while you are in settings leaves you there', async ({ app, page, site }) => {
    await install(app)
    await app.settings()
    site.live = 'v2'
    const count = countLoads(page)
    await page.reload()
    // Once for that, and once more by itself.
    await expect.poll(() => count.loads).toBe(2)
    await expect(page.locator('.settings')).toBeVisible()
    await app.back()
    await runs(page, 'v2')
  })

  test('only half published, the old one carries on until it is whole', async ({ app, context, page, site }) => {
    await install(app)
    site.live = 'v3'
    site.missing = '.woff2'
    expect(await lookForUpdate(page)).toBe('redundant')
    await disconnect(context, site)
    await app.reload()
    await runs(page, 'v1')
    await reconnect(context, site)
    site.missing = null
    for (const release of ['v3', 'v2'] as const) {
      site.live = release
      await refreshUntil(page, release)
    }
  })

  test('opened in a second tab, leaves the first alone while it is in use', async ({ app, context, page, site }) => {
    await install(app)
    await openRow(app)
    const count = countLoads(page)
    const second = await context.newPage()
    await second.goto(site.url)
    site.live = 'v2'
    await refreshUntil(second, 'v2')
    await page.waitForTimeout(400)
    expect(count.loads).toBe(0)
    await app.distance('10K')
    expect((await app.view()).title).toBe('10K')
    await setHidden(page, true)
    await runs(page, 'v2')
  })

  // The old one then counts on the font it saved before.
  test('followed by the old one before it has cleaned up, leaves that one its font', async ({ app, context, page, site }) => {
    // The clean-up starts when the page says that it is running. On a busy phone, that can take a while to get through.
    await page.addInitScript(() => {
      const send = ServiceWorker.prototype.postMessage
      const late: (() => void)[] = []
      ServiceWorker.prototype.postMessage = function (message: unknown) {
        if (message === 'take-over') send.call(this, message)
        else late.push(() => send.call(this, message))
      }
      addEventListener('get-through', () => late.forEach((pass) => pass()))
    })
    // Nor does the page hear that it is old, so it does not refresh itself.
    await install(app)
    site.live = 'v3'
    await refreshUntil(page, 'v3')
    await openRow(app)
    site.live = 'v1'
    expect(await lookForUpdate(page)).toBe('installed')
    await page.evaluate(() => dispatchEvent(new Event('get-through')))
    await page.waitForTimeout(500)
    await disconnect(context, site)
    await refreshUntil(page, 'v1')
    await hasFont(page)
  })

  // Just after a release, a network of servers can hand out the new one, then the old one, and so on.
  test('followed by the old one again, does not keep refreshing', async ({ app, page, site }) => {
    await install(app)
    const count = countLoads(page)
    site.live = 'v2'
    await page.reload()
    await runs(page, 'v2')
    site.live = 'v1'
    expect(await lookForUpdate(page)).toBe('installed')
    await page.waitForTimeout(500)
    expect(count.loads).toBe(2)
    await runs(page, 'v2')
    // Opened again, it can change to the one saved last before it has the newest. That then appears the next time.
    site.live = 'v3'
    await refreshUntil(page, 'v3')
    expect(await page.evaluate(() => [history.state, location.hash])).toEqual([null, ''])
  })

  test.describe('whose page is out before its sw.js', () => {
    test('leaves the app as it was, and then appears', async ({ app, page, site }) => {
      await install(app)
      const before = await openRow(app)
      site.live = 'v2'
      site.copies = 'v1'
      const count = countLoads(page)
      await page.reload()
      expect(await lookForUpdate(page)).toBeUndefined()
      await page.waitForTimeout(500)
      expect(count.loads).toBe(1)
      await runs(page, 'v1')
      expectSamePlace(await app.view(), before)
      site.copies = null
      await refreshUntil(page, 'v2')
      await app.ready()
      expectSamePlace(await app.view(), before)
    })

    // What gets saved is then older than the page, which cannot tell, only that they are not the same.
    test('on a first visit, refreshes once and no more, and then appears', async ({ app, page, site }) => {
      site.live = 'v2'
      site.copies = 'v1'
      const count = countLoads(page)
      await page.goto(site.url, { waitUntil: 'commit' })
      await runs(page, 'v1')
      await app.ready()
      const before = await openRow(app)
      expect(await lookForUpdate(page)).toBeUndefined()
      // Out of sight is when it would refresh again.
      await setHidden(page, true)
      await setHidden(page, false)
      await page.waitForTimeout(500)
      expect(count.loads).toBeLessThanOrEqual(2)
      expectSamePlace(await app.view(), before)
      site.copies = null
      await page.reload()
      await runs(page, 'v2')
      await app.ready()
      expectSamePlace(await app.view(), before)
    })
  })
})

// The app used to stay blank for good if its script or its styles went missing. Now only its font can.
test('opens and works with nothing but the page itself', async ({ app, context, page, site }) => {
  site.missing = 'assets/'
  await app.arrive()
  const opened = await openRow(app)
  site.missing = null
  await app.reload()
  await has(page, 'active', 'activated')
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await caches.delete(name)
  })
  await disconnect(context, site)
  await app.reload()
  expect(await app.view()).toMatchObject({ open: opened.open })
})

test('only the app itself is saved: other addresses still go to the site', async ({ app, context, site }) => {
  await install(app)
  const page = await context.newPage()
  const response = await page.goto(`${site.url}nothing-here`)
  expect(response!.status()).toBe(404)
})
