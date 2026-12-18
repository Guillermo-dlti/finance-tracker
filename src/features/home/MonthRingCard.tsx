import { useEffect, useState } from 'react'
import { formatCents } from '../../lib/money'
import type { MonthRing } from './monthRing'

const SIZE = 236
const CENTER = SIZE / 2
const RADIUS = 100
const STROKE = 18
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
/** On entering, the second lap starts this long after the first. */
const SECOND_LAP_DELAY = 300
/** The fill takes 900 ms; after it, data changes animate without delay. */
const ENTRY_MS = SECOND_LAP_DELAY + 900

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Smaller type for long amounts, so they fit inside the ring. */
function amountClass(text: string): string {
  if (text.length >= 11) return 'month-ring__amount month-ring__amount--smaller'
  if (text.length >= 10) return 'month-ring__amount month-ring__amount--small'
  return 'month-ring__amount'
}

/**
 * The month as an Activity-style ring: the first lap is what it cost against
 * the budget, a coral second lap what passed it, and a dot where the ideal
 * pace is today. Fills from 0 on entering; later changes animate from the
 * previous value (CSS transitions on stroke-dashoffset).
 */
export function MonthRingCard({ ring }: { ring: MonthRing }) {
  const [started, setStarted] = useState(reducedMotion)
  const [entered, setEntered] = useState(reducedMotion)

  useEffect(() => {
    if (started) return
    // Two frames, so the browser paints the empty ring before it fills.
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setStarted(true))
    })
    const timer = window.setTimeout(() => setEntered(true), ENTRY_MS)
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
      window.clearTimeout(timer)
    }
    // Only on entering: later data changes animate from the previous value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const first = started ? ring.first : 0
  const second = started ? ring.second : 0
  const amount = formatCents(ring.amountCents)

  let pace: { x: number; y: number } | null = null
  if (ring.paceFraction !== null) {
    const angle = ring.paceFraction * 2 * Math.PI - Math.PI / 2
    pace = { x: CENTER + RADIUS * Math.cos(angle), y: CENTER + RADIUS * Math.sin(angle) }
  }

  return (
    <section className="month-ring reveal" role="img" aria-label={ring.ariaLabel}>
      <p className="month-ring__caption">{ring.caption}</p>

      <div className="month-ring__dial">
        <svg
          className="month-ring__svg"
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          aria-hidden="true"
        >
          <defs>
            <filter id="month-ring-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#000" floodOpacity="0.4" />
            </filter>
          </defs>
          <g transform={`rotate(-90 ${CENTER} ${CENTER})`} fill="none" strokeWidth={STROKE}>
            <circle className="month-ring__track" cx={CENTER} cy={CENTER} r={RADIUS} />
            <Lap
              className={`month-ring__lap month-ring__lap--first${ring.over ? ' is-over' : ''}`}
              fraction={first}
            />
            <Lap
              className="month-ring__lap month-ring__lap--second"
              fraction={second}
              delay={entered ? 0 : SECOND_LAP_DELAY}
              filter="url(#month-ring-shadow)"
            />
          </g>
          {pace && (
            <circle
              className="month-ring__pace"
              data-testid="month-ring-pace"
              cx={pace.x}
              cy={pace.y}
              r={4}
            />
          )}
        </svg>

        <div className="month-ring__center">
          <span className="month-ring__label">{ring.centerLabel}</span>
          <span className={`${amountClass(amount)}${ring.over ? ' is-over' : ''}`}>{amount}</span>
          {ring.centerDetail && <span className="month-ring__detail">{ring.centerDetail}</span>}
        </div>
      </div>

      {pace && (
        <p className="month-ring__legend">
          <span className="month-ring__legend-dot" />
          dónde deberías ir hoy
        </p>
      )}

      <dl className="month-ring__tiles">
        {ring.tiles.map((tile) => (
          <div className="month-ring__tile" key={tile.label}>
            <dt>{tile.label}</dt>
            <dd className={tile.tone ? `is-${tile.tone}` : undefined}>{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Lap({
  className,
  fraction,
  delay = 0,
  filter,
}: {
  className: string
  fraction: number
  delay?: number
  filter?: string
}) {
  return (
    <circle
      className={className}
      cx={CENTER}
      cy={CENTER}
      r={RADIUS}
      strokeLinecap="round"
      strokeDasharray={CIRCUMFERENCE}
      strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
      filter={filter}
      // A round cap would draw a dot for an empty lap: hide it at 0.
      style={{ opacity: fraction > 0 ? 1 : 0, transitionDelay: `${delay}ms` }}
      data-fraction={fraction}
    />
  )
}
