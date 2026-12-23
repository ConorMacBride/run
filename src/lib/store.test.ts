import { describe, expect, it } from 'vitest'
import { DEFAULTS, nearestEnabled, parseSaved, switchUnit, type Saved } from './store'
import { buildRows, DISTANCES } from './pace'

const saved: Saved = {
  distance: '10k',
  unit: 'km',
  enabled: ['5k', '10k', '10mi'],
  places: { '10k': { open: 285, anchor: { pace: 280, y: -12.5 } } },
}

describe('parseSaved', () => {
  it('starts with four distances on, 10 miles off, on the half in min/km', () => {
    expect(parseSaved(null)).toEqual(DEFAULTS)
    expect(DEFAULTS).toMatchObject({ distance: 'half', unit: 'km', enabled: ['5k', '10k', 'half', 'marathon'] })
  })

  it('round trips', () => {
    expect(parseSaved(JSON.stringify(saved))).toEqual(saved)
  })

  it.each(['', '{', '[]', '7', '"x"', '{"enabled":"all","places":3}'])('survives bad data: %s', (raw) => {
    expect(parseSaved(raw)).toEqual(DEFAULTS)
  })

  it('drops unknown distances and rows that are not in the table', () => {
    const bad = { ...saved, distance: '7k', enabled: ['7k', '5k'], places: { '5k': { open: 1, anchor: { pace: 200, y: null } }, '7k': {} } }
    expect(parseSaved(JSON.stringify(bad))).toEqual({
      distance: '5k',
      unit: 'km',
      enabled: ['5k'],
      places: { '5k': { open: null, anchor: null } },
    })
  })
})

it('falls back to the closest distance in length', () => {
  expect(nearestEnabled('half', ['5k', '10k', 'marathon', '50k'])).toBe('marathon')
  expect(nearestEnabled('10mi', ['5k', '10k', 'half', 'marathon'])).toBe('half')
})

describe('switchUnit', () => {
  const still = () => false

  it('moves places to the nearest rows', () => {
    expect(switchUnit(saved.places, 'km', 'mi', null, still).after).toEqual({
      '10k': { open: 459, anchor: { pace: 451, y: -12.5 } },
    })
  })

  it('returns to exactly the same row from either unit, if you have not moved', () => {
    for (const [from, to] of [['km', 'mi'], ['mi', 'km']] as const)
      for (const d of DISTANCES)
        for (const { pace } of buildRows(d, from)) {
          const places = { [d.id]: { open: pace, anchor: { pace, y: -3 } } }
          const there = switchUnit(places, from, to, null, still)
          const back = switchUnit(there.after, to, from, there, still)
          expect(back.after).toEqual(places)
          expect(switchUnit(back.after, from, to, back, still).after).toEqual(there.after)
        }
  })

  it('keeps the open row even if you scrolled in between', () => {
    const places = { half: { open: 479, anchor: { pace: 479, y: 0 } } }
    const there = switchUnit(places, 'mi', 'km', null, still)
    const scrolled = { half: { open: there.after.half!.open, anchor: { pace: 298, y: 140 } } }
    expect(switchUnit(scrolled, 'km', 'mi', there, () => true).after.half).toEqual({ open: 479, anchor: { pace: 479, y: 140 } })
    const away = { half: { open: there.after.half!.open, anchor: { pace: 330, y: -5 } } }
    expect(switchUnit(away, 'km', 'mi', there, () => true).after.half).toEqual({ open: 479, anchor: { pace: 531, y: -5 } })
  })

  it('converts afresh once you open another row', () => {
    const places = { half: { open: 479, anchor: { pace: 479, y: 0 } } }
    const there = switchUnit(places, 'mi', 'km', null, still)
    const opened = { half: { ...there.after.half!, open: 300 } }
    expect(switchUnit(opened, 'km', 'mi', there, still).after.half?.open).toBe(483)
  })
})
