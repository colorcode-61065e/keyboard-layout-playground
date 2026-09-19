import { describe, expect, it } from 'vitest'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { importToml } from '../../../core/io/toml/import'
import { createLifecycleFixture } from '../lifecycle/showcaseFixtures'
import { IO_SAMPLES } from './showcaseSamples'

function success(layout: ReturnType<typeof createLifecycleFixture>['layout']) {
  const result = exportKle(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const imported = importKle(result.text)
  if (!imported.ok) throw new Error(JSON.stringify(imported.issues))
  return { result, imported: imported.layout, data: JSON.parse(result.text) as unknown[],
    bytes: new TextEncoder().encode(result.text).length }
}

function props(data: unknown[], index: number): Record<string, unknown> {
  return (data[index + 1] as [Record<string, unknown>, string])[0]
}

describe('Phase 12B Canonical readability acceptance fixtures', () => {
  it('shortens Lifecycle groups without changing Geometry, legends or declared loss', () => {
    const source = createLifecycleFixture('groups').layout
    const { result, imported, data, bytes } = success(source)
    expect(bytes).toBe(401)
    expect(bytes).toBeLessThan(1598)
    expect(imported.keys.map(key => key.position)).toEqual(source.keys.map(key => key.position))
    expect(imported.keys.map(key => key.legend.text.center)).toEqual(['A', 'B', 'C'])
    expect(imported.keys.map(key => [key.legend.defaultColor, key.legend.defaultSize])).toEqual([
      ['#000000', 5], ['#000000', 5], ['#000000', 5],
    ])
    expect(props(data, 0)).toMatchObject({ r: 0, rx: .13, ry: 1.17, a: 7, f: 5, p: 'DSA', c: '#F5F3ED', sm: 'cherry' })
    expect(props(data, 0)).not.toHaveProperty('t'); expect(props(data, 0)).not.toHaveProperty('fa')
    for (const index of [1, 2]) {
      for (const field of ['p', 'c', 'sm', 'a', 't', 'f', 'fa']) expect(props(data, index)).not.toHaveProperty(field)
    }
    expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(['kle.export.groups_loss', 'kle.export.tags_loss']))
  })

  it('shortens Warning raw values while retaining raw values, Geometry and fallback warnings', () => {
    const sample = IO_SAMPLES.find(item => item.name.includes('Warning raw values'))!
    const source = importToml(sample.text)
    if (!source.ok) throw new Error(JSON.stringify(source.issues))
    const { result, imported, data, bytes } = success(source.layout)
    expect(bytes).toBe(362)
    expect(bytes).toBeLessThan(1050)
    expect(imported.keys.map(key => key.position)).toEqual([{ x: .125, y: -.05 }, { x: 2.125, y: .05 }])
    expect(imported.keys.map(key => key.shape.primary.width)).toEqual([.84, 1])
    expect(imported.keys.map(key => key.keycapStyle)).toEqual([
      { profile: 'DSA', profileRow: 9, color: 'not a color' },
      { profile: 'DSA', color: '#F5F3ED' },
    ])
    expect(imported.keys.map(key => key.legend.text.center)).toEqual([undefined, 'Mount unspecified / size unset'])
    expect(imported.keys.map(key => key.legend.defaultSize)).toEqual([3, 3])
    for (const index of [0, 1]) {
      expect(props(data, index)).not.toHaveProperty('t'); expect(props(data, index)).not.toHaveProperty('fa')
    }
    expect(props(data, 0)).toMatchObject({ r: 0, rx: .125, ry: -.05, w: .84, p: 'DSA R9', c: 'not a color' })
    expect(props(data, 1)).toMatchObject({ r: 0, rx: 2.125, ry: .05, p: 'DSA', c: '#F5F3ED', a: 7 })
    expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(['color.non_canonical', 'kle.export.channel_mount_loss']))
  })
})
