import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importToml } from '../../../core/io/toml/import'
import { importKle } from '../../../core/io/kle/import'
import { exportToml } from '../../../core/io/toml/export'
import { exportKle } from '../../../core/io/kle/export'
import { createDefaultKey } from '../../../core/model/defaults'
import { createHistory } from '../../../core/editor/history'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { undoGeometry } from '../move/document'
import { createLifecycleSession, reserveLifecycleIds } from '../lifecycle/lifecycleSession'
import { createImportSession, issueCounts, COMPOSING_VALIDATION_DELAY_MS, VALIDATION_DELAY_MS } from './importSession'
import type { ImportFormat } from './importSession'
import { IO_SAMPLES } from './showcaseSamples'

function deferred() {
  let resolve!: (text: string) => void
  let reject!: (error: Error) => void
  const promise = new Promise<string>((yes, no) => { resolve = yes; reject = no })
  return { resolve, reject, promise, file: { name: 'delayed.toml', text: () => promise } }
}
function setup() {
  let current = true
  const publish = vi.fn()
  const controller = createImportSession({}, () => current, publish)
  return { controller, publish, expire: () => { current = false } }
}

describe('Import input uses the public adapters without additional normalization', () => {
  it.each(IO_SAMPLES.flatMap(sample => ['text', 'file'].map(route => ({ sample, route }))))('$route / $sample.name', async ({ sample, route }) => {
    const { controller } = setup()
    controller.edit(sample.format, route === 'text' ? sample.text : '')
    if (route === 'file') await controller.read({ name: 'arbitrary.extension', text: async () => sample.text })
    controller.validate()
    const expected = sample.format === 'toml' ? importToml(sample.text) : importKle(sample.text)
    expect(controller.getState().result).toEqual(expected)
    expect(controller.canApply()).toBe(expected.ok)
    expect(controller.take()).toEqual(expected.ok ? expected.layout : undefined)
  })
  it.each(['toml', 'kle'] as ImportFormat[])('distinguishes empty text from a valid empty %s layout', format => {
    const { controller } = setup()
    controller.edit(format, '')
    controller.validate()
    expect(controller.canApply()).toBe(false)
    controller.edit(format, format === 'toml' ? 'version = 1' : '[]')
    controller.validate()
    expect(controller.take()?.keys).toEqual([])
  })
  it('keeps warning raw values, duplicate references, source order and issues', () => {
    const sample = IO_SAMPLES[2]
    const { controller } = setup()
    controller.edit(sample.format, sample.text)
    controller.validate()
    const result = controller.getState().result!
    expect(result.ok).toBe(true)
    expect(issueCounts(result.issues).warnings).toBeGreaterThan(3)
    const layout = controller.take()!
    expect(layout.keys[0].tagIds).toEqual(['missing-tag', 'missing-tag'])
    expect(layout.keys[0].keycapStyle.color).toBe('not a color')
    expect(layout.keys[0].keycapStyle.profileRow).toBe(9)
    expect(layout.keys[0].position).toEqual({ x: .125, y: -.05 })
    expect(layout.keys[1].switchMount).toBeUndefined()
  })
  it('separates GUI default 5, KLE omitted f=3 and TOML unset', () => {
    const toml = importToml('version = 1\n[[key]]\nposition = [0,0]')
    const kle = importKle('[["A"]]')
    expect(toml.ok && toml.layout.keys[0].legend.defaultSize).toBeUndefined()
    expect(kle.ok && kle.layout.keys[0].legend.defaultSize).toBe(3)
    expect(createDefaultKey({ id: 'new', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }).legend.defaultSize).toBe(5)
  })
  it('allows TOML literal multiline without using KLE export boundary checks', () => {
    const { controller } = setup()
    controller.edit('toml', IO_SAMPLES[11].text)
    controller.validate()
    const layout = controller.take()!
    expect(layout.keys[0].legend.text.center).toBe('A\nB')
    expect(exportKle(layout).ok).toBe(false)
  })
  it('preserves KLE whole-source reuse and edit→Undo reuse', () => {
    const { controller } = setup()
    controller.edit('kle', IO_SAMPLES[1].text)
    controller.validate()
    const layout = controller.take()!
    const exported = exportKle(layout)
    expect(exported.ok).toBe(true)
    if (!exported.ok) return
    expect(JSON.parse(exported.text)).toEqual(JSON.parse(IO_SAMPLES[1].text))
    const next = commitDocument(layout, createHistory(), { affectedKeyIds: [], update: owned => {
      owned.metadata.name = 'Edited'; return owned
    } })
    const undone = undoGeometry(next.layout, next.history)
    expect(exportKle(undone.layout)).toEqual(exported)
  })
  it('preserves TOML hints / units / order and canonical byte stability', () => {
    const { controller } = setup()
    controller.edit('toml', IO_SAMPLES[0].text)
    controller.validate()
    const layout = controller.take()!
    expect(layout.editor.gridSpacing.x).toBeCloseTo(18 / 19.05, 12)
    expect(layout.editor.gridSpacing.y).toBeCloseTo(17 / 19.05, 12)
    expect(layout.editor.measurementUnit).toBe('mm')
    expect(layout.tomlRunHints?.[0].pitchUnit).toBe('mm')
    const output = exportToml(layout)
    expect(output.ok).toBe(true)
    if (!output.ok) return
    const roundTrip = importToml(output.text)
    expect(roundTrip.ok).toBe(true)
    if (roundTrip.ok) expect(exportToml(roundTrip.layout)).toEqual(output)
    const ids = createLifecycleSession(layout)
    expect(reserveLifecycleIds(layout, ids.ids, { keys: 1 }).keyIds).not.toContain('key-8')
  })
})

