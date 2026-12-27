import { ALL, exactly, expect, test, type App, type Strip } from './app'

// The times and the distances. One you tap is marked at once, and then glides to the middle of its strip.

/** Taps a button, and gives how far along its strip was in every frame that showed it marked. */
async function tapAndWatch(app: App, strip: Strip, label: string) {
  const watched = app.page.locator(strip).evaluate(async (strip, label) => {
    const from = strip.scrollLeft
    const places: number[] = []
    for (let calm = 0; calm < 10; ) {
      // The timer goes off once the frame has been drawn.
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))
      if (strip.querySelector('[aria-current]')!.textContent !== label) continue
      calm = strip.scrollLeft === places.at(-1) ? calm + 1 : 0
      places.push(strip.scrollLeft)
    }
    return { from, places }
  }, label)
  await app.page.locator(`${strip} button`, { hasText: exactly(label) }).tap()
  const { from, places } = await watched
  return { from, places, to: places.at(-1)! }
}

const BOTH = [
  ['.jump', '1:30', 'time'],
  ['nav', '15K', 'distance'],
] as const

for (const [strip, label, what] of BOTH) {
  test(`a ${what} you tap is marked where it is, and then glides to the middle`, async ({ app }) => {
    await app.arrive({ saved: { enabled: ALL } })
    const { from, places, to } = await tapAndWatch(app, strip, label)
    const left = places.map((place) => Math.abs(to - place))
    expect(Math.abs(to - from)).toBeGreaterThan(60)
    expect(left[0], 'how far it still has to go when you first see it marked').toBeGreaterThan(10)
    expect(left, 'it goes straight there').toEqual(left.toSorted((a, b) => b - a))
    expect(await app.offCentre(strip)).toBeLessThanOrEqual(1)
  })

  test.describe('with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })
    test(`a ${what} you tap goes there at once`, async ({ app }) => {
      await app.arrive({ saved: { enabled: ALL } })
      const { from, places, to } = await tapAndWatch(app, strip, label)
      expect(Math.abs(to - from)).toBeGreaterThan(60)
      expect(new Set(places)).toEqual(new Set([to]))
      expect(await app.offCentre(strip)).toBeLessThanOrEqual(1)
    })
  })
}

test('tapping the marked time brings it back to the middle', async ({ app, page }) => {
  await app.arrive()
  await app.jump('1:45')
  await page.locator('.jump').evaluate((strip) => (strip.scrollLeft += 100))
  expect(await app.offCentre('.jump')).toBeGreaterThan(90)
  await app.jump('1:45')
  expect(await app.offCentre('.jump')).toBeLessThanOrEqual(1)
})

