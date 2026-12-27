import type { Page } from '@playwright/test'
import { ALL, expect, expectSamePlace, test, type App } from './app'
import type { Site } from './site'

// Losing your place is the one thing this app must never do.

const UNITS = ['/km', '/mi', 'km/h', 'mph'] as const

/** Opens the row a number of rows above (or, if negative, below) the one that is open. */
async function openAbove(app: App, rows: number) {
  const open = await app.openRow.evaluate((row) => [...document.querySelectorAll('.row')].indexOf(row))
  await app.page.locator('.row').nth(open - rows).click()
  await app.still()
}

test.describe('coming back', () => {
  test('starts on the half marathon in /km, at the top, with nothing open', async ({ app }) => {
    await app.arrive()
    expect(await app.view()).toMatchObject({ title: 'Half marathon', unit: '/km', scroll: 0, open: null })
  })

  test('a refresh changes nothing', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    await app.scroll(-37)
    const before = await app.view()
    for (let i = 0; i < 3; i++) {
      await app.reload()
      expectSamePlace(await app.view(), before)
    }
  })

  test('closing the app straight after scrolling still saves where you got to', async ({ app, page }) => {
    await app.arrive()
    await app.table.evaluate(async (main) => {
      main.dispatchEvent(new WheelEvent('wheel'))
      main.scrollTop = 1234
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    await page.reload()
    await app.ready()
    expect((await app.view()).scroll).toBeCloseTo(1234, -1)
  })

  test('each distance keeps its own place', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    const half = await app.view()
    await app.distance('10K')
    await app.jump('50:00')
    await app.scroll(-220)
    const ten = await app.view()
    await app.distance('Half marathon')
    expectSamePlace(await app.view(), half)
    await app.distance('10K')
    expectSamePlace(await app.view(), ten)
  })

  test('settings and back changes nothing', async ({ app, page }) => {
    await app.arrive()
    await app.jump('2:00')
    await app.scroll(300)
    const before = await app.view()
    await app.settings()
    await page.goBack()
    await app.ready()
    expectSamePlace(await app.view(), before)
    await app.settings()
    await app.back()
    expectSamePlace(await app.view(), before)
  })

  // Opening a row pushes the ones below it down without any scrolling, which used to go unnoticed.
  test.describe('after opening a row without scrolling', () => {
    const ways: Record<string, (app: App, page: Page) => Promise<void>> = {
      refresh: (app) => app.reload(),
      settings: async (app) => {
        await app.settings()
        await app.back()
      },
      'another distance': async (app) => {
        await app.distance('10K')
        await app.distance('Half marathon')
      },
      'another unit': async (app) => {
        await app.unit('mph')
        await app.unit('/km')
      },
    }
    for (const [name, leave] of Object.entries(ways))
      test(`${name} and back`, async ({ app, page }) => {
        await app.arrive({ hash: '#half/4:58/km' })
        for (const rows of [1, -2]) {
          await openAbove(app, rows)
          const opened = await app.view()
          await leave(app, page)
          expectSamePlace(await app.view(), opened)
        }
        await app.openRow.click()
        await app.still()
        const closed = await app.view()
        await leave(app, page)
        expectSamePlace(await app.view(), closed)
      })

    test('after switching unit too', async ({ app }) => {
      await app.arrive()
      await app.jump('1:45')
      await app.toggle('1:44:48')
      await app.unit('/mi')
      await openAbove(app, 1)
      const before = await app.view()
      await app.reload()
      expectSamePlace(await app.view(), before)
    })
  })

  /** Refreshes with the font held back, as on a slow first visit, and lets it through once the page is up. */
  const refreshWithLateFont = async (app: App, page: Page, site: Site) => {
    // The font has to come from the site, so remove the saved copy, once it is there.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      for (const worker of await navigator.serviceWorker.getRegistrations()) await worker.unregister()
    })
    site.held = '.woff2'
    await page.route('**/*.woff2', (route) => route.continue())
    await page.reload({ waitUntil: 'commit' })
    await page.locator('.row').first().waitFor()
    expect(await page.evaluate(() => document.fonts.status)).toBe('loading')
    site.release()
    await app.ready()
  }

  // Text can wrap differently until the font arrives, so rows above the screen can change height.
  for (const width of [320, 414])
    test(`the font arriving late does not move the table, ${width}px wide`, async ({ app, site, page }) => {
      await page.setViewportSize({ width, height: 700 })
      await app.arrive({ saved: { distance: '5k', unit: 'mi' } })
      await app.jump('26:00')
      await app.page.locator('.row').nth(70).click()
      await app.still()
      await app.scroll(1500)
      const before = await app.view()
      await refreshWithLateFont(app, page, site)
      expectSamePlace(await app.view(), before)
    })

  test('the font arriving late leaves the time in the middle of its strip', async ({ app, site, page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await app.arrive({ saved: { distance: '15k', enabled: ALL } })
    await app.jump('1:30:00')
    await refreshWithLateFont(app, page, site)
    const offBy = await page.evaluate(() => {
      const middle = (selector: string) => {
        const { left, right } = document.querySelector(selector)!.getBoundingClientRect()
        return (left + right) / 2
      }
      return middle('.jump [aria-current]') - middle('.jump')
    })
    expect(Math.abs(offBy)).toBeLessThanOrEqual(1.5)
  })
})

