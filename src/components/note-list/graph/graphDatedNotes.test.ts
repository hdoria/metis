import { describe, expect, it } from 'vitest'
import { entryDate, isDatedEntry } from './graphDatedNotes'

describe('isDatedEntry', () => {
  it.each([
    ['2026-09-16.md', true],
    ['2026-W46.md', true],
    ['2026-09.md', true],
    ['2026-08-11-grok-bot.md', true],
    ['2026-09-16_standup.md', true],
    ['2026-09 retro.md', true],
    ['2026-09-16.v2.md', true],
    ['2026-09-16', true],
    ['alpha-project.md', false],
    ['2026 plan.md', false],
    ['notes-2026-09-16.md', false],
    ['20260916.md', false],
    ['2026-13.md', false],
    ['2026-00-10.md', false],
    ['2026-W54.md', false],
    ['2026-09x.md', false],
    ['2026.md', false],
    ['Decisões de setembro de 2026.md', false],
    ['.md', false],
  ])('%s is dated: %s', (filename, expected) => {
    expect(isDatedEntry({ filename })).toBe(expected)
  })
})

describe('entryDate', () => {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

  it.each([
    ['2026-09-16.md', '2026-09-16', 'day'],
    ['2026-09-16', '2026-09-16', 'day'],
    ['2026-08-11-grok-bot.md', '2026-08-11', 'titled'],
    ['2026-09-16_standup.md', '2026-09-16', 'titled'],
    ['2026-09-16.v2.md', '2026-09-16', 'titled'],
    ['2026-09.md', '2026-09-01', 'month'],
    ['2026-09 retro.md', '2026-09-01', 'month'],
    ['2026-02-31.md', '2026-02-28', 'day'],
    ['2024-02-31.md', '2024-02-29', 'day'],
    ['2026-W46.md', '2026-11-09', 'week'],
    ['2026-W01.md', '2025-12-29', 'week'],
    ['2025-W01.md', '2024-12-30', 'week'],
    ['2021-W01.md', '2021-01-04', 'week'],
    ['2020-W01.md', '2019-12-30', 'week'],
    ['2020-W53.md', '2020-12-28', 'week'],
    ['2026-W53-review.md', '2026-12-28', 'week'],
  ])('%s is %s (%s)', (filename, iso, kind) => {
    expect(entryDate({ filename })).toEqual({ time: day(iso), kind })
  })

  it.each(['alpha-project.md', 'notes-2026-09-16.md', '2026-13.md', '2026-W54.md', '2026.md', '.md'])('%s has no date', (filename) => {
    expect(entryDate({ filename })).toBeNull()
  })
})
