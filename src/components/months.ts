/*
 * Pure helpers of the month stepper (MonthStepper.tsx): months as integer
 * indexes, limits, the drag of the strip and where it settles, and the
 * month grid of the "Elige un mes" sheet.
 */

/** Months that can be chosen, "YYYY-MM"; either end may be open. */
export interface MonthBounds {
  min?: string
  max?: string
}

/** Past this drag (px) the strip moves to the next or previous month. */
export const STEP_DISTANCE = 40
/** A flick faster than this (px per ms) also moves it, from FLICK_MIN_DISTANCE on. */
export const FLICK_SPEED = 0.45
export const FLICK_MIN_DISTANCE = 8

/** "2026-12" → 2026 * 12 + 11. */
export function monthIndex(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return y * 12 + (m - 1)
}

/** Inverse of monthIndex. */
export function monthFromIndex(index: number): string {
  const y = Math.floor(index / 12)
  const m = index - y * 12 + 1
  return `${y}-${String(m).padStart(2, '0')}`
}

export function inBounds(month: string, { min, max }: MonthBounds): boolean {
  return (!min || month >= min) && (!max || month <= max)
}

/** The month before (-1) or after (+1), or null past a limit. */
export function stepMonth(month: string, dir: -1 | 1, bounds: MonthBounds): string | null {
  const next = monthFromIndex(monthIndex(month) + dir)
  return inBounds(next, bounds) ? next : null
}

/** Rubber band: the further past a limit, the less it follows the finger. */
export function rubberBand(excess: number, size: number): number {
  const sign = Math.sign(excess)
  const x = Math.abs(excess)
  return sign * (x * size) / (x + size)
}

/**
 * Position of the strip (in months, as an index) while the finger has moved
 * `dx` px from `month`. Dragging right shows the previous month. It goes at
 * most one month either way and resists past a limit.
 */
export function dragPosition(
  month: string,
  dx: number,
  slot: number,
  bounds: MonthBounds,
): number {
  const at = monthIndex(month)
  const lo = stepMonth(month, -1, bounds) ? at - 1 : at
  const hi = stepMonth(month, 1, bounds) ? at + 1 : at
  const raw = at - dx / slot
  if (raw < lo) return lo + rubberBand(raw - lo, 0.5)
  if (raw > hi) return hi + rubberBand(raw - hi, 0.5)
  return raw
}

/**
 * Month the strip settles on when the finger lets go after `dx` px at
 * `speed` px/ms (positive = to the right): the previous or next one past
 * STEP_DISTANCE or after a quick flick, if inside the limits; else the same.
 */
export function releaseMonth(
  month: string,
  dx: number,
  speed: number,
  bounds: MonthBounds,
): string {
  const flick = Math.abs(speed) > FLICK_SPEED && Math.abs(dx) > FLICK_MIN_DISTANCE
  if (Math.abs(dx) < STEP_DISTANCE && !flick) return month
  // A flick decides by its direction, even if the finger drifted back a bit.
  const dir = (flick ? -Math.sign(speed) : -Math.sign(dx)) as -1 | 1
  return stepMonth(month, dir, bounds) ?? month
}

/**
 * How a month of the strip looks at `distance` months from the center: the
 * one in the middle whole, its neighbors smaller and fainter, the rest gone.
 */
export function slotPose(distance: number): { scale: number; opacity: number } {
  const d = Math.min(Math.abs(distance), 2)
  const near = Math.min(d, 1)
  return {
    scale: 1 - 0.18 * near,
    opacity: d <= 1 ? 1 - 0.55 * d : Math.max(0, 0.45 * (2 - d)),
  }
}

const SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const LONG_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

/** "2026-12" → "Diciembre 2026". */
export function monthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${LONG_MONTHS[m - 1]} ${y}`
}

export interface MonthCell {
  month: string
  /** "Ene" */
  label: string
  /** "enero 2026", for screen readers. */
  name: string
  disabled: boolean
  selected: boolean
  /** It has movements (the dot under the label). */
  marked: boolean
}

/** The 12 cells of `year` in the month sheet. */
export function yearCells(
  year: number,
  selected: string,
  bounds: MonthBounds,
  marked: ReadonlySet<string> = new Set(),
): MonthCell[] {
  return SHORT_MONTHS.map((label, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    return {
      month,
      label,
      name: `${LONG_MONTHS[i].toLowerCase()} ${year}`,
      disabled: !inBounds(month, bounds),
      selected: month === selected,
      marked: marked.has(month),
    }
  })
}

/** Whether the sheet can go to the year before (-1) or after (+1). */
export function canShowYear(year: number, dir: -1 | 1, { min, max }: MonthBounds): boolean {
  const next = year + dir
  if (dir < 0) return !min || next >= Number(min.slice(0, 4))
  return !max || next <= Number(max.slice(0, 4))
}

/** Only one month can be chosen: no sheet, no arrows. */
export function isSingleMonth({ min, max }: MonthBounds): boolean {
  return !!min && min === max
}

/**
 * Centers of the strip's months (px from the first one's center) when each
 * is `widths[i]` wide and `gap` px from the next: long names push their
 * neighbors further out, so every neighbor peeks the same amount.
 */
export function stripCenters(widths: readonly number[], gap: number): number[] {
  const centers: number[] = []
  widths.forEach((w, i) => {
    centers.push(i === 0 ? 0 : centers[i - 1] + widths[i - 1] / 2 + gap + w / 2)
  })
  return centers
}

/** Center of fractional position `at` (0 = first month), between its neighbors. */
export function centerAt(centers: readonly number[], at: number): number {
  if (centers.length === 0) return 0
  const last = centers.length - 1
  const i = Math.min(Math.max(Math.floor(at), 0), Math.max(last - 1, 0))
  if (last === 0) return centers[0]
  return centers[i] + (at - i) * (centers[i + 1] - centers[i])
}
