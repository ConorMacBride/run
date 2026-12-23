import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Chart, type ChartHandle } from './components/Chart'
import { Chevron, Sliders } from './components/icons'
import { Settings } from './components/Settings'
import { DISTANCES, distanceById, type DistanceId, type Unit } from './lib/pace'
import {
  load,
  nearestEnabled,
  save,
  switchUnit,
  type Anchor,
  type Place,
  type Saved,
  type UnitSwitch,
} from './lib/store'

const NOWHERE: Place = { open: null, anchor: null }
const UNITS: { unit: Unit; label: string }[] = [
  { unit: 'km', label: 'min/km' },
  { unit: 'mi', label: 'min/mi' },
]

/** The settings page is a hash route, so the phone's own back button leaves it. */
function useSettingsRoute() {
  const [showing, setShowing] = useState(location.hash === '#settings')
  const openedHere = useRef(false)
  useEffect(() => {
    const onChange = () => {
      const settings = location.hash === '#settings'
      openedHere.current = settings
      setShowing(settings)
    }
    addEventListener('hashchange', onChange)
    return () => removeEventListener('hashchange', onChange)
  }, [])
  const back = () => {
    if (openedHere.current) return history.back()
    history.replaceState(null, '', location.pathname + location.search)
    setShowing(false)
  }
  return { showing, back }
}

export function App() {
  const [saved, setSaved] = useState(load)
  const { showing: inSettings, back } = useSettingsRoute()
  const { unit, enabled, places } = saved
  const distance = distanceById(saved.distance)
  const others = useMemo(
    () => DISTANCES.filter((d) => enabled.includes(d.id) && d.id !== saved.distance),
    [enabled, saved.distance],
  )

  // Scroll positions change on every frame, so they live outside React state.
  // A distance is only in here once you have scrolled it since the last unit switch.
  const anchors = useRef<Partial<Record<DistanceId, Anchor>>>({})
  const chart = useRef<ChartHandle>(null)
  const latest = useRef(saved)
  const timer = useRef(0)

  const store = useCallback(() => {
    clearTimeout(timer.current)
    const { places: known, ...rest } = latest.current
    const merged: Saved['places'] = { ...known }
    for (const d of DISTANCES) {
      const anchor = anchors.current[d.id]
      if (anchor) merged[d.id] = { ...(known[d.id] ?? NOWHERE), anchor }
    }
    save({ ...rest, places: merged })
  }, [])

  useLayoutEffect(() => {
    latest.current = saved
    store()
  }, [saved, store])

  useEffect(() => {
    // Phones can discard a page without closing it, so save as soon as it is hidden.
    addEventListener('pagehide', store)
    document.addEventListener('visibilitychange', store)
    return () => {
      removeEventListener('pagehide', store)
      document.removeEventListener('visibilitychange', store)
    }
  }, [store])

  useEffect(() => {
    document.title = inSettings ? 'Settings, pace chart' : `${distance.name} pace chart`
  }, [distance, inSettings])

  const settingsLink = useRef<HTMLAnchorElement>(null)
  const wasInSettings = useRef(inSettings)
  useEffect(() => {
    if (wasInSettings.current && !inSettings) settingsLink.current?.focus()
    wasInSettings.current = inSettings
  }, [inSettings])

  const onAnchor = useCallback((anchor: Anchor) => {
    anchors.current[latest.current.distance] = anchor
    clearTimeout(timer.current)
    timer.current = window.setTimeout(store, 200)
  }, [store])
  const getAnchor = () => anchors.current[saved.distance] ?? places[saved.distance]?.anchor ?? null

  const onOpen = useCallback((open: number | null) => {
    setSaved((s) => ({ ...s, places: { ...s.places, [s.distance]: { ...(s.places[s.distance] ?? NOWHERE), open } } }))
  }, [])

  const lastSwitch = useRef<UnitSwitch | null>(null)
  const changeUnit = (next: Unit) => {
    if (next === unit) return
    const moved = (id: DistanceId) => anchors.current[id] !== undefined
    const current: Saved['places'] = { ...places }
    for (const d of DISTANCES) {
      const anchor = d.id === distance.id ? chart.current?.capture() : anchors.current[d.id]
      if (anchor) current[d.id] = { ...(places[d.id] ?? NOWHERE), anchor }
    }
    lastSwitch.current = switchUnit(current, unit, next, lastSwitch.current, moved)
    anchors.current = {}
    setSaved({ ...saved, unit: next, places: lastSwitch.current.after })
  }

  const toggleDistance = (id: DistanceId) => {
    const next = DISTANCES.map((d) => d.id).filter((d) => (d === id ? !enabled.includes(d) : enabled.includes(d)))
    if (next.length === 0) return
    setSaved({
      ...saved,
      enabled: next,
      distance: next.includes(saved.distance) ? saved.distance : nearestEnabled(saved.distance, next),
    })
  }

  if (inSettings) {
    return (
      <div className="app">
        <Settings enabled={enabled} onToggle={toggleDistance} onBack={back} />
      </div>
    )
  }

  return (
    <div className="app">
      <header>
        <h1>{distance.name}</h1>
        <div className="units" role="group" aria-label="Pace unit">
          {UNITS.map((u) => (
            <button type="button" key={u.unit} aria-pressed={u.unit === unit} onClick={() => changeUnit(u.unit)}>
              {u.label}
            </button>
          ))}
        </div>
        <a ref={settingsLink} className="icon-button" href="#settings" aria-label="Settings">
          <Sliders />
        </a>
      </header>
      <Chart
        ref={chart}
        distance={distance}
        unit={unit}
        others={others}
        open={places[distance.id]?.open ?? null}
        getAnchor={getAnchor}
        onAnchor={onAnchor}
        onOpen={onOpen}
      />
      {enabled.length > 1 && (
        <DistanceTabs
          enabled={enabled}
          current={distance.id}
          onSelect={(id) => setSaved({ ...saved, distance: id })}
        />
      )}
    </div>
  )
}

interface TabsProps {
  enabled: readonly DistanceId[]
  current: DistanceId
  onSelect: (id: DistanceId) => void
}

function DistanceTabs({ enabled, current, onSelect }: TabsProps) {
  const nav = useRef<HTMLElement>(null)
  const [more, setMore] = useState({ before: false, after: false })

  useLayoutEffect(() => {
    const el = nav.current!
    const tab = el.querySelector<HTMLElement>('[aria-current]')
    if (tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2
  }, [current])

  // Marks whichever edge has more tabs beyond it.
  useLayoutEffect(() => {
    const el = nav.current!
    const mark = () => {
      const before = el.scrollLeft > 1
      const after = el.scrollLeft < el.scrollWidth - el.clientWidth - 1
      setMore((was) => (was.before === before && was.after === after ? was : { before, after }))
    }
    mark()
    el.addEventListener('scroll', mark, { passive: true })
    const resized = new ResizeObserver(mark)
    resized.observe(el)
    return () => {
      el.removeEventListener('scroll', mark)
      resized.disconnect()
    }
  }, [enabled])

  return (
    <div className="tabs" data-before={more.before || undefined} data-after={more.after || undefined}>
      <nav aria-label="Distance" ref={nav}>
        {DISTANCES.filter((d) => enabled.includes(d.id)).map((d) => (
          <button
            type="button"
            key={d.id}
            aria-current={d.id === current ? 'page' : undefined}
            aria-label={d.name}
            onClick={() => onSelect(d.id)}
          >
            {d.tab}
          </button>
        ))}
      </nav>
      <Chevron />
      <Chevron />
    </div>
  )
}
