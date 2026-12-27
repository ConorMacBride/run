import { describe, expect, it } from 'vitest'
import { buildRows, distanceById, DISTANCES, isListed, UNIT_IDS } from './pace'
import { DEFAULTS, nearestEnabled, parseSaved, type Saved } from './store'
import { random } from './testing/random'

const saved: Saved = {
  distance: '10k',
  unit: 'km',
  enabled: ['5k', '10k', '10mi'],
  places: {
    '10k': { open: { unit: 'km', value: 285 }, anchor: { unit: 'mph', value: 80, y: -12.5 } },
  },
}

describe('parseSaved', () => {
  it('starts with four distances on, 10 miles off, on the half in min/km', () => {
    expect(parseSaved(null)).toEqual(DEFAULTS)
    expect(DEFAULTS).toMatchObject({ distance: 'half', unit: 'km', enabled: ['5k', '10k', 'half', 'marathon'] })
  })

  it('round trips', () => {
    expect(parseSaved(JSON.stringify(saved))).toEqual(saved)
  })

  it('keeps places saved before speeds were added', () => {
    const old = (unit: string, open: number | null, pace: number) =>
      JSON.stringify({ ...saved, unit, places: { '10k': { open, anchor: { pace, y: -12.5 } } } })
    expect(parseSaved(old('km', 285, 280))).toEqual({
      ...saved,
      places: { '10k': { open: { unit: 'km', value: 285 }, anchor: { unit: 'km', value: 280, y: -12.5 } } },
    })
    expect(parseSaved(old('mi', null, 451))).toEqual({
      ...saved,
      unit: 'mi',
      places: { '10k': { open: null, anchor: { unit: 'mi', value: 451, y: -12.5 } } },
    })
  })

  it('keeps the time jumped to and the height of the table', () => {
    const jumped: Saved = { ...saved, places: { half: { open: null, anchor: { unit: 'km', value: 298, y: 205, height: 628, goal: 6300 } } } }
    expect(parseSaved(JSON.stringify(jumped))).toEqual(jumped)
    const odd = { unit: 'km', value: 298, y: 205, height: 'tall', goal: null }
    expect(parseSaved(JSON.stringify({ ...saved, places: { half: { open: null, anchor: odd } } })).places.half?.anchor).toEqual({
      unit: 'km', value: 298, y: 205,
    })
  })

  it.each(['', '{', '[]', '7', '"x"', '{"enabled":"all","places":3}'])('survives bad data: %s', (raw) => {
    expect(parseSaved(raw)).toEqual(DEFAULTS)
  })

  it('drops unknown distances and rows that are not in the table', () => {
    const places = {
      '5k': { open: { unit: 'kmh', value: 999 }, anchor: { unit: 'km', value: 200, y: null } },
      '10k': { open: { unit: 'toString', value: 120 }, anchor: { unit: 'kmh', value: 120.5, y: 0 } },
      '7k': {},
    }
    const bad = { ...saved, unit: 'knots', distance: '7k', enabled: ['7k', '5k'], places }
    expect(parseSaved(JSON.stringify(bad))).toEqual({
      distance: '5k',
      unit: 'km',
      enabled: ['5k'],
      places: { '5k': { open: null, anchor: null }, '10k': { open: null, anchor: null } },
    })
  })
})

it('makes sense of anything at all that is stored', () => {
  const { next, pick } = random(1)
  const ids = DISTANCES.map((d) => d.id)
  // Mostly right, as data from an older or half-written version would be, with junk at every level.
  const junk = () => pick<unknown>([null, undefined, 0, -1, 1e300, 12.5, '', 'km', '298', [], {}, true, 'constructor', '__proto__'])
  const maybe = (value: () => unknown) => (next() < 0.8 ? value() : junk())
  const spot = (id: (typeof ids)[number]) => {
    const unit = pick(UNIT_IDS)
    return { unit: maybe(() => unit), value: maybe(() => pick(buildRows(distanceById(id), unit)).value) }
  }
  const place = (id: (typeof ids)[number]) => ({
    open: maybe(() => spot(id)),
    anchor: maybe(() => ({ ...spot(id), y: maybe(() => next() * 600 - 50), height: maybe(() => 628), goal: maybe(() => 6300) })),
  })
  for (let i = 0; i < 3000; i++) {
    const raw = JSON.stringify({
      distance: maybe(() => pick(ids)),
      unit: maybe(() => pick(UNIT_IDS)),
      enabled: maybe(() => ids.filter(() => next() < 0.5).map((id) => maybe(() => id))),
      places: maybe(() => Object.fromEntries(ids.map((id) => [id, maybe(() => place(id))]))),
    })
    const got = parseSaved(raw)
    expect(UNIT_IDS, raw).toContain(got.unit)
    expect(got.enabled.length, raw).toBeGreaterThan(0)
    expect(got.enabled, raw).toEqual(ids.filter((id) => got.enabled.includes(id)))
    expect(got.enabled, raw).toContain(got.distance)
    for (const [id, { open, anchor }] of Object.entries(got.places)) {
      const d = distanceById(id as (typeof ids)[number])
      for (const row of [open, anchor]) if (row) expect(isListed(row, d), raw).toBe(true)
      if (anchor) expect(Number.isFinite(anchor.y), raw).toBe(true)
    }
    expect(parseSaved(JSON.stringify(got)), raw).toEqual(got)
  }
})

it('falls back to the closest distance in length', () => {
  expect(nearestEnabled('half', ['5k', '10k', 'marathon', '50k'])).toBe('marathon')
  expect(nearestEnabled('10mi', ['5k', '10k', 'half', 'marathon'])).toBe('half')
})
