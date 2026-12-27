import { DISTANCES, UNIT_IDS, UNITS } from '../src/lib/pace'
import { ALL, expect, test, type App } from './app'

/** Anything on screen that is cut off, on top of something else, out of line, or off the page. */
const faults = (app: App, openRows: boolean) =>
  app.page.evaluate(async (openRows) => {
    const found = new Set<string>()
    const main = document.querySelector('main')!
    const check = (fine: boolean, what: string, element?: Element) => {
      if (!fine) found.add(element ? `${what}: ${(element as HTMLElement).innerText.replace(/\s+/g, ' ').slice(0, 60)}` : what)
    }
    const { scrollWidth, scrollHeight } = document.documentElement
    check(scrollWidth <= innerWidth && scrollHeight <= innerHeight, 'the page itself scrolls')
    check(main.scrollWidth <= main.clientWidth, 'the table scrolls sideways')
    check(main.clientHeight >= 46 * 2, 'there is hardly any table left')
    for (const button of document.querySelectorAll('header button, .jump button, nav button')) check(button.scrollWidth <= button.clientWidth, 'label cut off', button)
    const [title, tools] = [...document.querySelector('header')!.children].map((e) => e.getBoundingClientRect())
    check(title!.right <= tools!.left + 1 || title!.bottom <= tools!.top + 1, 'the title runs into the units')
    // However long the title is, so they do not move from one distance to the next.
    const [units, settings, paces] = ['.units', 'header a', '.pace'].map((e) => document.querySelector(e)!.getBoundingClientRect())
    check(Math.abs(units!.right - settings!.left) <= 0.5, 'the units are not beside the settings button')
    check(Math.abs(units!.right - paces!.right) <= 0.5, 'the units do not end in line with the paces')
    for (const row of document.querySelectorAll('.row')) {
      const [finish, pace, chevron] = [...row.children]
      const text = document.createRange()
      text.selectNodeContents(finish!)
      check(text.getBoundingClientRect().right + 8 <= pace!.getBoundingClientRect().left, 'finish and pace collide', row)
      check(pace!.getBoundingClientRect().right <= chevron!.getBoundingClientRect().left, 'pace and chevron collide', row)
    }
    for (const line of document.querySelectorAll('.goal-line')) {
      const box = line.getBoundingClientRect()
      const [time, needs] = [...line.children].map((e) => e.getBoundingClientRect())
      check(time!.right + 4 <= needs!.left, 'goal line text collides', line)
      check(needs!.top >= box.top + 4 && needs!.bottom <= box.bottom - 2 && needs!.right <= box.right, 'goal line text spills out', line)
    }
    const middle = (element: Element) => {
      const { top, bottom } = element.getBoundingClientRect()
      return (top + bottom) / 2
    }
    for (const arrow of document.querySelectorAll('.tabs > .chevron'))
      check(Math.abs(middle(arrow) - middle(document.querySelector('nav button')!)) <= 1, 'an arrow is not level with the tabs')
    if (!openRows) return [...found]
    const rows = [...document.querySelectorAll<HTMLElement>('.row')]
    for (const index of [0, rows.length >> 1, rows.length - 1]) {
      rows[index]!.click()
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const { left, right } = document.querySelector('.details')!.getBoundingClientRect()
      for (const inside of document.querySelectorAll('.details *')) {
        const box = inside.getBoundingClientRect()
        check(box.left >= left && box.right <= right + 0.5, 'details spill out', inside)
      }
      for (const line of document.querySelectorAll('.details dl > div, .details tr')) {
        const cells = [...line.children].map((e) => e.getBoundingClientRect())
        cells.slice(1).forEach((cell, i) => check(cell.left >= cells[i]!.right - 0.5 || cell.top >= cells[i]!.bottom - 0.5, 'figures collide', line))
      }
    }
    return [...found]
  }, openRows)

