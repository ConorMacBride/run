import { describe, expect, it } from 'vitest'
import { DEFAULTS, nearestEnabled, parseSaved, type Saved } from './store'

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

  it.each(['', '{', '[]', '7', '"x"', '{"enabled":"all","places":3}'])('survives bad data: %s', (raw) => {
    expect(parseSaved(raw)).toEqual(DEFAULTS)
  })

  it('drops unknown distances and rows that are not in the table', () => {
    const places = {
      '5k': { open: { unit: 'kmh', value: 999 }, anchor: { unit: 'km', value: 200, y: null } },
      '10k': { open: { unit: 'toString', value: 120 }, anchor: { unit: 'kmh', value: 12.5, y: 0 } },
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

it('falls back to the closest distance in length', () => {
  expect(nearestEnabled('half', ['5k', '10k', 'marathon', '50k'])).toBe('marathon')
  expect(nearestEnabled('10mi', ['5k', '10k', 'half', 'marathon'])).toBe('half')
})
