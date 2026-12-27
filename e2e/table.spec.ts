import { buildRows, clock, DISTANCES, rowLabel, UNIT_IDS, UNITS } from '../src/lib/pace'
import * as exact from '../src/lib/testing/exact'
import { ALL, expect, test, type App } from './app'

const readTable = (app: App) =>
  app.page.evaluate(() => {
    const text = (element: Element) => element.textContent!
    const parts = (element: Element) => [...element.children].map(text).filter(Boolean).join(' ')
    return {
      labels: [...document.querySelectorAll('.columns span')].map(text),
      rows: [...document.querySelectorAll('.row')].map(parts),
      lines: [...document.querySelectorAll('main li')].map((lane) => [...lane.querySelectorAll('.goal-line')].map(parts)),
      strip: [...document.querySelectorAll('.jump button')].map(text),
    }
  })

const readDetails = (app: App, index: number) =>
  app.page.evaluate(async (index) => {
    const row = document.querySelectorAll<HTMLElement>('.row')[index]!
    if (row.getAttribute('aria-expanded') === 'false') row.click()
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const text = (element: Element) => (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim()
    const all = (selector: string) => [...document.querySelectorAll(`.details ${selector}`)]
    return {
      figures: all('dl > div').map((line) => [...line.children].map(text)),
      notes: all('p').map(text).join(' '),
      others: all('tbody tr').map((line) => [...line.children].map(text)),
    }
  }, index)

test.describe('figures on the screen', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  for (const d of DISTANCES)
    test(d.name, async ({ app }) => {
      await app.arrive({ saved: { distance: d.id, enabled: ALL } })
      for (const unit of UNIT_IDS) {
        await app.unit(UNITS[unit].label)
        const rows = buildRows(d, unit)
        const table = await readTable(app)
        expect(table.labels).toEqual(['Finish, rounded up', { km: 'Exact pace per km', mi: 'Exact pace per mile', kmh: 'Exact speed in km/h', mph: 'Exact speed in mph' }[unit]])
        expect(table.rows).toEqual(
          rows.map(({ value }) => `${exact.finish({ unit, value }, d.id)} ${rowLabel({ unit, value })} ${UNITS[unit].name}`),
        )
        expect(table.lines).toEqual(rows.map((row) => row.goals.map((goal) => `${clock(goal)} needs ${exact.needed(goal, d.id, unit)}`)))
        // Longer races leave the seconds off.
        const goals = rows.flatMap((row) => row.goals).map((goal) => clock(goal))
        expect(table.strip).toEqual(d.from < 3600 ? goals : goals.map((goal) => goal.replace(/:00$/, '')))

        const step = Math.floor((rows.length - 1) / 5)
        for (const index of [0, step, 2 * step, 3 * step, 4 * step, rows.length - 1]) {
          const spot = { unit, value: rows[index]!.value }
          const details = await readDetails(app, index)
          const [a, b] = UNITS[unit].km === 1 ? (['km', 'mi'] as const) : (['mi', 'km'] as const)
          const [x, y] = UNITS[unit].km === 1 ? (['kmh', 'mph'] as const) : (['mph', 'kmh'] as const)
          const paces = ['Exact pace', exact.rate(spot, a) + UNITS[a].label, exact.rate(spot, b) + UNITS[b].label]
          const speeds = ['Exact speed', exact.rate(spot, x) + UNITS[x].label, exact.rate(spot, y) + UNITS[y].label]
          const finish = exact.exactFinish(spot, d.id)
          expect(details.figures).toEqual([['Exact finish', finish], ...(UNITS[unit].speed ? [speeds, paces] : [paces, speeds])])
          expect(details.notes).toContain(
            `The table shows ${exact.finish(spot, d.id)}, ${finish.endsWith('.00') ? 'with nothing to round' : 'as finish times round up'}`,
          )
          expect(details.notes).toContain(
            `For a treadmill, round up: ${exact.treadmill(spot, x)} ${UNITS[x].name} or ${exact.treadmill(spot, y)} ${UNITS[y].name}.`,
          )
          expect(details.others).toEqual(
            DISTANCES.filter((other) => other !== d).map((other) => {
              const { time, needs } = exact.estimate(spot, d.id, other.id, unit)
              return [other.name, exact.exactFinish(spot, other.id), `${time} ${needs} ${UNITS[unit].label}`]
            }),
          )
        }
      }
    })

  test('estimates come with their warnings, only where they apply', async ({ app }) => {
    const notes = () => app.details.locator('p').last().innerText()
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    expect(await notes()).toContain('For the marathon they are often too fast.')
    expect(await notes()).not.toContain('3 h 50 min')
    // Worth marathons of 3:49:28 and 3:50:12.
    await app.jump('1:50')
    await app.toggle('1:50:04')
    expect(await notes()).not.toContain('3 h 50 min')
    await app.toggle('1:50:25')
    expect(await notes()).toContain('The formula was made for runs of up to 3 h 50 min.')
    await app.distance('Marathon')
    await app.jump('3:00')
    await app.toggle('2:59:20')
    expect(await notes()).not.toContain('too fast')
    // Starting from a run past the limit counts too, even with every estimate below it.
    await app.jump('4:00')
    await app.toggle('3:59:49')
    expect(await notes()).toContain('up to 3 h 50 min')
    // A marathon after a 50K is no longer a guess from something shorter.
    await app.page.evaluate(() => void (location.hash = '#50k/4:48/km'))
    await app.ready()
    await expect(app.details.locator('tbody')).toContainText('Marathon')
    expect(await notes()).not.toContain('too fast')
  })
})

