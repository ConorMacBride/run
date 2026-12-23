import { convertPace, DISTANCES, distanceById, paceRange, type DistanceId, type Unit } from './pace'

/** A row and how far its top edge sits below the top of the table, in pixels. */
export interface Anchor {
  pace: number
  y: number
}

/** Where you were in one distance's table. */
export interface Place {
  open: number | null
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

/** Reads whatever was stored, keeping only what still makes sense. */
export function parseSaved(raw: string | null): Saved {
  let data: unknown
  try {
    data = JSON.parse(raw ?? 'null')
  } catch {
    return DEFAULTS
  }
  if (!isObject(data)) return DEFAULTS

  const unit: Unit = data.unit === 'mi' ? 'mi' : 'km'
  const listed = Array.isArray(data.enabled) ? data.enabled : []
  const known = DISTANCES.map((d) => d.id).filter((id) => listed.includes(id))
  const enabled = known.length > 0 ? known : DEFAULTS.enabled
  const distance = enabled.find((id) => id === data.distance) ?? nearestEnabled(DEFAULTS.distance, enabled)

  const places: Saved['places'] = {}
  if (isObject(data.places)) {
    for (const d of DISTANCES) {
      const place = data.places[d.id]
      if (!isObject(place)) continue
      const { first, last } = paceRange(d, unit)
      const listedPace = (p: unknown): p is number => Number.isInteger(p) && Number(p) >= first && Number(p) <= last
      const a = place.anchor
      places[d.id] = {
        open: listedPace(place.open) ? place.open : null,
        anchor: isObject(a) && listedPace(a.pace) && Number.isFinite(a.y) ? { pace: a.pace, y: Number(a.y) } : null,
      }
    }
  }
  return { distance, unit, enabled, places }
}

/** The enabled distance closest in length, for when the one on screen is turned off. */
export function nearestEnabled(id: DistanceId, enabled: readonly DistanceId[]): DistanceId {
  const gap = (other: DistanceId) => Math.abs(Math.log(distanceById(other).km / distanceById(id).km))
  return [...enabled].sort((a, b) => gap(a) - gap(b))[0] ?? id
}

type Places = Saved['places']

/** What a unit switch changed, so that switching straight back can undo it exactly. */
export interface UnitSwitch {
  from: Unit
  before: Places
  after: Places
}

/**
 * Moves every remembered place to the nearest rows in another unit. A km row spans more than
 * one mile row, so converting back can land on a neighbour. The open row, and the scroll position
 * if you have not `moved`, are put back exactly as they were before `last` instead.
 */
export function switchUnit(
  places: Places,
  from: Unit,
  to: Unit,
  last: UnitSwitch | null,
  moved: (id: DistanceId) => boolean,
): UnitSwitch {
  const after: Places = {}
  for (const d of DISTANCES) {
    const place = places[d.id]
    if (!place) continue
    const before = last?.from === to ? last.before[d.id] : undefined
    const sameOpen = before !== undefined && last?.after[d.id]?.open === place.open
    if (before && sameOpen && !moved(d.id)) {
      after[d.id] = before
      continue
    }
    const convert = (pace: number) => convertPace(pace, from, to, d)
    const open = sameOpen ? before.open : place.open === null ? null : convert(place.open)
    const { anchor } = place
    const heldByOpen = anchor !== null && anchor.pace === place.open && open !== null
    after[d.id] = { open, anchor: anchor && { ...anchor, pace: heldByOpen ? open : convert(anchor.pace) } }
  }
  return { from, before: places, after }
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
