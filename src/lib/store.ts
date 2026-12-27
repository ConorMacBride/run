import { DISTANCES, distanceById, isListed, UNITS, type DistanceId, type Spot, type Unit } from './pace'

/** Where a table was left: a row, and how far its top edge sat below the top of the table, in pixels. */
export interface Anchor extends Spot {
  y: number
  /** Height of the table then, as turning the phone changes it. */
  height?: number
  /** The round time jumped to, if you had not moved since. It then counts for more than the row. */
  goal?: number
}

/**
 * Where you were in one distance's table. Rows keep the unit they were picked in, and are only
 * converted to be shown, so switching unit never moves them however often you do it.
 */
export interface Place {
  open: Spot | null
  anchor: Anchor | null
}

export interface Saved {
  distance: DistanceId
  unit: Unit
  enabled: DistanceId[]
  places: Partial<Record<DistanceId, Place>>
}

const KEY = 'pace-chart:v1'

export const DEFAULTS: Saved = {
  distance: 'half',
  unit: 'km',
  enabled: ['5k', '10k', 'half', 'marathon'],
  places: {},
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isNumber = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

/** Reads whatever was stored, keeping only what still makes sense. */
export function parseSaved(raw: string | null): Saved {
  let data: unknown
  try {
    data = JSON.parse(raw ?? 'null')
  } catch {
    return DEFAULTS
  }
  if (!isObject(data)) return DEFAULTS

  const isUnit = (u: unknown): u is Unit => typeof u === 'string' && Object.hasOwn(UNITS, u)
  const unit = isUnit(data.unit) ? data.unit : DEFAULTS.unit
  const listed = Array.isArray(data.enabled) ? data.enabled : []
  const known = DISTANCES.map((d) => d.id).filter((id) => listed.includes(id))
  const enabled = known.length > 0 ? known : DEFAULTS.enabled
  const distance = enabled.find((id) => id === data.distance) ?? nearestEnabled(DEFAULTS.distance, enabled)

  const places: Saved['places'] = {}
  if (isObject(data.places)) {
    for (const d of DISTANCES) {
      const place = data.places[d.id]
      if (!isObject(place)) continue
      const spot = (v: unknown): Spot | null => {
        // Places saved before speeds were added are plain paces in the unit that was on screen.
        const { unit: u, value } = isObject(v) && 'value' in v ? v : { unit, value: isObject(v) ? v.pace : v }
        if (!isUnit(u) || typeof value !== 'number') return null
        return isListed({ unit: u, value }, d) ? { unit: u, value } : null
      }
      const at = spot(place.anchor)
      const { y, height, goal } = isObject(place.anchor) ? place.anchor : {}
      const anchor = at && isNumber(y) ? { ...at, y, ...(isNumber(height) && { height }), ...(isNumber(goal) && { goal }) } : null
      places[d.id] = { open: spot(place.open), anchor }
    }
  }
  return { distance, unit, enabled, places }
}

/** The enabled distance closest in length, for when the one on screen is turned off. */
export function nearestEnabled(id: DistanceId, enabled: readonly DistanceId[]): DistanceId {
  const gap = (other: DistanceId) => Math.abs(Math.log(distanceById(other).km / distanceById(id).km))
  return [...enabled].sort((a, b) => gap(a) - gap(b))[0] ?? id
}

// Storage can be blocked or full. The app still works then, it just forgets.
export function load(): Saved {
  try {
    return parseSaved(localStorage.getItem(KEY))
  } catch {
    return DEFAULTS
  }
}

export function save(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    /* nothing to do */
  }
}
