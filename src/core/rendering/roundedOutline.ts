import type { Bounds } from '../geometry/rect'
import type { Point } from '../model/geometry'
import { convexHull, pointConvexDistance, pointSegmentDistance } from '../geometry/convexGap'

/**
 * One line around several convex shapes, at least `margin` away from each of them, with round corners and no holes:
 *
 * 1. the shapes are grown by `reach`, which closes every gap narrower than twice that;
 * 2. only the outermost line of what they cover together is followed, so holes are gone;
 * 3. that line is moved back in until `margin` is left. Outer corners get the radius `margin`, inner ones
 *    `reach - margin`.
 *
 * Everything stays straight lines and circular arcs: a shape of any rotation is as exact as an upright one.
 */

interface Line { readonly kind: 'line'; readonly from: Point; readonly to: Point }
/** Angles in radians; a positive sweep is clockwise on the screen (y down). */
interface Arc { readonly kind: 'arc'; readonly center: Point; readonly radius: number; readonly start: number; readonly sweep: number }
export type OutlineCurve = Line | Arc
export interface RoundedOutline {
  readonly loops: readonly (readonly OutlineCurve[])[]
  readonly bounds: Bounds
}

const TAU = 2 * Math.PI
/** Points closer than this are the same point. */
const SAME = 1e-5
/** How far inside a shape a curve may be and still count as on its edge, tried in turn: where shapes nearly touch,
 * the parts too short to follow are left out, and the ends beside them are up to 4 * SAME apart. */
const DEPTHS = [1e-7, 1e-6, 1e-5, 5e-5] as const

const polar = (center: Point, radius: number, angle: number): Point =>
  ({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) })
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const positive = (angle: number) => ((angle % TAU) + TAU) % TAU

/** The point at `t`, 0 to 1 along the curve. */
export function curvePoint(curve: OutlineCurve, t: number): Point {
  return curve.kind === 'line'
    ? { x: curve.from.x + (curve.to.x - curve.from.x) * t, y: curve.from.y + (curve.to.y - curve.from.y) * t }
    : polar(curve.center, curve.radius, curve.start + curve.sweep * t)
}
const curveLength = (curve: OutlineCurve) => curve.kind === 'line' ? apart(curve.from, curve.to) : Math.abs(curve.sweep) * curve.radius
function curvePart(curve: OutlineCurve, t0: number, t1: number): OutlineCurve {
  return curve.kind === 'line' ? { kind: 'line', from: curvePoint(curve, t0), to: curvePoint(curve, t1) }
    : { ...curve, start: curve.start + curve.sweep * t0, sweep: curve.sweep * (t1 - t0) }
}
/** Direction of travel. */
function heading(curve: OutlineCurve, t: number): number {
  if (curve.kind === 'line') return Math.atan2(curve.to.y - curve.from.y, curve.to.x - curve.from.x)
  return curve.start + curve.sweep * t + Math.sign(curve.sweep) * Math.PI / 2
}
/** Where on the curve the point nearest to `p` is: below 0 or above 1 when past an end. */
function parameterOf(curve: OutlineCurve, p: Point): number {
  if (curve.kind === 'line') {
    const dx = curve.to.x - curve.from.x, dy = curve.to.y - curve.from.y
    return ((p.x - curve.from.x) * dx + (p.y - curve.from.y) * dy) / (dx * dx + dy * dy)
  }
  const turn = positive((Math.atan2(p.y - curve.center.y, p.x - curve.center.x) - curve.start) * Math.sign(curve.sweep))
  const size = Math.abs(curve.sweep)
  return (turn > size + (TAU - size) / 2 ? turn - TAU : turn) / size
}
function curveDistance(curve: OutlineCurve, p: Point): number {
  if (curve.kind === 'line') return pointSegmentDistance(p, curve.from, curve.to)
  const t = parameterOf(curve, p)
  return t >= 0 && t <= 1 ? Math.abs(apart(p, curve.center) - curve.radius)
    : Math.min(apart(p, curvePoint(curve, 0)), apart(p, curvePoint(curve, 1)))
}
function curveBounds(curve: OutlineCurve): Bounds {
  const points = [curvePoint(curve, 0), curvePoint(curve, 1)]
  if (curve.kind === 'arc') for (let quarter = 0; quarter < 4; quarter++) {
    const p = polar(curve.center, curve.radius, quarter * Math.PI / 2)
    const t = parameterOf(curve, p)
    if (t > 0 && t < 1) points.push(p)
  }
  return { minX: Math.min(...points.map(p => p.x)), minY: Math.min(...points.map(p => p.y)),
    maxX: Math.max(...points.map(p => p.x)), maxY: Math.max(...points.map(p => p.y)) }
}
const boundsApart = (a: Bounds, b: Bounds, distance: number) => a.minX - b.maxX > distance || b.minX - a.maxX > distance
  || a.minY - b.maxY > distance || b.minY - a.maxY > distance

