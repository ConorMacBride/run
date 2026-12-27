import { expect, test as base, type Locator, type Page } from '@playwright/test'
import type { Saved } from '../src/lib/store'
import { Site } from './site'

export { expect }

const KEY = 'pace-chart:v1'
export const ALL = ['1mi', '3k', '5k', '10k', '15k', '10mi', 'half', 'marathon', '50k'] as const
export const FOUR = ['5k', '10k', 'half', 'marathon'] as const

/** The times and the distances. */
export type Strip = '.jump' | 'nav'

/** What to have in storage on arrival. Anything goes, as the app has to cope with old and broken data. */
type Stored = { [K in keyof Saved]?: unknown } | string

interface Arrival {
  saved?: Stored
  hash?: string
}

/** Everything about where you are in the app, read off the screen. Heights are from the top of the table. */
export interface View {
  title: string
  unit: string
  scroll: number
  /** Height of the table on screen. */
  room: number
  /** Every row on screen and its height, by finish time. */
  rows: Record<string, number>
  /** The opened row's text, such as "1:44:48 4:58 per km". */
  open: string | null
  openAt: number | null
  /** The time marked in the strip. */
  time: string
}

/** Drives the app the way you would, and reads what is on the screen. */
export class App {
  readonly table: Locator
  readonly openRow: Locator
  readonly details: Locator
  readonly status: Locator

  constructor(
    readonly page: Page,
    readonly site: Site,
  ) {
    this.table = page.locator('main')
    this.openRow = page.locator('.row[aria-expanded=true]')
    this.details = page.locator('.details')
    this.status = page.getByRole('status')
  }

  async arrive({ saved, hash = '' }: Arrival = {}) {
    if (saved) {
      const value = typeof saved === 'string' ? saved : JSON.stringify({ distance: 'half', unit: 'km', enabled: FOUR, places: {}, ...saved })
      // Only the first time, so that a reload finds what the app itself has stored since.
      await this.page.addInitScript(([key, value]) => localStorage.getItem(key!) ?? localStorage.setItem(key!, value!), [KEY, value])
    }
    await this.page.goto(this.site.url + hash)
    await this.ready()
  }

  async ready() {
    await this.page.locator('.row, .settings').first().waitFor()
    await this.page.evaluate(() => document.fonts.ready)
    await this.still()
  }

  async reload() {
    await this.page.reload()
    await this.ready()
  }

