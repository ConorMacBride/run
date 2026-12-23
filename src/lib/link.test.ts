import { describe, expect, it } from 'vitest'
import { followLink, linkHash, parseLink } from './link'
import { buildRows, DISTANCES, UNIT_IDS } from './pace'
import { DEFAULTS, parseSaved, type Saved } from './store'

describe('links to a row', () => {
  it('read like the table', () => {
    expect(linkHash({ distance: 'half', unit: 'km', value: 298 })).toBe('#half/4:58/km')
    expect(linkHash({ distance: '10mi', unit: 'mph', value: 75 })).toBe('#10mi/7.5/mph')
  })

  it('open exactly the row they were made from', () => {
    for (const d of DISTANCES)
      for (const unit of UNIT_IDS)
        for (const { value } of buildRows(d, unit)) {
          const link = { distance: d.id, unit, value }
          expect(parseLink(linkHash(link))).toEqual(link)
        }
  })

  it('survive a messaging app escaping them', () => {
    expect(parseLink('#half/4%3A58/km')).toEqual({ distance: 'half', unit: 'km', value: 298 })
    expect(parseLink('#half%2F4%3A58%2Fkm')).toEqual({ distance: 'half', unit: 'km', value: 298 })
  })

  it.each([
    '', '#', '#settings', '#half', '#half/4:58', '#7k/4:58/km', '#half/4:58/knots', '#half/4:58/toString', '#half/4:58/kmh',
    '#half/12.9/km', '#half/4:78/km', '#half/1:00/km', '#half/99.9/kmh', '#half/12.95/kmh', '#half/%E0%A4%A/km',
  ])('ignore anything else: %s', (hash) => {
    expect(parseLink(hash)).toBeNull()
  })

  it('turn on their distance and leave the rest alone', () => {
    const before: Saved = { ...DEFAULTS, places: { '5k': { open: { unit: 'km', value: 240 }, anchor: null } } }
    const after = followLink(before, { distance: '10mi', unit: 'mph', value: 75 })
    expect(after).toMatchObject({ distance: '10mi', unit: 'mph', enabled: ['5k', '10k', '10mi', 'half', 'marathon'] })
    expect(after.places['5k']).toEqual(before.places['5k'])
    expect(after.places['10mi']?.open).toEqual({ unit: 'mph', value: 75 })
    expect(parseSaved(JSON.stringify(after))).toEqual(after)
  })
})
