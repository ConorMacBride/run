import { buildRows, DISTANCES, distanceById, nearestRow, rowLabel, UNIT_IDS, UNITS, type DistanceId, type Spot, type Unit } from '../src/lib/pace'
import { nearestEnabled } from '../src/lib/store'
import { random } from '../src/lib/testing/random'
import { ALL, expect, expectSamePlace, FOUR, keepsSomething, test } from './app'

// Uses the app at random, checking after every step that it is where it should be. The same number
// always gives the same steps. To go looking for new bugs: WALKS=100 npm run test:app random

const WALKS = Number(process.env.WALKS ?? 4)
const STEPS = 35

test.use({ contextOptions: { reducedMotion: 'reduce' } })

for (let seed = 1; seed <= WALKS; seed++)
  test(`${STEPS} random steps, walk ${seed}`, async ({ app, page }) => {
    test.setTimeout(90_000)
    const { next, pick } = random(seed)
    const chance = () => next() < 0.5

    // Where the app should be.
    let unit: Unit = 'km'
    let distance: DistanceId = 'half'
    let enabled: DistanceId[] = [...FOUR]
    const open: Partial<Record<DistanceId, Spot | null>> = {}
    // What it should keep on screen: the time jumped to, or else the open row if it was there after the last move.
    const jumpedTo: Partial<Record<DistanceId, string | null>> = {}
    const onOpenRow: Partial<Record<DistanceId, boolean>> = {}
    const moved = async (time: string | null = null) => {
      const { openAt, room } = await app.view()
      jumpedTo[distance] = time
      onOpenRow[distance] = !time && openAt !== null && openAt >= 0 && openAt < room
    }

    const label = (u: Unit) => UNITS[u].label
    const atEnd = () => app.table.evaluate((main) => main.scrollTop < 1 || main.scrollTop > main.scrollHeight - main.clientHeight - 1)

    const actions: Record<string, () => Promise<void>> = {
      scroll: async () => {
        const before = await app.view()
        await app.scroll(pick([-1e6, -900, -300, -40, -7, 13, 120, 700, 3000, 1e6]))
        if ((await app.view()).scroll !== before.scroll) await moved()
      },

      jump: async () => {
        const time = pick(await page.locator('.jump button').allInnerTexts())
        await app.jump(time)
        await moved(time)
      },

      'tap a row': async () => {
        const tapped = await app.table.evaluate((main, at) => {
          const { top, bottom } = main.getBoundingClientRect()
          const seen = [...document.querySelectorAll<HTMLElement>('.row')].filter((row) => {
            const box = row.getBoundingClientRect()
            return box.bottom > top + 4 && box.top < bottom - 4
          })
          const row = seen[Math.floor(at * seen.length)]
          row?.click()
          return row && [...document.querySelectorAll('.row')].indexOf(row)
        }, next())
        if (tapped === undefined) return // The opened row's details fill the screen.
        await app.still()
        const { value } = buildRows(distanceById(distance), unit)[tapped]!
        const was = open[distance]
        await moved()
        if (was && nearestRow(was, unit, distanceById(distance)) === value) return void (open[distance] = null)
        open[distance] = { unit, value }
        const { top, below } = await page.locator('li', { has: app.details }).evaluate((lane) => {
          const main = document.querySelector('main')!.getBoundingClientRect()
          const box = lane.getBoundingClientRect()
          return { top: box.top - main.top, below: main.bottom - box.bottom }
        })
        expect(top, 'the top of the opened row').toBeGreaterThanOrEqual(-1.5)
        expect(below >= -1.5 || top <= 1.5, 'all of the opened row can be seen, or it starts at the top').toBe(true)
      },

      'switch unit': async () => {
        const to = pick(UNIT_IDS.filter((u) => u !== unit))
        const before = await app.view()
        await app.unit(label(to))
        if (onOpenRow[distance] && !(await atEnd())) expect((await app.view()).openAt, 'the open row').toBeCloseTo(before.openAt!, 0)
        if (chance()) return void (unit = to)
        if (chance()) await app.reload()
        await app.unit(label(unit))
        expectSamePlace(await app.view(), before)
      },

      'switch distance': async () => {
        const others = enabled.filter((id) => id !== distance)
        if (others.length === 0) return
        const to = pick(others)
        const before = await app.view()
        await app.distance(distanceById(to).name)
        if (chance()) return void (distance = to)
        await app.distance(distanceById(distance).name)
        expectSamePlace(await app.view(), before)
      },

      refresh: async () => {
        const before = await app.view()
        await app.reload()
        expectSamePlace(await app.view(), before)
      },

      'change settings': async () => {
        const before = await app.view()
        const [was, had] = [distance, enabled]
        await app.settings()
        for (let i = Math.floor(next() * 4); i > 0; i--) {
          const id = pick(ALL)
          const after = ALL.filter((other) => (other === id ? !enabled.includes(id) : enabled.includes(other)))
          const toggle = app.switch(distanceById(id).name)
          if (after.length === 0) {
            await expect(toggle).toBeDisabled()
            continue
          }
          await toggle.click()
          enabled = after
          if (!enabled.includes(distance)) distance = nearestEnabled(distance, enabled)
        }
        if (chance()) await app.reload()
        if (chance()) await app.back()
        else await page.goBack()
        await page.locator('.row').first().waitFor()
        await app.ready()
        const now = await app.view()
        // With one distance on there are no tabs, which leaves more room for the table.
        if (distance !== was || now.room !== before.room) return
        // The opened row now has other distances to compare with, so it can take up more or less of the screen.
        if (!open[distance] || had.join() === enabled.join()) expectSamePlace(now, before)
        else expect(keepsSomething(now, before) || (await atEnd())).toBe(true)
      },

      'open a link': async () => {
        distance = pick(ALL)
        unit = pick(UNIT_IDS)
        const { value } = pick(buildRows(distanceById(distance), unit))
        await page.evaluate((hash) => void (location.hash = hash), `#${distance}/${rowLabel({ unit, value })}/${unit}`)
        await app.ready()
        enabled = ALL.filter((id) => id === distance || enabled.includes(id))
        open[distance] = { unit, value }
        await moved()
        if (!(await atEnd())) expect((await app.view()).openAt).toBeCloseTo(92, 0)
      },

      'turn the phone': async () => {
        const before = await app.view()
        await app.turn()
        if (onOpenRow[distance]) {
          const { openAt, room } = await app.view()
          expect(openAt).toBeGreaterThanOrEqual(-1.5)
          expect(openAt).toBeLessThan(room - 10)
        }
        if (chance()) return
        await app.turn()
        expectSamePlace(await app.view(), before)
      },
    }

    await app.arrive()
    // Things that matter more come up more often.
    const bag = [...Object.keys(actions), 'jump', 'tap a row', 'tap a row', 'switch unit', 'scroll']
    for (let step = 1; step <= STEPS; step++) {
      const action = pick(bag)
      await test.step(`${step}: ${action}`, async () => {
        await actions[action]!()

        const d = distanceById(distance)
        const spot = open[distance]
        const now = await app.view()
        expect(now).toMatchObject({ title: d.name, unit: label(unit) })
        if (spot) expect(now.open).toContain(` ${rowLabel({ unit, value: nearestRow(spot, unit, d) })} ${UNITS[unit].name}`)
        else expect(now.open).toBeNull()
        if (jumpedTo[distance]) {
          expect(now.time).toBe(jumpedTo[distance])
          expect(await app.showsLine(now.time), 'the line for the time jumped to is on screen').toBe(true)
        }
        expect(await app.showsCurrent()).toEqual({ time: true, distance: true })
        expect(
          await page.evaluate(() => ({
            tabStops: document.querySelectorAll('.row[tabindex="0"]').length,
            opened: document.querySelectorAll('.details').length,
            tabs: [...document.querySelectorAll('nav button')].map((tab) => tab.getAttribute('aria-label')),
            pageScrolls: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
          })),
        ).toEqual({
          tabStops: 1,
          opened: spot ? 1 : 0,
          tabs: enabled.length > 1 ? DISTANCES.filter(({ id }) => enabled.includes(id)).map(({ name }) => name) : [],
          pageScrolls: false,
        })
        expect(await app.stored()).toMatchObject({ distance, unit, enabled })
      })
    }
  })
