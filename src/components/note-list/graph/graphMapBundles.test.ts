import { describe, expect, it } from 'vitest'
import { drawnBundles } from './graphMapBundles'

describe('drawnBundles', () => {
  it('keeps every pair with five links or more', () => {
    const bundles = [{ a: 0, b: 1, weight: 12 }, { a: 0, b: 2, weight: 5 }, { a: 1, b: 2, weight: 7 }]
    expect(drawnBundles(bundles)).toEqual(bundles)
  })

  it('keeps the strongest thin link of a group that would otherwise look isolated', () => {
    const bundles = [{ a: 0, b: 1, weight: 20 }, { a: 0, b: 2, weight: 1 }, { a: 1, b: 2, weight: 3 }]
    expect(drawnBundles(bundles)).toEqual([{ a: 0, b: 1, weight: 20 }, { a: 1, b: 2, weight: 3 }])
  })

  it('drops thin links that are no group strongest', () => {
    const bundles = [{ a: 0, b: 1, weight: 9 }, { a: 1, b: 2, weight: 8 }, { a: 0, b: 2, weight: 2 }]
    expect(drawnBundles(bundles)).toEqual([{ a: 0, b: 1, weight: 9 }, { a: 1, b: 2, weight: 8 }])
  })

  it('draws nothing for groups with no links between them', () => {
    expect(drawnBundles([])).toEqual([])
  })
})
