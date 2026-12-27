import type { ReactNode } from 'react'
import {
  clock,
  exactFinish,
  exactRate,
  finishTime,
  inUnit,
  neededRate,
  riegel,
  RIEGEL_LIMIT,
  roundUp,
  roundUpSpeed,
  UNITS,
  type Distance,
  type Unit,
} from '../lib/pace'
import { ShareRow } from './ShareRow'

const Exact = ({ parts: [whole, fraction] }: { parts: [string, string] }) => (
  <>
    {whole}
    <small>{fraction}</small>
  </>
)

const Figures = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    {children}
  </div>
)

interface Props {
  id: string
  value: number
  unit: Unit
  distance: Distance
  others: readonly Distance[]
}

export function RowDetails({ id, value, unit, distance, others }: Props) {
  const spot = { unit, value }
  const secondsPerKm = finishTime(spot, 1)
  const finish = finishTime(spot, distance.km)
  const shown = clock(roundUp(finish))
  const alreadyWhole = exactFinish(finish)[1] === '.00'
  const { km, speed, label } = UNITS[unit]

  // The unit on screen comes first, then the same measure in the other one.
  const ownFirst = (units: readonly [Unit, Unit]) => (UNITS[units[0]].km === km ? units : [units[1], units[0]])
  const rates = (name: string, units: readonly [Unit, Unit]) => (
    <Figures key={name} name={name}>
      {ownFirst(units).map((u) => (
        <dd key={u}>
          <Exact parts={exactRate(secondsPerKm, u)} />
          <span className="per">{UNITS[u].label}</span>
        </dd>
      ))}
    </Figures>
  )
  const paces = rates('Exact pace', ['km', 'mi'])
  const speeds = rates('Exact speed', ['kmh', 'mph'])
  const treadmill = ownFirst(['kmh', 'mph']).map(
    (u) => `${roundUpSpeed(inUnit(secondsPerKm, u), 1).toFixed(1)} ${UNITS[u].name}`,
  )

  const estimates = others.map((d) => ({ distance: d, seconds: riegel(finish, distance.km, d.km) }))
  const upToMarathon = distance.km < 42 && others.some((d) => d.id === 'marathon')
  const pastLimit = finish > RIEGEL_LIMIT || estimates.some((e) => e.seconds > RIEGEL_LIMIT)

  return (
    <div className="details" id={id}>
      <dl>
        <Figures name="Exact finish">
          <dd>
            <Exact parts={exactFinish(finish)} />
            <span className="per" />
          </dd>
        </Figures>
        {speed ? [speeds, paces] : [paces, speeds]}
      </dl>
      <p>
        Exact figures are to 0.01. The table shows {shown},{' '}
        {alreadyWhole ? 'with nothing to round.' : 'as finish times round up to the next second.'}
      </p>
      <p>
        For a treadmill, round up: {treadmill.join(' or ')}.
      </p>

      {others.length === 0 ? (
        <p>
          <a href="#settings">Turn on more distances</a> to compare this run with them.
        </p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">Distance</th>
                <th scope="col">At this {speed ? 'speed' : 'pace'}</th>
                <th scope="col">PB estimate</th>
              </tr>
            </thead>
            <tbody>
              {estimates.map(({ distance: d, seconds }) => (
                <tr key={d.id}>
                  <th scope="row">{d.name}</th>
                  <td>
                    <Exact parts={exactFinish(finishTime(spot, d.km))} />
                  </td>
                  <td>
                    {clock(roundUp(seconds))}
                    <span>
                      {neededRate(seconds / d.km, unit)} {label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            PB estimates use Riegel’s formula, with times rounded up to the second and{' '}
            {speed ? 'speeds up to the next 0.01' : 'paces down to a tenth'}.
            {upToMarathon && ' For the marathon they are often too fast.'}
            {pastLimit && ' The formula was made for runs of up to 3 h 50 min.'}
          </p>
        </>
      )}
      {/* The key clears "Link copied" when this turns into another distance's row. */}
      <ShareRow key={`${distance.id} ${unit}`} distance={distance} spot={spot} shown={shown} />
    </div>
  )
}
