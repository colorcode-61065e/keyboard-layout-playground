import { describe, expect, it } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { snapPoint } from '../../../core/geometry/snap'
import { mmToU } from '../../../core/units/measurement'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { createPlacementSnapshot, placementCandidate } from './placement'

const settings = () => createDefaultLayout({ name: 'Placement' }).editor
const preset = (id = '1u') => KEY_PALETTE_PRESETS.find(item => item.id === id)!

describe('placement candidate geometry', () => {
  it.each(['grid', 'relative-grid', 'free'] as const)('uses Primary center and actual position snap for %s', snapMode => {
    const editor = { ...settings(), snapMode, gridSpacing: { x: .125, y: .5 } }
    const snapshot = createPlacementSnapshot(preset('1.25u'), editor)
    const result = placementCandidate(snapshot, { x: 2.07, y: -1.12 })?.position
    expect(result).toEqual(snapMode === 'free' ? { x: 1.4449999999999998, y: -1.62 } : { x: 1.5, y: -1.5 })
  })
  it('snaps negative half-grid ties away from zero through the shared helper', () => {
    const snapshot = createPlacementSnapshot(preset(), settings())
    expect(placementCandidate(snapshot, { x: .375, y: .125 })?.position).toEqual({ x: -.25, y: -.5 })
  })
  it('keeps ISO Enter on its Primary center, not its compound bounding-box center', () => {
    const snapshot = createPlacementSnapshot(preset('iso-enter'), { ...settings(), snapMode: 'free' })
    expect(placementCandidate(snapshot, { x: 0, y: 0 })?.position).toEqual({ x: -.625, y: -1 })
  })
  it('permits long-key overhang and negative positions without clamping', () => {
    const snapshot = createPlacementSnapshot(preset('7u'), { ...settings(), snapMode: 'free' })
    expect(placementCandidate(snapshot, { x: -2, y: -4 })?.position).toEqual({ x: -5.5, y: -4.5 })
  })
  it.each(['u', 'mm'] as const)('uses 18 by 17mm actual u spacing independent of %s display', measurementUnit => {
    const gridSpacing = { x: mmToU(18), y: mmToU(17) }
    const snapshot = createPlacementSnapshot(preset(), { ...settings(), measurementUnit, gridSpacing })
    expect(placementCandidate(snapshot, { x: 4.27, y: -1.28 })?.position).toEqual(snapPoint({ x: 3.77, y: -1.78 }, gridSpacing))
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
  it.each(['grid', 'relative-grid'] as const)('puts the right side of a 1u key on a 4.25mm grid in %s mode', snapMode => {
    const step = mmToU(4.25)
    const snapshot = createPlacementSnapshot(preset(), { ...settings(), snapMode, gridSpacing: { x: step, y: step } })
    const { position, snappedCorner } = placementCandidate(snapshot, { x: -4 * step - .5 + .01, y: .5 })!
    expect(position.x + 1).toBeCloseTo(-4 * step, 12)
    expect(position.y).toBe(0)
    expect(snappedCorner!.x).toBeCloseTo(-4 * step, 12)
    expect(snappedCorner!.y).toBe(0)
  })
  it('always places a 17mm key by its top-left corner on a 4.25mm grid', () => {
    const step = mmToU(4.25)
    const snapshot = createPlacementSnapshot(preset('17mm-square'), { ...settings(), gridSpacing: { x: step, y: step } })
    for (let i = -200; i <= 200; i++) {
      const { position, snappedCorner } = placementCandidate(snapshot, { x: i * .0123, y: -i * .0077 })!
      expect(snappedCorner).toEqual(position)
    }
  })
  it('neither rounds nor reports a corner in free mode', () => {
    const snapshot = createPlacementSnapshot(preset(), { ...settings(), snapMode: 'free' })
    expect(placementCandidate(snapshot, { x: 1.03, y: 2.04 })).toEqual({ position: { x: 1.03 - .5, y: 2.04 - .5 } })
  })
  it('never uses adaptive render spacing or a thumbnail scale', () => {
    const editor = Object.assign(settings(), { pixelsPerU: 8, adaptiveGridMultiplier: 8, thumbnailScale: 50 })
    editor.gridSpacing = { x: .125, y: .25 }
    expect(placementCandidate(createPlacementSnapshot(preset(), editor), { x: .65, y: .85 })?.position).toEqual({ x: .125, y: .25 })
  })
  it.each([NaN, Infinity, -Infinity])('rejects invalid final pointer %s', value => {
    expect(placementCandidate(createPlacementSnapshot(preset(), settings()), { x: value, y: 0 })).toBeUndefined()
  })
  it('rejects invalid spacing and dimensions even in free mode', () => {
    expect(placementCandidate(createPlacementSnapshot(preset(), { ...settings(), snapMode: 'free',
      gridSpacing: { x: 0, y: .25 } }), { x: 1, y: 1 })).toBeUndefined()
    expect(placementCandidate(createPlacementSnapshot({ ...preset(), shape: { primary: { width: 0, height: 1 }, stepped: false } },
      settings()), { x: 1, y: 1 })).toBeUndefined()
  })
})
