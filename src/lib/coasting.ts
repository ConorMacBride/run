/**
 * Stops a list you flicked as soon as your finger lands on something else, as Android does by itself. An iPhone lets
 * it coast on, and until it comes to rest it ignores where the app scrolls it to. So a jump to a time would be lost,
 * and so would your place when changing distance or unit.
 */
export function stopCoasting() {
  /** What you last scrolled by hand. A tap does not count, as anything that moves after one is moved by the app. */
  let flicked: HTMLElement | null = null
  let movedAt = 0
  const early = { capture: true, passive: true }

  const land = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return
    const list = (e.target as Element).closest<HTMLElement>('main, .jump, nav')
    const coasting = flicked !== list && performance.now() - movedAt < 100 ? flicked : null
    if (coasting) {
      // Only not being able to scroll stops it, and one frame of that is not always enough.
      coasting.style.overflow = 'hidden'
      requestAnimationFrame(() => requestAnimationFrame(() => (coasting.style.overflow = '')))
    }
    flicked = list
  }
  document.addEventListener('pointerdown', land, early)
  document.addEventListener('click', () => (flicked = null), early)
  document.addEventListener('scroll', (e) => e.target === flicked && (movedAt = performance.now()), early)
}
