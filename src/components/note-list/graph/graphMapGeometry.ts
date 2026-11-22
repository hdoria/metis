export type Point = readonly [number, number]

function cross(origin: Point, left: Point, right: Point): number {
  return (left[0] - origin[0]) * (right[1] - origin[1]) - (left[1] - origin[1]) * (right[0] - origin[0])
}

function halfHull(points: readonly Point[]): Point[] {
  const chain: Point[] = []
  for (const point of points) {
    while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) chain.pop()
    chain.push(point)
  }
  chain.pop()
  return chain
}

/** The convex hull (Andrew's monotone chain), counter-clockwise. Fewer than three distinct points come back as they are. */
export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((left, right) => left[0] - right[0] || left[1] - right[1])
  if (sorted.length < 3) return sorted
  return [...halfHull(sorted), ...halfHull([...sorted].reverse())]
}

export function centroid(points: readonly Point[]): Point {
  if (points.length === 0) return [0, 0]
  const sum = points.reduce<[number, number]>((total, point) => [total[0] + point[0], total[1] + point[1]], [0, 0])
  return [sum[0] / points.length, sum[1] / points.length]
}

/** The points pushed away from `center` by `factor` (0.08 is 8% further out). */
export function expandFrom(points: readonly Point[], center: Point, factor: number): Point[] {
  return points.map((point) => [center[0] + (point[0] - center[0]) * (1 + factor), center[1] + (point[1] - center[1]) * (1 + factor)])
}

/** The control point of a quadratic curve from `from` to `to` that bows sideways by `curvature` of their distance. */
export function curveControl(from: Point, to: Point, curvature: number): Point {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  return [(from[0] + to[0]) / 2 - dy * curvature, (from[1] + to[1]) / 2 + dx * curvature]
}
