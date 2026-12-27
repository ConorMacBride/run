import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from './app'
import { RELEASES, type Release } from './releases'

// What ends up on the site, rather than how it behaves.

const read = (file: string, release: Release = 'v1') => readFileSync(path.join(RELEASES[release], file))
const text = (file: string, release?: Release) => read(file, release).toString()
const manifest = JSON.parse(text('manifest.webmanifest'))

/** The list of what to save, which the build puts at the top of the worker. */
const saved = (release?: Release): { version: string; html: string; files: string[] } =>
  JSON.parse(/^const APP = (.*)$/m.exec(text('sw.js', release))![1]!)

test('the page and every file it needs are saved for offline', async ({ app, page, site }) => {
  await app.arrive()
  await page.locator('.row').first().click()
  await app.settings()
  const used = [...new Set(site.requests)].filter((file) => file.startsWith('assets/'))
  expect(used).toEqual([expect.stringContaining('.woff2')])
  expect(saved().files).toEqual(used)
  expect(saved().html).toBe(text('index.html'))
  for (const file of saved().files) expect(statSync(path.join(RELEASES.v1, file)).size).toBeGreaterThan(0)
})

test('the page has its script and styles in it, so that neither can go missing', async ({ app, page }) => {
  await app.arrive()
  await expect(page.locator('script[src], link[rel=stylesheet], link[rel=modulepreload]')).toHaveCount(0)
})

test('any change makes a new version', () => {
  const versions = (Object.keys(RELEASES) as Release[]).map((release) => saved(release).version)
  expect(new Set(versions).size).toBe(versions.length)
})

test('nothing is fetched from anywhere but the site', async ({ app, page, site }) => {
  const elsewhere: string[] = []
  page.context().on('request', (request) => {
    if (!request.url().startsWith(site.url)) elsewhere.push(request.url())
  })
  await app.arrive()
  await app.jump('1:45')
  await app.toggle('1:44:48')
  await app.settings()
  expect(elsewhere).toEqual([])
})

test('nothing on the page is missing from the site', async ({ app, page, site }) => {
  await app.arrive()
  const linked = await page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[href]')].map((link) => link.href))
  for (const href of linked) {
    const response = await page.request.get(href)
    expect(response.status(), href).toBe(200)
  }
  expect(linked).toEqual(expect.arrayContaining([`${site.url}apple-touch-icon.png`, `${site.url}manifest.webmanifest`]))
})

test('the home screen icons are the sizes they claim', () => {
  /** Width and height, from the start of a PNG file. */
  const size = (file: string) => {
    const bytes = read(file)
    expect(bytes.subarray(1, 4).toString(), file).toBe('PNG')
    return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`
  }
  for (const icon of manifest.icons) expect(size(icon.src)).toBe(icon.sizes)
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(true)
  expect(size('apple-touch-icon.png')).toBe('180x180')
  expect(manifest).toMatchObject({ display: 'standalone', start_url: './', scope: './' })
})

test('the browser bar and the opening screen match the page', async ({ app, page }) => {
  /** The page's background, and other colours written the same way. */
  const colours = (named: Record<string, string> = {}) =>
    page.evaluate((named) => {
      const probe = document.body.appendChild(document.createElement('i'))
      const written = (colour: string) => ((probe.style.color = colour), getComputedStyle(probe).color)
      const bar = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')].find((meta) => matchMedia(meta.media).matches)!
      const all = { bar: written(bar.content), ...Object.fromEntries(Object.entries(named).map(([name, colour]) => [name, written(colour)])) }
      probe.remove()
      return { page: getComputedStyle(document.documentElement).backgroundColor, ...all }
    }, named)
  await page.emulateMedia({ colorScheme: 'dark' })
  await app.arrive()
  const dark = await colours()
  expect(dark.bar).toBe(dark.page)
  await page.emulateMedia({ colorScheme: 'light' })
  const { page: light, ...others } = await colours({ opening: manifest.background_color, title: manifest.theme_color })
  expect(others).toEqual({ bar: light, opening: light, title: light })
  expect(light).not.toBe(dark.page)
})

test('stays small: under 400 kB to save, before compression', () => {
  const total = ['sw.js', ...saved().files].reduce((sum, file) => sum + statSync(path.join(RELEASES.v1, file)).size, 0)
  expect(total).toBeLessThan(400_000)
})

test('no source code or notes are published by accident', () => {
  const files = readdirSync(RELEASES.v1, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  expect(files.map((entry) => path.extname(entry.name)).filter((type) => !['.html', '.js', '.css', '.svg', '.png', '.woff2', '.webmanifest'].includes(type))).toEqual([])
})
