import { describe, expect, it, vi } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { snapPoint } from '../../../core/geometry/snap'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { matrix, testSvg } from '../viewport/testSvg'
import { attachPlacementInteractions } from './interactions'
import type { KeyPalettePreset } from '../palette/presets'
import type { Point } from '../../../core/model/geometry'

const preset = (id = '1u') => KEY_PALETTE_PRESETS.find(value => value.id === id)!
const flush = () => Promise.resolve()
function setup({ ctm = matrix(64, 0, 0, 64, 100, 100), mode = 'free' }: {
  ctm?: ReturnType<typeof matrix>; mode?: 'grid' | 'relative-grid' | 'free'
} = {}) {
  const { svg, raw } = testSvg(ctm)
  const keyboard = new EventTarget()
  Object.assign(raw, { contains: (value: unknown) => value === svg,
    getBoundingClientRect: () => ({ left: 0, right: 600, top: 0, bottom: 400, width: 600, height: 400 }) })
  const captures = new Set<number>()
  const button = Object.assign(new EventTarget(), { focus: vi.fn(),
    setPointerCapture: vi.fn((id: number) => captures.add(id)),
    hasPointerCapture: (id: number) => captures.has(id),
    releasePointerCapture: vi.fn((id: number) => captures.delete(id)) }) as unknown as HTMLButtonElement
  const layout = createDefaultLayout({ name: 'Touch intent' })
  layout.editor.snapMode = mode
  layout.editor.gridSpacing = { x: .125, y: .5 }
  const commit = vi.fn<(preset: KeyPalettePreset, position: Point) => boolean>(() => true)
  const cancelled = vi.fn()
  const controller = attachPlacementInteractions({ svg, keyboard: keyboard as unknown as Window,
    getSettings: () => layout.editor, isBlocked: () => false, commit, setAppearance: vi.fn(), onCancel: cancelled, isEditorFocused: () => true,
    isCanvasPoint: point => point.x >= 0 && point.x <= 600 && point.y >= 0 && point.y <= 400 })
  const event = (type: string, x: number, y: number, extras: Record<string, unknown> = {}) => {
    const value = new Event(type, { cancelable: true })
    Object.assign(value, { pointerId: 5, pointerType: 'touch', isPrimary: true, button: 0,
      clientX: x, clientY: y, ...extras })
    Object.defineProperty(value, 'target', { value: svg })
    return value as PointerEvent
  }
  const pointer = (type: string, x = 250, y = 250, extras: Record<string, unknown> = {}) => {
    const value = event(type, x, y, extras)
    keyboard.dispatchEvent(value)
    return value
  }
  const down = (value: KeyPalettePreset = preset(), x = 250, y = 450, extras: Record<string, unknown> = {}) => {
    const e = event('pointerdown', x, y, extras)
    controller.beginPalettePointer(value, e, button)
    return e
  }
  return { svg, raw, keyboard, button, layout, commit, cancelled, controller, pointer, down }
}