/** Where the full lines or circles of two curves meet. */
function crossings(a: OutlineCurve, b: OutlineCurve): Point[] {
  if (a.kind === 'arc' && b.kind === 'line') return crossings(b, a)
  if (a.kind === 'line') {
    const dx = a.to.x - a.from.x, dy = a.to.y - a.from.y
    if (b.kind === 'line') {
      const ex = b.to.x - b.from.x, ey = b.to.y - b.from.y
      const cross = dx * ey - dy * ex
      if (Math.abs(cross) < 1e-12) return []
      return [curvePoint(a, ((b.from.x - a.from.x) * ey - (b.from.y - a.from.y) * ex) / cross)]
    }
    const length = Math.hypot(dx, dy), ux = dx / length, uy = dy / length
    const along = (b.center.x - a.from.x) * ux + (b.center.y - a.from.y) * uy
    const foot = { x: a.from.x + ux * along, y: a.from.y + uy * along }
    const square = b.radius ** 2 - (foot.x - b.center.x) ** 2 - (foot.y - b.center.y) ** 2
    if (square < -SAME * SAME) return []
    const half = Math.sqrt(Math.max(0, square))
    return [{ x: foot.x - ux * half, y: foot.y - uy * half }, { x: foot.x + ux * half, y: foot.y + uy * half }]
  }
  if (b.kind === 'line') return []
  const dx = b.center.x - a.center.x, dy = b.center.y - a.center.y
  const between = Math.hypot(dx, dy)
  if (between < 1e-12) return []
  const along = (between ** 2 + a.radius ** 2 - b.radius ** 2) / (2 * between)
  const square = a.radius ** 2 - along ** 2
  if (square < -SAME * SAME) return []
  const half = Math.sqrt(Math.max(0, square)), ux = dx / between, uy = dy / between
  const foot = { x: a.center.x + ux * along, y: a.center.y + uy * along }
  return [{ x: foot.x - uy * half, y: foot.y + ux * half }, { x: foot.x + uy * half, y: foot.y - ux * half }]
}

