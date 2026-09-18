import { describe, expect, it } from 'vitest'
import { exportKle } from '../../../core/io/kle/export'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createLifecycleFixture, LIFECYCLE_CASES } from './showcaseFixtures'

describe('Lifecycle review fixtures', () => {
  it.each(LIFECYCLE_CASES)('%s opens as a semantically editable document', scenario => {
    const { layout } = createLifecycleFixture(scenario)
    expect(validateKeyboardLayout(layout).filter(issue => issue.severity === 'error')).toEqual([])
  })
  it('keeps Warning fixtures editable while preserving the KLE multiline export boundary', () => {
    const { layout } = createLifecycleFixture('references')
    expect(validateKeyboardLayout(layout).filter(issue => issue.severity === 'warning').length).toBeGreaterThan(5)
    expect(layout.keys[0].tagIds).toEqual(['tag-1', 'missing-tag', 'tag-1'])
    expect(layout.keys[0].legend.defaultSize).toBe(3)
    expect(layout.keys[1].legend.defaultSize).toBeUndefined()
    const exported = exportKle(layout)
    expect(exported.ok).toBe(false)
    expect(exported.issues.some(issue => issue.severity === 'error' && issue.code.includes('legend'))).toBe(true)
  })
  it('provides a real imported KLE baseline eligible for whole-source reuse', () => {
    const { layout } = createLifecycleFixture('kle')
    const exported = exportKle(layout)
    expect(exported.ok).toBe(true)
    if (exported.ok) expect(JSON.parse(exported.text)).toEqual(layout.kleRoundTrip?.originalRows)
  })
  it('provides an mm Run whose canonical output is byte stable', () => {
    const { layout } = createLifecycleFixture('run')
    expect(layout.tomlRunHints?.[0].pitchUnit).toBe('mm')
    const exported = exportToml(layout)
    expect(exported.ok).toBe(true)
    if (!exported.ok) return
    const imported = importToml(exported.text)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    const again = exportToml(imported.layout)
    expect(again.ok).toBe(true)
    if (again.ok) expect(again.text).toBe(exported.text)
  })
  it('creates independent documents for separate Editor instances and resets', () => {
    const a = createLifecycleFixture('references').layout
    const b = createLifecycleFixture('references').layout
    a.keys[0].legend.text.center = 'Changed'
    a.keys[0].tagIds.push('later')
    a.groups[0].name = 'Changed'
    expect(b).toEqual(createLifecycleFixture('references').layout)
  })
})