describe('native touch scroll versus placement intent', () => {
  it('does not capture, arm, prevent default or create preview during pending touch input', () => {
    const h = setup()
    expect(h.down().defaultPrevented).toBe(false)
    expect(h.button.setPointerCapture).not.toHaveBeenCalled()
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    expect(h.pointer('pointermove', 253, 447).defaultPrevented).toBe(false)
    expect(h.controller.isActive()).toBe(true)
    expect(h.commit).not.toHaveBeenCalled()
  })
  it('horizontal motion stays native, preserves an old armed preset, and cannot turn into drag later', async () => {
    const h = setup()
    h.controller.arm(preset('7u'))
    h.down(preset('iso-enter'))
    expect(h.pointer('pointermove', 300, 440).defaultPrevented).toBe(false)
    expect(h.pointer('pointermove', 250, 250).defaultPrevented).toBe(false)
    h.pointer('pointerup', 250, 250)
    await flush()
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: '7u' } })
    expect(h.button.setPointerCapture).not.toHaveBeenCalled()
    expect(h.commit).not.toHaveBeenCalled()
    h.controller.presetClick(preset('iso-enter'), 1, 5)
    expect(h.controller.getAppearance().preset?.id).toBe('7u')
  })
  it.each(['horizontal', 'diagonal', 'away'])('a %s threshold crossing and return to origin never becomes a tap', async kind => {
    const h = setup()
    h.down()
    if (kind === 'horizontal') h.pointer('pointermove', 290, 450)
    if (kind === 'diagonal') h.pointer('pointermove', 270, 430)
    if (kind === 'away') h.pointer('pointermove', 250, 480)
    h.pointer('pointermove', 250, 450)
    h.pointer('pointerup', 250, 450)
    await flush()
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    expect(h.commit).not.toHaveBeenCalled()
  })
  it.each(['pointercancel', 'lostpointercapture'])('native %s during pending scroll preserves the prior armed state', async type => {
    const h = setup()
    h.controller.arm(preset('7u'))
    h.down()
    h.pointer('pointermove', 300, 450)
    expect(h.pointer(type, 300, 450).defaultPrevented).toBe(false)
    h.controller.presetClick(preset(), 1, 5)
    await flush()
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: '7u' } })
    expect(h.commit).not.toHaveBeenCalled()
  })
  it('native scroll discard notifies cleanup after retaining the prior armed snapshot', () => {
    const h = setup()
    h.controller.arm(preset('7u'))
    h.down()
    h.pointer('pointermove', 290, 450)
    h.cancelled.mockImplementation(() => {
      expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: '7u' } })
      // The pending pointer is gone, so another preset can be armed normally.
      expect(h.controller.arm(preset('iso-enter'))).toBe(true)
    })
    h.pointer('pointercancel', 290, 450)
    expect(h.cancelled).toHaveBeenCalledTimes(1)
    expect(h.commit).not.toHaveBeenCalled()
  })
  it('allows the next independent tap after scroll without swallowing it', () => {
    const h = setup()
    h.down()
    h.pointer('pointermove', 290, 450)
    h.pointer('pointercancel', 290, 450)
    h.down(preset('iso-enter'), 250, 450, { pointerId: 6 })
    h.pointer('pointerup', 250, 450, { pointerId: 6 })
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: 'iso-enter' } })
  })
  it('allows keyboard activation after scroll even when no click was emitted by that scroll', () => {
    const h = setup()
    h.down()
    h.pointer('pointermove', 290, 450)
    h.pointer('pointercancel', 290, 450)
    h.controller.presetClick(preset('7u'), 0)
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: '7u' } })
  })
  it('suppresses only matching gesture clicks, leaving other pointer IDs and presets independent', () => {
    const h = setup()
    h.down()
    h.pointer('pointermove', 290, 450)
    h.pointer('pointercancel', 290, 450)
    h.controller.presetClick(preset(), 1, 99)
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: '1u' } })
  })
  it('uses Canvas direction determined from its actual rectangle at pointerdown', async () => {
    const h = setup()
    h.down(preset(), 250, -50)
    h.pointer('pointermove', 250, -70)
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    h.pointer('pointermove', 250, 100)
    expect(h.controller.getAppearance().phase).toBe('drag')
    h.pointer('pointerup', 250, 100)
    await flush()
    expect(h.commit).toHaveBeenCalledTimes(1)
  })
})

