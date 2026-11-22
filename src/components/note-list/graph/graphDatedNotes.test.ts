import { describe, expect, it } from 'vitest'
import { isDatedEntry } from './graphDatedNotes'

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