test.describe('opening a row', () => {
  /** Edges of the opened row with its details, from the edges of the table. */
  const edges = (app: App) =>
    app.page.locator('li', { has: app.details }).evaluate((lane) => {
      const main = document.querySelector('main')!.getBoundingClientRect()
      const box = lane.getBoundingClientRect()
      return { top: box.top - main.top, below: main.bottom - box.bottom, spare: main.height - box.height }
    })

  test('shows its details, and tapping it again hides them', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    await expect(app.openRow).toHaveAttribute('aria-controls', (await app.details.getAttribute('id'))!)
    await app.toggle('1:44:48')
    await expect(app.details).toHaveCount(0)
    await expect(app.openRow).toHaveCount(0)
  })

  test('low on the screen, moves up just far enough for the details', async ({ app, page }) => {
    await page.setViewportSize({ width: 402, height: 800 })
    await app.arrive()
    await app.jump('2:00')
    const low = await page.evaluate(() => {
      const { bottom } = document.querySelector('main')!.getBoundingClientRect()
      return [...document.querySelectorAll('.finish')].filter((e) => e.getBoundingClientRect().bottom < bottom - 20).at(-1)!.textContent!
    })
    await app.toggle(low)
    const { top, below, spare } = await edges(app)
    expect(spare).toBeGreaterThan(0)
    expect(top).toBeGreaterThan(0)
    expect(Math.abs(below)).toBeLessThanOrEqual(1.5)
  })

  test('with too little room for everything, puts the row at the top', async ({ app, page }) => {
    await page.setViewportSize({ width: 402, height: 560 })
    await app.arrive()
    await app.jump('2:00')
    await app.toggle('1:59:55')
    expect(Math.abs((await edges(app)).top)).toBeLessThanOrEqual(1.5)
  })

  test('cut off by the top edge, comes down into view', async ({ app, page }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.scroll(await app.row('1:44:05').evaluate((row) => row.getBoundingClientRect().top - document.querySelector('main')!.getBoundingClientRect().top + 24))
    const box = (await app.row('1:44:05').boundingBox())!
    await page.touchscreen.tap(box.x + 60, box.y + box.height - 8)
    await app.still()
    expect((await app.view()).open).toBe('1:44:05 4:56 per km')
    expect(Math.abs((await edges(app)).top)).toBeLessThanOrEqual(1.5)
  })

  test.describe('with one open above it', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })
    test('stays where you tapped it while that one closes', async ({ app, page }) => {
      await page.setViewportSize({ width: 402, height: 900 })
      await app.arrive()
      await app.jump('1:45')
      await app.toggle('1:44:48')
      const y = () => app.row('1:45:09').evaluate((row) => row.getBoundingClientRect().top - document.querySelector('main')!.getBoundingClientRect().top)
      // Near the top, so its own details fit without moving anything.
      await app.scroll((await y()) - 30)
      await app.toggle('1:45:09')
      expect(Math.abs((await y()) - 30)).toBeLessThanOrEqual(1.5)
      await expect(app.details).toHaveCount(1)
    })
  })

  test('quick taps leave only the last one open, in view', async ({ app, page }) => {
    await app.arrive()
    await app.jump('1:45')
    await page.evaluate(async () => {
      const rows = [...document.querySelectorAll<HTMLElement>('.row')]
      const from = rows.findIndex((row) => row.textContent!.startsWith('1:44:48'))
      for (const n of [0, 3, 1, 4, 2]) {
        rows[from + n]!.click()
        await new Promise((resolve) => setTimeout(resolve, 40))
      }
    })
    await app.still()
    await expect(app.details).toHaveCount(1)
    expect((await app.view()).open).toBe('1:45:30 5:00 per km')
    expect((await edges(app)).top).toBeGreaterThanOrEqual(-1.5)
  })
})