test.describe('fits', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const [name, width, height] of [
    ['the smallest phone', 320, 568],
    ['a small phone', 375, 667],
    ['a large phone', 440, 956],
    ['a small phone on its side', 568, 320],
    ['a phone on its side', 844, 390],
    ['a tablet', 820, 1180],
    ['a phone zoomed in to 150%', 268, 454],
  ] as const)
    test(`${name}, in every table`, async ({ app, page }) => {
      await page.setViewportSize({ width, height })
      await app.arrive({ saved: { distance: '1mi', enabled: ALL } })
      for (const d of DISTANCES) {
        await page.getByRole('navigation').getByRole('button', { name: d.name, exact: true }).click()
        for (const unit of UNIT_IDS) {
          await page.locator('.units button').nth(UNIT_IDS.indexOf(unit)).click()
          expect(await faults(app, true), `${d.name} in ${UNITS[unit].label}`).toEqual([])
        }
      }
    })

  test('the longest title stays on one line on an iPhone 17', async ({ app, page }) => {
    await page.setViewportSize({ width: 402, height: 681 })
    await app.arrive()
    const lines = await page.locator('h1').evaluate((title) => {
      const text = document.createRange()
      text.selectNodeContents(title)
      return new Set([...text.getClientRects()].map(({ top }) => top)).size
    })
    expect(lines).toBe(1)
  })

  for (const percent of [130, 160])
    test(`text at ${percent}%`, async ({ app, page }) => {
      await app.arrive()
      await page.addStyleTag({ content: `:root { font-size: ${percent}% }` })
      for (const unit of UNIT_IDS) {
        await app.unit(UNITS[unit].label)
        await app.jump('2:55')
        expect(await faults(app, true), UNITS[unit].label).toEqual([])
      }
    })

  test('the notch and home bar are kept clear', async ({ app, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can pretend to have them')
    await app.arrive({ saved: { distance: 'half', enabled: ALL } })
    const phone = await page.context().newCDPSession(page)
    const insets = async (sizes: Record<'top' | 'bottom' | 'left' | 'right', number>) => {
      await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: sizes })
      await app.still()
      return page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const row = box('.row')
        return { top: box('h1').top, bottom: innerHeight - box('nav button').bottom, left: row.left, right: innerWidth - row.right }
      })
    }
    const upright = await insets({ top: 62, bottom: 34, left: 0, right: 0 })
    expect(upright.top).toBeGreaterThanOrEqual(62)
    expect(upright.bottom).toBeGreaterThanOrEqual(34)
    expect(await faults(app, true)).toEqual([])
    await app.turn()
    const sideways = await insets({ top: 0, bottom: 20, left: 62, right: 62 })
    expect(sideways.left).toBeGreaterThanOrEqual(62)
    expect(sideways.right).toBeGreaterThanOrEqual(62)
    expect(sideways.bottom).toBeGreaterThanOrEqual(20)
    expect(await faults(app, true)).toEqual([])
  })

  test('the home bar covers neither the last setting nor, with one distance on, the times', async ({ app, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can pretend to have one')
    await app.arrive({ saved: { distance: 'half', enabled: ['half'] } })
    const phone = await page.context().newCDPSession(page)
    const below = (selector: string) => page.locator(selector).last().evaluate((element) => innerHeight - element.getBoundingClientRect().bottom)
    for (const bottom of [34, 20]) {
      await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom, left: 0, right: 0 } })
      await app.still()
      expect(await below('.jump button')).toBeGreaterThanOrEqual(bottom)
      await app.settings()
      await page.locator('.settings').evaluate((settings) => settings.scrollTo(0, settings.scrollHeight))
      expect(await below('.settings > *')).toBeGreaterThanOrEqual(bottom)
      await app.back()
      await app.turn()
    }
  })
})

test('on its side, the times and distances share a line to leave room for the table', async ({ app, page }) => {
  const middle = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect()
      return (top + bottom) / 2
    })
  await app.arrive()
  expect(await middle('nav')).toBeGreaterThan((await middle('.jump')) + 40)
  await app.turn()
  expect(await middle('nav')).toBeCloseTo(await middle('.jump'), 0)
})

test('with more tabs than fit, arrows show which way the rest are', async ({ app, page }) => {
  const arrows = () => page.locator('.tabs > .chevron').evaluateAll((all) => all.map((arrow) => Number(getComputedStyle(arrow).opacity) > 0.5))
  await app.arrive({ saved: { distance: '1mi', enabled: ALL } })
  expect(await arrows()).toEqual([false, true])
  await app.distance('10K')
  expect(await arrows()).toEqual([true, true])
  // The last tab can already be seen in full.
  await app.distance('Half marathon')
  await expect(page.getByRole('button', { name: '50K' })).toBeInViewport({ ratio: 1 })
  expect(await arrows()).toEqual([true, false])
  await app.distance('50K')
  expect(await arrows()).toEqual([true, false])
  await app.settings()
  for (const name of ['1 mile', '3K', '15K', '10 miles', 'Marathon']) await app.switch(name).click()
  await app.back()
  expect(await arrows()).toEqual([false, false])
})