  /** Waits until nothing is scrolling or animating. */
  async still() {
    await this.page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const places = () => [...document.querySelectorAll('main, .jump, nav')].map((list) => [list.scrollTop, list.scrollLeft]).join()
          let last = places()
          let calm = 0
          const look = () => {
            const now = places()
            calm = now === last && document.getAnimations().length === 0 ? calm + 1 : 0
            last = now
            // Browsers can take a few frames to start scrolling smoothly.
            if (calm > 6) resolve()
            else requestAnimationFrame(look)
          }
          requestAnimationFrame(look)
        }),
    )
  }

  row = (finish: string) => this.page.locator('.row').filter({ has: this.page.locator('.finish', { hasText: exactly(finish) }) })
  goal = (time: string) => this.page.locator('.goal-line').filter({ has: this.page.locator('b', { hasText: exactly(time) }) })

  async toggle(finish: string) {
    await this.row(finish).click()
    await this.still()
  }

  /** Taps a time in the strip. */
  async jump(time: string) {
    await this.page.locator('.jump button', { hasText: exactly(time) }).click()
    await this.still()
  }

  async unit(label: string) {
    await this.page.locator('.units button', { hasText: exactly(label) }).click()
    await this.still()
  }

  async distance(name: string) {
    await this.page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
    await this.still()
  }

  async settings() {
    await this.page.getByRole('link', { name: 'Settings' }).click()
    await this.page.locator('.settings').waitFor()
  }

  async back() {
    await this.page.getByRole('button', { name: 'Back to the chart' }).click()
    await this.ready()
  }

  switch = (name: string) => this.page.getByRole('switch', { name, exact: true })

  /** Scrolls by hand: the app tells that apart from scrolling it does itself. */
  async scroll(by: number) {
    await this.table.evaluate((main, by) => {
      main.dispatchEvent(new WheelEvent('wheel'))
      main.scrollTop += by
    }, by)
    await this.still()
  }

  /** Turns the phone on its side, or back. */
  async turn() {
    const { width, height } = this.page.viewportSize()!
    await this.page.setViewportSize({ width: height, height: width })
    await this.still()
  }

  /** Whether something is wholly on screen within the table. */
  shows = (thing: Locator) =>
    thing.evaluate((element) => {
      const main = document.querySelector('main')!.getBoundingClientRect()
      const box = element.getBoundingClientRect()
      return box.top >= main.top - 1 && box.bottom <= main.bottom + 1
    })

  /** Whether the line for a time in the strip is on screen. */
  async showsLine(time: string) {
    const index = (await this.page.locator('.jump button').allInnerTexts()).indexOf(time)
    return this.shows(this.page.locator('.goal-line').nth(index))
  }

  /** Whether the current time and distance can be seen in their strips. */
  showsCurrent = () =>
    this.page.evaluate(() => {
      const inside = (strip: string) => {
        const outer = document.querySelector(strip)?.getBoundingClientRect()
        const inner = document.querySelector(`${strip} [aria-current]`)?.getBoundingClientRect()
        // With one distance on there are no tabs.
        return !outer || (!!inner && inner.left >= outer.left - 1 && inner.right <= outer.right + 1)
      }
      return { time: inside('.jump'), distance: inside('nav') }
    })

  /** How far a strip is from having its current button in the middle, or as near to it as it can go. */
  offCentre = (strip: Strip) =>
    this.page.locator(strip).evaluate((strip) => {
      const button = strip.querySelector<HTMLElement>('[aria-current]')!
      const centred = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2
      return Math.abs(strip.scrollLeft - Math.max(0, Math.min(centred, strip.scrollWidth - strip.clientWidth)))
    })

  view = (): Promise<View> =>
    this.page.evaluate(() => {
      const main = document.querySelector('main')!
      const open = document.querySelector<HTMLElement>('.row[aria-expanded=true]')
      const y = (row: Element) => row.getBoundingClientRect().top - main.getBoundingClientRect().top
      const rows = [...document.querySelectorAll('.row')].map((row) => [row.querySelector('.finish')!.textContent!, y(row)] as const)
      return {
        title: document.querySelector('h1')!.textContent!,
        unit: document.querySelector('.units [aria-pressed=true]')!.textContent!,
        scroll: main.scrollTop,
        room: main.clientHeight,
        rows: Object.fromEntries(rows.filter(([, y]) => y >= 0 && y < main.clientHeight)),
        // Part by part, as Safari leaves out the space before text that is only for screen readers.
        open: open && [...open.querySelectorAll('.finish, .pace')].map((part) => part.textContent).join(' '),
        openAt: open && y(open),
        time: document.querySelector('.jump [aria-current]')!.textContent!,
      }
    })

  stored = (): Promise<Saved> => this.page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY)
}

export const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`)

/** Browsers round scrolling to a pixel, or part of one. */
const isSame = (y: number | null | undefined, before: number | null) => typeof y === 'number' && before !== null && Math.abs(y - before) <= 1.5

/** The same things in the same place on screen. */
export function expectSamePlace(now: View, before: View) {
  const facts = ({ title, unit, room, open, time }: View) => ({ title, unit, room, open, time })
  expect(facts(now)).toEqual(facts(before))
  // A row at the very edge can round its way off the screen.
  const rows = Object.entries(before.rows).filter(([, y]) => y > 2 && y < before.room - 2)
  const moved = rows.filter(([row, y]) => !isSame(now.rows[row], y)).map(([row, y]) => `${row} from ${y} to ${now.rows[row]}`)
  expect(moved, 'rows that moved').toEqual([])
  // An opened row's details can fill the screen, with no other rows to go by.
  if (rows.length === 0) expect(now.openAt).toBeCloseTo(before.openAt!, 0)
}

/** Whether anything on screen is still in the same place, for when not all of it can be. */
export const keepsSomething = (now: View, before: View) =>
  isSame(now.openAt, before.openAt) || Object.entries(before.rows).some(([row, y]) => isSame(now.rows[row], y))

interface Fixtures {
  site: Site
  app: App
  noErrors: void
}

export const test = base.extend<Fixtures>({
  site: async ({}, use) => {
    const site = new Site()
    await site.start()
    await use(site)
    site.stop()
  },
  app: async ({ page, site }, use) => use(new App(page, site)),
  // Every test fails if the page logs an error, whatever else it was checking.
  noErrors: [
    async ({ page, site }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(String(error)))
      page.on('console', (message) => {
        const broken = site.down || site.missing !== null
        if (message.type() === 'error' && !broken) errors.push(message.text())
      })
      await use()
      expect(errors, 'errors in the page').toEqual([])
    },
    { auto: true },
  ],
})
