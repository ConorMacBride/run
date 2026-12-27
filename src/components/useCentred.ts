import { useLayoutEffect, type RefObject } from 'react'

/** Keeps the current button in the middle of a strip that scrolls sideways, also when the phone is turned or the font arrives. */
export function useCentred(strip: RefObject<HTMLElement | null>, changes: readonly unknown[]) {
  useLayoutEffect(() => {
    const el = strip.current!
    // This also hears of the sizes they start with, before anything is drawn.
    const sized = new ResizeObserver(() => {
      const button = el.querySelector<HTMLElement>('[aria-current]')
      if (button) el.scrollLeft = button.offsetLeft - (el.clientWidth - button.offsetWidth) / 2
    })
    for (const element of [el, ...el.children]) sized.observe(element)
    return () => sized.disconnect()
  }, changes)
}
