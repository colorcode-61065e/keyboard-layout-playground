import { describe, expect, it } from 'vitest'
import { selectKeys } from '../../../core/editor/selectionState'
import { keyAnchorWorld } from '../../../core/geometry/rotation'
import { boundsAnchors } from '../../../core/geometry/rect'
import type { Anchor } from '../../../core/geometry/rect'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { localToWorld } from '../../../core/geometry/transform'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeEditorControlVisual, defaultTransformMode, normalizeTransformMode } from './controlVisual'
import { DEFAULT_EDITOR_CONTROL_TOKENS as T } from './tokens'
import { hitTestEditorControls } from './interactions'
import { matrix, testSvg } from '../viewport/testSvg'

const anchors: Anchor[] = ['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right',
  'bottom-left', 'bottom-center', 'bottom-right']

function fixture() {
  const layout = createDefaultLayout({ name: 'Controls' })
  layout.keys = [
    { ...createDefaultKey({ id: 'iso', position: { x: -2, y: -1 }, primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } }), rotation: 15 },
    { ...createDefaultKey({ id: 'wide', position: { x: 2, y: 1 }, primary: { width: 2, height: 1 } }), rotation: 45 },
  ]
  return layout
}

describe('Editor control visual', () => {
  it.each(anchors)('uses the ISO Local Bounding Box %s anchor and a key-local rotation handle', anchor => {
    const layout = fixture()
    const selection = selectKeys(layout.keys, ['iso'])
    const visual = computeEditorControlVisual(layout, selection, 'rotate-individual', anchor, 100)
    expect(visual.rotationControls).toHaveLength(1)
    const control = visual.rotationControls[0]
    expect(control.pivot).toEqual(keyAnchorWorld(layout.keys[0], anchor))
    expect(control.frameTopCenter).toEqual(localToWorld({ x: .5, y: 0 }, layout.keys[0].position, 15))
    expect(control.handlePosition).toEqual(localToWorld({ x: .5, y: -.28 }, layout.keys[0].position, 15))
  })

  it('places all 8 resize handles on rotated Primary, never on Secondary bounds', () => {
    const layout = fixture()
    const visual = computeEditorControlVisual(layout, selectKeys(layout.keys, ['iso']), 'resize', 'center', 80)
    expect(visual.resizeHandles.map(item => item.target.handle)).toEqual([
      'top-left', 'top', 'top-right', 'right', 'bottom-right', 'bottom', 'bottom-left', 'left'])
    const primary = boundsAnchors({ minX: 0, minY: 0, maxX: 1.25, maxY: 2 })
    expect(visual.resizeHandles[0].position).toEqual(localToWorld(primary['top-left'], layout.keys[0].position, 15))
    expect(visual.resizeHandles[4].position).toEqual(localToWorld(primary['bottom-right'], layout.keys[0].position, 15))
    expect(visual.resizeHandles[0].position).not.toEqual(keyAnchorWorld(layout.keys[0], 'top-left'))
  })

  it('gives every key an individual handle/pivot but selection rotation one World AABB control', () => {
    const layout = fixture()
    const selection = selectKeys(layout.keys, ['iso', 'wide'])
    const individual = computeEditorControlVisual(layout, selection, 'rotate-individual', 'top-left', 64)
    expect(individual.rotationControls.map(item => item.target)).toEqual([
      { type: 'rotation-handle', scope: 'individual', keyId: 'iso' },
      { type: 'rotation-handle', scope: 'individual', keyId: 'wide' },
    ])
    individual.rotationControls.forEach((item, index) => expect(item.pivot).toEqual(keyAnchorWorld(layout.keys[index], 'top-left')))
    const selectionVisual = computeEditorControlVisual(layout, selection, 'rotate-selection', 'bottom-right', 64)
    expect(selectionVisual.rotationControls).toHaveLength(1)
    expect(selectionVisual.rotationControls[0].pivot)
      .toEqual(boundsAnchors(computeSelectionBounds(layout.keys)!)['bottom-right'])
    expect(selectionVisual.rotationControls[0].target).toEqual({ type: 'rotation-handle', scope: 'selection' })
  })

  it('keeps visual size, hit size, offset, and guide width fixed in screen px across zoom', () => {
    const layout = fixture()
    const selection = selectKeys(layout.keys, ['iso'])
    for (const pixelsPerU of [16, 64, 256]) {
      const resize = computeEditorControlVisual(layout, selection, 'resize', 'center', pixelsPerU).resizeHandles[0]
      expect(resize.size * pixelsPerU).toBe(T.handleSizePx)
      expect(resize.guideWidth * pixelsPerU).toBe(T.guideWidthPx)
      expect(resize.hitSizePx).toBe(T.handleHitSizePx)
      const rotate = computeEditorControlVisual(layout, selection, 'rotate-individual', 'center', pixelsPerU).rotationControls[0]
      expect(rotate.handleSize * pixelsPerU).toBe(T.rotationHandleSizePx)
      expect(rotate.pivotSize * pixelsPerU).toBe(T.pivotMarkerSizePx)
      expect(rotate.guideWidth * pixelsPerU).toBe(T.guideWidthPx)
      expect(Math.hypot(rotate.handlePosition.x - rotate.frameTopCenter.x,
        rotate.handlePosition.y - rotate.frameTopCenter.y) * pixelsPerU).toBeCloseTo(T.rotationHandleOffsetPx, 12)
    }
  })

  it('hit-tests handle areas in client px and keeps pivot markers non-interactive', () => {
    const layout = fixture()
    const selection = selectKeys(layout.keys, ['iso'])
    const ctm = matrix(80, 0, 0, 80, 400, 240)
    const { svg } = testSvg(ctm)
    const resize = computeEditorControlVisual(layout, selection, 'resize', 'center', 80)
    const handle = resize.resizeHandles[0]
    const center = { x: handle.position.x * 80 + 400, y: handle.position.y * 80 + 240 }
    expect(hitTestEditorControls(svg, resize, { x: center.x + 9, y: center.y + 9 })).toEqual(handle.target)
    expect(hitTestEditorControls(svg, resize, { x: center.x + 9.01, y: center.y })).toBeUndefined()
    const rotate = computeEditorControlVisual(layout, selection, 'rotate-individual', 'center', 80)
    const control = rotate.rotationControls[0]
    const rotationCenter = { x: control.handlePosition.x * 80 + 400, y: control.handlePosition.y * 80 + 240 }
    expect(hitTestEditorControls(svg, rotate, { x: rotationCenter.x + 10, y: rotationCenter.y })).toEqual(control.target)
    const pivotClient = { x: control.pivot.x * 80 + 400, y: control.pivot.y * 80 + 240 }
    expect(hitTestEditorControls(svg, rotate, pivotClient)).toBeUndefined()
  })

  it('uses deterministic defaults and hides unsupported modes/empty controls', () => {
    expect(defaultTransformMode(0)).toBe('resize')
    expect(defaultTransformMode(1)).toBe('resize')
    expect(defaultTransformMode(2)).toBe('rotate-selection')
    expect(normalizeTransformMode('resize', 3)).toBe('rotate-selection')
    expect(normalizeTransformMode('rotate-selection', 1)).toBe('rotate-individual')
    const layout = fixture()
    expect(computeEditorControlVisual(layout, selectKeys(layout.keys, []), 'resize', 'center', 64))
      .toMatchObject({ resizeHandles: [], rotationControls: [] })
  })

  it('does not mutate Formal Layout or Selection', () => {
    const layout = fixture()
    const selection = selectKeys(layout.keys, ['iso', 'wide'])
    const before = structuredClone({ layout, selection })
    computeEditorControlVisual(layout, selection, 'rotate-selection', 'center-right', 91)
    expect({ layout, selection }).toEqual(before)
  })
})
