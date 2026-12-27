export const MILE_KM = 1.609344

export type Unit = 'km' | 'mi' | 'kmh' | 'mph'

interface UnitInfo {
  /** Where space is short: the unit switch and the exact figures. */
  label: string
  /** In words. */
  name: string
  /** Kilometres in the kilometre or mile it is based on. */
  km: number
  /** Speeds go up as finish times come down. Paces do the opposite. */
  speed: boolean
}

export const UNITS: Record<Unit, UnitInfo> = {
  km: { label: '/km', name: 'per km', km: 1, speed: false },
  mi: { label: '/mi', name: 'per mile', km: MILE_KM, speed: false },
  kmh: { label: 'km/h', name: 'km/h', km: 1, speed: true },
  mph: { label: 'mph', name: 'mph', km: MILE_KM, speed: true },
}
export const UNIT_IDS = Object.keys(UNITS) as Unit[]

/**
 * A row, named by the unit it was picked in. The value is whole seconds for a pace, and tenths
 * for a speed (129 is 12.9 km/h), so it is always a whole number.
 */
export interface Spot {
  unit: Unit
  value: number
}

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
  { id: '1mi', name: '1 mile', tab: '1 mile', km: MILE_KM, from: 285, to: 825, goalStep: 15 },
  { id: '3k', name: '3K', tab: '3K', km: 3, from: min(9), to: min(25.5), goalStep: 30 },
  { id: '5k', name: '5K', tab: '5K', km: 5, from: min(15), to: min(40), goalStep: min(1) },
  { id: '10k', name: '10K', tab: '10K', km: 10, from: min(30), to: min(80), goalStep: min(2) },
  { id: '15k', name: '15K', tab: '15K', km: 15, from: min(44), to: min(128), goalStep: min(2) },
  { id: '10mi', name: '10 miles', tab: '10 miles', km: 10 * MILE_KM, from: min(48), to: min(138), goalStep: min(2) },
  { id: 'half', name: 'Half marathon', tab: 'Half', km: 21.0975, from: min(70), to: min(180), goalStep: min(5) },
  { id: 'marathon', name: 'Marathon', tab: 'Marathon', km: 42.195, from: min(150), to: min(360), goalStep: min(10) },
  { id: '50k', name: '50K', tab: '50K', km: 50, from: min(150), to: min(430), goalStep: min(10) },
]

export const distanceById = (id: DistanceId) => DISTANCES.find((d) => d.id === id)!

/**
 * Floating point leaves specks such as 1490.0000000000002, which must not round up to 1491. This is
 * far bigger than those, and far smaller than the least that any row is really over by.
 */
const DUST = 1e-7
const ceil = (x: number) => Math.ceil(x - DUST)
const floor = (x: number) => Math.floor(x + DUST)

/** Exact finish time, in seconds, for a row's pace or speed held over a distance. */
export const finishTime = ({ unit, value }: Spot, km: number) =>
  UNITS[unit].speed ? (36000 * km) / (value * UNITS[unit].km) : (value * km) / UNITS[unit].km

/** Seconds per km given as a pace in seconds, or as a speed, in the unit asked for. */
export const inUnit = (secondsPerKm: number, unit: Unit) =>
  UNITS[unit].speed ? 3600 / (secondsPerKm * UNITS[unit].km) : secondsPerKm * UNITS[unit].km

/** Finish times round up to the next whole second, however little they are over, as official road results do. */
export const roundUp = ceil

/** Paces you need round down to a tenth, so running the pace shown always meets the time. */
export const roundDownTenth = (seconds: number) => floor(seconds * 10) / 10

/** Speeds you need round up instead, for the same reason. */
export const roundUpSpeed = (speed: number, places: 1 | 2) => ceil(speed * 10 ** places) / 10 ** places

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

/** Text split so that the decimals can be dimmed. */
type Parts = [whole: string, fraction: string]