test.describe('the strip of times', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('every time goes to its line', async ({ app, page }) => {
    await app.arrive({ saved: { distance: '10k' } })
    const times = await page.locator('.jump button').allInnerTexts()
    for (const time of times) {
      await app.jump(time)
      expect((await app.view()).time).toBe(time)
      const at = await app.goal(time).evaluate((line) => {
        const main = document.querySelector('main')!
        const { top, height } = main.getBoundingClientRect()
        const atEnd = main.scrollTop <= 0 || main.scrollTop >= main.scrollHeight - main.clientHeight - 1
        return { offBy: Math.abs(line.getBoundingClientRect().top - top - height * 0.4), atEnd }
      })
      expect(at.atEnd || at.offBy < 1.5, `${time} is ${at.offBy}px off`).toBe(true)
      expect(await app.showsLine(time)).toBe(true)
      expect(await app.showsCurrent()).toMatchObject({ time: true })
    }
  })

  test('two times between the same two rows both get a line', async ({ app, page }) => {
    await app.arrive({ saved: { distance: '15k', unit: 'mph', enabled: ['15k', 'half'] } })
    const pair = await page.evaluate(() => {
      const lanes = [...document.querySelectorAll('li')].map((lane) => [...lane.querySelectorAll('.goal-line b')].map((b) => b.textContent!))
      return lanes.find((times) => times.length === 2)
    })
    expect(pair).toHaveLength(2)
    for (const time of pair!) {
      await app.jump(time)
      expect((await app.view()).time).toBe(time)
      expect(await app.showsLine(time)).toBe(true)
    }
  })

  test('has a time marked in every table from the start', async ({ app }) => {
    await app.arrive({ saved: { distance: '1mi', enabled: ALL } })
    for (const { name } of DISTANCES) {
      await app.distance(name)
      const { scroll, time } = await app.view()
      expect(scroll).toBe(0)
      expect(await app.showsLine(time), `${name}: ${time} is marked and on screen`).toBe(true)
      expect(await app.showsCurrent()).toEqual({ time: true, distance: true })
    }
  })

  test('follows you as you scroll', async ({ app }) => {
    await app.arrive()
    await app.jump('3:00')
    await app.scroll(-4000)
    const { time } = await app.view()
    expect(time).not.toBe('3:00')
    expect(await app.showsLine(time)).toBe(true)
    expect(await app.showsCurrent()).toMatchObject({ time: true })
  })

  test('opening a row does not change the time you jumped to', async ({ app }) => {
    await app.arrive({ saved: { unit: 'mph' } })
    await app.jump('1:45')
    await app.toggle('1:44:53')
    expect((await app.view()).time).toBe('1:45')
  })
})

test.describe('motion', () => {
  const moving = (app: App) => app.page.evaluate(() => document.getAnimations().length)

  test('a jump paints its line', async ({ app, page }) => {
    await app.arrive()
    await page.locator('.jump button').nth(7).click()
    expect(await moving(app)).toBeGreaterThan(0)
  })

  test.describe('when reduced', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })
    test('nothing moves', async ({ app, page }) => {
      await app.arrive()
      await page.locator('.jump button').nth(10).click()
      expect(await moving(app)).toBe(0)
      const landed = await app.table.evaluate(async (main) => {
        const rows = [...document.querySelectorAll<HTMLElement>('.row')]
        rows.find((row) => row.getBoundingClientRect().bottom > main.getBoundingClientRect().bottom - 60)!.click()
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const now = main.scrollTop
        await new Promise((resolve) => setTimeout(resolve, 200))
        return main.scrollTop - now
      })
      expect(landed).toBe(0)
      expect(await moving(app)).toBe(0)
    })
  })
})