/** The curves cut wherever they meet, and of the parts those `keep` wants, each only once. */
function splitCurves(curves: readonly OutlineCurve[], neighbours: (index: number) => readonly number[],
  keep: (middle: Point, index: number) => boolean): OutlineCurve[] {
  const boxes = curves.map(curveBounds)
  const parts: OutlineCurve[] = []
  const seen = new Map<string, { middle: Point; heading: number }[]>()
  curves.forEach((curve, index) => {
    const cuts = [0, 1]
    for (const other of neighbours(index)) {
      if (other === index || boundsApart(boxes[index], boxes[other], SAME)) continue
      // The ends too: curves that run along each other for a while meet nowhere else.
      for (const p of [...crossings(curve, curves[other]), curvePoint(curves[other], 0), curvePoint(curves[other], 1)]) {
        if (curveDistance(curve, p) > SAME || curveDistance(curves[other], p) > SAME) continue
        const t = parameterOf(curve, p)
        if (t > 0 && t < 1) cuts.push(t)
      }
    }
    cuts.sort((a, b) => a - b)
    const length = curveLength(curve)
    let last = 0
    for (const cut of cuts) {
      if ((cut - last) * length <= SAME) continue
      const middle = curvePoint(curve, (last + cut) / 2)
      if (keep(middle, index)) {
        const part = curvePart(curve, last, cut), direction = heading(curve, (last + cut) / 2)
        const cellX = Math.round(middle.x * 100), cellY = Math.round(middle.y * 100)
        const same = [-1, 0, 1].some(x => [-1, 0, 1].some(y => seen.get(`${cellX + x},${cellY + y}`)?.some(item =>
          apart(item.middle, middle) < 2 * SAME && Math.cos(item.heading - direction) > .999)))
        if (!same) {
          parts.push(part)
          const cell = `${cellX},${cellY}`
          seen.set(cell, [...seen.get(cell) ?? [], { middle, heading: direction }])
        }
      }
      last = cut
    }
  })
  return parts
}

/**
 * Follows the parts from `first` until it is back there; where several go on, the outermost. A loose end before the loop
 * is left out. Undefined when it leads nowhere. Every part it went along is used, for none of them leads elsewhere.
 */
function followLoop(parts: readonly OutlineCurve[], first: number, used: Set<number>): OutlineCurve[] | undefined {
  const chain: number[] = []
  const origin = curvePoint(parts[first], 0)
  let current = first
  for (;;) {
    used.add(current)
    chain.push(current)
    const end = curvePoint(parts[current], 1), direction = heading(parts[current], 1)
    if (apart(end, origin) < 4 * SAME) return chain.map(index => parts[index])
    let next = -1, best = Infinity
    parts.forEach((part, index) => {
      if (used.has(index) || apart(curvePoint(part, 0), end) >= 4 * SAME) return
      // The outside is on the left, and turning left makes the angle smaller.
      const turn = positive(heading(part, 0) - direction + Math.PI)
      if (turn < best) { best = turn; next = index }
    })
    if (next < 0) {
      const back = chain.findIndex(index => apart(curvePoint(parts[index], 0), end) < 4 * SAME)
      return back < 0 ? undefined : chain.slice(back).map(index => parts[index])
    }
    current = next
  }
}

/** Above 0 when the loop goes clockwise on the screen. */
function loopArea(loop: readonly OutlineCurve[]): number {
  const points = loop.flatMap(curve => curve.kind === 'line' ? [curve.from] : [0, .25, .5, .75].map(t => curvePoint(curve, t)))
  return points.reduce((sum, a, index) => { const b = points[(index + 1) % points.length]; return sum + a.x * b.y - b.x * a.y }, 0) / 2
}

/** Joins what was cut without need: parts of one line, or of one circle. */
function joinCurves(loop: readonly OutlineCurve[]): OutlineCurve[] {
  const result: OutlineCurve[] = []
  const join = (a: OutlineCurve, b: OutlineCurve): OutlineCurve | undefined => {
    if (a.kind === 'line' && b.kind === 'line') {
      return Math.cos(heading(a, 1) - heading(b, 0)) > 1 - 1e-12 ? { kind: 'line', from: a.from, to: b.to } : undefined
    }
    if (a.kind === 'arc' && b.kind === 'arc' && a.sweep * b.sweep > 0 && Math.abs(a.radius - b.radius) < SAME
      && apart(a.center, b.center) < SAME) return { ...a, sweep: a.sweep + b.sweep }
    return undefined
  }
  for (const curve of loop) {
    const joined = result.length ? join(result[result.length - 1], curve) : undefined
    if (joined) result[result.length - 1] = joined
    else result.push(curve)
  }
  if (result.length > 2) {
    const joined = join(result[result.length - 1], result[0])
    if (joined) { result.pop(); result[0] = joined }
  }
  return result
}

