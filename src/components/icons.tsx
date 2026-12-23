const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

export const Chevron = () => (
  <svg className="chevron" viewBox="0 0 14 14" {...stroke}>
    <path d="M2.5 5 7 9.5 11.5 5" />
  </svg>
)

export const Back = () => (
  <svg viewBox="0 0 24 24" {...stroke}>
    <path d="m14.5 5-7 7 7 7" />
  </svg>
)

export const Share = () => (
  <svg viewBox="0 0 24 24" {...stroke}>
    <path d="M12 15V3M7.5 7 12 2.5 16.5 7M8 11H5v10h14V11h-3" />
  </svg>
)

export const Sliders = () => (
  <svg viewBox="0 0 24 24" {...stroke}>
    <path d="M3 8h9M18 8h3M3 16h3M12 16h9" />
    <circle cx="15" cy="8" r="3" />
    <circle cx="9" cy="16" r="3" />
  </svg>
)
