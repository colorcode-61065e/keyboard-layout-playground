import { describe, expect, it } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { snapPoint } from '../../../core/geometry/snap'
import { mmToU } from '../../../core/units/measurement'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { createPlacementSnapshot, placementPosition } from './placement'

const settings = () => createDefaultLayout({ name: 'Placement' }).editor
const preset = (id = '1u') => KEY_PALETTE_PRESETS.find(item => item.id === id)!

describe('placement candidate geometry', () => {
  it.each(['grid', 'relative-grid', 'free'] as const)('uses Primary center and actual position snap for %s', snapMode => {
    const editor = { ...settings(), snapMode, gridSpacing: { x: .125, y: .5 } }
    const snapshot = createPlacementSnapshot(preset('1.25u'), editor)
    const result = placementPosition(snapshot, { x: 2.07, y: -1.12 })
    expect(result).toEqual(snapMode === 'free' ? { x: 1.4449999999999998, y: -1.62 } : { x: 1.5, y: -1.5 })
  })
  it('snaps negative half-grid ties away from zero through the shared helper', () => {
    const snapshot = createPlacementSnapshot(preset(), settings())
    expect(placementPosition(snapshot, { x: .375, y: .125 })).toEqual({ x: -.25, y: -.5 })
  })
  it('keeps ISO Enter on its Primary center, not its compound bounding-box center', () => {
    const snapshot = createPlacementSnapshot(preset('iso-enter'), { ...settings(), snapMode: 'free' })
    expect(placementPosition(snapshot, { x: 0, y: 0 })).toEqual({ x: -.625, y: -1 })
  })
  it('permits long-key overhang and negative positions without clamping', () => {
    const snapshot = createPlacementSnapshot(preset('7u'), { ...settings(), snapMode: 'free' })
    expect(placementPosition(snapshot, { x: -2, y: -4 })).toEqual({ x: -5.5, y: -4.5 })
  })
  it.each(['u', 'mm'] as const)('uses 18 by 17mm actual u spacing independent of %s display', measurementUnit => {
    const gridSpacing = { x: mmToU(18), y: mmToU(17) }
    const snapshot = createPlacementSnapshot(preset(), { ...settings(), measurementUnit, gridSpacing })
    expect(placementPosition(snapshot, { x: 4.27, y: -1.28 })).toEqual(snapPoint({ x: 3.77, y: -1.78 }, gridSpacing))
  })
  it('keeps snapshot preset, mode and spacing independent from later settings changes', () => {
    const editor = settings()
    const sourcePreset = { ...preset(), shape: { ...preset().shape, primary: { ...preset().shape.primary } } }
    const snapshot = createPlacementSnapshot(sourcePreset, editor)
    editor.gridSpacing.x = 2
    editor.snapMode = 'free'
    sourcePreset.shape.primary.width = 7
    expect(snapshot.gridSpacing).toEqual({ x: .25, y: .25 })
    expect(snapshot.snapMode).toBe('grid')
    expect(snapshot.preset.shape.primary.width).toBe(1)
  })
  it('never uses adaptive render spacing or a thumbnail scale', () => {
    const editor = Object.assign(settings(), { pixelsPerU: 8, adaptiveGridMultiplier: 8, thumbnailScale: 50 })
    editor.gridSpacing = { x: .125, y: .25 }
    expect(placementPosition(createPlacementSnapshot(preset(), editor), { x: .65, y: .85 })).toEqual({ x: .125, y: .25 })
  })
  it.each([NaN, Infinity, -Infinity])('rejects invalid final pointer %s', value => {
    expect(placementPosition(createPlacementSnapshot(preset(), settings()), { x: value, y: 0 })).toBeUndefined()
  })
  it('rejects invalid spacing and dimensions even in free mode', () => {
    expect(placementPosition(createPlacementSnapshot(preset(), { ...settings(), snapMode: 'free',
      gridSpacing: { x: 0, y: .25 } }), { x: 1, y: 1 })).toBeUndefined()
    expect(placementPosition(createPlacementSnapshot({ ...preset(), shape: { primary: { width: 0, height: 1 }, stepped: false } },
      settings()), { x: 1, y: 1 })).toBeUndefined()
  })
})
