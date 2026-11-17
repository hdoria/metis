import { describe, expect, it } from 'vitest'
import { isLargeTextDocument } from './largeTextDocument'

describe('isLargeTextDocument', () => {
  it.each([
    ['empty content', '', false],
    ['ordinary multiline text', 'Small document\nwith multiple lines\n', false],
    ['line just below limit', 'a'.repeat(99_999), false],
    ['line at limit', 'a'.repeat(100_000), true],
    ['line above limit', 'a'.repeat(100_001), true],
    ['bounded lines', `${'a'.repeat(99_999)}\n${'b'.repeat(99_999)}\n`, false],
    ['long middle line', `first\n${'a'.repeat(100_000)}\nlast`, true],
    ['long final line', `first\n${'a'.repeat(100_000)}`, true],
    ['total just below limit', 'a\n'.repeat(499_999) + 'a', false],
    ['total at limit', 'a\n'.repeat(500_000), true],
    ['total above limit', 'a\n'.repeat(500_000) + 'a', true],
    ['UTF-16 line units', '😀'.repeat(50_000), true],
    ['UTF-16 line units below limit', '😀'.repeat(49_999), false],
  ])('detects %s', (_name, content, expected) => {
    expect(isLargeTextDocument(content)).toBe(expected)
  })
})
