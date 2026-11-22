import { describe, expect, it } from 'vitest'
import { dotY, jitterUnit, monthTicks, revealScrollLeft, TIMELINE_EDGE_PADDING, TIMELINE_LABEL_WIDTH, TIMELINE_LANE_HEIGHT, TIMELINE_MIN_PX_PER_WEEK, timelineScale } from './graphTimelineLayout'

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

describe('timelineScale', () => {
  it('fits the room it has, with space kept at both ends', () => {
    const scale = timelineScale({ start: day('2026-07-01'), end: day('2026-11-24'), available: 1200 })
    expect(scale.plotWidth).toBe(1200)
    expect(scale.x(day('2026-07-01'))).toBe(TIMELINE_EDGE_PADDING)
    expect(scale.x(day('2026-11-24'))).toBeCloseTo(1200 - TIMELINE_EDGE_PADDING)
  })

  it('grows past the room rather than squeezing a week under the minimum', () => {
    const scale = timelineScale({ start: day('2020-01-01'), end: day('2026-01-01'), available: 800 })
    const weekWidth = scale.x(day('2025-01-08')) - scale.x(day('2025-01-01'))
    expect(scale.plotWidth).toBeGreaterThan(800)
    expect(weekWidth).toBeGreaterThanOrEqual(TIMELINE_MIN_PX_PER_WEEK - 0.01)
  })

  it('places a single date, where start and end meet, without dividing by zero', () => {
    const scale = timelineScale({ start: day('2026-09-16'), end: day('2026-09-16'), available: 600 })
    expect(Number.isFinite(scale.x(day('2026-09-16')))).toBe(true)
  })
})

describe('dot placement', () => {
  it('derives the spread from the note alone, always inside its lane', () => {
    expect(jitterUnit('/vault/a.md')).toBe(jitterUnit('/vault/a.md'))
    expect(jitterUnit('/vault/a.md')).not.toBe(jitterUnit('/vault/b.md'))
    for (const id of ['a', 'b', 'c', '/vault/2026-09-16.md', '']) {
      const unit = jitterUnit(id)
      expect(unit).toBeGreaterThanOrEqual(0)
      expect(unit).toBeLessThan(1)
      const y = dotY(2, id)
      expect(y).toBeGreaterThan(2 * TIMELINE_LANE_HEIGHT)
      expect(y).toBeLessThan(3 * TIMELINE_LANE_HEIGHT)
    }
  })
})

describe('monthTicks', () => {
  const ticksFor = (start: string, end: string, available: number, locale: 'en' | 'pt-BR' = 'en') => {
    const range = { start: day(start), end: day(end) }
    return monthTicks({ ...range, scale: timelineScale({ ...range, available }), locale })
  }

  it('marks the first of each month inside the span, the first label carrying the year', () => {
    const ticks = ticksFor('2026-07-03', '2026-11-24', 1200)
    expect(ticks.map((tick) => new Date(tick.time).toISOString().slice(0, 10))).toEqual(['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'])
    expect(ticks.map((tick) => tick.label)).toEqual(['Aug 2026', 'Sep', 'Oct', 'Nov'])
  })

  it('names the months in the locale of the app', () => {
    expect(ticksFor('2026-07-03', '2026-09-24', 1200, 'pt-BR').map((tick) => tick.label)).toEqual(['ago. de 2026', 'set.'])
  })

  it('puts the year on every January and thins labels out when months get narrow', () => {
    const ticks = ticksFor('2024-01-01', '2026-12-31', 600)
    expect(ticks.length).toBeLessThan(36)
    expect(ticks.filter((tick) => tick.label.includes('2025'))).toHaveLength(1)
    for (let position = 1; position < ticks.length; position += 1) {
      expect((ticks[position]?.x ?? 0) - (ticks[position - 1]?.x ?? 0)).toBeGreaterThanOrEqual(40)
    }
  })
})

describe('revealScrollLeft', () => {
  const visibleWidth = 900

  it('leaves a dot that is well inside the uncovered area where it is', () => {
    expect(revealScrollLeft({ dotX: 500, scrollLeft: 0, visibleWidth })).toBeNull()
  })

  it('centres a dot that the editor panel covers in the free part', () => {
    const left = revealScrollLeft({ dotX: 1400, scrollLeft: 0, visibleWidth })
    expect(left).toBe(1400 - (TIMELINE_LABEL_WIDTH + visibleWidth) / 2)
  })

  it('brings back a dot scrolled out under the label column', () => {
    expect(revealScrollLeft({ dotX: 300, scrollLeft: 250, visibleWidth })).toBe(0)
  })
})
