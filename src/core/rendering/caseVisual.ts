import type { Bounds } from '../geometry/rect'
import { convexGap, convexHull, insideConvex } from '../geometry/convexGap'
import { keyWorldVertices } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import type { Point } from '../model/geometry'
import type { KeyboardLayout } from '../model/layout'
import { contrastRatio, mixColor } from './color'
import { computeRoundedOutlines, outlinePath } from './roundedOutline'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { CaseVisual, KeyVisualModel } from './types'

/** In u, unless it says otherwise. */
export const CASE_TOKENS = Object.freeze({
  /** Keys at most this far apart belong to one keyboard: more than the 1 u beside a navigation cluster, less than
   * the 1.68 u between the halves of a split one with 16 mm keys. */
  maximumGap: 1.25,
  /** Keys that face each other over at least this width get the gap between them filled straight. */
  minimumFacing: .25,
  /** Room between the keys and the outer edge, in every direction; also the radius of the outer corners. */
  bezel: .3,
  /** The same for the plate below the keys. */
  plateMargin: .08,
  /** Notches narrower than twice this are filled. The radius of the inner corners is this less the bezel. */
  reach: 1,
  /** Width of the lit and the shaded edge. */
  edge: .025,
  /** How far the colour of the keys is mixed with black; the later ones where it would melt into the background. */
  darken: [.18, .24, .3, .36] as const,
  /** How far it is mixed with white instead, on a background as dark as itself. */
  lighten: [.12, .18, .24, .32] as const,
  /** The least contrast between the case and the background (WCAG ratio). */
  minimumContrast: 1.3,
  plateDarken: .14,
  highlight: .35,
  shade: .3,
})

/** Which keys get a case. `tagIds` counts only for 'tags': one case for each. */
export interface CaseSelection {
  readonly range: 'auto' | 'tags'
  readonly tagIds: readonly string[]
}

/** The one or two rectangles of a key where they really are, each clockwise on the screen. */
function keyRectangles(key: KeyGeometrySnapshot): Point[][] {
  const vertices = keyWorldVertices(key)
  return Array.from({ length: vertices.length / 4 }, (_, index) => vertices.slice(index * 4, index * 4 + 4))
}

/** Keys that belong together, as indexes in their order: from any one to any other over gaps of at most `maximumGap`. */
export function groupNearKeys(keys: readonly KeyGeometrySnapshot[], maximumGap: number = CASE_TOKENS.maximumGap): number[][] {
  const shapes = keys.map(keyRectangles)
  const boxes = shapes.map(shape => { const all = shape.flat(); return { minX: Math.min(...all.map(p => p.x)), minY: Math.min(...all.map(p => p.y)),
    maxX: Math.max(...all.map(p => p.x)), maxY: Math.max(...all.map(p => p.y)) } })
  // Positions are decimals: 0.75 may come out as 0.7500000000000001.
  const limit = maximumGap + 1e-6
  const near = (a: number, b: number) => boxes[a].minX - boxes[b].maxX <= limit && boxes[b].minX - boxes[a].maxX <= limit
    && boxes[a].minY - boxes[b].maxY <= limit && boxes[b].minY - boxes[a].maxY <= limit
    && shapes[a].some(first => shapes[b].some(second => convexGap(first, second) <= limit))
  const left = new Set(keys.keys())
  const groups: number[][] = []
  for (const start of keys.keys()) if (left.delete(start)) {
    const group = [start]
    for (const index of group) for (const other of left) if (near(index, other)) { left.delete(other); group.push(other) }
    groups.push(group.sort((a, b) => a - b))
  }
  return groups
}

/** The part of a convex polygon whose distance along `axis` from the origin is within the range. */
function clipAlong(polygon: readonly Point[], axis: Point, from: number, to: number): Point[] {
  const along = (p: Point) => p.x * axis.x + p.y * axis.y
  const cut = (points: readonly Point[], depth: (p: Point) => number) => points.flatMap((a, index) => {
    const b = points[(index + 1) % points.length], da = depth(a), db = depth(b)
    const crossing = da * db < 0 ? [{ x: a.x + (b.x - a.x) * da / (da - db), y: a.y + (b.y - a.y) * da / (da - db) }] : []
    return da >= 0 ? [a, ...crossing] : crossing
  })
  return cut(cut(polygon, p => along(p) - from), p => to - along(p))
}

/**
 * Fills the gaps between keys that face each other, such as beside the up arrow or between Esc and F1: from one key
 * to the other, as wide as both are. Without it the edge of the case would sag into every such gap.
 */
