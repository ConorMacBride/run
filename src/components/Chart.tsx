import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, Ref } from 'react'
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
import { Chevron } from './icons'
import { RowDetails } from './RowDetails'

/** How far down the table a round time lands when you jump to it. */
const GOAL_LINE_AT = 0.4

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A row of the table on screen, and how far its top edge sits below the top of the table. */
export interface Position {
  value: number
  y: number
}

export interface ChartHandle {
  /**
   * The row to hold still while the table changes: the open one if you can see it, else the top one.
   * Null if you have not moved since the table was put in place, so what it was placed by still holds.
   */
  capture(): Position | null
}

interface Props {
  ref: Ref<ChartHandle>
  distance: Distance
  unit: Unit
  others: readonly Distance[]
  open: number | null
  /** Read when a table first appears, to put you back where you were. */
  getAnchor: () => Position | null
  onAnchor: (at: Position) => void
  onOpen: (value: number | null) => void
}

export function Chart({ ref, distance, unit, others, open, getAnchor, onAnchor, onOpen }: Props) {
  const rows = useMemo(() => buildRows(distance, unit), [distance, unit])
  const goals = useMemo(() => rows.flatMap((r) => r.goals.map((time) => ({ time, value: r.value }))), [rows])
  const first = rows[0]!.value

  const scroller = useRef<HTMLElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const held = useRef<Position | null>(null)
  const jumpedTo = useRef<number | null>(null)
  /** Scroll position set by restoring a place, so it is not mistaken for you scrolling. */
  const restoredTo = useRef<number | null>(null)
  const [goal, setGoal] = useState<number | null>(null)
  const [tabStop, setTabStop] = useState(open ?? first)

  const top = () => scroller.current!.getBoundingClientRect().top
  // Values are consecutive, rising for paces and falling for speeds.
  const rowAt = useCallback((value: number) => list.current!.children[Math.abs(value - first)] as HTMLElement, [first])
  const yOf = useCallback((value: number) => rowAt(value).getBoundingClientRect().top - top(), [rowAt])
  const hold = useCallback(
    (at: Position) => {
      scroller.current!.scrollTop += yOf(at.value) - at.y
    },
    [yOf],
  )
  const lineOf = useCallback(
    (goal: { time: number; value: number }) => rowAt(goal.value).querySelector<HTMLElement>(`[data-goal="${goal.time}"]`)!,
    [rowAt],
  )

  const topRow = useCallback((): Position => {
    let [lo, hi] = [0, rows.length - 1]
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (rowAt(rows[mid]!.value).getBoundingClientRect().bottom - top() > 0.5) hi = mid
      else lo = mid + 1
    }
    const { value } = rows[lo]!
    return { value, y: yOf(value) }
  }, [rowAt, rows, yOf])

  useImperativeHandle(ref, () => ({
    capture() {
      const moved = restoredTo.current === null
      if (open !== null && (moved || getAnchor()?.value !== open)) {
        const y = yOf(open)
        if (y >= 0 && y < scroller.current!.clientHeight) return { value: open, y }
      }
      return moved ? topRow() : null
    },
  }))

  /** Marks the round time nearest to where a jump would put it. */
  const findGoal = useCallback(() => {
    if (jumpedTo.current !== null) return setGoal(jumpedTo.current)
    const target = scroller.current!.clientHeight * GOAL_LINE_AT
    const lineY = (i: number) => lineOf(goals[i]!).getBoundingClientRect().top - top()
    let [lo, hi] = [0, goals.length - 1]
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (lineY(mid) >= target) hi = mid
      else lo = mid + 1
    }
    const before = lo > 0 && target - lineY(lo - 1) < lineY(lo) - target
    setGoal(goals[before ? lo - 1 : lo]!.time)
  }, [goals, lineOf])

  // Put a table back where it was left.
  useLayoutEffect(() => {
    const anchor = getAnchor()
    jumpedTo.current = null
    if (anchor) hold(anchor)
    else scroller.current!.scrollTop = 0
    restoredTo.current = scroller.current!.scrollTop
    setTabStop(open ?? topRow().value)
    findGoal()
    // Only when the table itself changes. Opening a row is handled below.
  }, [rows])

  // Keep the tapped row still while another one above it closes, then make room for its details.
  useLayoutEffect(() => {
    if (!held.current) return
    const { value } = held.current
    hold(held.current)
    held.current = null
    if (open !== value) return
    const overflow = rowAt(value).getBoundingClientRect().bottom - top() - scroller.current!.clientHeight
    const y = yOf(value)
    // A row half hidden at the top comes down into view. Otherwise move up only as far as needed.
    const room = y < 0 ? y : Math.max(0, Math.min(overflow, y))
    if (room !== 0) scroller.current!.scrollBy({ top: room, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [open, hold, rowAt, yOf])

  useEffect(() => {
    const el = scroller.current!
    let frame = 0
    let settle = 0
    const update = () => {
      frame = 0
      if (restoredTo.current === null || Math.abs(el.scrollTop - restoredTo.current) >= 1) {
        restoredTo.current = null
        onAnchor(topRow())
      }
      findGoal()
      clearTimeout(settle)
      settle = window.setTimeout(() => {
        if (!list.current?.contains(document.activeElement)) setTabStop(topRow().value)
      }, 150)
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(update)
    }
    const release = () => {
      jumpedTo.current = null
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    for (const type of inputs) el.addEventListener(type, release, { passive: true })
    const resized = new ResizeObserver(findGoal)
    resized.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(settle)
      el.removeEventListener('scroll', onScroll)
      for (const type of inputs) el.removeEventListener(type, release)
      resized.disconnect()
    }
  }, [findGoal, onAnchor, topRow])

  const toggle = useCallback(
    (value: number) => {
      held.current = { value, y: yOf(value) }
      setTabStop(value)
      onOpen(value === open ? null : value)
    },
    [onOpen, open, yOf],
  )
  // Rows are memoised, so they get one handler that never changes.
  const latestToggle = useRef(toggle)
  useLayoutEffect(() => {
    latestToggle.current = toggle
  })
  const onToggle = useCallback((value: number) => latestToggle.current(value), [])

  const jump = (goal: { time: number; value: number }) => {
    const line = lineOf(goal)
    const el = scroller.current!
    jumpedTo.current = goal.time
    el.scrollTop += line.getBoundingClientRect().top - top() - el.clientHeight * GOAL_LINE_AT
    setGoal(goal.time)
    setTabStop(goal.value)
    if (!reducedMotion())
      line.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
        duration: 420,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const page = Math.max(1, Math.floor(scroller.current!.clientHeight / e.currentTarget.querySelector<HTMLElement>('.row')!.offsetHeight) - 1)
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -Infinity, End: Infinity }[e.key]
    if (step === undefined || !(e.target instanceof HTMLElement) || !e.target.matches('.row')) return
    e.preventDefault()
    const next = rows[Math.min(rows.length - 1, Math.max(0, Math.abs(tabStop - first) + step))]!.value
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
  goals: readonly { time: number; value: number }[]
  current: number | null
  onJump: (goal: { time: number; value: number }) => void
}

function JumpStrip({ distance, goals, current, onJump }: JumpStripProps) {
  const strip = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = strip.current!
    const chip = el.querySelector<HTMLElement>('[aria-current]')
    if (chip) el.scrollLeft = chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2
  }, [current, goals])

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