describe('Candidate and asynchronous lifetime', () => {
  it.each(['text', 'format', 'source'])('invalidates on %s changes, including returning to the old input', change => {
    const { controller } = setup()
    controller.edit('toml', 'version = 1')
    controller.validate()
    expect(controller.canApply()).toBe(true)
    controller.edit(change === 'format' ? 'kle' : 'toml', change === 'text' ? 'version = 2' : 'version = 1', change === 'source' ? 'other.toml' : undefined)
    expect(controller.take()).toBeUndefined()
    controller.edit('toml', 'version = 1')
    expect(controller.canApply()).toBe(false)
    controller.validate()
    expect(controller.canApply()).toBe(true)
  })
  it.each(['success', 'failure'])('old file %s cannot overwrite newer file success', async completion => {
    const { controller } = setup()
    const a = deferred(); const b = deferred()
    const first = controller.read(a.file)
    const second = controller.read({ ...b.file, name: 'B.toml' })
    b.resolve('version = 1'); await second
    controller.validate()
    const before = controller.getState()
    if (completion === 'success') a.resolve('wrong old input')
    else a.reject(new Error('old failure'))
    await first
    expect(controller.getState()).toBe(before)
    expect(controller.canApply()).toBe(true)
  })
  it.each(['typing', 'format', 'close', 'session', 'unmount', 'reopen'])('ignores late file success and error after %s', async action => {
    for (const fails of [false, true]) {
      const h = setup(); const a = deferred(); const pending = h.controller.read(a.file)
      if (action === 'typing') h.controller.edit('toml', 'new manual text')
      else if (action === 'format') h.controller.edit('kle', '[]')
      else if (action === 'session') h.expire()
      else h.controller.close()
      const next = action === 'reopen' ? setup().controller : undefined
      const before = h.publish.mock.calls.length
      if (fails) a.reject(new Error('late error'))
      else a.resolve('old file text')
      await pending
      expect(h.publish).toHaveBeenCalledTimes(before)
      expect(next?.getState().text ?? '').toBe('')
    }
  })
  it('read start removes a validated candidate and read failure cannot revive it', async () => {
    const { controller } = setup()
    controller.edit('toml', 'version = 1'); controller.validate()
    const a = deferred(); const pending = controller.read(a.file)
    expect(controller.canApply()).toBe(false)
    controller.validate()
    expect(controller.getState().phase).toBe('reading')
    a.reject(new Error('unreadable')); await pending
    expect(controller.getState().operationError).toEqual({ code: 'file-read-failed', kind: 'alert', detail: 'unreadable' })
    expect(controller.getState().fileName).toBeUndefined()
    expect(controller.take()).toBeUndefined()
  })
  it('keeps an unexpected validation exception as locale-independent technical detail', () => {
    const publish = vi.fn()
    const validate = vi.fn(() => { throw new Error('<parser exploded>') })
    const controller = createImportSession({}, () => true, publish, validate)
    controller.edit('toml', 'version = 1')
    controller.validate()
    expect(validate).toHaveBeenCalledWith('toml', 'version = 1')
    expect(controller.getState().operationError).toEqual({
      code: 'validation-exception', kind: 'alert', detail: '<parser exploded>',
    })
    expect(controller.take()).toBeUndefined()
  })
  it('permits reading the same filename again, and validates each reading', async () => {
    const { controller } = setup()
    const file = { name: 'same.toml', text: vi.fn(async () => 'version = 1') }
    await controller.read(file)
    const first = controller.getState().result
    const again = controller.read(file)
    expect(controller.canApply()).toBe(false)
    await again
    expect(file.text).toHaveBeenCalledTimes(2)
    expect(controller.getState().result).not.toBe(first)
    expect(controller.take()?.keys).toEqual([])
  })
  it('consumes once, returns an owned clone, and keeps two instances isolated', () => {
    const a = setup().controller; const b = setup().controller
    a.edit('kle', IO_SAMPLES[1].text); a.validate()
    b.edit('toml', 'version = 1'); b.validate()
    const result = a.getState().result!
    const layout = a.take()!
    layout.keys[0].position.x = 999
    layout.metadata.name = 'mutated'
    expect(result.ok && result.layout.keys[0].position.x).not.toBe(999)
    expect(a.take()).toBeUndefined()
    expect(b.canApply()).toBe(true)
    expect(b.take()?.keys).toEqual([])
  })
  it('refuses replacement after session invalidation even with a success result', () => {
    const h = setup()
    h.controller.edit('toml', 'version = 1'); h.controller.validate(); h.expire()
    expect(h.controller.take()).toBeUndefined()
  })
})

