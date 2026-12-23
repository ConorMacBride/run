import { useEffect, useRef } from 'react'
import { DISTANCES, type DistanceId } from '../lib/pace'
import { Back } from './icons'

interface Props {
  enabled: readonly DistanceId[]
  onToggle: (id: DistanceId) => void
  onBack: () => void
}

export function Settings({ enabled, onToggle, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <>
      <header className="settings-header">
        <button type="button" className="icon-button" onClick={onBack} aria-label="Back to the chart">
          <Back />
        </button>
        <h1 ref={heading} tabIndex={-1}>
          Settings
        </h1>
      </header>
      <main className="settings">
        <h2 id="distances">Distances</h2>
        <p>Choose which ones appear as tabs and in the comparisons. At least one stays on.</p>
        <ul aria-labelledby="distances">
          {DISTANCES.map((d) => {
            const on = enabled.includes(d.id)
            return (
              <li key={d.id}>
                <label>
                  {d.name}
                  <input
                    type="checkbox"
                    role="switch"
                    checked={on}
                    disabled={on && enabled.length === 1}
                    onChange={() => onToggle(d.id)}
                  />
                </label>
              </li>
            )
          })}
        </ul>
      </main>
    </>
  )
}
