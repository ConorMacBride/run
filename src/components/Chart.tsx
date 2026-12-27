import { memo, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  buildRows,
  clock,
  goalLabel,
  neededNote,
  rowLabel,
  UNITS,
  type Distance,
  type Row,
  type Unit,
} from '../lib/pace'
import type { Anchor } from '../lib/store'
import { Chevron } from './icons'
import { RowDetails } from './RowDetails'
import { useCentred } from './useCentred'

/** How far down the table a round time lands when you jump to it. */
const GOAL_LINE_AT = 0.4

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the table is: a row in the unit on screen, and how far down it sits. */
export type Position = Omit<Anchor, 'unit'>

/** A round time, and the row it comes after. */
interface Goal {
  time: number
  value: number
}

interface Props {
  distance: Distance
  unit: Unit
  others: readonly Distance[]
  open: number | null
  /** Read whenever the table has to be put back where it was. */
  getAnchor: () => Position | null
  /** Told what you are looking at each time that changes. */
  onAnchor: (at: Position) => void
  onOpen: (value: number | null) => void
}

export function Chart({ distance, unit, others, open, getAnchor, onAnchor, onOpen }: Props) {
  const rows = useMemo(() => buildRows(distance, unit), [distance, unit])
  const goals = useMemo<Goal[]>(() => rows.flatMap((r) => r.goals.map((time) => ({ time, value: r.value }))), [rows])
  const first = rows[0]!.value

  const scroller = useRef<HTMLElement>(null)
  const list = useRef<HTMLUListElement>(null)
  /** The row just tapped, to keep still. */
  const held = useRef<Position | null>(null)
  /** The round time jumped to, until you move by hand. */
  const jumpedTo = useRef<number | null>(null)
  /** Scroll position set by putting the table in place, so it is not mistaken for you scrolling. */
  const placedAt = useRef<number | null>(null)
  /** Size of the table when it was put in place. */
  const placedIn = useRef('')
  const [goal, setGoal] = useState<number | null>(null)
  const [tabStop, setTabStop] = useState(open ?? first)

  const top = () => scroller.current!.getBoundingClientRect().top
  const size = () => `${scroller.current!.clientWidth} by ${scroller.current!.clientHeight}`
  // Values are consecutive, rising for paces and falling for speeds.
  const indexOf = (value: number) => Math.abs(value - first)
  const rowAt = (value: number) => list.current!.children[indexOf(value)] as HTMLElement
  const yOf = (value: number) => rowAt(value).getBoundingClientRect().top - top()
  /** Whether a row is on screen, or at least its top. */
  const inView = (value: number) => {
    const y = yOf(value)
    return y >= 0 && y < scroller.current!.clientHeight
  }
  const lineOf = (goal: Goal) => rowAt(goal.value).querySelector<HTMLElement>(`[data-goal="${goal.time}"]`)!

  /** Scrolls until a row sits at a height. */
  const hold = (value: number, y: number) => {
    scroller.current!.scrollTop += yOf(value) - y
  }
  const holdLine = (goal: Goal) => {
    const el = scroller.current!
    el.scrollTop += lineOf(goal).getBoundingClientRect().top - top() - el.clientHeight * GOAL_LINE_AT
  }

  /** The first row that reaches below a point this far down the table. */
  const rowBelow = (y: number) => {
    let [lo, hi] = [0, rows.length - 1]
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (rowAt(rows[mid]!.value).getBoundingClientRect().bottom - top() > y) hi = mid
      else lo = mid + 1
    }
    return rows[lo]!
  }
  const topRow = () => rowBelow(0.5).value
  const middleRow = () => rowBelow(scroller.current!.clientHeight * GOAL_LINE_AT)

  /** Notes what you are looking at: the open row while it is on screen, else the row where a jump would land. */
  const noteAnchor = () => {
    const value = open !== null && inView(open) ? open : middleRow().value
    placedAt.current = null
    onAnchor({ value, y: yOf(value), height: scroller.current!.clientHeight, goal: jumpedTo.current ?? undefined })
  }

  /** Where a row goes in a table that may not be as tall as when you left it, as when you turn the phone. */
  const heightFor = ({ value, y, height: before }: Position) => {
    const { clientHeight } = scroller.current!
    if (before === undefined || before === clientHeight) return y
    // The middle of the screen stays the middle.
    if (value !== open || y < 0) return y + (clientHeight - before) * GOAL_LINE_AT
    // An open row stays put. If that is now off the screen, it comes up as far as its details need.
    const lane = rowAt(value)
    const fits = y + (lane.firstElementChild as HTMLElement).offsetHeight <= clientHeight
    return fits ? y : Math.max(0, Math.min(y, clientHeight - lane.offsetHeight))
  }

  /** Puts the table back where you left it. */
  const place = () => {
    const at = getAnchor()
    const jumped = goals.find((g) => g.time === at?.goal)
    jumpedTo.current = jumped?.time ?? null
    if (jumped) holdLine(jumped)
    else if (at) hold(at.value, heightFor(at))
    else scroller.current!.scrollTop = 0
    placedAt.current = scroller.current!.scrollTop
    placedIn.current = size()
  }

  /** Marks the time you jumped to, or else the nearest one to where a jump would land. */
  const markTime = () => {
    const { shown } = middleRow()
    const gap = (g: Goal) => Math.abs(g.time - shown)
    setGoal(jumpedTo.current ?? goals.reduce((best, g) => (gap(g) < gap(best) ? g : best)).time)
  }

  const onTable = useEffectEvent(() => {
    place()
    markTime()
    setTabStop(open !== null && inView(open) ? open : topRow())
  })
  useLayoutEffect(onTable, [rows])

  // Keep the tapped row still while another one above it closes, then make room for its details.
  const onToggled = useEffectEvent(() => {
    if (!held.current) return
    const { value, y } = held.current
    held.current = null
    hold(value, y)
    if (open === value) {
      const el = scroller.current!
      const overflow = rowAt(value).getBoundingClientRect().bottom - top() - el.clientHeight
      // A row half hidden at the top comes down into view. Otherwise move up only as far as needed.
      const room = y < 0 ? y : Math.max(0, Math.min(overflow, y))
      // Not scrollBy: while still moving from the last tap, Safari adds it to a place further on than it says it is.
      if (room !== 0) el.scrollTo({ top: el.scrollTop + room, behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
    // The rows below have moved, even if nothing scrolled.
    noteAnchor()
    markTime()
  })
  useLayoutEffect(onToggled, [open])

  const onScrolled = useEffectEvent(() => {
    // Turning the phone near the end of the table makes the browser scroll it, before it says the size has changed.
    if (placedIn.current !== size()) place()
    else if (placedAt.current === null || Math.abs(scroller.current!.scrollTop - placedAt.current) >= 1) noteAnchor()
    markTime()
  })
  // The Tab key goes to the last row you used while you can see it, and otherwise to the first one you can.
  const onSettled = useEffectEvent(() => {
    if (!inView(tabStop) && !list.current!.contains(document.activeElement)) setTabStop(topRow())
  })
  // The browser only keeps the scroll position, which is not the same place once the rows wrap differently.
  const onReshaped = useEffectEvent(() => {
    place()
    markTime()
  })

  useEffect(() => {
    const el = scroller.current!
    let frame = 0
    let settle = 0
    const onScroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        onScrolled()
        clearTimeout(settle)
        settle = window.setTimeout(onSettled, 150)
      })
    }
    const release = () => {
      jumpedTo.current = null
    }
    const reshaped = () => onReshaped()
    el.addEventListener('scroll', onScroll, { passive: true })
    const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    for (const type of inputs) el.addEventListener(type, release, { passive: true })
    const resized = new ResizeObserver(reshaped)
    resized.observe(el)
    // The table is first put in place before the app's font has arrived. Safari has no event for when it does.
    document.fonts.ready.then(() => el.isConnected && reshaped())
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(settle)
      el.removeEventListener('scroll', onScroll)
      for (const type of inputs) el.removeEventListener(type, release)
      resized.disconnect()
    }
  }, [])

  const toggle = (value: number) => {
    jumpedTo.current = null
    held.current = { value, y: yOf(value) }
    setTabStop(value)
    onOpen(value === open ? null : value)
  }
  // Rows are memoised, so they get one handler that never changes.
  const latestToggle = useRef(toggle)
  useLayoutEffect(() => {
    latestToggle.current = toggle
  })
  const onToggle = useCallback((value: number) => latestToggle.current(value), [])

  const jump = (goal: Goal) => {
    jumpedTo.current = goal.time
    holdLine(goal)
    noteAnchor()
    markTime()
    setTabStop(goal.value)
    if (!reducedMotion())
      lineOf(goal).animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
        duration: 420,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const page = Math.max(1, Math.floor(scroller.current!.clientHeight / e.currentTarget.querySelector<HTMLElement>('.row')!.offsetHeight) - 1)
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -Infinity, End: Infinity }[e.key]
    if (step === undefined || !(e.target instanceof HTMLElement) || !e.target.matches('.row')) return
    e.preventDefault()
    const next = rows[Math.min(rows.length - 1, Math.max(0, indexOf(tabStop) + step))]!.value
    setTabStop(next)
    rowAt(next).querySelector<HTMLElement>('.row')!.focus()
  }

  return (
    <>
      <div className="columns">
        <span>Finish, rounded up</span>
        <span>{UNITS[unit].speed ? `Exact speed in ${UNITS[unit].name}` : `Exact pace ${UNITS[unit].name}`}</span>
      </div>
      <main ref={scroller} aria-label={`${distance.name} ${UNITS[unit].speed ? 'speeds' : 'paces'}`}>
        <ul ref={list} onKeyDown={onKeyDown}>
          {rows.map((row) => (
            <Lane
              key={row.value}
              row={row}
              distance={distance}
              unit={unit}
              others={row.value === open ? others : null}
              tabbable={row.value === tabStop}
              onToggle={onToggle}
            />
          ))}
        </ul>
      </main>
      <JumpStrip distance={distance} goals={goals} current={goal} onJump={jump} />
    </>
  )
}