describe('Validation without a button', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  function counted() {
    const validate = vi.fn((format: ImportFormat, text: string) => format === 'toml' ? importToml(text) : importKle(text))
    return { validate, controller: createImportSession({}, () => true, vi.fn(), validate) }
  }

  it('waits until the typing rests, then validates the last text once', () => {
    const { controller, validate } = counted()
    controller.type('version'); vi.advanceTimersByTime(VALIDATION_DELAY_MS - 1)
    controller.type('version = 1'); vi.advanceTimersByTime(VALIDATION_DELAY_MS - 1)
    expect(validate).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(validate.mock.calls).toEqual([['toml', 'version = 1']])
    expect(controller.canApply()).toBe(true)
  })
  it('makes the last result useless at the first change, before the new validation', () => {
    const { controller } = counted()
    controller.type('version = 1'); vi.runAllTimers()
    controller.type('version = 1 ')
    expect(controller.canApply()).toBe(false)
    expect(controller.take()).toBeUndefined()
    expect(controller.getState().result).toBeUndefined()
  })
  it.each(['', ' \n\t', '\u3000'])('does not validate the blank text %j', async text => {
    const { controller, validate } = counted()
    controller.type(text); vi.runAllTimers()
    controller.changeFormat('kle')
    await controller.read({ name: 'blank.json', text: async () => text })
    expect(validate).not.toHaveBeenCalled()
    expect(controller.getState()).toMatchObject({ phase: 'editing', fileName: 'blank.json' })
  })
  it('waits longer while composing, from the last change', () => {
    const { controller, validate } = counted()
    controller.type('version = 1')
    controller.setComposing(true); vi.advanceTimersByTime(COMPOSING_VALIDATION_DELAY_MS - 1)
    controller.type('version = 1 # あ'); vi.advanceTimersByTime(COMPOSING_VALIDATION_DELAY_MS - 1)
    expect(validate).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(validate.mock.calls).toEqual([['toml', 'version = 1 # あ']])
  })
  it('waits the short time from the end of a composition, and validates no text twice', () => {
    const { controller, validate } = counted()
    controller.setComposing(true); controller.type('version = 1')
    controller.setComposing(false); vi.advanceTimersByTime(VALIDATION_DELAY_MS - 1)
    expect(validate).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(validate).toHaveBeenCalledTimes(1)
    controller.setComposing(true); vi.runAllTimers(); controller.setComposing(false); vi.runAllTimers()
    expect(validate).toHaveBeenCalledTimes(1)
  })
  it('stops the waiting validation on close, and when a file or a format takes over', async () => {
    const closed = counted()
    closed.controller.type('version = 1'); closed.controller.close(); vi.runAllTimers()
    expect(closed.validate).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    const { controller, validate } = counted()
    controller.type('typed'); await controller.read({ name: 'a.toml', text: async () => 'version = 1' })
    controller.type('[]'); controller.changeFormat('kle'); vi.runAllTimers()
    expect(validate.mock.calls).toEqual([['toml', 'version = 1'], ['kle', '[]']])
  })
  it('keeps reading a file when the format changes meanwhile, and never validates the text it replaces', async () => {
    const { controller, validate } = counted()
    controller.type('version = 1'); vi.runAllTimers(); validate.mockClear()
    const file = deferred(), pending = controller.read({ ...file.file, name: 'new.json' })
    controller.changeFormat('kle')
    expect(controller.canApply()).toBe(false)
    file.resolve('[["Q"]]'); await pending
    expect(validate.mock.calls).toEqual([['kle', '[["Q"]]']])
    expect(controller.getState()).toMatchObject({ format: 'kle', fileName: 'new.json', text: '[["Q"]]' })
  })
})
