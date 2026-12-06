import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { importKle } from '../../../core/io/kle/import'
import { createExportSession, exportFilename, initialExportBasename, isKleLossIssue, safeExportBasename } from './exportSession'
import type { ExportState } from './exportSession'

function key(id = 'key-1') {
  return createDefaultKey({ id, position: { x: 0.125, y: -0.05 }, primary: { width: 1, height: 1 } })
}
function layout() {
  const value = createDefaultLayout({ name: '日本語 layout' })
  value.keys = [key()]
  return value
}
function harness() {
  const session = {}
  let live = true
  let state: ExportState | undefined
  const controller = createExportSession(session, () => live, next => { state = next })
  return { controller, session, state: () => state!, stop: () => { live = false } }
}

describe('Export candidate generation and loss confirmation', () => {
  it.each(['toml', 'kle'] as const)('generates a deterministic whole-document %s snapshot without mutation', format => {
    const input = layout()
    input.groups = [{ id: 'group-1', name: 'G', color: '#FFFFFF' }]
    input.tags = [{ id: 'tag-1', name: 'T', color: '#000000' }]
    const before = structuredClone(input)
    const h = harness()
    h.controller.generate(format, { layout: input, revision: 4 })
    const first = h.state().candidate!
    expect(first.layout.keys).toHaveLength(1)
    expect(first.layout.groups).toHaveLength(1)
    expect(first.layout.tags).toHaveLength(1)
    expect(first.revision).toBe(4)
    expect(input).toEqual(before)
    h.controller.generate(format, { layout: input, revision: 4 })
    expect(h.state().candidate!.text).toBe(first.text)
    expect(h.state().candidate!.issues).toEqual(first.issues)
  })

  it('requires acknowledgement only for KLE output warnings, not semantic warnings', () => {
    const semantic = layout()
    semantic.keys[0].keycapStyle = { profile: 'DSA', color: 'invalid color' }
    const h = harness()
    h.controller.generate('kle', { layout: semantic, revision: 0 })
    expect(h.state().candidate!.issues.some(issue => issue.severity === 'warning')).toBe(true)
    expect(h.state().candidate!.lossIssues).toEqual([])
    expect(h.controller.output(0)).toBeDefined()

    const lossy = layout()
    lossy.groups = [{ id: 'empty-group', name: 'Empty', color: '#FFFFFF' }]
    h.controller.generate('kle', { layout: lossy, revision: 0 })
    expect(h.state().candidate!.lossIssues.map(issue => issue.code)).toContain('kle.export.groups_loss')
    expect(h.controller.output(0)).toBeUndefined()
    h.controller.acknowledge(true)
    expect(h.controller.output(0)?.text).toBe(h.state().candidate!.text)
  })

  it('does not carry acknowledgement across candidates, even when the output text is identical', () => {
    const input = layout()
    input.groups = [{ id: 'group-1', name: 'G', color: '#FFFFFF' }]
    const h = harness()
    h.controller.generate('kle', { layout: input, revision: 1 })
    h.controller.acknowledge(true)
    const text = h.controller.output(1)!.text
    h.controller.generate('kle', { layout: structuredClone(input), revision: 2 })
    expect(JSON.parse(h.state().candidate!.text!)).toEqual(JSON.parse(text))
    expect(h.state().candidate!.acknowledged).toBe(false)
    expect(h.controller.output(2)).toBeUndefined()
  })

  it('invalidates text, issues and acknowledgement on document update or close', () => {
    const h = harness()
    h.controller.generate('toml', { layout: layout(), revision: 1 })
    const oldGeneration = h.state().candidate!.generation
    h.controller.invalidateDocument()
    expect(h.state()).toEqual({ format: 'toml', phase: 'stale' })
    expect(h.controller.output(1, oldGeneration)).toBeUndefined()
    h.controller.generate('toml', { layout: layout(), revision: 2 })
    expect(h.controller.output(1)).toBeUndefined()
    expect(h.controller.output(2)).toBeDefined()
    h.controller.close()
    expect(h.controller.output(2)).toBeUndefined()
  })

  it('keeps KLE Error candidates textless and acknowledgement cannot bypass them', () => {
    const cases = [
      (value: ReturnType<typeof layout>) => { value.keys[0].legend.text.center = 'A\nB' },
      (value: ReturnType<typeof layout>) => { value.keys[0].legend.defaultSize = 0 },
      (value: ReturnType<typeof layout>) => { value.keys[0].legend.defaultColor = '#fff\n#000' },
      (value: ReturnType<typeof layout>) => { value.keys[0].keycapStyle.profileRow = 1.5 },
    ]
    for (const change of cases) {
      const input = layout(); change(input)
      const h = harness(); h.controller.generate('kle', { layout: input, revision: 0 })
      expect(h.state().candidate!.ok).toBe(false)
      expect(h.state().candidate).not.toHaveProperty('text')
      h.controller.acknowledge(true)
      expect(h.controller.output(0)).toBeUndefined()
    }
  })

  it('uses each adapter independently when switching from a KLE boundary Error to TOML', () => {
    const input = layout(); input.keys[0].legend.text.center = 'A\nB'
    const h = harness(); h.controller.generate('kle', { layout: input, revision: 0 })
    expect(h.state().candidate!.ok).toBe(false)
    h.controller.generate('toml', { layout: input, revision: 0 })
    expect(h.state().candidate!.format).toBe('toml')
    expect(h.state().candidate!.ok).toBe(true)
    expect(h.state().candidate!.text).toContain('A\\nB')
  })

  it('keeps an unexpected generation exception as locale-independent technical detail', () => {
    let state: ExportState | undefined
    const generate = () => { throw new Error('<serializer exploded>') }
    const controller = createExportSession({}, () => true, next => { state = next }, generate)
    controller.generate('toml', { layout: layout(), revision: 0 })
    expect(state?.operationError).toEqual({
      code: 'export-generation-failed', kind: 'alert', detail: '<serializer exploded>',
    })
    expect(controller.output(0)).toBeUndefined()
  })

  it('preserves whole-source KLE structure and returns regeneration loss only after a real edit', () => {
    const text = JSON.stringify([{ name: 'Source', custom: { inert: '<img src=x>' } }, [{ r: 15, rx: 2, ry: 3, unknown: 7 }, 'A']])
    const imported = importKle(text)
    if (!imported.ok) throw new Error('fixture failed')
    const h = harness(); h.controller.generate('kle', { layout: imported.layout, revision: 0 })
    expect(JSON.parse(h.state().candidate!.text!)).toEqual(JSON.parse(text))
    imported.layout.keys[0] = { ...imported.layout.keys[0], position: { x: 9, y: 9 } }
    h.controller.generate('kle', { layout: imported.layout, revision: 1 })
    expect(JSON.parse(h.state().candidate!.text!)).not.toEqual(JSON.parse(text))
    expect(h.state().candidate!.lossIssues.map(issue => issue.code)).toContain('kle.export.unknown_source_loss')
  })
})

