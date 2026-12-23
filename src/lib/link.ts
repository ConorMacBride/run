import { DISTANCES, isListed, rowLabel, UNITS, type DistanceId, type Spot, type Unit } from './pace'
import type { Saved } from './store'

/** How far down the table a shared row appears, in pixels: about two rows, to show what is above it. */
const SHARED_ROW_Y = 92

export interface RowLink extends Spot {
  distance: DistanceId
}

/** "#half/4:58/km" or "#10k/12.9/kmh". After the #, so it is never sent to a server and works offline. */
export const linkHash = ({ distance, ...spot }: RowLink) => `#${distance}/${rowLabel(spot)}/${spot.unit}`

/** The row a link points at, or null if it is not a link to a row that exists. */
export function parseLink(hash: string): RowLink | null {
  let text: string
  try {
    text = decodeURIComponent(hash)
  } catch {
    return null
  }
  const [, id, figure, unit] = /^#(\w+)\/([\d:.]+)\/(\w+)$/.exec(text) ?? []
  const distance = DISTANCES.find((d) => d.id === id)
  if (!distance || !figure || !unit || !Object.hasOwn(UNITS, unit)) return null
  const pace = /^(\d+):([0-5]\d)$/.exec(figure)
  const speed = /^(\d+)\.(\d)$/.exec(figure)
  const parts = UNITS[unit as Unit].speed ? speed : pace
  if (!parts) return null
  const spot = { unit: unit as Unit, value: Number(parts[1]) * (parts === speed ? 10 : 60) + Number(parts[2]) }
  return isListed(spot, distance) ? { distance: distance.id, ...spot } : null
}

/** Opens the linked row, turning its distance on if it was off. Everything else stays as it was. */
export function followLink(saved: Saved, { distance, ...spot }: RowLink): Saved {
  return {
    distance,
    unit: spot.unit,
    enabled: DISTANCES.map((d) => d.id).filter((id) => id === distance || saved.enabled.includes(id)),
    places: { ...saved.places, [distance]: { open: spot, anchor: { ...spot, y: SHARED_ROW_Y } } },
  }
}