/** The outline of one convex shape grown by `reach`: its edges moved out, and an arc around each corner. */
function grownShape(shape: readonly Point[], reach: number): OutlineCurve[] {
  const normals = shape.map((a, index) => {
    const b = shape[(index + 1) % shape.length]
    return Math.atan2(-(b.x - a.x), b.y - a.y)
  })
  return shape.flatMap((a, index): OutlineCurve[] => {
    const b = shape[(index + 1) % shape.length]
    const normal = normals[index], next = normals[(index + 1) % shape.length]
    return [{ kind: 'line', from: polar(a, reach, normal), to: polar(b, reach, normal) },
      { kind: 'arc', center: b, radius: reach, start: normal, sweep: positive(next - normal) }]
  })
}

/** Steps 1 and 2. */
function outermostLoop(shapes: readonly (readonly Point[])[], reach: number, depth: number): OutlineCurve[] | undefined {
  const boxes = shapes.map(shape => ({ minX: Math.min(...shape.map(p => p.x)), minY: Math.min(...shape.map(p => p.y)),
    maxX: Math.max(...shape.map(p => p.x)), maxY: Math.max(...shape.map(p => p.y)) }))
  const near = shapes.map((_, index) => shapes.map((__, other) => other)
    .filter(other => other !== index && !boundsApart(boxes[index], boxes[other], 2 * reach)))
  const curves: OutlineCurve[] = [], owners: number[] = []
  const byShape: number[][] = shapes.map(() => [])
  shapes.forEach((shape, owner) => {
    for (const curve of grownShape(shape, reach)) {
      const ends = [curvePoint(curve, 0), curvePoint(curve, 1)]
      if (curve.kind === 'arc') ends.push(polar(curve.center, curve.radius / Math.cos(curve.sweep / 2), curve.start + curve.sweep / 2))
      // A grown shape is convex: it covers the whole curve when it covers its ends and the corner around it.
      // This leaves out nearly everything between the keys at once.
      if (near[owner].some(other => ends.every(p => pointConvexDistance(shapes[other], p) < reach - SAME))) continue
      byShape[owner].push(curves.length)
      curves.push(curve)
      owners.push(owner)
    }
  })
  const candidates = near.map((list, owner) => [owner, ...list].flatMap(shape => byShape[shape]))
  const parts = splitCurves(curves, index => candidates[owners[index]],
    (middle, index) => near[owners[index]].every(other => pointConvexDistance(shapes[other], middle) >= reach - depth))
  let first = -1, left = Infinity
  parts.forEach((part, index) => { const { minX } = curveBounds(part); if (minX < left - SAME) { left = minX; first = index } })
  const loop = first < 0 ? undefined : followLoop(parts, first, new Set())
  return loop && joinCurves(loop)
}

/** Step 3. */
function movedIn(loop: readonly OutlineCurve[], distance: number, depth: number): OutlineCurve[][] {
  const curves: OutlineCurve[] = []
  loop.forEach((curve, index) => {
    if (curve.kind === 'line') {
      const inward = heading(curve, 0) + Math.PI / 2
      curves.push({ kind: 'line', from: polar(curve.from, distance, inward), to: polar(curve.to, distance, inward) })
    } else curves.push({ ...curve, radius: curve.radius - distance })
    // Grown shapes meet only in inner corners, where the line turns left: the curve goes around that corner. Two that
    // just touch, 2 * reach apart, turn it right back; a smooth join is a rounding error to either side of no turn.
    const turn = positive(heading(curve, 1) - heading(loop[(index + 1) % loop.length], 0))
    if (turn > 1e-9 && turn < 1.5 * Math.PI) curves.push({ kind: 'arc', center: curvePoint(curve, 1), radius: distance,
      start: heading(curve, 1) + Math.PI / 2, sweep: -turn })
  })
  const all = curves.map((_, index) => index)
  const parts = splitCurves(curves, () => all, middle => loop.every(curve => curveDistance(curve, middle) >= distance - depth))
  const used = new Set<number>()
  const loops: OutlineCurve[][] = []
  for (let first = 0; first < parts.length; first++) if (!used.has(first)) {
    const found = followLoop(parts, first, used)
    if (found && loopArea(found) > SAME) loops.push(joinCurves(found))
  }
  return loops
}

