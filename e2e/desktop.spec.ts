import { ALL, expect, test, type App } from './app'

const focused = (app: App) =>
  app.page.evaluate(() => {
    const element = document.activeElement as HTMLElement
    const main = document.querySelector('main')!.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    const { outlineStyle, outlineWidth } = getComputedStyle(element)
    return {
      text: element.innerText.replace(/\s+/g, ' ').trim() || element.getAttribute('aria-label'),
      row: [...document.querySelectorAll('.row')].indexOf(element),
      inTable: box.top >= main.top - 1 && box.bottom <= main.bottom + 1,
      ring: outlineStyle !== 'none' && parseFloat(outlineWidth) >= 3,
    }
  })

test.describe('keyboard', () => {
  test('arrows move by a row, Page keys by a screenful, Home and End to the ends', async ({ app, page }) => {
    await app.arrive()
    await page.locator('.row').first().focus()
    const press = async (key: string) => {
      await page.keyboard.press(key)
      await app.still()
      const now = await focused(app)
      expect(now.inTable, `${key}: focus is in view`).toBe(true)
      expect(now.ring, `${key}: focus can be seen`).toBe(true)
      return now.row
    }
    expect(await press('ArrowUp')).toBe(0)
    expect(await press('ArrowDown')).toBe(1)
    expect(await press('ArrowDown')).toBe(2)
    const screenful = (await press('PageDown')) - 2
    expect(screenful).toBeGreaterThan(5)
    expect(await press('PageDown')).toBe(2 + 2 * screenful)
    expect(await press('PageUp')).toBe(2 + screenful)
    const last = (await page.locator('.row').count()) - 1
    expect(await press('End')).toBe(last)
    expect(await press('ArrowDown')).toBe(last)
    expect(await press('Home')).toBe(0)
  })

  test('down is down the table for speeds too, though the numbers fall', async ({ app, page }) => {
    await app.arrive({ saved: { unit: 'mph' } })
    await page.locator('.row').nth(4).click()
    await page.keyboard.press('ArrowDown')
    expect((await focused(app)).row).toBe(5)
  })

  test('Enter and Space open and close a row, and focus stays on it', async ({ app, page }) => {
    await app.arrive()
    await page.locator('.row').first().focus()
    await page.keyboard.press('PageDown')
    const { text } = await focused(app)
    for (const [key, open] of [['Enter', 1], ['Space', 0], ['Space', 1], ['Enter', 0]] as const) {
      await page.keyboard.press(key)
      await app.still()
      await expect(app.details).toHaveCount(open)
      expect(await focused(app)).toMatchObject({ text, inTable: true })
    }
  })

  test('Tab visits the units, settings, one row, its details, the times and the distances', async ({ app, page }) => {
    const row = { unit: 'km', value: 298 }
    await app.arrive({ saved: { places: { half: { open: row, anchor: { ...row, y: 60 } } } } })
    const stops: (string | null)[] = []
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press('Tab')
      await app.still()
      const now = await focused(app)
      expect(now.ring, `${now.text}: focus can be seen`).toBe(true)
      stops.push(now.text)
    }
    expect(stops).toEqual(['/km', '/mi', 'km/h', 'mph', 'Settings', '1:44:48 4:58 per km', 'Share this row', '1:10', '1:15'])
    await expect(page.locator('.row[tabindex="0"]')).toHaveCount(1)
  })

  /** Tabs into the table from above, once the app has had time to choose a row for it. */
  const tabIntoTable = async (app: App) => {
    await app.page.waitForTimeout(250)
    await app.page.getByRole('link', { name: 'Settings' }).focus()
    await app.page.keyboard.press('Tab')
    await app.still()
    return focused(app)
  }

  test('after scrolling, Tab goes to a row you can see', async ({ app }) => {
    await app.arrive()
    await app.scroll(5000)
    expect(await tabIntoTable(app)).toMatchObject({ inTable: true })
    expect(Math.abs((await app.view()).scroll - 5000)).toBeLessThan(60)
  })

  test('after jumping to a time, Tab goes to the row by its line', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    expect(await tabIntoTable(app)).toMatchObject({ text: '1:44:48 4:58 per km' })
  })

  test('with the open row further down, out of sight, Tab still goes to a row you can see', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    await app.scroll(-3000)
    await app.unit('/mi')
    const before = await app.view()
    expect(await tabIntoTable(app)).toMatchObject({ inTable: true })
    expect(Math.abs((await app.view()).scroll - before.scroll)).toBeLessThan(60)
  })
})

test.describe('mouse', () => {
  test('the wheel scrolls the table and moves the time along', async ({ app, page }) => {
    await app.arrive()
    await app.jump('2:00')
    await page.mouse.move(640, 300)
    await page.mouse.wheel(0, -2500)
    await expect.poll(async () => (await app.view()).time).not.toBe('2:00')
    await app.still()
    const before = await app.view()
    await app.reload()
    expect((await app.view()).scroll).toBeCloseTo(before.scroll, 0)
  })

  test('the wheel takes the times over from a glide', async ({ app, page }) => {
    await app.arrive()
    await app.jump('2:00')
    await page.locator('.jump button', { hasText: '2:15' }).click()
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(-200, 0)
      await page.waitForTimeout(10)
    }
    await app.still()
    expect(await page.locator('.jump').evaluate((strip) => strip.scrollLeft)).toBe(0)
  })

  test('with all nine distances on, every tab shows', async ({ app, page }) => {
    await app.arrive({ saved: { enabled: ALL } })
    for (const width of [1280, 700, 400]) {
      await page.setViewportSize({ width, height: 800 })
      await app.still()
      for (const tab of await page.getByRole('navigation').getByRole('button').all()) await expect(tab).toBeInViewport({ ratio: 0.99 })
    }
  })
})
