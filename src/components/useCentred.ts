import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { reducedMotion } from '../lib/motion'

/**
 * Keeps the current button in the middle of a strip that scrolls sideways. A button you tap glides there, to show
 * that it was the one you tapped. The browser does the gliding, as an iPhone then lets go the moment a finger lands.
 */
export function useCentred(strip: RefObject<HTMLElement | null>, current: unknown, buttons: unknown) {
  /** Whether this strip is what you touched last. It is then left alone, to not fight your finger or cut a glide short. */
  const inHand = useRef(false)

  const centre = (button: HTMLElement | null, behavior: ScrollBehavior) => {
    const el = strip.current
    if (el && button) el.scrollTo({ left: button.offsetLeft - (el.clientWidth - button.offsetWidth) / 2, behavior })
  }
  const centreCurrent = () => {
    const now = () => centre(strip.current?.querySelector<HTMLElement>('[aria-current]') ?? null, 'instant')
    now()
    // If this cuts a glide short, Chrome still adds the last bit of it.
    requestAnimationFrame(now)
  }

  useLayoutEffect(() => {
    if (!inHand.current) centreCurrent()
  }, [current])

  // Also when the phone is turned or the font arrives. This hears of the sizes they start with too, before anything is drawn.
  useLayoutEffect(() => {
    const el = strip.current!
    const sized = new ResizeObserver(centreCurrent)
    for (const element of [el, ...el.children]) sized.observe(element)
    return () => sized.disconnect()
  }, [buttons])

  useEffect(() => {
    const el = strip.current!
    const touch = (e: Event) => {
      inHand.current = el.contains(e.target as Node)
    }
    const letGo = () => el.scrollTo({ left: el.scrollLeft, behavior: 'instant' })
    const tap = (e: Event) => {
      centre((e.target as Element).closest('button'), reducedMotion() ? 'instant' : 'smooth')
      // Chrome would first finish the glide, so stop it as soon as you drag the strip or turn the wheel.
      for (const type of ['pointercancel', 'wheel']) el.addEventListener(type, letGo, { once: true, passive: true })
    }
    const inputs = ['pointerdown', 'keydown', 'wheel', 'click'] as const
    for (const type of inputs) document.addEventListener(type, touch, { capture: true, passive: true })
    el.addEventListener('click', tap)
    return () => {
      for (const type of inputs) document.removeEventListener(type, touch, { capture: true })
      el.removeEventListener('click', tap)
    }
  }, [])
}
