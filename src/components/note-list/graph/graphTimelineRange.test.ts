import { describe, expect, it } from 'vitest'
import { axisTrim, trimmedTimeline } from './graphTimelineRange'
import type { TimelineModel } from './graphTimelineModel'

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

/** One note a week from `from`, `count` of them. */
function weekly(from: string, count: number): number[] {
  return Array.from({ length: count }, (_, index) => day(from) + index * 7 * 86_400_000)
}

describe('axisTrim', () => {
  it.each([
    ['no notes', [], null],
    ['one note', [day('2026-03-10')], null],
    ['a continuous history', weekly('2026-07-06', 30), null],
    ['a gap of exactly 8 weeks', [day('2026-01-05'), ...weekly('2026-03-02', 40)], null],
    ['a big older block, not an outlier', [...weekly('2026-01-05', 10), ...weekly('2026-07-06', 30)], null],
  ])('keeps the full range for %s', (_name, times, expected) => {
    expect(axisTrim(times)).toEqual(expected)
  })

  it('starts the axis at the month after the gap and counts the stray note', () => {
    const times = [day('2026-03-10'), ...weekly('2026-07-15', 40)]
    expect(axisTrim(times)).toEqual({ start: day('2026-07-01'), hidden: 1 })
  })

  it('does not depend on the order of the dates', () => {
    const times = [...weekly('2026-07-15', 40), day('2026-03-10')].reverse()
    expect(axisTrim(times)).toEqual({ start: day('2026-07-01'), hidden: 1 })
  })

  it('judges only the last gap: the earlier gap is left in the trimmed part', () => {
    const times = [day('2025-11-03'), day('2026-03-10'), ...weekly('2026-07-15', 60)]
    expect(axisTrim(times)).toEqual({ start: day('2026-07-01'), hidden: 2 })
  })

  it('keeps the range when the last gap has a large share before it, even with an older gap', () => {
    const times = [day('2025-01-06'), ...weekly('2025-06-02', 20), ...weekly('2026-01-05', 20)]
    expect(axisTrim(times)).toBeNull()
  })

  it('needs the share before the gap to stay under 5%', () => {
    const outliers = [day('2026-01-05'), day('2026-01-12')]
    expect(axisTrim([...outliers, ...weekly('2026-07-06', 38)])).toBeNull()
    expect(axisTrim([...outliers, ...weekly('2026-07-06', 40)])).toEqual({ start: day('2026-07-01'), hidden: 2 })
  })
})

describe('trimmedTimeline', () => {
  const dot = (id: string, lane: number, iso: string) => ({ id, lane, time: day(iso), kind: 'day' as const, entry: {} as never })
  const model: TimelineModel = {
    lanes: [
      { group: 0, slot: 0, title: 'big', count: 2 },
      { group: 1, slot: 1, title: 'only old', count: 1 },
      { group: 2, slot: 2, title: 'small', count: 1 },
    ],
    dots: [dot('a', 1, '2026-03-10'), dot('b', 0, '2026-07-15'), dot('c', 2, '2026-07-16'), dot('d', 0, '2026-07-20')],
    start: day('2026-03-10'),
    end: day('2026-07-20'),
    trim: { start: day('2026-07-01'), hidden: 1 },
  }

  it('drops the early dots and starts the axis at the trim', () => {
    const trimmed = trimmedTimeline(model, { start: day('2026-07-01'), hidden: 1 })
    expect(trimmed.dots.map(({ id }) => id)).toEqual(['b', 'c', 'd'])
    expect(trimmed.start).toBe(day('2026-07-01'))
    expect(trimmed.end).toBe(model.end)
  })

  it('removes the lane that only held early notes and points the dots at the lanes that are left', () => {
    const trimmed = trimmedTimeline(model, { start: day('2026-07-01'), hidden: 1 })
    expect(trimmed.lanes.map(({ title, count }) => [title, count])).toEqual([['big', 2], ['small', 1]])
    expect(trimmed.dots.map(({ id, lane }) => [id, lane])).toEqual([['b', 0], ['c', 1], ['d', 0]])
  })
})
