import { describe, expect, it } from 'vitest'
import { shouldFollowTranscript } from './aiPanelScroll'

describe('shouldFollowTranscript', () => {
  it.each([
    { scrollTop: 700, scrollHeight: 1_000, clientHeight: 300, expected: true },
    { scrollTop: 677, scrollHeight: 1_000, clientHeight: 300, expected: true },
    { scrollTop: 676, scrollHeight: 1_000, clientHeight: 300, expected: true },
    { scrollTop: 675, scrollHeight: 1_000, clientHeight: 300, expected: false },
    { scrollTop: 0, scrollHeight: 200, clientHeight: 300, expected: true },
    { scrollTop: 0, scrollHeight: 0, clientHeight: 0, expected: true },
  ])('returns $expected for $scrollTop/$scrollHeight/$clientHeight', ({ expected, ...metrics }) => {
    expect(shouldFollowTranscript(metrics)).toBe(expected)
  })
})
