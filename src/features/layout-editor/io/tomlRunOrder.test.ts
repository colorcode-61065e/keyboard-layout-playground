import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { revalidateTomlRunHints } from '../../../core/io/toml/runHints'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { copyKeysPayload, prepareAddKeySet, prepareDuplicatePayload } from '../lifecycle/lifecycleCommands'
import { createLifecycleSession } from '../lifecycle/lifecycleSession'
import { createKeySet } from '../palette/keySets'
import type { KeySetId } from '../palette/keySets'
import type { KeyPitch } from '../palette/keyPitch'
import { templateLayout as template } from '../templates/templateFixture'

/** Exports, and checks what every export keeps: each key as it was, runs first, and the same text again. */
function write(layout: KeyboardLayout) {
  const before = structuredClone(layout)
  const result = exportToml(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  expect(layout).toEqual(before)
  const imported = importToml(result.text)
  if (!imported.ok) throw new Error(JSON.stringify(imported.issues))
  const { keys, ...rest } = imported.layout
  const byId = new Map(keys.map(key => [key.id, key]))
  expect(byId.size).toBe(layout.keys.length)
  for (const key of layout.keys) {
    const after = byId.get(key.id)!
    expect(after.position.x).toBeCloseTo(key.position.x, 5)
    expect(after.position.y).toBeCloseTo(key.position.y, 5)
    expect({ ...after, position: 0, shape: 0 }).toEqual({ ...key, position: 0, shape: 0 })
    expect(after.shape.primary.width).toBeCloseTo(key.shape.primary.width, 5)
    expect(after.shape.primary.height).toBeCloseTo(key.shape.primary.height, 5)
  }
  expect([rest.groups, rest.tags, rest.metadata]).toEqual([layout.groups, layout.tags, layout.metadata])
  expect(exportToml(imported.layout)).toEqual(result)
  const inRuns = new Set(imported.layout.tomlRunHints?.flatMap(hint => hint.keyIds))
  return { text: result.text, runs: result.text.split('[[run]]').length - 1, singles: result.text.split('[[key]]').length - 1, inRuns }
}
function move(layout: KeyboardLayout, index: number): KeyboardLayout {
  const keys = layout.keys.map((key, i) => i === index ? { ...key, position: { x: key.position.x + .1, y: key.position.y } } : key)
  const next = { ...layout, keys }
  return { ...next, tomlRunHints: revalidateTomlRunHints(next, [keys[index].id]) }
}
const add = (layout: KeyboardLayout, id: KeySetId, pitch: KeyPitch = '1u', x = 30) => prepareAddKeySet(layout, createLifecycleSession(layout).ids,
  createKeySet(id, { pitch, columns: 5, rows: 5, legends: true }), { x, y: 0 }).operation.update(layout)

describe('the runs of a TOML export among keys in no run', () => {
  // Written by the export before it put runs first: number of characters and the start of the SHA-256.
  it.each([
    ['ansi-60', '1u', 5013, 'c422582201c4'], ['ansi-65', '1u', 5682, '91984a259684'], ['ansi-75', '1u', 7130, 'a5781f4068fc'], ['ansi-tkl', '1u', 7672, '841fafff365e'],
    ['ansi-full', '1u', 9473, '817e77fce591'], ['iso-jp-full', '1u', 13383, '1523368b4e3c'], ['split-65', '1u', 5810, '8f92bfa3cab5'], ['ortho-65', '1u', 4359, '12063522da33'],
    ['split-65', '16mm', 6001, '03592840fbde'], ['ortho-65', '16mm', 4426, 'fac155d813b7'], ['split-65', '17mm', 6105, '316fbb9e416d'], ['ortho-65', '17mm', 4456, '2f9a65a90b6c'],
    // Written before the product templates were added.
    ['ansi-60', '17mm', 5630, '5f0e8a736d0a'], ['ansi-65', '17mm', 6343, '8b7e0edc26f2'], ['ansi-75', '17mm', 7868, '65d4b440804b'],
    ['ansi-tkl', '17mm', 8483, 'bac6fdec7920'], ['ansi-full', '17mm', 10487, 'd5eb1499d3cc'], ['iso-jp-full', '17mm', 14491, '61b68e9ebafa'],
    ['ansi-60', '16mm', 5376, 'c43e027449d1'], ['ansi-65', '16mm', 6075, '9a513437bae9'], ['ansi-75', '16mm', 7574, '19d199b054ba'],
    ['ansi-tkl', '16mm', 8166, 'e69e12b296e4'], ['ansi-full', '16mm', 10098, 'cf40b37ae599'], ['iso-jp-full', '16mm', 14068, '5b590a57f679'],
  ] as const)('writes the unchanged template %s at %s to the byte as before', (id, pitch, length, hash) => {
    const { text } = write(template(id, pitch))
    expect([text.length, createHash('sha256').update(text).digest('hex').slice(0, 12)]).toEqual([length, hash])
  })

  describe.each([['ansi-60', '1u'], ['split-65', '17mm'], ['ortho-65', '1u'], ['ansi-60', '16mm']] as const)('%s at %s with one key moved', (id, pitch) => {
    it.each([['near the start', 1], ['in the middle', .5], ['near the end', -2]])('keeps every other run: %s', (_, at) => {
      const original = template(id, pitch), count = original.keys.length
      const index = at === .5 ? Math.floor(count / 2) : at < 0 ? count + at : at
      const moved = original.keys[index].id
      const { runs, inRuns } = write(move(original, index))
      const others = original.tomlRunHints!.filter(hint => !hint.keyIds.includes(moved))
      expect(others).toHaveLength(original.tomlRunHints!.length - 1)
      expect(others.flatMap(hint => hint.keyIds).filter(key => !inRuns.has(key))).toEqual([])
      expect(runs).toBeGreaterThanOrEqual(others.length)
    })
  })

  it.each(['ansi-full', 'ansi-tkl', 'iso-jp-full'])('writes the runs of a set added to %s, which has standalone keys', id => {
    const layout = template(id), before = write(layout)
    const set = createKeySet('numpad', { pitch: '17mm', columns: 5, rows: 5, legends: true })
    const { runs, singles } = write(add(layout, 'numpad', '17mm'))
    expect([runs - before.runs, singles - before.singles]).toEqual([set.runs.length, 17 - set.runs.reduce((sum, run) => sum + run.length, 0)])
  })

  it('writes the letters placed after a numpad as runs', () => {
    const layout = add(add(createDefaultLayout({ name: 'Sets' }), 'numpad'), 'alphas', '1u', 60)
    const { inRuns } = write(layout)
    expect(layout.keys.slice(17).filter(key => !inRuns.has(key.id))).toEqual([])
  })

  it('writes the runs of duplicated keys', () => {
    const layout = template('ansi-full'), before = write(layout)
    const payload = copyKeysPayload(layout, layout.keys.map(key => key.id))!
    const { runs, singles } = write(prepareDuplicatePayload(layout, createLifecycleSession(layout).ids, payload)!.operation.update(layout))
    expect([runs, singles]).toEqual([before.runs * 2, before.singles * 2])
  })

  it('finds straight keys without a hint behind a standalone key', () => {
    const layout = template('ansi-full')
    delete layout.tomlRunHints
    layout.keys = [layout.keys.at(-1)!, ...layout.keys.slice(0, -1)]
    expect(write(layout).runs).toBeGreaterThanOrEqual(16)
  })
})
