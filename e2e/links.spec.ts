import type { Locator, Page } from '@playwright/test'
import { expect, expectSamePlace, FOUR, test, type App } from './app'

/** Replaces the phone's share sheet and clipboard, as tests cannot see the real ones. */
async function phone(page: Page, share: 'works' | 'cancelled' | 'busy' | 'refused' | 'none', copying: 'works' | 'blocked' = 'works') {
  await page.addInitScript(
    ([share, copying]) => {
      const log = { shared: [] as unknown[], copied: [] as string[] }
      Object.assign(window, { log })
      const fail = { cancelled: 'AbortError', busy: 'InvalidStateError', refused: 'NotAllowedError' }[share as string]
      const sheet = async (data: unknown) => {
        if (fail) throw new DOMException('no', fail)
        log.shared.push(data)
      }
      const writeText = async (text: string) => {
        if (copying === 'blocked') throw new DOMException('no', 'NotAllowedError')
        log.copied.push(text)
      }
      Object.defineProperty(navigator, 'share', { value: share === 'none' ? undefined : sheet })
      Object.defineProperty(navigator, 'clipboard', { value: { writeText } })
    },
    [share, copying],
  )
}
const log = (page: Page) => page.evaluate(() => (window as unknown as { log: { shared: unknown[]; copied: string[] } }).log)
const share = async (app: App) => {
  await app.page.getByRole('button', { name: 'Share this row' }).click()
  await app.still()
}
async function openHalf(app: App) {
  await app.arrive()
  await app.jump('1:45')
  await app.toggle('1:44:48')
}

test.describe('sharing a row', () => {
  test('sends its words and its link as one piece of text', async ({ app, page, site }) => {
    await phone(page, 'works')
    await openHalf(app)
    await share(app)
    expect(await log(page)).toEqual({
      shared: [{ text: `Half marathon in 1:44:48 at 4:58 per km\n${site.url}#half/4:58/km` }],
      copied: [],
    })
    await expect(app.status).toBeEmpty()
  })

  for (const [why, what] of [
    ['cancelled', 'closing the share sheet'],
    // This used to copy the link over whatever was on the clipboard.
    ['busy', 'tapping again while it opens'],
  ] as const)
    test(`${what} does nothing`, async ({ app, page }) => {
      await phone(page, why)
      await openHalf(app)
      await share(app)
      expect((await log(page)).copied).toEqual([])
      await expect(app.status).toBeEmpty()
    })

  for (const [why, what] of [
    ['none', 'without a share sheet'],
    ['refused', 'if the share sheet will not open'],
  ] as const)
    test(`${what}, copies the link and says so`, async ({ app, page, site }) => {
      await phone(page, why)
      await openHalf(app)
      await share(app)
      expect((await log(page)).copied).toEqual([`${site.url}#half/4:58/km`])
      await expect(app.status).toHaveText('Link copied')
    })

  test('"Link copied" goes away with the row it was about', async ({ app, page }) => {
    await phone(page, 'none')
    const open = { open: { unit: 'km', value: 298 }, anchor: { unit: 'km', value: 298, y: 60 } }
    await app.arrive({ saved: { places: { half: open, '10k': open } } })
    await share(app)
    await expect(app.status).toHaveText('Link copied')
    await app.distance('10K')
    await expect(app.openRow).toHaveText(/4:58/)
    await expect(app.status).toBeEmpty()
  })

  test('with copying blocked too, shows the link, even on the smallest phone', async ({ app, page, site }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await phone(page, 'none', 'blocked')
    await openHalf(app)
    await share(app)
    const link = app.status.getByRole('link')
    await expect(link).toHaveAttribute('href', `${site.url}#half/4:58/km`)
    const right = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().right)
    // The real address is longer than this one, and unlike Chrome, Safari does not break it at the slashes.
    await link.evaluate((element) => void (element.textContent = 'm'.repeat('https://run.macbride.me/#marathon/12.0/kmh'.length)))
    expect(await right(link)).toBeLessThanOrEqual(await right(app.details))
  })
})

test.describe('opening a link', () => {
  const linked = { title: 'Half marathon', open: '1:44:48 4:58 per km' }

  test('shows exactly that row, with the rows above it in view', async ({ app, page }) => {
    await app.arrive({ hash: '#half/4:58/km' })
    const view = await app.view()
    expect(view).toMatchObject(linked)
    expect(view.openAt).toBeCloseTo(92, 0)
    expect(new URL(page.url()).hash).toBe('')
  })

  test('sends nothing about the row to the server', async ({ app, site }) => {
    await app.arrive({ hash: '#half/4:58/km' })
    expect(site.requests.join()).not.toMatch(/half|4:58|4%3A58/)
  })

  test('a refresh afterwards keeps what you did next', async ({ app }) => {
    await app.arrive({ hash: '#half/4:58/km' })
    await app.distance('5K')
    await app.jump('25:00')
    const before = await app.view()
    await app.reload()
    expectSamePlace(await app.view(), before)
  })

  test('turns its distance on, and leaves everything else alone', async ({ app, page }) => {
    const mine = { open: { unit: 'km', value: 240 }, anchor: { unit: 'km', value: 238, y: -5 } }
    await app.arrive({ saved: { distance: '5k', enabled: ['5k', 'half'], places: { '5k': mine } }, hash: '#10mi/7.5/mph' })
    expect(await app.view()).toMatchObject({ title: '10 miles', open: '1:20:00 7.5 mph', unit: 'mph' })
    expect(await page.getByRole('navigation').getByRole('button').allInnerTexts()).toEqual(['5K', '10 miles', 'Half'])
    await app.unit('/km')
    await app.distance('5K')
    const view = await app.view()
    expect(view.open).toBe('20:00 4:00 per km')
    expect(view.openAt).toBeCloseTo(87, 0)
  })

  test('works while the app is open, from settings, and twice in a row', async ({ app, page }) => {
    await openHalf(app)
    const go = async (hash: string) => {
      await page.evaluate((hash) => void (location.hash = hash), hash)
      await app.ready()
      return app.view()
    }
    for (const [hash, open] of [
      ['#half/12.9/kmh', '1:38:08 12.9 km/h'],
      ['#half/8.0/kmh', '2:38:14 8.0 km/h'],
      ['#half/8.0/kmh', '2:38:14 8.0 km/h'],
    ] as const) {
      const view = await go(hash)
      expect(view.open).toBe(open)
      expect(view.openAt).toBeCloseTo(92, 0)
    }
    await app.settings()
    expect(await go('#5k/4:00/km')).toMatchObject({ title: '5K', open: '20:00 4:00 per km' })
    await expect(app.details).toHaveCount(1)
  })

  test('the back button afterwards does not open it again', async ({ app, page }) => {
    await app.arrive()
    await page.evaluate(() => void (location.hash = '#half/4:58/km'))
    await app.ready()
    await app.distance('5K')
    await app.settings()
    await page.goBack()
    await app.ready()
    expect((await app.view()).title).toBe('5K')
  })

  test('a broken one just opens the app where you were', async ({ app }) => {
    await app.arrive({ saved: { distance: '10k', enabled: FOUR }, hash: '#half/9:99/km' })
    expect(await app.view()).toMatchObject({ title: '10K', open: null })
  })
})