describe('touch palette drag finger visibility', () => {
  it.each(['16mm-square', '1u', '7u', 'iso-enter'])('%s places the Primary bottom 24 CSS pixels above actual touch in free mode', async id => {
    const h = setup()
    const value = preset(id)
    h.down(value)
    h.pointer('pointermove', 250, 250)
    const preview = h.controller.getAppearance().previewKey!
    expect((preview.position.y + value.shape.primary.height) * 64 + 100).toBeCloseTo(250 - 24)
    h.pointer('pointerup', 250, 250)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(value, preview.position)
  })
  it.each(['grid', 'relative-grid', 'free'] as const)('%s applies shared position snap after actual-CTM correction', async mode => {
    const h = setup({ ctm: matrix(120, 0, 0, 80, 30, -20), mode })
    h.down(preset('iso-enter'))
    h.pointer('pointermove', 287, 250)
    const raw = { x: (287 - 30) / 120 - 1.25 / 2, y: (250 + 20) / 80 - 2 - 24 / 80 }
    const expected = mode === 'free' ? raw : snapPoint(raw, { x: .125, y: .5 })
    const preview = h.controller.getAppearance().previewKey!
    expect(preview.position.x).toBeCloseTo(expected.x)
    expect(preview.position.y).toBeCloseTo(expected.y)
    h.pointer('pointerup', 287, 250)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), preview.position)
  })
  it('recomputes from pointerup-only movement, never from last preview or accumulated event count', async () => {
    const h = setup()
    h.down()
    h.pointer('pointermove', 250, 300)
    const before = h.controller.getAppearance().previewKey!.position
    for (let i = 0; i < 20; i++) h.pointer('pointermove', 250, 300 - i)
    h.pointer('pointerup', 250, 220)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: (250 - 100) / 64 - .5, y: (220 - 100 - 24) / 64 - 1 })
    expect(h.commit.mock.calls[0][1]).not.toEqual(before)
  })
  it('calculates lift even when the first qualifying drag event is pointerup', async () => {
    const h = setup()
    h.down(preset('iso-enter'))
    h.pointer('pointerup', 250, 250)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: (250 - 100) / 64 - .625, y: (250 - 100 - 24) / 64 - 2 })
  })
  it('uses actual touch for drop validity, cancelling even if the lifted ghost is within canvas', async () => {
    const h = setup()
    h.down()
    h.pointer('pointermove', 250, 380)
    expect(h.controller.getAppearance().previewKey).toBeDefined()
    h.pointer('pointerup', 250, 410)
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
    expect(h.controller.isActive()).toBe(false)
  })
  it('permits a lifted shape to extend beyond the viewport while actual touch is inside', async () => {
    const h = setup()
    h.down(preset('iso-enter'))
    h.pointer('pointerup', 250, 5)
    await flush()
    expect(h.commit).toHaveBeenCalledTimes(1)
    expect(h.commit.mock.calls[0][1].y).toBeLessThan(-2)
  })
  it.each(['mouse', 'pen'])('does not lift %s palette drag', async pointerType => {
    const h = setup()
    h.down(preset(), 250, 450, { pointerType })
    h.pointer('pointerup', 250, 250, { pointerType })
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: (250 - 100) / 64 - .5, y: (250 - 100) / 64 - .5 })
  })
  it('does not lift touch tap-to-place after arming a preset', async () => {
    const h = setup()
    h.down()
    h.pointer('pointerup', 250, 450)
    h.pointer('pointerdown', 250, 250)
    h.pointer('pointerup', 250, 250)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: (250 - 100) / 64 - .5, y: (250 - 100) / 64 - .5 })
  })
  it('fixes pointerType/preset/snap/grid at session start and ignores another pointerup', async () => {
    const h = setup()
    h.down(preset('iso-enter'))
    h.layout.editor.snapMode = 'grid'
    h.layout.editor.gridSpacing = { x: 2, y: 2 }
    h.pointer('pointermove', 250, 250, { pointerType: 'mouse' })
    h.pointer('pointerup', 250, 250, { pointerId: 99 })
    expect(h.commit).not.toHaveBeenCalled()
    h.pointer('pointerup', 250, 250, { pointerType: 'mouse' })
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: (250 - 100) / 64 - .625, y: (250 - 100 - 24) / 64 - 2 })
  })
  it.each(['pointercancel', 'lostpointercapture', 'blur', 'Escape', 'detach', 'singular'])('%s cancels touch drag with no addition', async reason => {
    const h = setup()
    h.down()
    h.pointer('pointermove', 250, 250)
    if (reason === 'detach') h.controller.detach()
    else if (reason === 'singular') h.raw.getScreenCTM.mockReturnValue(matrix(1, 1, 1, 1, 0, 0))
    else if (reason === 'Escape') {
      const event = new Event('keydown', { cancelable: true })
      Object.assign(event, { code: 'Escape' })
      h.keyboard.dispatchEvent(event)
    } else if (reason === 'blur') h.keyboard.dispatchEvent(new Event('blur'))
    else h.pointer(reason, 250, 250)
    h.pointer('pointerup', 250, 250)
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
  })
})
