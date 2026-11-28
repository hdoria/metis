import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeEntry } from '../../../test-utils/noteListTestUtils'
import { mixColors, readGraphPalette, rgbChannels, useThemeSignature, withAlpha } from './graphPalette'

describe('graphPalette', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('turns resolved colors into rgba strings WebGL can read', () => {
    expect(rgbChannels('rgb(229, 62, 62)')).toEqual([229, 62, 62])
    expect(withAlpha('rgba(1, 2, 3, 0.2)', 0.5)).toBe('rgba(1, 2, 3, 0.5)')
    expect(withAlpha('not a color', 1)).toBe('rgba(128, 128, 128, 1)')
  })

  it('resolves node colors per type through a probe it removes on dispose', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const palette = readGraphPalette(host, {})
    const project = makeEntry({ isA: 'Project' })
    expect(palette.nodeColor(project)).toMatch(/^rgba\(/)
    expect(palette.nodeColor(project)).toBe(palette.nodeColor(makeEntry({ isA: 'Project', path: '/other.md' })))
    expect(palette.wikiLinkEdge).toMatch(/0\.4\)$/)
    expect(host.children).toHaveLength(1)
    palette.dispose()
    expect(host.children).toHaveLength(0)
    host.remove()
  })

  it('blends two colors for the hover accent', () => {
    expect(mixColors('rgb(0, 0, 0)', 'rgb(200, 100, 50)', 0)).toBe('rgba(0, 0, 0, 1)')
    expect(mixColors('rgb(0, 0, 0)', 'rgb(200, 100, 50)', 0.5)).toBe('rgba(100, 50, 25, 1)')
    expect(mixColors('rgba(0, 0, 0, 0.4)', 'rgb(200, 100, 50)', 1)).toBe('rgba(200, 100, 50, 1)')
  })

  it('colors a note by its first matching group, else by its type', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const resolved: Record<string, string> = { 'var(--accent-red)': 'rgb(255, 0, 0)', 'var(--accent-azure)': 'rgb(0, 0, 255)' }
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (element) => ({ color: resolved[String(Reflect.get(Reflect.get(element, 'style'), 'color'))] ?? '' }) as CSSStyleDeclaration,
    )
    // Group colors snap to palette hues, like every other vault color (TOL-406).
    const groups = [
      { id: 'blank', query: ' ', color: '#00ff00' },
      { id: 'people', query: 'type:Person', color: '#ff0000' },
      { id: 'ada', query: 'Ada', color: '#0000ff' },
    ]
    const palette = readGraphPalette(host, {}, groups)
    const plain = readGraphPalette(host, {})
    const ada = makeEntry({ title: 'Ada', isA: 'Person' })
    const grace = makeEntry({ title: 'Grace', isA: 'Person', path: '/grace.md' })
    const project = makeEntry({ title: 'Ada Project', isA: 'Project', path: '/p.md' })
    expect(palette.nodeColor(ada)).toBe('rgba(255, 0, 0, 1)')
    expect(palette.nodeColor(grace)).toBe('rgba(255, 0, 0, 1)')
    expect(palette.nodeColor(project)).toBe('rgba(0, 0, 255, 1)')
    expect(palette.nodeColor(makeEntry({ title: 'Other', isA: 'Project', path: '/o.md' }))).toBe(plain.nodeColor(project))
    expect(palette.accent).toMatch(/, 1\)$/)
    palette.dispose()
    plain.dispose()
    host.remove()
  })

  it('gives each map group its own color, gray for notes in no group, and a shifted one after a full lap', () => {
    const seen: string[] = []
    const probed = vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const requested = (element as HTMLElement).style.color
      if (!seen.includes(requested)) seen.push(requested)
      return { color: `rgb(${seen.indexOf(requested) * 20}, 100, 50)` } as CSSStyleDeclaration
    })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const palette = readGraphPalette(host, {})
    const firstLap = Array.from({ length: 7 }, (_, index) => palette.groupColor(index))
    expect(new Set(firstLap).size).toBe(7)
    expect(palette.groupColor(0)).toMatch(/^rgba\(/)
    expect(palette.groupColor(-1)).toBe(palette.groupColor(-5))
    expect(firstLap).not.toContain(palette.groupColor(-1))
    expect(palette.groupColor(7)).not.toBe(palette.groupColor(0))
    palette.dispose()
    host.remove()
    probed.mockRestore()
  })

  it('reports a new signature when the theme changes', async () => {
    const { result } = renderHook(() => useThemeSignature())
    const before = result.current
    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'dark')
      await Promise.resolve()
    })
    expect(result.current).not.toBe(before)
    document.documentElement.removeAttribute('data-theme')
  })
})
