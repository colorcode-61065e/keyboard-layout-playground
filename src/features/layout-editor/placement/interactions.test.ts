import { describe, expect, it, vi } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { emit, matrix, testSvg } from '../viewport/testSvg'
import { attachPlacementInteractions, isCanvasClientPoint } from './interactions'

const preset = (id = '1u') => KEY_PALETTE_PRESETS.find(item => item.id === id)!
const flush = () => Promise.resolve()

function setup(options: { ctm?: ReturnType<typeof matrix>; blocked?: boolean } = {}) {
  const ctm = options.ctm ?? matrix(64, 0, 0, 64, 400, 240)
  const { svg, raw } = testSvg(ctm)
  Object.assign(raw, { contains: (target: unknown) => target === svg, getBoundingClientRect: () => ({ top: 0, height: 480 }) })
  const keyboard = new EventTarget()
  const captures = new Set<number>()
  const button = Object.assign(new EventTarget(), {
    focus: vi.fn(),
    setPointerCapture: vi.fn((id: number) => captures.add(id)),
    hasPointerCapture: (id: number) => captures.has(id),
    releasePointerCapture: vi.fn((id: number) => captures.delete(id)),
  }) as unknown as HTMLButtonElement
  const layout = createDefaultLayout({ name: 'placement test' })
  const commit = vi.fn(() => true)
  const appearance = vi.fn()
  const cancelled = vi.fn()
  let blocked = options.blocked ?? false
  const controller = attachPlacementInteractions({ svg, keyboard: keyboard as unknown as Window,
    getSettings: () => layout.editor, isBlocked: () => blocked, commit, setAppearance: appearance, onCancel: cancelled,
    isCanvasPoint: point => point.x >= 0 && point.x <= 800 && point.y >= 0 && point.y <= 480 })
  const event = (type: string, x = 496, y = 336, extras: Record<string, unknown> = {}) => {
    const e = new Event(type, { cancelable: true })
    Object.assign(e, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0,
      buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, ...extras })
    Object.defineProperty(e, 'target', { value: svg })
    return e as PointerEvent
  }
  const pointer = (type: string, x = 496, y = 336, extras: Record<string, unknown> = {}) => {
    const e = event(type, x, y, extras)
    keyboard.dispatchEvent(e)
    return e
  }
  const paletteDown = (selected = preset(), pointerType = 'mouse') => {
    controller.beginPalettePointer(selected, event('pointerdown', 50, -50, { pointerType }), button)
  }
  return { svg, raw, keyboard, button, layout, controller, commit, appearance, cancelled, pointer, paletteDown,
    setBlocked: (value: boolean) => { blocked = value } }
}

