import { describe, expect, it } from 'vitest'
import {
  buildRows,
  clock,
  clockTenth,
  distanceById,
  DISTANCES,
  exactFinish,
  exactRate,
  finishTime,
  goalLabel,
  inUnit,
  MILE_KM,
  nearestRow,
  neededNote,
  neededRate,
  riegel,
  roundUp,
  roundUpSpeed,
  rowLabel,
  rowRange,
  UNIT_IDS,
  UNITS,
  type DistanceId,
  type Unit,
} from './pace'

const half = distanceById('half')
const marathon = distanceById('marathon')
const at = (value: number, unit: Unit = 'km') => ({ unit, value })

describe('rounding', () => {
  it('rounds finish times up to the next second', () => {
    const exact = finishTime(at(298), half.km)
    expect(exactFinish(exact).join('')).toBe('1:44:47.06')
    expect(clock(roundUp(exact))).toBe('1:44:48')
  })

  it('leaves whole seconds alone, including ones floating point misses', () => {
    expect(roundUp(finishTime(at(298), 5))).toBe(1490)
    expect(roundUp(finishTime(at(480, 'mi'), distanceById('10mi').km))).toBe(4800)
    expect(roundUp(finishTime(at(421, 'mi'), distanceById('1mi').km))).toBe(421)
  })

  it('rounds up even when a time is only thousandths over', () => {
    // 5:43 per km for a mile is 9:12.004992, which used to show as 9:12 "with nothing to round".
    const mile = finishTime(at(343), distanceById('1mi').km)
    expect(clock(roundUp(mile))).toBe('9:13')
    expect(exactFinish(mile).join('')).toBe('9:12.01')
    // 8:00 per mile for a marathon is 3:29:45.0036. Many charts say 3:29:45.
    expect(clock(roundUp(finishTime(at(480, 'mi'), marathon.km)))).toBe('3:29:46')
  })

  it('carries hundredths into the next second', () => {
    expect(exactFinish(59.999)).toEqual(['1:00', '.00'])
    expect(exactFinish(3599.996)).toEqual(['1:00:00', '.00'])
    expect(exactRate(299.996, 'km')).toEqual(['5:00', '.00'])
  })

  it('rounds needed paces down to a tenth', () => {
    expect(clockTenth(6300 / half.km)).toBe('4:58.6')
    expect(clockTenth(300)).toBe('5:00.0')
    expect(neededNote(6300 / half.km, 'km')).toBe('4:58.6, rounded down')
    expect(neededNote(2640 / 15, 'km')).toBe('2:56.0 exactly')
    expect(neededNote(2520 / 10, 'mi')).toBe('6:45.5, rounded down')
  })

  it('rounds needed speeds up to a hundredth', () => {
    // 21.0975 km in 1.75 h is 12.0557 km/h, or 7.4911 mph.
    expect(neededNote(6300 / half.km, 'kmh')).toBe('12.06, rounded up')
    expect(neededNote(6300 / half.km, 'mph')).toBe('7.50, rounded up')
    expect(neededNote(300, 'kmh')).toBe('12.00 exactly')
    expect(neededNote(360 / MILE_KM, 'mph')).toBe('10.00 exactly')
  })

  it('shows exact speeds to a hundredth, rounded to the nearest', () => {
    expect(exactRate(280, 'kmh').join('')).toBe('12.86')
    expect(exactRate(280, 'mph').join('')).toBe('7.99')
  })

  it('rounds exact paces up to a hundredth, as they are times too', () => {
    // 4:58 per km is 7:59.5845 per mile.
    expect(exactRate(298, 'mi').join('')).toBe('7:59.59')
    expect(exactRate(298, 'km').join('')).toBe('4:58.00')
  })

  it('a treadmill setting always meets the time, without going up more than it must', () => {
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS)
        for (const { value, shown } of buildRows(d, unit))
          for (const speed of ['kmh', 'mph'] as const) {
            const exact = inUnit(finishTime({ unit, value }, 1), speed)
            const set = roundUpSpeed(exact, 1)
            expect(roundUp(finishTime({ unit: speed, value: Math.round(set * 10) }, d.km))).toBeLessThanOrEqual(shown)
            expect(set - exact).toBeLessThan(0.1)
          }
  })

  it.each(DISTANCES)('a needed pace always meets its time: $name', (d) => {
    const seconds = (text: string) => text.split(':').reduce((total, part) => total * 60 + Number(part), 0)
    for (const unit of UNIT_IDS)
      for (const goal of buildRows(d, unit).flatMap((r) => r.goals)) {
        const needed = seconds(neededRate(goal / d.km, unit))
        const { km, speed } = UNITS[unit]
        const finish = speed ? (3600 * d.km) / (needed * km) : (needed * d.km) / km
        expect(roundUp(finish), `${goal} ${unit}`).toBeLessThanOrEqual(goal)
      }
  })
})