// Each of these fixed something on a real phone that a test browser does not show.
test('the styles that only matter on a real phone are still there', async ({ app, page }) => {
  await app.arrive()
  const styles = await page.evaluate(() => {
    const style = (selector: string) => getComputedStyle(document.querySelector(selector)!)
    return {
      'tapping twice does not zoom in': [...document.querySelectorAll('button')].every((e) => getComputedStyle(e).touchAction === 'manipulation'),
      'pulling the table down does not refresh the page': style('main').overscrollBehaviorY === 'contain' && style('body').overflowY === 'hidden',
      'the page fills the screen around the notch': document.querySelector<HTMLMetaElement>('meta[name=viewport]')!.content.includes('viewport-fit=cover'),
      'iOS does not blur the title on the home screen': style('header').position === 'sticky' && style('header').backgroundColor === style('html').backgroundColor,
    }
  })
  expect(Object.entries(styles).filter(([, there]) => !there)).toEqual([])
})

// The rules in DESIGN.md that a stray style could break without anyone noticing.
test.describe('design rules', () => {
  test('follow the device between light and dark, without a refresh', async ({ app, page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await app.arrive()
    const ground = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    expect(await ground()).toBe('rgb(255, 255, 255)')
    await page.emulateMedia({ colorScheme: 'dark' })
    expect(await ground()).toBe('rgb(21, 23, 26)')
  })

  for (const colorScheme of ['light', 'dark'] as const)
    test(`red is only for the goal, ${colorScheme}`, async ({ app, page }) => {
      await page.emulateMedia({ colorScheme })
      await app.arrive()
      await app.jump('1:45')
      await app.toggle('1:44:48')
      const red = () =>
        page.evaluate(() => {
          const isRed = (color: string) => {
            const [r, g, b, a = 1] = color.match(/[\d.]+/g)!.map(Number)
            return a > 0 && r! > g! + 50 && r! > b! + 50
          }
          const shown = (style: CSSStyleDeclaration, side: 'Top' | 'Right' | 'Bottom' | 'Left') =>
            parseFloat(style[`border${side}Width`]) > 0 ? style[`border${side}Color`] : 'rgb(0, 0, 0)'
          const found = [...document.querySelectorAll('body *')].filter((element) => {
            const style = getComputedStyle(element)
            const sides = (['Top', 'Right', 'Bottom', 'Left'] as const).map((side) => shown(style, side))
            return [style.color, style.backgroundColor, ...sides].some(isRed)
          })
          const goal = '.row[aria-expanded=true], .goal-line, .goal-line *, .jump [aria-current]'
          return { goal: found.filter((e) => e.matches(goal)).length, other: found.filter((e) => !e.matches(goal)).map((e) => e.outerHTML.slice(0, 80)) }
        })
      const chart = await red()
      expect(chart.goal).toBeGreaterThan(3)
      expect(chart.other).toEqual([])
      await app.settings()
      expect(await red()).toEqual({ goal: 0, other: [] })
    })

  test('the pace is the largest text, and goal lines are thicker than lane lines', async ({ app, page }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    const { pace, largest, lane, goal } = await page.evaluate(() => {
      const size = (element: Element) => parseFloat(getComputedStyle(element).fontSize)
      const others = [...document.querySelectorAll('body *')].filter((e) => !e.closest('.pace') && e.textContent!.trim())
      return {
        pace: size(document.querySelector('.pace')!),
        largest: Math.max(...others.map(size)),
        lane: getComputedStyle(document.querySelector('.row')!).borderBottomWidth,
        goal: getComputedStyle(document.querySelector('.goal-line')!).borderTopWidth,
      }
    })
    expect(pace).toBeGreaterThan(largest)
    expect([lane, goal]).toEqual(['2px', '4px'])
  })

  test("the app's own font is used, with figures of equal width", async ({ app, page }) => {
    await app.arrive()
    const { font, loaded, widths } = await page.evaluate(() => {
      const span = document.querySelector<HTMLElement>('.finish')!
      const probe = span.cloneNode() as HTMLElement
      probe.style.cssText = 'position: absolute; flex: none'
      span.parentElement!.append(probe)
      const widths = [...'0123456789'].map((digit) => ((probe.textContent = digit.repeat(20)), probe.getBoundingClientRect().width))
      probe.remove()
      return { font: getComputedStyle(span).fontFamily, loaded: [...document.fonts].map((f) => f.status), widths }
    })
    expect(font).toContain('Archivo Variable')
    expect(loaded).toContain('loaded')
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.5)
  })
})