describe('single placement interaction ownership', () => {
  it.each(['mouse', 'pen'])('%s click and drag use exactly the same final calculation', async pointerType => {
    const click = setup()
    click.paletteDown(preset('iso-enter'), pointerType)
    click.pointer('pointerup', 50, -50, { pointerType })
    expect(click.controller.getAppearance().phase).toBe('armed')
    expect(click.commit).not.toHaveBeenCalled()
    click.pointer('pointerdown', 496, 336, { pointerType })
    click.pointer('pointerup', 510, 350, { pointerType })
    const drag = setup()
    drag.paletteDown(preset('iso-enter'), pointerType)
    drag.pointer('pointermove', 496, 336, { pointerType })
    drag.pointer('pointerup', 510, 350, { pointerType })
    await flush()
    expect(click.commit).toHaveBeenCalledTimes(1)
    expect(drag.commit).toHaveBeenCalledTimes(1)
    expect(drag.commit.mock.calls).toEqual(click.commit.mock.calls)
    expect(click.controller.isActive()).toBe(false)
  })
  it('uses the final pointerup coordinate even without a final move', async () => {
    const h = setup()
    h.controller.arm(preset())
    h.pointer('pointerdown')
    h.pointer('pointermove', 500, 340)
    expect(h.controller.getAppearance().previewKey?.position).toEqual({ x: 1, y: 1 })
    h.pointer('pointerup', 560, 400)
    expect(h.controller.isActive()).toBe(false)
    expect(h.commit).not.toHaveBeenCalled()
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: 2, y: 2 })
  })
  it('reports the snapped corner with the preview only, and none in free mode', () => {
    const h = setup()
    h.layout.editor.gridSpacing = { x: .75, y: .75 }
    h.controller.arm(preset())
    expect(h.controller.getAppearance().snappedCorner).toBeUndefined()
    // Pointer at World (1, 0.5): the raw key is at (0.5, 0), and its right side is on 1.5.
    h.pointer('pointermove', 464, 272)
    expect(h.controller.getAppearance()).toMatchObject({ previewKey: { position: { x: .5, y: 0 } }, snappedCorner: { x: 1.5, y: 0 } })
    h.pointer('pointerdown', 464, 272)
    h.pointer('pointerup', 464, 272)
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    h.layout.editor.snapMode = 'free'
    h.controller.arm(preset())
    h.pointer('pointermove', 464, 272)
    expect(h.controller.getAppearance().previewKey).toBeDefined()
    expect(h.controller.getAppearance().snappedCorner).toBeUndefined()
  })
  it('keeps preview independent from event count, Document and production IDs', async () => {
    const h = setup()
    const before = structuredClone(h.layout)
    h.paletteDown()
    for (let i = 0; i < 20; i++) h.pointer('pointermove', 440 + i, 280 + i)
    expect(h.controller.getAppearance().previewKey?.id).toBe('placement-preview')
    expect(h.layout).toEqual(before)
    expect(h.commit).not.toHaveBeenCalled()
    h.pointer('pointerup', 560, 400)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: 2, y: 2 })
  })
  it('applies the current zoom/pan CTM and stores actual settings at arm time', async () => {
    const h = setup({ ctm: matrix(128, 0, 0, 128, 200, 100) })
    h.layout.editor.gridSpacing = { x: .125, y: .5 }
    h.controller.arm(preset())
    h.layout.editor.gridSpacing = { x: 2, y: 2 }
    h.layout.editor.snapMode = 'free'
    h.pointer('pointerdown', 290, 240)
    h.pointer('pointerup', 290, 240)
    await flush()
    expect(h.commit).toHaveBeenCalledWith(expect.anything(), { x: .25, y: .5 })
  })
  it('never treats a captured target as an in-canvas drop', async () => {
    const h = setup()
    h.paletteDown()
    h.pointer('pointermove')
    h.pointer('pointerup', 801, 100)
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
    expect(h.controller.isActive()).toBe(false)
  })
  it.each(['pointercancel', 'lostpointercapture'])('%s cancels only the active pointer', async type => {
    const h = setup()
    h.paletteDown()
    h.pointer('pointermove')
    h.pointer(type, 500, 300, { pointerId: 99 })
    expect(h.controller.isActive()).toBe(true)
    h.pointer(type)
    h.pointer('pointerup')
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    expect(h.button.releasePointerCapture).toHaveBeenCalledWith(7)
  })
  it.each(['pointercancel', 'lostpointercapture'])('%s reaches draft-intent cleanup after active placement cancels', async type => {
    const h = setup()
    h.paletteDown()
    h.pointer('pointermove')
    const cleanup = vi.fn()
    h.keyboard.addEventListener(type, cleanup)
    const event = h.pointer(type)
    expect(event.defaultPrevented).toBe(true)
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(h.controller.isActive()).toBe(false)
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
  })
  it.each(['Escape', 'blur', 'detach'])('%s cancels without changing Document or Selection', async reason => {
    const h = setup()
    const before = structuredClone(h.layout)
    h.paletteDown()
    h.pointer('pointermove')
    const later = vi.fn()
    h.keyboard.addEventListener('keydown', later)
    if (reason === 'Escape') {
      const e = emit(h.keyboard, 'keydown', { code: 'Escape' })
      expect(e.defaultPrevented).toBe(true)
      expect(later).not.toHaveBeenCalled()
    } else if (reason === 'blur') emit(h.keyboard, 'blur')
    else h.controller.detach()
    h.pointer('pointerup')
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
    expect(h.layout).toEqual(before)
  })
  it.each(['pending', 'drag'])('Escape clears %s pointer state before notifying draft-intent cleanup', phase => {
    const h = setup()
    h.paletteDown(preset(), 'touch')
    if (phase === 'drag') h.pointer('pointermove', 50, 300, { pointerType: 'touch' })
    h.cancelled.mockImplementation(() => {
      expect(h.controller.isActive()).toBe(false)
      expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    })
    emit(h.keyboard, 'keydown', { code: 'Escape' })
    expect(h.cancelled).toHaveBeenCalledTimes(1)
    expect(h.commit).not.toHaveBeenCalled()
  })
  it('invalid final drop notifies cleanup after clearing state, while success and normal capture release do not cancel', async () => {
    const h = setup()
    h.paletteDown()
    h.pointer('pointerup', 900, 300)
    expect(h.controller.isActive()).toBe(false)
    expect(h.cancelled).toHaveBeenCalledTimes(1)
    h.cancelled.mockClear()
    h.paletteDown()
    h.pointer('pointerup')
    h.pointer('lostpointercapture')
    await flush()
    expect(h.commit).toHaveBeenCalledTimes(1)
    expect(h.cancelled).not.toHaveBeenCalled()
  })
  it('cancels a queued commit when its document session is disposed', async () => {
    const h = setup()
    h.controller.arm(preset())
    h.pointer('pointerdown')
    h.pointer('pointerup')
    h.controller.detach()
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
  })
  it.each(['null', 'singular', 'nonfinite'])('rejects a %s final CTM after a valid preview', async kind => {
    const h = setup()
    h.controller.arm(preset())
    h.pointer('pointerdown')
    h.raw.getScreenCTM.mockReturnValue(kind === 'null' ? null! : kind === 'singular'
      ? matrix(0, 0, 0, 0, 0, 0) : matrix(Infinity, 0, 0, Infinity, 0, 0))
    h.pointer('pointerup')
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
  })
  it('does not accept another pointerup or start a second gesture', async () => {
    const h = setup()
    h.paletteDown()
    expect(h.pointer('pointerdown', 496, 336, { pointerId: 99 }).defaultPrevented).toBe(true)
    h.pointer('pointerup', 496, 336, { pointerId: 99 })
    expect(h.controller.isActive()).toBe(true)
    expect(h.commit).not.toHaveBeenCalled()
    h.pointer('pointerup')
    await flush()
    expect(h.commit).toHaveBeenCalledTimes(1)
  })
  it('suppresses the post-drag synthetic click and allows keyboard preset activation', async () => {
    const h = setup()
    h.paletteDown()
    h.pointer('pointerup')
    h.controller.presetClick(preset(), 1)
    await flush()
    expect(h.controller.isActive()).toBe(false)
    expect(h.commit).toHaveBeenCalledTimes(1)
    h.controller.presetClick(preset('7u'), 0)
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: { id: '7u' } })
  })
  it('uses the existing touch drag threshold before arming on a tap', () => {
    const h = setup()
    h.paletteDown(preset(), 'touch')
    h.pointer('pointermove', 55, -50, { pointerType: 'touch' })
    expect(h.controller.getAppearance().phase).toBe('idle')
    h.pointer('pointerup', 55, -50, { pointerType: 'touch' })
    expect(h.controller.getAppearance().phase).toBe('armed')
  })
  it('blocks normal Move/Marquee/Transform events and active gesture arming', () => {
    const h = setup({ blocked: true })
    expect(h.controller.arm(preset())).toBe(false)
    h.setBlocked(false)
    h.controller.arm(preset())
    const competing = vi.fn()
    h.keyboard.addEventListener('pointerdown', competing)
    h.pointer('pointerdown')
    expect(competing).not.toHaveBeenCalled()
  })
  it.each(['middle', 'space'])('preserves %s pan priority, and its pointerup never places', async mode => {
    const h = setup()
    h.controller.arm(preset())
    if (mode === 'space') emit(h.keyboard, 'keydown', { code: 'Space' })
    const down = h.pointer('pointerdown', 496, 336, { button: mode === 'middle' ? 1 : 0 })
    expect(down.defaultPrevented).toBe(false)
    h.pointer('pointermove', 560, 400)
    h.pointer('pointerup', 560, 400)
    await flush()
    expect(h.commit).not.toHaveBeenCalled()
    expect(h.controller.getAppearance().phase).toBe('armed')
  })
})

it('checks real client bounds plus the topmost canvas element, rejecting Palette/Inspector overlays', () => {
  const { svg, raw } = testSvg()
  const elementFromPoint = vi.fn((): Element | null => svg)
  Object.assign(raw, { getBoundingClientRect: () => ({ left: 10, top: 20, right: 810, bottom: 500 }),
    ownerDocument: { elementFromPoint }, contains: (target: unknown) => target === svg })
  expect(isCanvasClientPoint(svg, { x: 10, y: 20 })).toBe(true)
  expect(isCanvasClientPoint(svg, { x: 9, y: 20 })).toBe(false)
  elementFromPoint.mockReturnValue({} as Element)
  expect(isCanvasClientPoint(svg, { x: 100, y: 100 })).toBe(false)
  expect(isCanvasClientPoint(svg, { x: NaN, y: 100 })).toBe(false)
})
