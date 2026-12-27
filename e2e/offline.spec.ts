import type { BrowserContext, Page } from '@playwright/test'
import { expect, expectSamePlace, test, type App } from './app'
import { labelIn, type Release } from './releases'
import type { Site } from './site'

/** Opens the app and waits until it is saved on the device. */
async function install(app: App) {
  await app.arrive()
  await app.page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated')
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
const runs = (page: Page, release: Release) => expect(page.locator('.columns span').first()).toHaveText(labelIn(release))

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
    expect(await app.page.evaluate(() => [...document.fonts].map((font) => font.status))).not.toContain('error')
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
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting)
    await page.waitForTimeout(500)
    expect(count.loads).toBe(0)
    await runs(page, 'v1')
    await setHidden(page, true)
    await runs(page, 'v2')
    await app.ready()
    expectSamePlace(await app.view(), before)
  })

  // On a refresh, the browser can change to the new version while it is still opening the old page. That page used to
  // stay blank, as the files it went on to ask for were gone.
  test('leaves the old files for a page that is still opening', async ({ app, page, site }) => {
    await install(app)
    await openRow(app)
    site.live = 'v2'
    expect(await lookForUpdate(page)).toBe('installed')
    const files = await page.evaluate(async () => {
      const next = (await navigator.serviceWorker.getRegistration())!.waiting!
      const running = new Promise<void>((resolve) => next.addEventListener('statechange', () => next.state === 'activated' && resolve()))
      next.postMessage('take-over')
      await running
      const files = [...document.querySelectorAll<HTMLElement>('script[src], link[rel=stylesheet]')].map((e) => e.getAttribute('src') ?? e.getAttribute('href')!)
      return Promise.all(files.map(async (file) => `${file.split('.').at(-1)} ${(await fetch(file)).status}`))
    })
    expect(files).toEqual(['js 200', 'css 200'])
    // They go once the new version is on screen.
    await setHidden(page, true)
    await runs(page, 'v2')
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
    site.live = 'v2'
    site.missing = 'assets/index'
    expect(await lookForUpdate(page)).toBe('redundant')
    await disconnect(context, site)
    await app.reload()
    await runs(page, 'v1')
    await reconnect(context, site)
    site.missing = null
    for (const release of ['v2', 'v3'] as const) {
      site.live = release
      await page.reload()
      await runs(page, release)
    }
  })

  test('opened in a second tab, leaves the first alone while it is in use', async ({ app, context, page, site }) => {
    await install(app)
    await openRow(app)
    const count = countLoads(page)
    const second = await context.newPage()
    await second.goto(site.url)
    site.live = 'v2'
    await second.reload()
    await runs(second, 'v2')
    await page.waitForTimeout(400)
    expect(count.loads).toBe(0)
    await app.distance('10K')
    expect((await app.view()).title).toBe('10K')
    await setHidden(page, true)
    await runs(page, 'v2')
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
    // Opening the app again uses what was saved last, and the time after that it is up to date.
    site.live = 'v3'
    for (const release of ['v1', 'v3'] as const) {
      await page.reload()
      await runs(page, release)
    }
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
      await page.reload()
      await runs(page, 'v2')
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

test('only the app itself is saved: other addresses still go to the site', async ({ app, context, site }) => {
  await install(app)
  const page = await context.newPage()
  const response = await page.goto(`${site.url}nothing-here`)
  expect(response!.status()).toBe(404)
})