describe('KLE issue classification', () => {
  it('keeps semantic warnings out and treats unknown KLE export warnings as confirmation-required', () => {
    expect(isKleLossIssue({ severity: 'warning', code: 'validation.color', path: '', message: 'raw warning' })).toBe(false)
    expect(isKleLossIssue({ severity: 'warning', code: 'kle.export.future_loss', path: '', message: 'future adapter warning' })).toBe(true)
    expect(isKleLossIssue({ severity: 'error', code: 'kle.export.round_trip', path: '', message: 'error' })).toBe(false)
  })
})

describe('Export filename', () => {
  it.each([
    ['日本語 レイアウト', '日本語 レイアウト'],
    ['a/b\\c:*?"<>|', 'a-b-c-------'],
    ['..', 'layout'],
    ['CON', '_CON'],
    ['name. ', 'name'],
  ])('sanitizes %j minimally', (input, expected) => expect(safeExportBasename(input).basename).toBe(expected))
  it('strips a known initial extension, preserves edited basename across format extension changes', () => {
    expect(initialExportBasename('日本語.toml')).toBe('日本語')
    expect(initialExportBasename('foo.klp.toml')).toBe('foo')
    expect(initialExportBasename('foo.KLP.TOML')).toBe('foo')
    expect(exportFilename('日本語', 'toml').filename).toBe('日本語.klp.toml')
    expect(exportFilename('', 'toml').filename).toBe('layout.klp.toml')
    expect(exportFilename('日本語', 'kle').filename).toBe('日本語.json')
  })
})