describe('rows', () => {
  it('steps by one second of pace, or 0.1 of speed, from fastest to slowest', () => {
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS) {
        const rows = buildRows(d, unit)
        const step = UNITS[unit].speed ? -1 : 1
        rows.forEach((r, i) => expect(r.value).toBe(rows[0]!.value + i * step))
        rows.slice(1).forEach((r, i) => expect(r.shown).toBeGreaterThan(rows[i]!.shown))
        expect([rows[0]!.value, rows.at(-1)!.value]).toEqual(Object.values(rowRange(d, unit)))
      }
  })

  it('marks the agreed round times', () => {
    const agreed: Record<DistanceId, string> = {
      '1mi': '4:45, 5:00 to 13:45, 37 in all',
      '3k': '9:00, 9:30 to 25:30, 34 in all',
      '5k': '15:00, 16:00 to 40:00, 26 in all',
      '10k': '30:00, 32:00 to 1:20:00, 26 in all',
      '15k': '44:00, 46:00 to 2:08:00, 43 in all',
      '10mi': '48:00, 50:00 to 2:18:00, 46 in all',
      half: '1:10:00, 1:15:00 to 3:00:00, 23 in all',
      marathon: '2:30:00, 2:40:00 to 6:00:00, 22 in all',
      '50k': '2:30:00, 2:40:00 to 7:10:00, 29 in all',
    }
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS) {
        const times = buildRows(d, unit).flatMap((r) => r.goals)
        const [first, second, last] = [times[0]!, times[1]!, times.at(-1)!].map(clock)
        expect(`${first}, ${second} to ${last}, ${times.length} in all`, `${d.name} in ${unit}`).toBe(agreed[d.id])
        expect(times).toEqual([...new Set(times)].sort((a, b) => a - b))
      }
  })

  it('covers the agreed time ranges in every unit', () => {
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS) {
        const rows = buildRows(d, unit)
        expect(rows[0]!.shown, `${d.name} ${unit}`).toBeLessThanOrEqual(d.from)
        expect(rows.at(-1)!.shown, `${d.name} ${unit}`).toBeGreaterThanOrEqual(d.to)
      }
    expect(buildRows(distanceById('5k'), 'km')).toHaveLength(301)
  })

  it('gives the finish time for a speed', () => {
    const shown = (d: typeof half, unit: Unit, value: number) => clock(buildRows(d, unit).find((r) => r.value === value)!.shown)
    expect(shown(distanceById('5k'), 'kmh', 120)).toBe('25:00')
    expect(shown(half, 'kmh', 129)).toBe('1:38:08')
    expect(shown(distanceById('10mi'), 'mph', 75)).toBe('1:20:00')
  })

  it('puts each round time after the last row that meets it', () => {
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS) {
        const rows = buildRows(d, unit)
        const expected = []
        for (let g = Math.ceil(d.from / d.goalStep) * d.goalStep; g <= d.to; g += d.goalStep) expected.push(g)
        expect(rows.flatMap((r) => r.goals), `${d.name} ${unit}`).toEqual(expected)
        rows.forEach((r, i) => {
          for (const goal of r.goals) {
            expect(r.shown).toBeLessThanOrEqual(goal)
            const next = rows[i + 1]
            if (next) expect(next.shown).toBeGreaterThan(goal)
          }
        })
      }
  })

  it('can fit two round times between speeds', () => {
    expect(buildRows(distanceById('15k'), 'mph').some((r) => r.goals.length === 2)).toBe(true)
  })

  it('marks 1:45 between 4:58 and 4:59', () => {
    expect(buildRows(half, 'km').find((r) => r.goals.includes(6300))?.value).toBe(298)
    expect(buildRows(half, 'kmh').find((r) => r.goals.includes(6300))?.value).toBe(121)
  })
})

