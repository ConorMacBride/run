import type { DistanceId, Spot, Unit } from '../pace'

/**
 * Works every figure out again for the tests, as exact fractions of whole numbers. It takes nothing from
 * the app except the names of units and distances, so a mistake there is not repeated here.
 */

/** Lengths in millimetres, which are all whole. A mile is 1,609.344 m by definition. */
const LENGTH: Record<DistanceId, bigint> = {
  '1mi': 1_609_344n,
  '3k': 3_000_000n,
  '5k': 5_000_000n,
  '10k': 10_000_000n,
  '15k': 15_000_000n,
  '10mi': 16_093_440n,
  half: 21_097_500n,
  marathon: 42_195_000n,
  '50k': 50_000_000n,
}
const PER: Record<Unit, bigint> = { km: 1_000_000n, mi: 1_609_344n, kmh: 1_000_000n, mph: 1_609_344n }
const isSpeed = (unit: Unit) => unit === 'kmh' || unit === 'mph'

type Fraction = readonly [top: bigint, bottom: bigint]
const down = ([a, b]: Fraction) => a / b
const up = ([a, b]: Fraction) => (a + b - 1n) / b
const nearest = ([a, b]: Fraction) => (2n * a + b) / (2n * b)
const times = ([a, b]: Fraction, n: bigint): Fraction => [a * n, b]

/** Seconds per millimetre. A speed's value is in tenths, so 3,600 seconds an hour becomes 36,000. */
const slowness = ({ unit, value }: Spot): Fraction =>
  isSpeed(unit) ? [36_000n, BigInt(value) * PER[unit]] : [BigInt(value), PER[unit]]

const seconds = (spot: Spot, id: DistanceId) => times(slowness(spot), LENGTH[id])

function clock(s: bigint) {
  const two = (n: bigint) => String(n).padStart(2, '0')
  const [h, m] = [s / 3600n, (s / 60n) % 60n]
  return h > 0n ? `${h}:${two(m)}:${two(s % 60n)}` : `${m}:${two(s % 60n)}`
}
const decimal = (hundredths: bigint) => `.${String(hundredths % 100n).padStart(2, '0')}`

/** "1:44:48": the next whole second. */
export const finish = (spot: Spot, id: DistanceId) => clock(up(seconds(spot, id)))

/** "1:44:47.06": the next hundredth. */
export function exactFinish(spot: Spot, id: DistanceId) {
  const hundredths = up(times(seconds(spot, id), 100n))
  return clock(hundredths / 100n) + decimal(hundredths)
}

export function meets(spot: Spot, id: DistanceId, goal: number) {
  const [a, b] = seconds(spot, id)
  return a <= BigInt(goal) * b
}

/** A row's pace or speed in any unit, times 100. */
function rateOf(spot: Spot, unit: Unit): Fraction {
  const [a, b] = slowness(spot)
  return isSpeed(unit) ? [360_000n * b, a * PER[unit]] : [100n * a * PER[unit], b]
}

/** "8:00.42" or "12.86": a pace to the next hundredth, as other times are, and a speed to the nearest. */
export function rate(spot: Spot, unit: Unit) {
  const hundredths = (isSpeed(unit) ? nearest : up)(rateOf(spot, unit))
  return (isSpeed(unit) ? String(hundredths / 100n) : clock(hundredths / 100n)) + decimal(hundredths)
}

/** "12.9": the next tenth. */
export function treadmill(spot: Spot, unit: 'kmh' | 'mph') {
  const [a, b] = rateOf(spot, unit)
  const tenths = up([a, b * 10n])
  return `${tenths / 10n}.${tenths % 10n}`
}

/** What a finish time needs, as goal lines say it: "4:58.6, rounded down", "12.06, rounded up" or "5:00.0 exactly". */
export function needed(goal: number, id: DistanceId, unit: Unit) {
  if (isSpeed(unit)) {
    const speed: Fraction = [360_000n * LENGTH[id], BigInt(goal) * PER[unit]]
    return `${up(speed) / 100n}${decimal(up(speed))}${speed[0] % speed[1] === 0n ? ' exactly' : ', rounded up'}`
  }
  const pace: Fraction = [10n * BigInt(goal) * PER[unit], LENGTH[id]]
  return `${clock(down(pace) / 10n)}.${down(pace) % 10n}${pace[0] % pace[1] === 0n ? ' exactly' : ', rounded down'}`
}

/** Riegel's formula, worked out with logarithms: the time it gives, and the pace or speed that needs. */
export function estimate(spot: Spot, from: DistanceId, to: DistanceId, unit: Unit) {
  const [a, b] = seconds(spot, from)
  const time = Math.exp(Math.log(Number(a) / Number(b)) + 1.06 * Math.log(Number(LENGTH[to]) / Number(LENGTH[from])))
  const units = Number(LENGTH[to]) / Number(PER[unit])
  const tenths = BigInt(Math.floor((10 * time) / units))
  return {
    time: clock(BigInt(Math.ceil(time))),
    needs: isSpeed(unit) ? (Math.ceil((360_000 * units) / time) / 100).toFixed(2) : `${clock(tenths / 10n)}.${tenths % 10n}`,
  }
}