test.describe('switching unit', () => {
  // Only to save time: these switch back and forth hundreds of times.
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const from of UNITS)
    test(`from ${from} and back, with a refresh in between, gives the same row at the same height`, async ({ app, page }) => {
      await app.arrive()
      await app.unit(from)
      await app.jump('1:45')
      await page.locator('li', { has: app.goal('1:45:00') }).locator('.row').click()
      await app.still()
      for (const rows of [1, -2, -1]) {
        await openAbove(app, rows)
        const before = await app.view()
        const others = UNITS.filter((unit) => unit !== from)
        for (const path of [...others.map((unit) => [unit]), others]) {
          for (const unit of path) {
            await app.unit(unit)
            await page.reload()
            await app.ready()
          }
          await app.unit(from)
          expectSamePlace(await app.view(), before)
        }
      }
    })

  test('keeps the open row at the same height', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    const { openAt } = await app.view()
    for (const [unit, row] of [
      ['/mi', '1:44:53 8:00 per mile'],
      ['km/h', '1:44:37 12.1 km/h'],
      ['mph', '1:44:53 7.5 mph'],
    ] as const) {
      await app.unit(unit)
      const now = await app.view()
      expect(now.open).toBe(row)
      expect(now.openAt).toBeCloseTo(openAt!, 0)
    }
  })

  test('scrolling in between still finds the row you opened', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:45:09')
    await app.unit('mph')
    await app.scroll(-60)
    const { openAt } = await app.view()
    await app.unit('/km')
    const now = await app.view()
    expect(now.open).toBe('1:45:09 4:59 per km')
    expect(now.openAt).toBeCloseTo(openAt!, 0)
  })

  test('with an open row below the screen, holds what is on the screen', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    await app.scroll(-900)
    const before = await app.view()
    await app.unit('mph')
    await app.unit('/km')
    expectSamePlace(await app.view(), before)
  })

  // Tables in pace have up to eight times as many rows, so holding the top row pushed your time off the screen.
  for (const from of UNITS)
    test(`the time you jumped to in ${from} stays on screen in every unit`, async ({ app }) => {
      await app.arrive()
      for (const distance of ['5K', 'Half marathon', 'Marathon']) {
        await app.distance(distance)
        const times = await app.page.locator('.jump button').allInnerTexts()
        for (const time of [times[0]!, times[8]!, times.at(-1)!]) {
          await app.unit(from)
          await app.jump(time)
          const before = await app.view()
          for (const unit of UNITS.filter((u) => u !== from)) {
            await app.unit(unit)
            expect((await app.view()).time, `${distance} ${time} in ${unit}`).toBe(time)
            expect(await app.showsLine(time), `${distance} ${time} line in ${unit}`).toBe(true)
          }
          await app.unit(from)
          expectSamePlace(await app.view(), before)
        }
      }
    })

  test('having scrolled there by hand, the time in the strip stays about the same', async ({ app }) => {
    await app.arrive({ saved: { unit: 'mph' } })
    await app.jump('1:45')
    await app.scroll(30)
    expect((await app.view()).time).toBe('1:45')
    for (const unit of ['/km', '/mi', 'km/h'] as const) {
      await app.unit(unit)
      expect((await app.view()).time, unit).toBe('1:45')
      expect(await app.showsLine('1:45'), unit).toBe(true)
    }
  })
})

