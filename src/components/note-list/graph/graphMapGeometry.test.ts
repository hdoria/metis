import { describe, expect, it } from 'vitest'
import { centroid, convexHull, curveControl, expandFrom, type Point } from './graphMapGeometry'

describe('graphMapGeometry', () => {
  it('keeps only the outer corners of a point cloud', () => {
    const cloud: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [2, 3], [5, 0], [10, 4]]
    const hull = convexHull(cloud)
    expect(hull).toHaveLength(4)
    expect(new Set(hull.map((point) => point.join(',')))).toEqual(new Set(['0,0', '10,0', '10,10', '0,10']))
  })

  it('hands back fewer than three points as they are, and copes with a straight line', () => {
    expect(convexHull([[1, 1]])).toEqual([[1, 1]])
    expect(convexHull([[0, 0], [1, 1], [2, 2], [3, 3]])).toEqual([[0, 0], [3, 3]])
  })

  it('expands a shape away from its centre', () => {
    const square: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10]]
    expect(centroid(square)).toEqual([5, 5])
    expect(expandFrom(square, [5, 5], 0.2)).toEqual([[-1, -1], [11, -1], [11, 11], [-1, 11]])
  })

  it('bows a curve to one side of the straight line', () => {
    const [x, y] = curveControl([0, 0], [100, 0], 0.25)
    expect(x).toBe(50)
    expect(y).toBe(25)
  })
})