/** 6287.055 -> ["1:44:47", ".06"]. It rounds up as the table does, so the table always follows from it. */
export function exactFinish(seconds: number): Parts {
  const hundredths = ceil(seconds * 100)
  return [clock(hundredths / 100), `.${String(hundredths % 100).padStart(2, '0')}`]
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

/** A row's own figure, which is exact: "4:58" or "12.9". */
export const rowLabel = ({ unit, value }: Spot) => (UNITS[unit].speed ? (value / 10).toFixed(1) : clock(value))

/** A pace or speed to 0.01. A pace is the finish time for 1 km or 1 mile, so it rounds the same way. */
export function exactRate(secondsPerKm: number, unit: Unit): Parts {
  const rate = inUnit(secondsPerKm, unit)
  if (!UNITS[unit].speed) return exactFinish(rate)
  const [whole, fraction] = rate.toFixed(2).split('.')
  return [whole!, `.${fraction}`]
}

/** The pace or speed that a time needs, rounded so that running it always meets the time. */
export const neededRate = (secondsPerKm: number, unit: Unit) => {
  const rate = inUnit(secondsPerKm, unit)
  return UNITS[unit].speed ? roundUpSpeed(rate, 2).toFixed(2) : clockTenth(rate)
}

/** "4:58.6, rounded down", "12.06, rounded up", or "5:00.0 exactly" when there is nothing to round. */
export function neededNote(secondsPerKm: number, unit: Unit): string {
  const rate = inUnit(secondsPerKm, unit)
  const { speed } = UNITS[unit]
  const exact = Math.abs((speed ? roundUpSpeed(rate, 2) : roundDownTenth(rate)) - rate) < 1e-6
  return neededRate(secondsPerKm, unit) + (exact ? ' exactly' : speed ? ', rounded up' : ', rounded down')
}

export interface Row {
  value: number
  /** Finish time as shown, rounded up. */
  shown: number
  /** Round times that fall between this row and the next one. Speeds are far enough apart for two. */
  goals: number[]
}

/** The first and last rows for a distance, fastest first, wide enough to include both end times. */
export function rowRange(distance: Distance, unit: Unit): { first: number; last: number } {
  const { km, speed } = UNITS[unit]
  if (speed) {
    const tenths = (seconds: number) => (36000 * distance.km) / (seconds * km)
    return { first: ceil(tenths(distance.from)), last: floor(tenths(distance.to)) }
  }
  const pace = (seconds: number) => (seconds * km) / distance.km
  return { first: floor(pace(distance.from)), last: ceil(pace(distance.to)) }
}

export function buildRows(distance: Distance, unit: Unit): Row[] {
  const { first, last } = rowRange(distance, unit)
  const step = Math.sign(last - first)
  const shownAt = (value: number) => roundUp(finishTime({ unit, value }, distance.km))
  const rows: Row[] = []
  for (let value = first; value !== last + step; value += step) {
    const shown = shownAt(value)
    const next = shownAt(value + step)
    const goals = []
    for (let g = Math.ceil(shown / distance.goalStep) * distance.goalStep; g < next; g += distance.goalStep)
      if (g >= distance.from && g <= distance.to) goals.push(g)
    rows.push({ value, shown, goals })
  }
  return rows
}

export function isListed({ unit, value }: Spot, distance: Distance): boolean {
  const { first, last } = rowRange(distance, unit)
  return Number.isInteger(value) && value >= Math.min(first, last) && value <= Math.max(first, last)
}

/** The row closest to a spot in the unit on screen. In its own unit that is the spot itself. */
export function nearestRow(spot: Spot, unit: Unit, distance: Distance): number {
  if (spot.unit === unit) return spot.value
  const { first, last } = rowRange(distance, unit)
  const rate = inUnit(finishTime(spot, 1), unit)
  const value = Math.round(UNITS[unit].speed ? rate * 10 : rate)
  return Math.min(Math.max(first, last), Math.max(Math.min(first, last), value))
}
