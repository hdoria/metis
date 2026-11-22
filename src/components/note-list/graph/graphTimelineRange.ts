import type { TimelineDot, TimelineModel } from './graphTimelineModel'

const WEEK_MS = 7 * 86_400_000
/** A silence longer than this between two notes can set the earlier ones apart. */
const OUTLIER_GAP_MS = 8 * WEEK_MS
/** The notes before such a gap are outliers only while they are fewer than this share of all of them. */
const OUTLIER_SHARE = 0.05

export interface AxisTrim {
  /** Where the trimmed axis starts: the first of the month of the first note after the gap. */
  start: number
  /** The notes left out before it. */
  hidden: number
}

function monthStart(time: number): number {
  const date = new Date(time)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
}

function lastGapBefore(sorted: readonly number[]): number {
  for (let index = sorted.length - 1; index > 0; index -= 1) {
    if (sorted[index] - sorted[index - 1] > OUTLIER_GAP_MS) return index
  }
  return -1
}

/**
 * How to start the axis after the last silence of more than 8 weeks, when the notes before it are fewer than
 * 5% of all (an old stray note would otherwise leave much of the width empty). Null keeps the full range.
 */
export function axisTrim(times: readonly number[]): AxisTrim | null {
  const sorted = [...times].sort((left, right) => left - right)
  const gapAt = lastGapBefore(sorted)
  if (gapAt < 0 || gapAt >= sorted.length * OUTLIER_SHARE) return null
  return { start: monthStart(sorted[gapAt]), hidden: gapAt }
}

/** The model with the notes before `trim.start` left out, the axis starting there, and the lanes that only held those notes gone. */
export function trimmedTimeline(model: TimelineModel, trim: AxisTrim): TimelineModel {
  const kept = model.dots.filter(({ time }) => time >= trim.start)
  const counts = new Map<number, number>()
  for (const { lane } of kept) counts.set(lane, (counts.get(lane) ?? 0) + 1)
  const laneAt = new Map<number, number>()
  const lanes = model.lanes.flatMap((lane, index) => {
    const count = counts.get(index)
    if (!count) return []
    laneAt.set(index, laneAt.size)
    return [{ ...lane, count }]
  })
  const dots: TimelineDot[] = kept.map((dot) => ({ ...dot, lane: laneAt.get(dot.lane) ?? 0 }))
  return { ...model, lanes, dots, start: trim.start }
}