interface LaneProps {
  row: Row
  distance: Distance
  unit: Unit
  /** The distances to compare with when this row is open, else null. */
  others: readonly Distance[] | null
  tabbable: boolean
  onToggle: (value: number) => void
}

const Lane = memo(function Lane({ row, distance, unit, others, tabbable, onToggle }: LaneProps) {
  const id = `details-${row.value}`
  return (
    <li>
      <button
        type="button"
        className="row"
        aria-expanded={others !== null}
        aria-controls={others ? id : undefined}
        tabIndex={tabbable ? 0 : -1}
        onClick={() => onToggle(row.value)}
      >
        <span className="finish">{clock(row.shown)}</span>
        <span className="pace">
          {rowLabel({ unit, value: row.value })}
          <span className="visually-hidden"> {UNITS[unit].name}</span>
        </span>
        <Chevron />
      </button>
      {others && <RowDetails id={id} value={row.value} unit={unit} distance={distance} others={others} />}
      {row.goals.map((goal) => (
        <div className="goal-line" key={goal} data-goal={goal}>
          <b>{clock(goal)}</b>
          <span>needs {neededNote(goal / distance.km, unit)}</span>
        </div>
      ))}
    </li>
  )
})

interface JumpStripProps {
  distance: Distance
  goals: readonly Goal[]
  current: number | null
  onJump: (goal: Goal) => void
}

function JumpStrip({ distance, goals, current, onJump }: JumpStripProps) {
  const strip = useRef<HTMLDivElement>(null)
  useCentred(strip, [current, goals])

  return (
    <div className="jump" role="group" aria-label="Jump to a finish time" ref={strip}>
      {goals.map((g) => (
        <button
          type="button"
          key={g.time}
          aria-current={g.time === current || undefined}
          onClick={() => onJump(g)}
        >
          {goalLabel(g.time, distance)}
        </button>
      ))}
    </div>
  )
}
