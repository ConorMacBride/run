import AxeBuilder from '@axe-core/playwright'
import { expect, test, type App } from './app'

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const problems = async (app: App) => {
  const { violations } = await new AxeBuilder({ page: app.page }).withTags(WCAG_AA).analyze()
  return violations.map(({ id, help, nodes }) => `${id}: ${help} (${nodes.length}) ${nodes[0]!.html.slice(0, 120)}`)
}

for (const colorScheme of ['light', 'dark'] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })

    test('the table, an opened row and settings pass every automatic check', async ({ app }) => {
      await app.arrive()
      await app.jump('1:45')
      expect(await problems(app)).toEqual([])
      await app.toggle('1:44:48')
      expect(await problems(app)).toEqual([])
      await app.unit('km/h')
      expect(await problems(app)).toEqual([])
      await app.settings()
      expect(await problems(app)).toEqual([])
    })
  })

test('everything has a name and says what state it is in', async ({ app, page }) => {
  await app.arrive()
  const units = page.getByRole('group', { name: 'Unit' })
  await expect(units.getByRole('button', { name: 'min/km' })).toHaveAttribute('aria-pressed', 'true')
  await expect(units.getByRole('button', { name: 'mph' })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('main')).toHaveAccessibleName('Half marathon paces')
  await expect(page.getByRole('navigation', { name: 'Distance' }).locator('[aria-current=page]')).toHaveAccessibleName('Half marathon')
  await expect(page.getByRole('group', { name: 'Jump to a finish time' }).locator('[aria-current=true]')).toHaveCount(1)
  const row = page.getByRole('button', { name: '1:09:59 3:19 per km' })
  await expect(row).toHaveAttribute('aria-expanded', 'false')
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await app.unit('mph')
  await expect(page.getByRole('main')).toHaveAccessibleName('Half marathon speeds')
})

test('everything you tap is big enough for a thumb', async ({ app, page }) => {
  const small = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, header a, label')]
        .map((e) => ({ name: e.innerText.trim() || e.getAttribute('aria-label'), box: e.getBoundingClientRect() }))
        .filter(({ box }) => box.height < 40 || box.width < 36)
        .map(({ name, box }) => `${name}: ${box.width} by ${box.height}`),
    )
  await app.arrive()
  await page.locator('.row').first().click()
  expect(await small()).toEqual([])
  await app.settings()
  expect(await small()).toEqual([])
})
