import { ALL, expect, test } from './app'

test.describe('settings', () => {
  test('5K, 10K, half and marathon are on to begin with', async ({ app, page }) => {
    await app.arrive()
    expect(await page.getByRole('navigation').getByRole('button').allInnerTexts()).toEqual(['5K', '10K', 'Half', 'Marathon'])
    await app.settings()
    expect(await page.getByRole('switch').evaluateAll((all) => all.map((e) => (e as HTMLInputElement).checked))).toEqual([
      false, false, true, true, false, false, true, true, false,
    ])
  })

  test('a distance turned on gets a tab, in order of length, and a line in the comparison', async ({ app, page }) => {
    await app.arrive()
    await app.settings()
    await app.switch('10 miles').click()
    await app.back()
    expect(await page.getByRole('navigation').getByRole('button').allInnerTexts()).toEqual(['5K', '10K', '10 miles', 'Half', 'Marathon'])
    await app.toggle('1:09:59')
    expect(await app.details.locator('tbody th').allInnerTexts()).toEqual(['5K', '10K', '10 miles', 'Marathon'])
    await app.reload()
    await expect(page.getByRole('navigation').getByRole('button', { name: '10 miles' })).toBeVisible()
  })

  test('turning off the distance on screen moves to the closest one', async ({ app }) => {
    await app.arrive()
    await app.settings()
    await app.switch('Half marathon').click()
    await app.back()
    expect((await app.view()).title).toBe('Marathon')
  })

  test('a distance turned off and on again keeps its place', async ({ app }) => {
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    const before = await app.view()
    await app.settings()
    await app.switch('Half marathon').click()
    await app.switch('Half marathon').click()
    await app.back()
    await app.distance('Half marathon')
    expect(await app.view()).toMatchObject({ open: before.open, openAt: before.openAt })
  })

  test('the last distance cannot be turned off, and the app says how to compare', async ({ app, page }) => {
    await app.arrive({ saved: { distance: '10mi', enabled: ['5k', '10mi'] } })
    await app.settings()
    await app.switch('5K').click()
    await expect(app.switch('10 miles')).toBeDisabled()
    await app.back()
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await page.locator('.row').first().click()
    await app.details.getByRole('link', { name: 'Turn on more distances' }).click()
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeFocused()
  })

  test("the phone's back button, the app's own and forward all work", async ({ app, page }) => {
    await app.arrive()
    await expect(page).toHaveTitle('Half marathon pace chart')
    await app.settings()
    await expect(page).toHaveTitle('Settings, pace chart')
    await page.goBack()
    await expect(page.locator('.row').first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Settings' })).toBeFocused()
    await page.goForward()
    await expect(page.locator('.settings')).toBeVisible()
    await app.back()
    await expect(page).toHaveTitle('Half marathon pace chart')
    expect(new URL(page.url()).hash).toBe('')
    // Going there and back leaves nothing behind, so it never takes more presses to leave the app.
    const steps = () => page.evaluate(() => history.length)
    const before = await steps()
    for (let i = 0; i < 2; i++) {
      await app.settings()
      await app.back()
    }
    expect(await steps()).toBe(before)
  })

  test('back works when the app was opened or refreshed on settings', async ({ app, page }) => {
    await app.arrive({ hash: '#settings' })
    await page.reload()
    await page.locator('.settings').waitFor()
    await app.back()
    await expect(page.locator('.row').first()).toBeVisible()
    expect(new URL(page.url()).hash).toBe('')
    await app.settings()
    await app.back()
    await expect(page.locator('.row').first()).toBeVisible()
  })

  test('every switch can be reached with the phone on its side', async ({ app }) => {
    await app.arrive({ hash: '#settings' })
    await app.turn()
    for (const name of ['1 mile', '50K']) {
      await app.switch(name).click()
      await expect(app.switch(name)).toBeChecked()
    }
  })
})

test.describe('storage', () => {
  test('blocked or full, the app works and just forgets', async ({ app, page }) => {
    await page.addInitScript(() => {
      const fail = () => {
        throw new DOMException('no', 'QuotaExceededError')
      }
      Object.assign(Storage.prototype, { setItem: fail, getItem: fail })
    })
    await app.arrive()
    await app.jump('1:45')
    await app.toggle('1:44:48')
    await app.unit('km/h')
    await app.distance('5K')
    await app.distance('Half marathon')
    expect(await app.view()).toMatchObject({ unit: 'km/h', open: '1:44:37 12.1 km/h' })
  })

  const anchor = { unit: 'km', value: 298, y: 40 }
  const odd: Record<string, string> = {
    'cut short': '{"distance":"half","uni',
    'not an object': '[1,2]',
    'unknown distances': '{"distance":"7k","enabled":["7k"],"places":{"7k":{}}}',
    'a row that does not exist': JSON.stringify({ places: { half: { open: { unit: 'km', value: 1 }, anchor: { ...anchor, value: 9999 } } } }),
    'a place miles off the table': JSON.stringify({ places: { half: { open: null, anchor: { ...anchor, y: -1e300, height: 1e300 } } } }),
    'a jump to a time that is not there': JSON.stringify({ places: { half: { open: null, anchor: { ...anchor, goal: 1 } } } }),
  }
  for (const [what, saved] of Object.entries(odd))
    test(`with ${what} in it, the app still opens`, async ({ app }) => {
      await app.arrive({ saved })
      expect(await app.view()).toMatchObject({ title: 'Half marathon', unit: '/km', open: null })
      await app.jump('1:45')
      expect(await app.showsLine('1:45')).toBe(true)
    })

  test('from before speeds were added, everything carries over', async ({ app, page }) => {
    const places = { '10k': { open: 451, anchor: { pace: 449, y: -20 } }, half: { open: null, anchor: { pace: 480, y: 0 } } }
    await app.arrive({ saved: { distance: '10k', unit: 'mi', enabled: ['5k', '10k', 'half'], places } })
    const view = await app.view()
    expect(view).toMatchObject({ title: '10K', unit: '/mi', open: '46:43 7:31 per mile' })
    expect(view.openAt).toBeCloseTo(72, 0)
    await expect(page.getByRole('navigation').getByRole('button')).toHaveCount(3)
  })

  test('from before the height was kept, everything carries over', async ({ app }) => {
    await app.arrive({ saved: { unit: 'mph', places: { half: { open: { unit: 'km', value: 298 }, anchor } } } })
    const view = await app.view()
    expect(view.open).toBe('1:44:53 7.5 mph')
    expect(view.openAt).toBeCloseTo(40, 0)
  })

  test('holds only what the app needs', async ({ app }) => {
    await app.arrive({ saved: { enabled: ALL } })
    await app.jump('1:45')
    await app.scroll(10)
    await app.settings()
    expect(Object.keys(await app.stored()).sort()).toEqual(['distance', 'enabled', 'places', 'unit'])
  })
})
