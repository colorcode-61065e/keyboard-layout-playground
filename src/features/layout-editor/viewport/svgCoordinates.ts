import type { Point } from '../../../core/model/geometry'
import type { ViewportSizePx } from '../../../core/viewport/types'

/** Single DOM boundary: client CSS px must pass through the root SVG CTM. */
export function clientPointToWorld(svg: SVGSVGElement, client: Point): Point | undefined {
  const matrix = svg.getScreenCTM()
  if (!matrix || !Number.isFinite(matrix.a * matrix.d - matrix.b * matrix.c)
    || matrix.a * matrix.d - matrix.b * matrix.c === 0) return undefined
  const point = svg.createSVGPoint()
  point.x = client.x
  point.y = client.y
  const result = point.matrixTransform(matrix.inverse())
  return Number.isFinite(result.x) && Number.isFinite(result.y) ? { x: result.x, y: result.y } : undefined
}
export function worldPointToClient(svg: SVGSVGElement, world: Point): Point | undefined {
  const matrix = svg.getScreenCTM()
  if (!matrix || !Number.isFinite(matrix.a * matrix.d - matrix.b * matrix.c)
    || matrix.a * matrix.d - matrix.b * matrix.c === 0) return undefined
  const point = svg.createSVGPoint()
  point.x = world.x
  point.y = world.y
  const result = point.matrixTransform(matrix)
  return Number.isFinite(result.x) && Number.isFinite(result.y) ? { x: result.x, y: result.y } : undefined
}
/** Read displayed viewBox as well as CTM, so queued wheel events can use the latest runtime state. */
export function clientPointToViewport(svg: SVGSVGElement, client: Point, size: ViewportSizePx): Point | undefined {
  const world = clientPointToWorld(svg, client)
  const box = svg.viewBox.baseVal
  if (!world || box.width <= 0 || box.height <= 0) return undefined
  return { x: (world.x - box.x) / box.width * size.width, y: (world.y - box.y) / box.height * size.height }
}
