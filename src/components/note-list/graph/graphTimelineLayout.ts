import type { AppLocale } from '../../../lib/i18n'
import type { DatedKind } from './graphDatedNotes'

export const TIMELINE_LANE_HEIGHT = 44
export const TIMELINE_AXIS_HEIGHT = 28
export const TIMELINE_LABEL_WIDTH = 176
/** Space kept before the first and after the last note, so their dots are not cut off. */
export const TIMELINE_EDGE_PADDING = 16
/** A long span scrolls sideways rather than squeezing the weeks below this. */
export const TIMELINE_MIN_PX_PER_WEEK = 8

const DAY_MS = 86_400_000
const WEEK_MS = 7 * DAY_MS
const AVERAGE_MONTH_MS = 30.44 * DAY_MS
/** Month labels thin out to every 2nd, 3rd, 6th or 12th month once a month is narrower than this. */
const MIN_PX_PER_TICK = 44
const TICK_STEPS = [1, 2, 3, 6, 12]
/** Keeps a dot, its outline included, inside its lane. */
const LANE_PADDING = 10

/** A bare day is small and light, a session or log medium, a week or a month large and outlined. */
export const TIMELINE_DOT_RADIUS: Readonly<Record<DatedKind, number>> = { day: 3, titled: 4.5, week: 6.5, month: 6.5 }

export interface TimelineScale {
  /** Width of the whole chart without the label column. */
  plotWidth: number
  x: (time: number) => number
}

interface ScaleInput {
  start: number
  end: number
  /** Room for the chart: the viewport width without the label column. */
  available: number
}

/** Linear in time; fits `available`, and grows past it only to keep MIN_PX_PER_WEEK. */
export function timelineScale({ start, end, available }: ScaleInput): TimelineScale {
  const span = Math.max(end - start, DAY_MS)
  const wanted = (span / WEEK_MS) * TIMELINE_MIN_PX_PER_WEEK + TIMELINE_EDGE_PADDING * 2
  const plotWidth = Math.max(available, Math.ceil(wanted))
  const inner = plotWidth - TIMELINE_EDGE_PADDING * 2
  return { plotWidth, x: (time) => TIMELINE_EDGE_PADDING + ((time - start) / span) * inner }
}

/** A number in [0, 1) taken from the note, so a dot keeps its place in the lane between renders (FNV-1a). */
export function jitterUnit(id: string): number {
  let hash = 2166136261
  for (let position = 0; position < id.length; position += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(position), 16777619)
  }
  return (hash >>> 0) / 4294967296
}

/** Vertical centre of a note's dot: its lane's top plus a spread that depends only on the note. */
export function dotY(laneIndex: number, id: string): number {
  const room = TIMELINE_LANE_HEIGHT - LANE_PADDING * 2
  return laneIndex * TIMELINE_LANE_HEIGHT + LANE_PADDING + jitterUnit(id) * room
}

export interface MonthTick {
  time: number
  x: number
  label: string
}

interface TickInput {
  start: number
  end: number
  scale: TimelineScale
  locale: AppLocale
}

function monthFormatter(locale: AppLocale, withYear: boolean): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = { month: 'short', timeZone: 'UTC', ...(withYear ? { year: 'numeric' } : {}) }
  try {
    return new Intl.DateTimeFormat(locale, options)
  } catch {
    return new Intl.DateTimeFormat('en', options)
  }
}

function tickStep(scale: TimelineScale, start: number): number {
  const monthWidth = (scale.x(start + AVERAGE_MONTH_MS) - scale.x(start)) || 1
  return TICK_STEPS.find((step) => step * monthWidth >= MIN_PX_PER_TICK) ?? TICK_STEPS[TICK_STEPS.length - 1]
}

/** The first of each month inside the chart, thinned out to fit, January and the first label carrying the year. */
export function monthTicks({ start, end, scale, locale }: TickInput): MonthTick[] {
  const step = tickStep(scale, start)
  const plain = monthFormatter(locale, false)
  const withYear = monthFormatter(locale, true)
  const first = new Date(start)
  const ticks: MonthTick[] = []
  for (let index = first.getUTCFullYear() * 12 + first.getUTCMonth(); ; index += 1) {
    const time = Date.UTC(Math.floor(index / 12), index % 12, 1)
    if (time > end) break
    const x = scale.x(time)
    if (index % step !== 0 || x < 0) continue
    const yearly = index % 12 === 0 || ticks.length === 0
    ticks.push({ time, x, label: (yearly ? withYear : plain).format(time) })
  }
  return ticks
}

/** A dot this close to the edge of the uncovered area is moved in. */
export const REVEAL_MARGIN_PX = 48

interface RevealInput {
  /** Where the dot sits in the scrolled content, label column included. */
  dotX: number
  scrollLeft: number
  /** Pixels from the scroller's left edge that the editor panel leaves uncovered. */
  visibleWidth: number
}

/** The scroll position that centres a dot in the part of the chart the labels and the panel leave free; null when it is already well inside. */
export function revealScrollLeft({ dotX, scrollLeft, visibleWidth }: RevealInput): number | null {
  const left = scrollLeft + TIMELINE_LABEL_WIDTH + REVEAL_MARGIN_PX
  const right = scrollLeft + visibleWidth - REVEAL_MARGIN_PX
  if (dotX >= left && dotX <= right) return null
  return Math.max(0, dotX - (TIMELINE_LABEL_WIDTH + visibleWidth) / 2)
}