describe('answers every runner knows', () => {
  it.each([
    // finish, distance, per km, per mile, km/h, mph
    ['3:00:00', 'marathon', '4:15.9', '6:51.9', '14.07', '8.74'],
    ['4:00:00', 'marathon', '5:41.2', '9:09.2', '10.55', '6.56'],
    ['2:00:00', 'half', '5:41.2', '9:09.2', '10.55', '6.56'],
    ['1:30:00', 'half', '4:15.9', '6:51.9', '14.07', '8.74'],
    ['40:00', '10k', '4:00.0', '6:26.2', '15.00', '9.33'],
    ['20:00', '5k', '4:00.0', '6:26.2', '15.00', '9.33'],
    ['8:00', '1mi', '4:58.2', '8:00.0', '12.08', '7.50'],
  ] as const)('%s for the %s', (finish, id, ...needed) => {
    const seconds = finish.split(':').reduce((total, part) => total * 60 + Number(part), 0)
    expect(UNIT_IDS.map((unit) => neededRate(seconds / distanceById(id).km, unit))).toEqual(needed)
  })
})

describe('PB estimates', () => {
  it('matches the usual tables for a 20:00 5K', () => {
    // The marathon is 3:11:49.3, so tables that round to the nearest second say 3:11:49.
    const worth = (id: DistanceId) => clock(roundUp(riegel(1200, 5, distanceById(id).km)))
    expect([worth('10k'), worth('half'), worth('marathon')]).toEqual(['41:42', '1:32:01', '3:11:50'])
  })

  it('matches Riegel worked by hand', () => {
    const t = finishTime(at(298), half.km)
    expect(clock(roundUp(riegel(t, half.km, 5)))).toBe('22:47')
    expect(clock(roundUp(riegel(t, half.km, 10)))).toBe('47:30')
    expect(clock(roundUp(riegel(t, half.km, marathon.km)))).toBe('3:38:29')
  })

  it('reverses', () => {
    expect(riegel(riegel(1500, 5, 42.195), 42.195, 5)).toBeCloseTo(1500, 6)
  })
})

describe('units', () => {
  it('leaves a row alone in its own unit', () => {
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS)
        for (const { value } of buildRows(d, unit)) expect(nearestRow({ unit, value }, unit, d)).toBe(value)
  })

  it('finds the nearest row in another unit', () => {
    expect(nearestRow(at(298), 'mi', half)).toBe(480)
    expect(nearestRow(at(298), 'kmh', half)).toBe(121)
    expect(nearestRow(at(298), 'mph', half)).toBe(75)
    expect(nearestRow(at(129, 'kmh'), 'km', half)).toBe(279)
    expect(nearestRow(at(129, 'kmh'), 'mph', half)).toBe(80)
  })

  it('is never more than half a step out, except past the end of a shorter table', () => {
    for (const d of DISTANCES)
      for (const from of UNIT_IDS)
        for (const { value } of buildRows(d, from))
          for (const to of UNIT_IDS) {
            const ends = Object.values(rowRange(d, to))
            const exact = inUnit(finishTime({ unit: from, value }, 1), to) * (UNITS[to].speed ? 10 : 1)
            const inside = Math.min(Math.max(...ends), Math.max(Math.min(...ends), exact))
            const found = nearestRow({ unit: from, value }, to, d)
            expect(Math.abs(found - inside), `${d.name} ${value} ${from} to ${to}`).toBeLessThanOrEqual(0.5 + 1e-9)
          }
  })

  it('writes rows as they appear in the table', () => {
    expect([at(298), at(129, 'kmh'), at(80, 'mph')].map(rowLabel)).toEqual(['4:58', '12.9', '8.0'])
  })
})

it('labels round times the way people say them', () => {
  expect(goalLabel(6300, half)).toBe('1:45')
  expect(goalLabel(1350, distanceById('5k'))).toBe('22:30')
  expect(goalLabel(3720, distanceById('10k'))).toBe('1:02:00')
})
