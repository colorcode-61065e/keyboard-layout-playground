import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { exportToml } from '../toml/export'
import { importToml } from '../toml/import'
import { exportKle } from './export'
import { importKle } from './import'

function fixture(name: string): string {
  return readFileSync(new URL(`../../../../docs/qa/${name}`, import.meta.url), 'utf8')
}

describe('Phase 15E-C format QA fixtures', () => {
  it('keeps the representative TOML document meaningful across canonical export and re-import', () => {
    const first = importToml(fixture('phase15ec-toml-roundtrip.toml'))
    if (!first.ok) throw new Error(JSON.stringify(first.issues))
    expect(first.layout.tomlRunHints?.[0]?.keyIds).toEqual(['run-a', 'run-b'])
    const output = exportToml(first.layout)
    if (!output.ok) throw new Error(JSON.stringify(output.issues))
    const second = importToml(output.text)
    if (!second.ok) throw new Error(JSON.stringify(second.issues))
    const again = exportToml(second.layout)
    if (!again.ok) throw new Error(JSON.stringify(again.issues))

    expect(again.text).toBe(output.text)
    expect(second.layout.metadata).toEqual(first.layout.metadata)
    expect(second.layout.appearance).toEqual(first.layout.appearance)
    expect(second.layout.editor).toEqual(first.layout.editor)
    expect(second.layout.groups).toEqual(first.layout.groups)
    expect(second.layout.tags).toEqual(first.layout.tags)
    expect(second.layout.keys.map(key => ({
      id: key.id, position: key.position, rotation: key.rotation, shape: key.shape,
      keycapStyle: key.keycapStyle, switchMount: key.switchMount, legend: key.legend,
      groupId: key.groupId, tagIds: key.tagIds,
    }))).toEqual(first.layout.keys.map(key => ({
      id: key.id, position: key.position, rotation: key.rotation, shape: key.shape,
      keycapStyle: key.keycapStyle, switchMount: key.switchMount, legend: key.legend,
      groupId: key.groupId, tagIds: key.tagIds,
    })))
    expect(second.layout.keys.map(key => key.id)).toEqual(['run-a', 'run-b', 'iso', 'jewel'])
  })

  it('exports the 10-key compound fixture as the reviewed Canonical KLE JSON', () => {
    const input = importToml(fixture('phase15ec-kle-canonical.toml'))
    if (!input.ok) throw new Error(JSON.stringify(input.issues))
    expect(input.layout.keys).toHaveLength(10)
    expect(input.layout.tomlRunHints?.[0]?.keyIds).toEqual(['inherit-1', 'inherit-2', 'inherit-3', 'inherit-4'])
    expect(input.layout.kleRoundTrip?.originalRows).toBeUndefined()

    const output = exportKle(input.layout)
    if (!output.ok) throw new Error(JSON.stringify(output.issues))
    expect(output.issues).toEqual([])
    expect(output.text).toBe(fixture('phase15ec-kle-canonical.json'))
    const rows = JSON.parse(output.text) as unknown[]
    expect(rows).toHaveLength(11)
    const props = (index: number) => (rows[index + 1] as [Record<string, unknown>, string])[0]
    expect([props(0).p, props(1).p, props(2).p, props(3).p]).toEqual(['DSA', 'SA R3', 'DSA', 'SA R3'])
    expect([props(0).c, props(1).c, props(2).c, props(3).c]).toEqual(['#F5F3ED', '#224466', '#F5F3ED', '#224466'])
    expect(props(2)).toMatchObject({ t: '#000000', f: 5 })
    expect(props(3)).toMatchObject({ t: expect.stringContaining('#FF0000'), fa: expect.arrayContaining([7]) })
    expect(props(4).w).toBe(2.25)
    expect(props(5)).not.toHaveProperty('w')
    expect(props(5)).not.toHaveProperty('p')
    expect(props(5)).not.toHaveProperty('c')
    expect(props(6)).toMatchObject({ r: 12.5, w: 1.25, h: 2, x2: -0.25, w2: 1.5, l: true })

    const restored = importKle(output.text)
    if (!restored.ok) throw new Error(JSON.stringify(restored.issues))
    expect(restored.layout.keys.map(key => ({
      position: key.position, rotation: key.rotation, shape: key.shape,
      keycapStyle: key.keycapStyle,
      legend: { text: key.legend.text, colors: key.legend.colors, sizes: key.legend.sizes,
        defaultColor: key.legend.defaultColor, defaultSize: key.legend.defaultSize },
    }))).toEqual(input.layout.keys.map(key => ({
      position: key.position, rotation: key.rotation, shape: key.shape,
      keycapStyle: key.keycapStyle,
      legend: { text: key.legend.text, colors: key.legend.colors, sizes: key.legend.sizes,
        defaultColor: key.legend.defaultColor, defaultSize: key.legend.defaultSize },
    })))
  })
})
