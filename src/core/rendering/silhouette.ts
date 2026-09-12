import { shapeRectangles } from '../geometry/keyShape'
import type { Bounds } from '../geometry/rect'
import type { KeyShape, Point } from '../model/geometry'
import type { KeySilhouette } from './types'

const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)
const inside = (r: Bounds, x: number, y: number) => x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY

/** Rectangular erosion of the UNION, not a union of separately inset caps.
 * Partition at all translated boundaries; each cell has constant erosion membership.
 * This preserves joins (including edge-touching rectangles) without internal seams.
 */
export function computeSilhouette(shape: KeyShape, insetX: number, insetY: number, radius: number, shiftY = 0): KeySilhouette {
  const rects = shapeRectangles(shape)
  const xs = sorted(rects.flatMap(r => [r.minX - insetX, r.minX + insetX, r.maxX - insetX, r.maxX + insetX]))
  const ys = sorted(rects.flatMap(r => [r.minY - insetY, r.minY + insetY, r.maxY - insetY, r.maxY + insetY]))
  function covered(x: number, y: number): boolean {
    const left = x - insetX, right = x + insetX, top = y - insetY, bottom = y + insetY
    const xx = sorted([left, right, ...rects.flatMap(r => [r.minX, r.maxX]).filter(v => v > left && v < right)])
    const yy = sorted([top, bottom, ...rects.flatMap(r => [r.minY, r.maxY]).filter(v => v > top && v < bottom)])
    const samples = (values: number[]) => values.length === 1 ? values : values.slice(1).map((v, i) => (values[i] + v) / 2)
    for (const sx of samples(xx)) for (const sy of samples(yy)) {
      if (!rects.some(r => inside(r, sx, sy))) return false
    }
    return true
  }
  const occupied = new Set<string>()
  for (let x = 0; x < xs.length - 1; x++) for (let y = 0; y < ys.length - 1; y++) {
    if (covered((xs[x] + xs[x + 1]) / 2, (ys[y] + ys[y + 1]) / 2)) occupied.add(x + ',' + y)
  }
  type Edge = { from: string; to: string; direction: number }
  const edges: Edge[] = []
  const node = (x: number, y: number) => x + ',' + y
  for (let x = 0; x < xs.length - 1; x++) for (let y = 0; y < ys.length - 1; y++) {
    if (!occupied.has(node(x, y))) continue
    if (!occupied.has(node(x, y - 1))) edges.push({ from: node(x, y), to: node(x + 1, y), direction: 0 })
    if (!occupied.has(node(x + 1, y))) edges.push({ from: node(x + 1, y), to: node(x + 1, y + 1), direction: 1 })
    if (!occupied.has(node(x, y + 1))) edges.push({ from: node(x + 1, y + 1), to: node(x, y + 1), direction: 2 })
    if (!occupied.has(node(x - 1, y))) edges.push({ from: node(x, y + 1), to: node(x, y), direction: 3 })
  }
  const remaining = new Set(edges)
  const contours: Point[][] = []
  for (const first of edges) {
    if (!remaining.has(first)) continue
    const contour: Point[] = []
    let edge = first
    do {
      remaining.delete(edge)
      const [x, y] = edge.from.split(',').map(Number)
      contour.push({ x: xs[x], y: ys[y] + shiftY })
      if (edge.to === first.from) break
      // At a corner-touch, follow the right turn to keep separate contours.
      const next = edges.filter(e => remaining.has(e) && e.from === edge.to)
        .sort((a, b) => ((a.direction - edge.direction + 3) % 4) - ((b.direction - edge.direction + 3) % 4))[0]
      if (!next) throw new Error('Unclosed key silhouette')
      edge = next
    } while (remaining.size)
    contours.push(contour.filter((p, i) => {
      const a = contour[(i + contour.length - 1) % contour.length], b = contour[(i + 1) % contour.length]
      return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y))
    }))
  }
  const roundedContours = contours.map(points => points.map((p, i) => {
    const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length]
    const before = Math.hypot(a.x - p.x, a.y - p.y), after = Math.hypot(b.x - p.x, b.y - p.y)
    const r = Math.min(radius, before / 2, after / 2)
    const toward = (q: Point, length: number) => ({ x: p.x + (q.x - p.x) * r / length, y: p.y + (q.y - p.y) * r / length })
    return { entry: toward(a, before), corner: { ...p }, exit: toward(b, after) }
  }))
  return { contours, radius, roundedContours }
}
export function primaryVisualBounds(shape: KeyShape, insetX: number, insetY: number, shiftY = 0): Bounds {
  // A positive Formal shape can be smaller than decoration insets. Collapse only visual boxes.
  const x = Math.min(insetX, shape.primary.width / 2), y = Math.min(insetY, shape.primary.height / 2)
  return { minX: x, maxX: shape.primary.width - x, minY: y + shiftY, maxY: shape.primary.height - y + shiftY }
}