function gapFillers(shapes: readonly (readonly Point[])[]): Point[][] {
  const { maximumGap, minimumFacing } = CASE_TOKENS
  const middles = shapes.map(shape => ({ x: (shape[0].x + shape[2].x) / 2, y: (shape[0].y + shape[2].y) / 2 }))
  const reach = shapes.map((shape, index) => Math.hypot(shape[0].x - middles[index].x, shape[0].y - middles[index].y))
  const fillers: Point[][] = []
  shapes.forEach((first, a) => {
    const near = [...shapes.keys()].filter(b => Math.hypot(middles[a].x - middles[b].x, middles[a].y - middles[b].y) <= reach[a] + reach[b] + maximumGap)
    for (const b of near) {
      if (b <= a) continue
      const second = shapes[b], gap = convexGap(first, second)
      if (gap < 1e-6 || gap > maximumGap + 1e-6) continue
      for (const [p, q] of [[first[0], first[1]], [first[1], first[2]], [second[0], second[1]], [second[1], second[2]]]) {
        const length = Math.hypot(q.x - p.x, q.y - p.y), axis = { x: (q.x - p.x) / length, y: (q.y - p.y) / length }
        const range = (shape: readonly Point[]) => { const all = shape.map(point => point.x * axis.x + point.y * axis.y); return [Math.min(...all), Math.max(...all)] }
        const [from1, to1] = range(first), [from2, to2] = range(second)
        const from = Math.max(from1, from2), to = Math.min(to1, to2)
        if (to - from < minimumFacing) continue
        const filler = convexHull([...clipAlong(first, axis, from, to), ...clipAlong(second, axis, from, to)])
        // In a block of keys nearly every such gap has a key in it already.
        const probes = [.02, .25, .5, .75, .98].flatMap(u => [.02, .25, .5, .75, .98].map(v => ({ u, v })))
        const across = { x: -axis.y, y: axis.x }
        const [depths1, depths2] = [first, second].map(shape => shape.map(point => point.x * across.x + point.y * across.y))
        const low = Math.min(Math.max(...depths1), Math.max(...depths2)), high = Math.max(Math.min(...depths1), Math.min(...depths2))
        if (probes.some(({ u, v }) => {
          const s = from + (to - from) * u, d = low + (high - low) * v
          const point = { x: axis.x * s + across.x * d, y: axis.y * s + across.y * d }
          return insideConvex(filler, point) && !near.some(index => insideConvex(shapes[index], point))
        })) fillers.push(filler)
      }
    }
  })
  return fillers
}

/** What each case goes around. The keys of a tag that are apart get their convex hull, so that they have one case. */
export function caseShapes(layout: Pick<KeyboardLayout, 'keys' | 'tags'>, selection: CaseSelection): Point[][][] {
  const rectangles = (keys: readonly KeyGeometrySnapshot[]) => {
    const shapes = keys.flatMap(keyRectangles)
    return [...shapes, ...gapFillers(shapes)]
  }
  if (selection.range === 'auto') return groupNearKeys(layout.keys).map(group => rectangles(group.map(index => layout.keys[index])))
  return layout.tags.filter(tag => selection.tagIds.includes(tag.id)).flatMap(tag => {
    const keys = layout.keys.filter(key => key.tagIds.includes(tag.id))
    if (!keys.length) return []
    return [groupNearKeys(keys).length === 1 ? rectangles(keys) : [convexHull(keys.flatMap(keyWorldVertices))]]
  })
}

/** The colour most keys are drawn in, of the first key on a tie. A JEWEL key counts with its base. */
export function mostCommonKeyColor(keys: readonly KeyVisualModel[]): string {
  const counts = new Map<string, number>()
  for (const { body } of keys) {
    const color = (body.kind === 'jewel' ? body.baseColor : body.topColor).value.toUpperCase()
    counts.set(color, (counts.get(color) ?? 0) + 1)
  }
  let best: string = DEFAULT_RENDER_TOKENS.colors.standard, most = 0
  for (const [color, count] of counts) if (count > most) { best = color; most = count }
  return best
}

/** A little darker than the keys. Where that looks like the background: darker still, or lighter on a dark one. */
export function automaticCaseColor(keys: readonly KeyVisualModel[], background?: string): string {
  const key = mostCommonKeyColor(keys)
  const { darken, lighten, minimumContrast } = CASE_TOKENS
  const candidates = [...darken.map(amount => mixColor(key, '#000000', amount)), ...lighten.map(amount => mixColor(key, '#FFFFFF', amount))]
  if (background === undefined) return candidates[0]
  return candidates.find(color => contrastRatio(color, background) >= minimumContrast)
    ?? candidates.reduce((best, color) => contrastRatio(color, background) > contrastRatio(best, background) ? color : best)
}

export function computeCaseVisuals(layout: Pick<KeyboardLayout, 'keys' | 'tags'>, selection: CaseSelection, color: string): CaseVisual[] {
  const { bezel, plateMargin, reach, edge, plateDarken, highlight, shade } = CASE_TOKENS
  const plate = mixColor(color, '#000000', plateDarken)
  const light = DEFAULT_RENDER_TOKENS.lighting.direction
  // As far as the edge is wide, measured along the light, so that the shifted shape stays within the outer one.
  const shift = edge / Math.hypot(light.x, light.y)
  const level = (outer: string, inner: string, fill: string, away: 1 | -1) => ({ outer, inner, fill,
    offset: { x: light.x * shift * away, y: light.y * shift * away },
    outerColor: mixColor(fill, '#000000', shade), litColor: mixColor(fill, '#FFFFFF', highlight) })
  return caseShapes(layout, selection).map((shapes): CaseVisual => {
    const [outer, face, hollow, floor] = computeRoundedOutlines(shapes, reach, [bezel, bezel - edge, plateMargin, plateMargin - edge])
    // The case stands up and the plate lies deeper: the light falls on opposite edges.
    return { bounds: outer.bounds, body: level(outlinePath(outer), outlinePath(face), color, 1),
      plate: level(outlinePath(hollow), outlinePath(floor), plate, -1) }
  })
}

export function caseBounds(cases: readonly CaseVisual[]): Bounds | undefined {
  if (!cases.length) return undefined
  return { minX: Math.min(...cases.map(item => item.bounds.minX)), minY: Math.min(...cases.map(item => item.bounds.minY)),
    maxX: Math.max(...cases.map(item => item.bounds.maxX)), maxY: Math.max(...cases.map(item => item.bounds.maxY)) }
}
