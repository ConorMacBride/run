import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Chart, type ChartHandle, type Position } from './components/Chart'
import { Chevron, Sliders } from './components/icons'
import { Settings } from './components/Settings'
import { followLink, parseLink } from './lib/link'
import { DISTANCES, distanceById, nearestRow, UNIT_IDS, UNITS, type DistanceId } from './lib/pace'
import { load, nearestEnabled, save, type Anchor, type Place, type Saved } from './lib/store'

const NOWHERE: Place = { open: null, anchor: null }

/** Opens on the linked row if the address has one, and otherwise where you left off. */
function start(): Saved {
  const link = parseLink(location.hash)
  return link ? followLink(load(), link) : load()
}

/** Without its #, a refresh keeps what you have done since instead of going back to the link. */
const clearHash = () => history.replaceState(history.state, '', location.pathname + location.search)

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
    clearHash()
    setShowing(false)
  }
  return { showing, back }
}

export function App() {
  const [saved, setSaved] = useState(start)
  const { showing: inSettings, back } = useSettingsRoute()
  const { unit, enabled, places } = saved
  const distance = distanceById(saved.distance)
  const others = useMemo(
    () => DISTANCES.filter((d) => enabled.includes(d.id) && d.id !== saved.distance),
    [enabled, saved.distance],
  )

  // Scroll positions change on every frame, so they live outside React state.
  // A distance is only in here once you have moved in it.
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

  // A link can also arrive while the app is open. The new key puts the table in its place.
  const [arrivals, setArrivals] = useState(0)
  useEffect(() => {
    const arrive = () => {
      const link = parseLink(location.hash)
      if (!link) return
      clearHash()
      delete anchors.current[link.distance]
      setSaved((s) => followLink(s, link))
      setArrivals((n) => n + 1)
    }
    if (parseLink(location.hash)) clearHash()
    addEventListener('hashchange', arrive)
    return () => removeEventListener('hashchange', arrive)
  }, [])

  const onAnchor = useCallback((at: Position) => {
    anchors.current[latest.current.distance] = { unit: latest.current.unit, ...at }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(store, 200)
  }, [store])
  const place = places[distance.id] ?? NOWHERE
  const open = place.open && nearestRow(place.open, unit, distance)
  const getAnchor = () => {
    const anchor = anchors.current[distance.id] ?? place.anchor
    return anchor && { value: nearestRow(anchor, unit, distance), y: anchor.y }
  }

  const onOpen = useCallback((value: number | null) => {
    setSaved((s) => {
      const spot = value === null ? null : { unit: s.unit, value }
      return { ...s, places: { ...s.places, [s.distance]: { ...(s.places[s.distance] ?? NOWHERE), open: spot } } }
    })
  }, [])

  /** Changes the table, first noting which row to hold still when this one is next shown. */
  const show = (change: Partial<Pick<Saved, 'unit' | 'distance'>>) => {
    const at = chart.current?.capture()
    if (at) {
      const spot = at.value === open && place.open ? place.open : { unit, value: at.value }
      anchors.current[distance.id] = { ...spot, y: at.y }
    }
    setSaved({ ...saved, ...change })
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
        <div className="tools">
          <div className="units" role="group" aria-label="Unit">
            {UNIT_IDS.map((u) => (
              <button
                type="button"
                key={u}
                aria-pressed={u === unit}
                aria-label={UNITS[u].speed ? undefined : `min${UNITS[u].label}`}
                onClick={() => show({ unit: u })}
              >
                {UNITS[u].label}
              </button>
            ))}
          </div>
          <a ref={settingsLink} className="icon-button" href="#settings" aria-label="Settings">
            <Sliders />
          </a>
        </div>
      </header>
      <Chart
        key={arrivals}
        ref={chart}
        distance={distance}
        unit={unit}
        others={others}
        open={open}
        getAnchor={getAnchor}
        onAnchor={onAnchor}
        onOpen={onOpen}
      />
      {enabled.length > 1 && (
        <DistanceTabs
          enabled={enabled}
          current={distance.id}
          onSelect={(id) => show({ distance: id })}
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
