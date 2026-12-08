import { expect, it } from 'vitest'
import { importToml } from '../../core/io/toml/import'
import { computeSelectionBounds } from '../../core/geometry/selection'
import { computePreviewView, PREVIEW_INSET, PREVIEW_PADDING, type PreviewSize } from './previewView'
import { TOML_EDITOR_SAMPLE } from './sample'

const FRAME: PreviewSize = { width: 600, height: 400 }

function boundsOf(toml: string) {
  const result = importToml(toml)
  if (!result.ok) throw new Error('Did not import')
  return computeSelectionBounds(result.layout.keys)
}

/** Where a point in u lands in the frame, in CSS pixels. */
function toFrame(view: ReturnType<typeof computePreviewView>, x: number, y: number) {
  return { x: (x - view.viewBox.x) * view.pixelsPerU, y: (y - view.viewBox.y) * view.pixelsPerU }
}

function expectInsideInset(view: ReturnType<typeof computePreviewView>, bounds: NonNullable<ReturnType<typeof boundsOf>>) {
  const topLeft = toFrame(view, bounds.minX, bounds.minY)
  const bottomRight = toFrame(view, bounds.maxX, bounds.maxY)
  expect(topLeft.x).toBeGreaterThanOrEqual(PREVIEW_INSET.left - 1e-9)
  expect(topLeft.y).toBeGreaterThanOrEqual(PREVIEW_INSET.top - 1e-9)
  expect(bottomRight.x).toBeLessThanOrEqual(FRAME.width - PREVIEW_INSET.right + 1e-9)
  expect(bottomRight.y).toBeLessThanOrEqual(FRAME.height - PREVIEW_INSET.bottom + 1e-9)
}

it('keeps 64px per u and the origin in place as keys are added', () => {
  const layouts = [
    'version = 1\n',
    'version = 1\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n',
    'version = 1\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C"]\n[[run]]\nstart = [0.5, 1]\nkeys = ["D", "E"]\n',
  ]
  for (const toml of layouts) {
    const view = computePreviewView(boundsOf(toml), FRAME)
    expect(view.pixelsPerU).toBe(64)
    expect(toFrame(view, 0, 0)).toEqual({ x: PREVIEW_INSET.left, y: PREVIEW_INSET.top })
    expect(view.viewBox.width * view.pixelsPerU).toBeCloseTo(FRAME.width)
    expect(view.viewBox.height * view.pixelsPerU).toBeCloseTo(FRAME.height)
  }
})

it('shrinks below 64px so a layout larger than the frame fits', () => {
  const bounds = boundsOf('version = 1\n[[run]]\nstart = [0, 0]\nkeys = ' + JSON.stringify(Array.from({ length: 15 }, (_, i) => `K${i}`)) + '\n')!
  const view = computePreviewView(bounds, FRAME)
  expect(view.pixelsPerU).toBeLessThan(64)
  // The width decides: 15u of keys and their padding fill the inset exactly.
  expect(view.pixelsPerU).toBeCloseTo((FRAME.width - PREVIEW_INSET.left - PREVIEW_INSET.right) / (15 + PREVIEW_PADDING))
  expect(toFrame(view, 0, 0)).toEqual({ x: PREVIEW_INSET.left, y: PREVIEW_INSET.top })
  expectInsideInset(view, bounds)
})

it('fits keys at negative coordinates inside the frame', () => {
  const bounds = boundsOf('version = 1\n[[run]]\nstart = [-2, -1.5]\nkeys = ["A", "B", "C", "D"]\n')!
  const view = computePreviewView(bounds, FRAME)
  expectInsideInset(view, bounds)
  // The keys' top-left takes the inset's top-left, with no padding; the origin moves right and down.
  const topLeft = toFrame(view, bounds.minX, bounds.minY)
  expect(topLeft.x).toBeCloseTo(PREVIEW_INSET.left)
  expect(topLeft.y).toBeCloseTo(PREVIEW_INSET.top)
  expect(toFrame(view, 0, 0).x).toBeGreaterThan(PREVIEW_INSET.left)
})

it('moves the origin only by as much as the keys reach past it', () => {
  // A 1u key whose left edge steps from 0 into negative x, at 64px per u.
  for (const left of [0, -.001, -.01, -.05, -.1, -.5]) {
    const view = computePreviewView({ minX: left, minY: 0, maxX: left + 1, maxY: 1 }, FRAME)
    expect(view.pixelsPerU).toBe(64)
    expect(toFrame(view, 0, 0).x).toBeCloseTo(PREVIEW_INSET.left - left * 64)
    expect(toFrame(view, 0, 0).y).toBeCloseTo(PREVIEW_INSET.top)
  }
  // A key rotated 15° at [0, 0] reaches past the origin by its corner only: under 0.3u.
  const bounds = boundsOf('version = 1\n[[run]]\nstart = [0, 0]\nrotation = 15\nkeys = ["A"]\n')!
  const view = computePreviewView(bounds, FRAME)
  const shift = toFrame(view, 0, 0).x - PREVIEW_INSET.left
  expect(shift).toBeGreaterThan(0)
  expect(shift).toBeCloseTo(-bounds.minX * view.pixelsPerU)
  expect(shift).toBeLessThan(PREVIEW_PADDING * 64)
  expectInsideInset(view, bounds)
})

it('draws the sample from the origin at the inset, inside the frame', () => {
  const bounds = boundsOf(TOML_EDITOR_SAMPLE)!
  const view = computePreviewView(bounds, FRAME)
  expect(view.pixelsPerU).toBeLessThanOrEqual(64)
  expect(toFrame(view, 0, 0)).toEqual({ x: PREVIEW_INSET.left, y: PREVIEW_INSET.top })
  expectInsideInset(view, bounds)
})