/** Whether every corner of the shape keeps the margin from one of the loops. */
function covered(loops: readonly (readonly OutlineCurve[])[], shape: readonly Point[], margin: number): boolean {
  return loops.some(loop => shape.every(corner => loop.every(curve => curveDistance(curve, corner) >= margin - 10 * SAME)))
}

/**
 * Outlines at several margins around the same shapes, each corner list clockwise on the screen. The shapes have to be
 * one group: with gaps below `2 * reach`. Every margin is above 0 and below `reach`.
 */
export function computeRoundedOutlines(shapes: readonly (readonly Point[])[], reach: number, margins: readonly number[]): RoundedOutline[] {
  const attempt = (list: readonly (readonly Point[])[], depth: number) => {
    const loop = outermostLoop(list, reach, depth)
    if (!loop) return undefined
    const outlines: OutlineCurve[][][] = []
    for (const margin of margins) {
      let loops: OutlineCurve[][] | undefined
      for (const inner of DEPTHS) {
        loops = movedIn(loop, reach - margin, inner)
        if (list.every(shape => covered(loops!, shape, margin))) break
        loops = undefined
      }
      if (!loops) return undefined
      outlines.push(loops)
    }
    return outlines
  }
  let outlines: OutlineCurve[][][] | undefined
  for (const depth of DEPTHS) if ((outlines = attempt(shapes, depth))) break
  // Shapes that touch in a way rounding makes ambiguous at every depth: the hull has no inner corners to get wrong.
  outlines ??= attempt([convexHull(shapes.flat())], DEPTHS[0])!
  return outlines.map(loops => {
    const boxes = loops.flat().map(curveBounds)
    return { loops, bounds: { minX: clean(Math.min(...boxes.map(b => b.minX))), minY: clean(Math.min(...boxes.map(b => b.minY))),
      maxX: clean(Math.max(...boxes.map(b => b.maxX))), maxY: clean(Math.max(...boxes.map(b => b.maxY))) } }
  })
}

/** Steps of 1/100000 u: far below a pixel, and above what sine and cosine differ by between browsers. */
function clean(value: number): number {
  return Math.round(value * 1e5) / 1e5 + 0
}

export function outlinePath({ loops }: RoundedOutline): string {
  const at = (p: Point) => `${clean(p.x)} ${clean(p.y)}`
  return loops.map(loop => `M ${at(curvePoint(loop[0], 0))} ` + loop.map(curve => curve.kind === 'line' ? `L ${at(curve.to)}`
    : `A ${clean(curve.radius)} ${clean(curve.radius)} 0 ${Math.abs(curve.sweep) > Math.PI ? 1 : 0} ${curve.sweep > 0 ? 1 : 0} ${at(curvePoint(curve, 1))}`)
    .join(' ') + ' Z').join(' ')
}

/** Whether the outline goes around the point. */
export function outlineContains({ loops }: RoundedOutline, p: Point): boolean {
  return loops.some(loop => {
    const points = loop.flatMap(curve => curve.kind === 'line' ? [curve.from]
      : Array.from({ length: 16 }, (_, index) => curvePoint(curve, index / 16)))
    return points.reduce((inside, a, index) => {
      const b = points[(index + 1) % points.length]
      return (a.y > p.y) !== (b.y > p.y) && p.x < a.x + (p.y - a.y) / (b.y - a.y) * (b.x - a.x) ? !inside : inside
    }, false)
  })
}
