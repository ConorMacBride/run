import { describe, expect, it } from 'vitest'
import { buildRows, clock, DISTANCES, exactFinish, exactRate, finishTime, inUnit, MILE_KM, neededNote, neededRate, riegel, roundUp, roundUpSpeed, UNIT_IDS } from './pace'
import * as exact from './testing/exact'

// Every figure the app can show, against arithmetic that cannot be out by a rounding error.
describe.each(DISTANCES)('$name', (d) => {
  describe.each(UNIT_IDS)('in %s', (unit) => {
    const rows = buildRows(d, unit).map((row) => ({ ...row, spot: { unit, value: row.value } }))

    it('finish times round up, however little they are over', () => {
      expect(rows.map((r) => clock(r.shown))).toEqual(rows.map((r) => exact.finish(r.spot, d.id)))
    })

    it('exact finishes round up to 0.01', () => {
      for (const other of DISTANCES)
        expect(rows.map((r) => exactFinish(finishTime(r.spot, other.km)).join(''))).toEqual(rows.map((r) => exact.exactFinish(r.spot, other.id)))
    })

    it('the time in the table is always the exact one shown, rounded up', () => {
      const next = rows.map((r) => {
        const [whole, fraction] = exactFinish(finishTime(r.spot, d.km))
        const seconds = whole.split(':').reduce((total, part) => total * 60 + Number(part), 0)
        return clock(fraction === '.00' ? seconds : seconds + 1)
      })
      expect(rows.map((r) => clock(r.shown))).toEqual(next)
    })

    it('exact paces round up to 0.01 and speeds to the nearest, in every unit', () => {
      for (const other of UNIT_IDS)
        expect(rows.map((r) => exactRate(finishTime(r.spot, 1), other).join(''))).toEqual(rows.map((r) => exact.rate(r.spot, other)))
    })

    it('the pace per mile is always the same as the time for 1 mile', () => {
      expect(rows.map((r) => exactRate(finishTime(r.spot, 1), 'mi'))).toEqual(rows.map((r) => exactFinish(finishTime(r.spot, MILE_KM))))
    })

    it('treadmill settings round up to the next 0.1', () => {
      for (const other of ['kmh', 'mph'] as const)
        expect(rows.map((r) => roundUpSpeed(inUnit(finishTime(r.spot, 1), other), 1).toFixed(1))).toEqual(
          rows.map((r) => exact.treadmill(r.spot, other)),
        )
    })

    it('goal lines sit between the last row that makes the time and the first that misses it', () => {
      const wrong = rows.flatMap((r, i) =>
        r.goals.filter((goal) => !exact.meets(r.spot, d.id, goal) || (rows[i + 1] && exact.meets(rows[i + 1]!.spot, d.id, goal))),
      )
      expect(wrong).toEqual([])
    })

    it('goal lines say what the time needs, and which way that is rounded', () => {
      const goals = rows.flatMap((r) => r.goals)
      expect(goals.map((g) => neededNote(g / d.km, unit))).toEqual(goals.map((g) => exact.needed(g, d.id, unit)))
    })

    it('PB estimates follow the formula', () => {
      for (const other of DISTANCES.filter((o) => o !== d))
        expect(
          rows.map((r) => {
            const seconds = riegel(finishTime(r.spot, d.km), d.km, other.km)
            return { time: clock(roundUp(seconds)), needs: neededRate(seconds / other.km, unit) }
          }),
        ).toEqual(rows.map((r) => exact.estimate(r.spot, d.id, other.id, unit)))
    })
  })
})