test.describe('what you do during a glide wins', () => {
  /** Runs in the page: taps a time, and does something else a number of frames later. */
  const tapThen = async (next: () => void, frames: number) => {
    const times = [...document.querySelectorAll<HTMLElement>('.jump button')]
    times.find((time) => time.textContent === '1:30')!.click()
    while (frames--) await new Promise(requestAnimationFrame)
    next()
  }

  const ways: Record<string, { next: () => void; marked: string }> = {
    'tapping another time': { next: () => document.querySelectorAll<HTMLElement>('.jump button')[2]!.click(), marked: '1:20' },
    'tapping a distance': { next: () => document.querySelector<HTMLElement>('nav button')!.click(), marked: '15:00' },
    'switching unit': { next: () => document.querySelectorAll<HTMLElement>('.units button')[3]!.click(), marked: '1:30' },
    'turning the phone': { next: () => void (document.querySelector<HTMLElement>('.app')!.style.width = '340px'), marked: '1:30' },
    'scrolling the table': {
      next: () => {
        const main = document.querySelector('main')!
        main.dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
        main.scrollTop = 0
      },
      marked: '1:10',
    },
  }
  for (const [name, { next, marked }] of Object.entries(ways))
    test(name, async ({ app, page }) => {
      await app.arrive()
      // At several moments, as the glide can be over within a frame on a slow computer, and takes many on a fast one.
      for (const frames of [0, 3, 8]) {
        await page.evaluate(`(${tapThen})(${next}, ${frames})`)
        await app.still()
        expect((await app.view()).time, `marked, ${frames} frames on`).toBe(marked)
        expect(await app.offCentre('.jump'), `off centre, ${frames} frames on`).toBeLessThanOrEqual(1)
        await page.locator('.app').evaluate((app: HTMLElement) => (app.style.width = ''))
        await app.distance('Half marathon')
        await app.unit('/km')
        await app.jump('1:10')
      }
    })

  test('dragging the strip', async ({ app, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can be given a real finger')
    await app.arrive()
    await app.jump('2:00')
    const phone = await page.context().newCDPSession(page)
    const { y } = (await page.locator('.jump button').first().boundingBox())!
    const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
      phone.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y + 20 }] })
    const place = () => page.locator('.jump').evaluate((strip) => strip.scrollLeft)
    // The browser cancels the touch for the page as it starts to drag the strip itself.
    const taken = page.locator('.jump').evaluate(
      (strip) => new Promise<number>((resolve) => strip.addEventListener('pointercancel', () => resolve(strip.scrollLeft))),
    )
    // The strip glides one way, and the finger goes the other.
    await page.locator('.jump button', { hasText: exactly('2:10') }).tap()
    await finger('touchStart', 120)
    for (let x = 130; x <= 300; x += 10) await finger('touchMove', x)
    await app.still()
    const dragged = await place()
    expect((await taken) - dragged, 'how far it went along with the finger').toBeGreaterThan(100)
    // Held still first, as letting go of a moving finger flicks it further.
    await finger('touchEnd')
    await app.still()
    expect(await place()).toBe(dragged)
  })
})

test('the times stay where you put them, until you go back to the table', async ({ app, page }) => {
  await app.arrive()
  await app.scroll(10)
  const strip = page.locator('.jump')
  // As if the table had not quite come to rest.
  await strip.evaluate((strip) => {
    strip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true }))
    strip.scrollLeft = 300
    document.querySelector('main')!.scrollTop += 2500
  })
  await app.still()
  expect((await app.view()).time).not.toBe('1:10')
  expect(await strip.evaluate((strip) => strip.scrollLeft)).toBe(300)
  await app.scroll(2500)
  expect(await app.offCentre('.jump')).toBeLessThanOrEqual(1)
})

test('a link that arrives brings its tab to the middle, also after a tap on another', async ({ app, page }) => {
  await app.arrive({ saved: { enabled: ALL } })
  await app.distance('3K')
  await page.evaluate(() => void (location.hash = '#10mi/7.5/mph'))
  await app.ready()
  expect((await app.view()).title).toBe('10 miles')
  expect(await app.offCentre('nav')).toBeLessThanOrEqual(1)
})

// While it coasts after a flick, a list on an iPhone ignores where the app scrolls it to. A tap on a time then got lost, and
// one on a distance lost your place. Lists do not coast in a test browser, so this only checks that they are stopped.
test('a finger on something else stops a list you flicked', async ({ app, page }) => {
  await app.arrive()
  const stopped = await page.evaluate(async () => {
    const [table, times] = ['main', '.jump'].map((list) => document.querySelector<HTMLElement>(list)!) as [HTMLElement, HTMLElement]
    const land = (list: HTMLElement) => list.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true }))
    const moving = (list: HTMLElement) => new Promise((resolve) => list.addEventListener('scroll', resolve, { once: true }))
    const seen: Record<string, boolean> = {}
    const note = (what: string, list: HTMLElement) => (seen[what] = getComputedStyle(list).overflowX === 'hidden')

    land(table)
    table.scrollTop += 300
    await moving(table)
    land(table)
    note('catching it', table)
    table.scrollTop += 300
    await moving(table)
    land(times)
    note('touching the times', table)
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    note('straight after', table)
    // A tap makes the times glide, which is not to be cut short.
    times.querySelectorAll('button')[4]!.click()
    await moving(times)
    land(table)
    note('touching the table during a glide', times)
    return seen
  })
  expect(stopped).toEqual({
    'catching it': false,
    'touching the times': true,
    'straight after': false,
    'touching the table during a glide': false,
  })
})
