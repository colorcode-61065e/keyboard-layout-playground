import { expect, it } from 'vitest'
import { clientPointToViewport, clientPointToWorld, worldPointToClient } from './svgCoordinates'
import { matrix, testSvg } from './testSvg'

it.each([8, 16, 64, 128, 512])('World → Client → World at %s px/u with pan, page offset and non-square viewport', scale => {
  const { svg } = testSvg(matrix(scale, 0, 0, scale, 317.5, -28.75))
  const world = { x: -11.125, y: 6.38 }
  const client = worldPointToClient(svg, world)!
  expect(client).toEqual({ x: world.x * scale + 317.5, y: world.y * scale - 28.75 })
  const result = clientPointToWorld(svg, client)!
  expect(result.x).toBeCloseTo(world.x, 10)
  expect(result.y).toBeCloseTo(world.y, 10)
})
it('uses the full CTM inverse, including rotated / skewed ancestors', () => {
  const { svg } = testSvg(matrix(64, 3, 7, 80, -100, 700))
  const world = { x: -20, y: 3 }
  const result = clientPointToWorld(svg, worldPointToClient(svg, world)!)!
  expect(result.x).toBeCloseTo(world.x)
  expect(result.y).toBeCloseTo(world.y)
})
it('CTM adapter returns viewport CSS pixels for batched wheel anchoring', () => {
  const { svg } = testSvg()
  expect(clientPointToViewport(svg, { x: 137, y: 91 }, { width: 800, height: 480 })).toEqual({ x: 137, y: 91 })
})
it('unavailable and singular CTM do not produce invalid world points', () => {
  const { svg, raw } = testSvg(matrix(0, 0, 0, 0, 0, 0))
  expect(clientPointToWorld(svg, { x: 1, y: 1 })).toBeUndefined()
  Object.assign(raw, { getScreenCTM: () => null })
  expect(clientPointToWorld(svg, { x: 1, y: 1 })).toBeUndefined()
  expect(worldPointToClient(svg, { x: 1, y: 1 })).toBeUndefined()
})