test.describe('turning the phone', () => {
  test('the time you jumped to stays on screen, and turning back undoes it', async ({ app }) => {
    await app.arrive()
    for (const time of ['1:10', '1:45', '3:00']) {
      await app.jump(time)
      const before = await app.view()
      await app.turn()
      expect((await app.view()).time).toBe(time)
      expect(await app.showsLine(time), `${time} line`).toBe(true)
      expect(await app.showsCurrent(), `${time} in the strip`).toEqual({ time: true, distance: true })
      await app.turn()
      expectSamePlace(await app.view(), before)
      expect(await app.showsCurrent(), `${time} in the strip`).toEqual({ time: true, distance: true })
    }
  })

  test('an open row you can see stays on screen', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    // Lower down than a phone on its side is tall.
    await app.scroll(-(await app.view()).room + 60 + (await app.view()).openAt!)
    const before = await app.view()
    await app.turn()
    expect(await app.shows(app.openRow)).toBe(true)
    await app.turn()
    expectSamePlace(await app.view(), before)
  })

  test('scrolled past an open row, the table does not shift', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    await app.scroll(700)
    const before = await app.view()
    await app.turn()
    const { time } = await app.view()
    expect(time).toBe(before.time)
    await app.turn()
    expectSamePlace(await app.view(), before)
  })

  test('at the very end of the table', async ({ app }) => {
    await app.arrive({ saved: { distance: '50k', enabled: ALL } })
    await app.turn()
    await app.scroll(1e6)
    const before = await app.view()
    await app.turn()
    await app.turn()
    expectSamePlace(await app.view(), before)
  })

  // Turning a test browser also makes it load the font again, which on its own puts the table back.
  // So these change the size without that, as the browser's bars do when they come and go.
  const setHeight = async (app: App, height: string, scrollFirst = false) => {
    await app.page.locator('.app').evaluate(
      (element, [height, scrollFirst]) => {
        element.style.height = height
        if (scrollFirst) element.querySelector('main')!.dispatchEvent(new Event('scroll'))
      },
      [height, scrollFirst] as const,
    )
    await app.still()
  }

  test('a shorter screen keeps the time you jumped to in view', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    const before = await app.view()
    await setHeight(app, '420px')
    expect(await app.showsLine('1:45')).toBe(true)
    await setHeight(app, '')
    expectSamePlace(await app.view(), before)
  })

  // A taller table has less to scroll, so near its end the browser moves it by itself. It can report
  // that before the new size or after.
  for (const scrollFirst of [false, true])
    test(`a taller screen near the end of the table, hearing of the ${scrollFirst ? 'scrolling' : 'size'} first`, async ({ app }) => {
      await app.arrive()
      const { room } = await app.view()
      await setHeight(app, '420px')
      await app.scroll(1e6)
      await app.scroll(-0.8 * (room - (await app.view()).room))
      const before = await app.view()
      await setHeight(app, '', scrollFirst)
      await setHeight(app, '420px')
      expectSamePlace(await app.view(), before)
    })

  test('the current tab and time stay in view', async ({ app }) => {
    await app.arrive({ saved: { enabled: ALL } })
    for (const distance of ['1 mile', '10K', '50K']) {
      await app.distance(distance)
      await app.page.locator('.jump button').last().click()
      for (let i = 0; i < 2; i++) {
        await app.turn()
        expect(await app.showsCurrent(), distance).toEqual({ time: true, distance: true })
      }
    }
  })
})
