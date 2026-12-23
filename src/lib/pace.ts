/** Kilometres in one of the unit that paces are given in. */
export const UNIT_KM = { km: 1, mi: 1.609344 } as const
export type Unit = keyof typeof UNIT_KM
export const UNIT_NAME: Record<Unit, string> = { km: 'per km', mi: 'per mile' }

export type DistanceId = '1mi' | '3k' | '5k' | '10k' | '15k' | '10mi' | 'half' | 'marathon' | '50k'

export interface Distance {
  id: DistanceId
  name: string
  /** Label for the narrow tab, when the full name is too long. */
  tab: string
  km: number
  /** Fastest and slowest finish times in the table, in seconds. */
  from: number
  to: number
  /** Gap between the round times marked across the table, in seconds. */
  goalStep: number
}

const min = (minutes: number) => minutes * 60

/** Distances off by default run from about 3:00 to 8:30 per km. */
export const DISTANCES: readonly Distance[] = [
  { id: '1mi', name: '1 mile', tab: '1 mile', km: UNIT_KM.mi, from: 285, to: 825, goalStep: 15 },
  { id: '3k', name: '3K', tab: '3K', km: 3, from: min(9), to: min(25.5), goalStep: 30 },
  { id: '5k', name: '5K', tab: '5K', km: 5, from: min(15), to: min(40), goalStep: min(1) },
  { id: '10k', name: '10K', tab: '10K', km: 10, from: min(30), to: min(80), goalStep: min(2) },
  { id: '15k', name: '15K', tab: '15K', km: 15, from: min(44), to: min(128), goalStep: min(2) },
  { id: '10mi', name: '10 miles', tab: '10 miles', km: 10 * UNIT_KM.mi, from: min(48), to: min(138), goalStep: min(2) },
  { id: 'half', name: 'Half marathon', tab: 'Half', km: 21.0975, from: min(70), to: min(180), goalStep: min(5) },
  { id: 'marathon', name: 'Marathon', tab: 'Marathon', km: 42.195, from: min(150), to: min(360), goalStep: min(10) },
  { id: '50k', name: '50K', tab: '50K', km: 50, from: min(150), to: min(430), goalStep: min(10) },
]

export const distanceById = (id: DistanceId) => DISTANCES.find((d) => d.id === id)!

/** Whole hundredths of a second, which also clears floating point dust. */
const hundredths = (seconds: number) => Math.round(seconds * 100)

/** Exact finish time, in seconds, for a pace held over a distance. */
export const finishTime = (pace: number, unit: Unit, km: number) => (pace * km) / UNIT_KM[unit]

/** Finish times round up to the next whole second, as official road results do. */
export const roundUp = (seconds: number) => Math.ceil(hundredths(seconds) / 100)

/** Paces you need round down to a tenth, so running the pace shown always meets the time. */
export const roundDownTenth = (seconds: number) => Math.floor(seconds * 10 + 1e-6) / 10

/** Riegel's formula: the time worth the same as `seconds` over `fromKm`, raced over `toKm`. */
export const riegel = (seconds: number, fromKm: number, toKm: number) => seconds * (toKm / fromKm) ** 1.06

/** Riegel described his formula as covering efforts of up to 230 minutes. */
export const RIEGEL_LIMIT = min(230)

/** 298 -> "4:58", 6288 -> "1:44:48". Drops any fraction. */
export function clock(seconds: number): string {
  const s = Math.floor(seconds)
  const pad = (n: number) => String(n).padStart(2, '0')
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** 6287.055 -> ["1:44:47", ".06"] */
export function exactParts(seconds: number): [whole: string, fraction: string] {
  const h = hundredths(seconds)
  return [clock(Math.floor(h / 100)), `.${String(h % 100).padStart(2, '0')}`]
}

/** 298.614 -> "4:58.6" */
export function clockTenth(seconds: number): string {
  const tenths = Math.round(roundDownTenth(seconds) * 10)
  return `${clock(Math.floor(tenths / 10))}.${tenths % 10}`
}

/**
 * Round times as people say them: "1:45" for a 1:45:00 half. Distances whose times
 * start under an hour keep the seconds, so 1:02:00 is never mistaken for 62 seconds.
 */
export function goalLabel(seconds: number, distance: Distance): string {
  return distance.from >= 3600 ? clock(seconds).slice(0, -3) : clock(seconds)
}

/** "4:58.6, rounded down", or "5:00.0 exactly" when there is nothing to round. */
export const neededPace = (seconds: number) =>
  clockTenth(seconds) + (seconds - roundDownTenth(seconds) < 1e-6 ? ' exactly' : ', rounded down')

export interface Row {
  /** Whole seconds per unit. Exact, never rounded. */
  pace: number
  /** Finish time as shown, rounded up. */
  shown: number
  /** A round time that falls between this row and the next one. */
  goal: number | null
}

export interface PaceRange {
  first: number
  last: number
}

/** The paces listed for a distance: one per second, wide enough to include both end times. */
export function paceRange(distance: Distance, unit: Unit): PaceRange {
  const covering = (u: Unit) => ({
    first: Math.floor((distance.from * UNIT_KM[u]) / distance.km + 1e-6),
    last: Math.ceil((distance.to * UNIT_KM[u]) / distance.km - 1e-6),
  })
  const km = covering('km')
  if (unit === 'km') return km
  // Mile rows are closer together, so include one for every km row at both ends.
  const mi = covering('mi')
  return {
    first: Math.min(mi.first, Math.round(km.first * UNIT_KM.mi)),
    last: Math.max(mi.last, Math.round(km.last * UNIT_KM.mi)),
  }
}

export function buildRows(distance: Distance, unit: Unit): Row[] {
  const { first, last } = paceRange(distance, unit)
  const shownAt = (pace: number) => roundUp(finishTime(pace, unit, distance.km))
  const rows: Row[] = []
  for (let pace = first; pace <= last; pace++) {
    const shown = shownAt(pace)
    const goal = Math.floor((shownAt(pace + 1) - 1) / distance.goalStep) * distance.goalStep
    const inTable = goal >= distance.from && goal <= distance.to
    rows.push({ pace, shown, goal: goal >= shown && inTable ? goal : null })
  }
  return rows
}

/** The nearest listed pace in another unit, so switching unit keeps you at the same finish time. */
export function convertPace(pace: number, from: Unit, to: Unit, distance: Distance): number {
  const { first, last } = paceRange(distance, to)
  return Math.min(last, Math.max(first, Math.round((pace * UNIT_KM[to]) / UNIT_KM[from])))
}
