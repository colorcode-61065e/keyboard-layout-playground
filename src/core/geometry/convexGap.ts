import type { Point } from '../model/geometry'

/** Distance from a point to the segment from `a` to `b`. */
export function pointSegmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)
}

/** Whether `p` is inside a convex polygon whose corners go clockwise on the screen (y down), or on its edge. */
export function insideConvex(polygon: readonly Point[], p: Point): boolean {
  return polygon.every((a, index) => {
    const b = polygon[(index + 1) % polygon.length]
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0
  })
}

/** Distance from a point to a convex polygon, 0 inside it. */
export function pointConvexDistance(polygon: readonly Point[], p: Point): number {
  if (insideConvex(polygon, p)) return 0
  let nearest = Infinity
  polygon.forEach((a, index) => { nearest = Math.min(nearest, pointSegmentDistance(p, a, polygon[(index + 1) % polygon.length])) })
  return nearest
}

/** Shortest distance between two convex polygons, 0 where they touch or overlap. */
export function convexGap(first: readonly Point[], second: readonly Point[]): number {
  // Apart, two convex shapes have a line between them that runs along an edge of one of them.
  const apart = [[first, second], [second, first]].some(([one, other]) => one.some((a, index) => {
    const b = one[(index + 1) % one.length]
    return other.every(p => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < 0)
  }))
  if (!apart) return 0
  let nearest = Infinity
  for (const [points, polygon] of [[first, second], [second, first]]) for (const p of points) {
    nearest = Math.min(nearest, pointConvexDistance(polygon, p))
  }
  return nearest
}

/** Smallest convex polygon around the points, clockwise on the screen, without corners on a straight edge. */
export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: readonly Point[]) => {
    const chain: Point[] = []
    for (const p of list) {
      while (chain.length > 1) {
        const a = chain[chain.length - 2], b = chain[chain.length - 1]
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-9) break
        chain.pop()
      }
      chain.push(p)
    }
    return chain.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
