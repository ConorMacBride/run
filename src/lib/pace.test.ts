import { describe, expect, it } from 'vitest'
import {
  buildRows,
  clock,
  clockTenth,
  convertPace,
  distanceById,
  DISTANCES,
  exactParts,
  finishTime,
  goalLabel,
  neededPace,
  paceRange,
  riegel,
  roundDownTenth,
  roundUp,
  UNIT_KM,
  type Unit,
} from './pace'

const half = distanceById('half')
const marathon = distanceById('marathon')
const units: Unit[] = ['km', 'mi']

describe('rounding', () => {
  it('rounds finish times up to the next second', () => {
    const exact = finishTime(298, 'km', half.km)
    expect(exactParts(exact).join('')).toBe('1:44:47.06')
    expect(clock(roundUp(exact))).toBe('1:44:48')
  })

  it('leaves whole seconds alone, including ones floating point misses', () => {
    expect(roundUp(finishTime(298, 'km', 5))).toBe(1490)
    expect(roundUp(finishTime(480, 'mi', distanceById('10mi').km))).toBe(4800)
    expect(roundUp(finishTime(421, 'mi', distanceById('1mi').km))).toBe(421)
  })

  it('carries hundredths into the next second', () => {
    expect(exactParts(59.999)).toEqual(['1:00', '.00'])
    expect(exactParts(3599.996)).toEqual(['1:00:00', '.00'])
  })

  it('rounds needed paces down to a tenth', () => {
    expect(clockTenth(6300 / half.km)).toBe('4:58.6')
    expect(clockTenth(300)).toBe('5:00.0')
    expect(neededPace(6300 / half.km)).toBe('4:58.6, rounded down')
    expect(neededPace(2640 / 15)).toBe('2:56.0 exactly')
    expect(neededPace((2520 * UNIT_KM.mi) / 10)).toBe('6:45.5, rounded down')
  })

  it.each(DISTANCES)('a needed pace always meets its time: $name', (d) => {
    for (const unit of units) {
      for (const { goal } of buildRows(d, unit)) {
        if (goal === null) continue
        const needed = roundDownTenth((goal / d.km) * UNIT_KM[unit])
        expect(roundUp(finishTime(needed, unit, d.km))).toBeLessThanOrEqual(goal)
      }
    }
  })
})

describe('rows', () => {
  it('steps by one second of pace', () => {
    for (const d of DISTANCES)
      for (const unit of units) {
        const rows = buildRows(d, unit)
        rows.forEach((r, i) => expect(r.pace).toBe(rows[0]!.pace + i))
        expect(rows.length).toBe(paceRange(d, unit).last - paceRange(d, unit).first + 1)
      }
  })

  it('covers the agreed time ranges', () => {
    const rows = buildRows(half, 'km')
    expect(rows[0]!.shown).toBeLessThanOrEqual(70 * 60)
    expect(rows.at(-1)!.shown).toBeGreaterThanOrEqual(180 * 60)
    expect(buildRows(distanceById('5k'), 'km')).toHaveLength(301)
  })

  it('puts each round time after the last row that meets it', () => {
    for (const d of DISTANCES)
      for (const unit of units) {
        const rows = buildRows(d, unit)
        const goals = rows.flatMap((r) => (r.goal === null ? [] : [r.goal]))
        const expected = []
        for (let g = Math.ceil(d.from / d.goalStep) * d.goalStep; g <= d.to; g += d.goalStep) expected.push(g)
        expect(goals, `${d.name} ${unit}`).toEqual(expected)
        rows.forEach((r, i) => {
          if (r.goal === null) return
          expect(r.shown).toBeLessThanOrEqual(r.goal)
          const next = rows[i + 1]
          if (next) expect(next.shown).toBeGreaterThan(r.goal)
        })
      }
  })

  it('marks 1:45 between 4:58 and 4:59', () => {
    expect(buildRows(half, 'km').find((r) => r.goal === 6300)?.pace).toBe(298)
  })
})

describe('PB estimates', () => {
  it('matches Riegel worked by hand', () => {
    const t = finishTime(298, 'km', half.km)
    expect(clock(roundUp(riegel(t, half.km, 5)))).toBe('22:47')
    expect(clock(roundUp(riegel(t, half.km, 10)))).toBe('47:30')
    expect(clock(roundUp(riegel(t, half.km, marathon.km)))).toBe('3:38:29')
  })

  it('reverses', () => {
    expect(riegel(riegel(1500, 5, 42.195), 42.195, 5)).toBeCloseTo(1500, 6)
  })
})

describe('units', () => {
  it('returns to the same km row after switching to miles and back', () => {
    for (const d of DISTANCES)
      for (const { pace } of buildRows(d, 'km'))
        expect(convertPace(convertPace(pace, 'km', 'mi', d), 'mi', 'km', d)).toBe(pace)
  })

  it('stays inside the table', () => {
    const { first, last } = paceRange(half, 'mi')
    expect(convertPace(1, 'km', 'mi', half)).toBe(first)
    expect(convertPace(9999, 'km', 'mi', half)).toBe(last)
  })
})

it('labels round times the way people say them', () => {
  expect(goalLabel(6300, half)).toBe('1:45')
  expect(goalLabel(1350, distanceById('5k'))).toBe('22:30')
  expect(goalLabel(3720, distanceById('10k'))).toBe('1:02:00')
})
