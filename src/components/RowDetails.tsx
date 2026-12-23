import {
  clock,
  clockTenth,
  exactParts,
  finishTime,
  riegel,
  RIEGEL_LIMIT,
  roundUp,
  UNIT_KM,
  UNIT_NAME,
  type Distance,
  type Unit,
} from '../lib/pace'

const Exact = ({ seconds }: { seconds: number }) => {
  const [whole, fraction] = exactParts(seconds)
  return (
    <>
      {whole}
      <small>{fraction}</small>
    </>
  )
}

interface Props {
  id: string
  pace: number
  unit: Unit
  distance: Distance
  others: readonly Distance[]
}

export function RowDetails({ id, pace, unit, distance, others }: Props) {
  const finish = finishTime(pace, unit, distance.km)
  const shown = clock(roundUp(finish))
  const alreadyWhole = exactParts(finish)[1] === '.00'
  const paces = (unit === 'km' ? (['km', 'mi'] as const) : (['mi', 'km'] as const)).map((u) => ({
    unit: u,
    seconds: (pace * UNIT_KM[u]) / UNIT_KM[unit],
  }))
  const estimates = others.map((d) => ({ distance: d, seconds: riegel(finish, distance.km, d.km) }))
  const upToMarathon = distance.km < 42 && others.some((d) => d.id === 'marathon')
  const pastLimit = finish > RIEGEL_LIMIT || estimates.some((e) => e.seconds > RIEGEL_LIMIT)

  return (
    <div className="details" id={id}>
      <dl>
        <div>
          <dt>Exact finish</dt>
          <dd>
            <Exact seconds={finish} />
            <span className="per" />
          </dd>
        </div>
        <div>
          <dt>Exact pace</dt>
          {paces.map((p) => (
            <dd key={p.unit}>
              <Exact seconds={p.seconds} />
              <span className="per">{UNIT_NAME[p.unit]}</span>
            </dd>
          ))}
        </div>
      </dl>
      <p>
        Exact figures are to 0.01 sec. The table shows {shown},{' '}
        {alreadyWhole ? 'with nothing to round.' : 'as finish times round up to the next second.'}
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
                <th scope="col">At this pace</th>
                <th scope="col">PB estimate</th>
              </tr>
            </thead>
            <tbody>
              {estimates.map(({ distance: d, seconds }) => (
                <tr key={d.id}>
                  <th scope="row">{d.name}</th>
                  <td>
                    <Exact seconds={finishTime(pace, unit, d.km)} />
                  </td>
                  <td>
                    {clock(roundUp(seconds))}
                    <span>
                      {clockTenth((seconds * UNIT_KM[unit]) / d.km)} {UNIT_NAME[unit]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            PB estimates use Riegel’s formula, with times rounded up to the second and paces down to a tenth.
            {upToMarathon && ' For the marathon they are often too fast.'}
            {pastLimit && ' The formula was made for runs of up to 3 h 50 min.'}
          </p>
        </>
      )}
    </div>
  )
}
