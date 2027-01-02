import { createDefaultKey } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { keyKindAtPitch, scaleToPitch } from '../palette/keyPitch'
import type { KeyPitch } from '../palette/keyPitch'
import { straightRuns } from './straightRuns'
import type { RunBlock } from './straightRuns'

/** Put lossless Run candidates before unavoidable standalone keys, as TOML v1 imports all Runs first. */
export function withRunBlocks(layout: KeyboardLayout, blocks: readonly RunBlock[]): KeyboardLayout {
  const hinted = new Set(blocks.flatMap(block => block.keys.map(key => key.id)))
  layout.keys = [...blocks.flatMap(block => block.keys), ...layout.keys.filter(key => !hinted.has(key.id))]
  layout.tomlRunHints = blocks.map((block, sourceOrder) => ({
    keyIds: block.keys.map(key => key.id), direction: block.direction, sourceOrder,
  }))
  return layout
}

export function withStraightRuns(layout: KeyboardLayout): KeyboardLayout {
  return withRunBlocks(layout, straightRuns(layout.keys))
}

/** Brings a layout made at the 1u pitch to another one: every key, its wide and ISO shapes included, where its parts are, and the grid. */
export function atPitch(layout: KeyboardLayout, pitch: KeyPitch): KeyboardLayout {
  if (pitch === '1u') return layout
  const scaled = (value: number) => scaleToPitch(value, pitch)
  const spacing = scaled(.25)
  layout.editor.gridSpacing = { x: spacing, y: spacing }
  layout.keys = layout.keys.map(({ id, position, rotation, shape: { primary, secondary, stepped }, legend, tagIds }) => ({
    ...createDefaultKey({ id, position: { x: scaled(position.x), y: scaled(position.y) },
      primary: { width: scaled(primary.width), height: scaled(primary.height) },
      ...(secondary ? { secondary: { offsetX: scaled(secondary.offsetX), offsetY: scaled(secondary.offsetY),
        width: scaled(secondary.width), height: scaled(secondary.height) } } : {}),
      stepped, ...keyKindAtPitch(pitch) }),
    rotation, legend, tagIds,
  }))
  // A knob takes less room between closer keys, but it is the same knob.
  layout.parts = layout.parts.map(part => ({ ...part, position: { x: scaled(part.position.x), y: scaled(part.position.y) },
    shape: { ...part.shape, primary: { width: scaled(part.shape.primary.width), height: scaled(part.shape.primary.height) } } }))
  return layout
}
