import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { createKeySet, DEFAULT_KEY_SET_SETTINGS } from '../palette/keySets'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { emit, matrix, testSvg } from '../viewport/testSvg'
import { attachPlacementInteractions } from './interactions'
import { liftedTouchClientPoint, TOUCH_SET_HOLD_MS } from './touchPlacement'

const blank = (columns: number, rows: number, pitch: '1u' | '17mm' = '1u') => createKeySet('blank', { ...DEFAULT_KEY_SET_SETTINGS, columns, rows, pitch })

function setup() {
  const { svg, raw } = testSvg(matrix(64, 0, 0, 64, 400, 240))
  Object.assign(raw, { contains: (target: unknown) => target === svg, getBoundingClientRect: () => ({ top: 0, height: 480 }) })
  const keyboard = new EventTarget()
  const captures = new Set<number>()
  const card = Object.assign(new EventTarget(), { focus: vi.fn(), setPointerCapture: (id: number) => captures.add(id),
    hasPointerCapture: (id: number) => captures.has(id), releasePointerCapture: (id: number) => captures.delete(id) }) as unknown as HTMLButtonElement
  const layout = createDefaultLayout({ name: 'set placement' })
  layout.editor = { ...layout.editor, snapMode: 'grid', gridSpacing: { x: .25, y: .25 } }
  const commit = vi.fn(() => true)
  const controller = attachPlacementInteractions({ svg, keyboard: keyboard as unknown as Window, getSettings: () => layout.editor,
    isBlocked: () => false, commit, setAppearance: vi.fn(), isCanvasPoint: point => point.y >= 0 && point.y <= 480 })
  const event = (type: string, x: number, y: number, pointerType: string) => {
    const e = new Event(type, { cancelable: true })
    Object.assign(e, { pointerId: 7, pointerType, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y })
    Object.defineProperty(e, 'target', { value: svg })
    return e as PointerEvent
  }
  return { keyboard, layout, controller, commit,
    pointer: (type: string, x: number, y: number, pointerType = 'mouse') => { keyboard.dispatchEvent(event(type, x, y, pointerType)) },
    press: (item: Parameters<typeof controller.beginPalettePointer>[0], x: number, y: number, pointerType = 'mouse') =>
      controller.beginPalettePointer(item, event('pointerdown', x, y, pointerType), card) }
}

afterEach(() => { vi.useRealTimers() })

describe('placing a set', () => {
  it('keeps the pointer at the centre of the whole rectangle and commits the set once, at its top left', async () => {
    const h = setup(), set = blank(4, 2)
    h.controller.arm(set)
    h.pointer('pointermove', 400, 240)
    expect(h.controller.getAppearance()).toEqual({ phase: 'armed', preset: set, previewPosition: { x: -2, y: -1 }, snappedCorner: { x: -2, y: -1 } })
    h.pointer('pointerdown', 400, 240)
    h.pointer('pointerup', 464, 240)
    await Promise.resolve()
    expect(h.commit.mock.calls).toEqual([[set, { x: -1, y: -1 }]])
    expect(h.controller.isActive()).toBe(false)
  })

  it('changes the preview under a mouse at rest, keeping the snap the placement began with', () => {
    const h = setup()
    h.controller.arm(blank(4, 2))
    h.pointer('pointermove', 400, 240)
    h.layout.editor = { ...h.layout.editor, snapMode: 'free' }
    const next = blank(2, 6)
    h.controller.update(next)
    expect(h.controller.getAppearance()).toMatchObject({ phase: 'armed', preset: next, previewPosition: { x: -1, y: -3 }, snappedCorner: { x: -1, y: -3 } })
  })

  it('changes what is armed without a preview when the pointer is not over the canvas, and does nothing when idle', async () => {
    const h = setup(), next = blank(1, 1)
    h.controller.update(next)
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    h.controller.arm(blank(4, 2))
    h.controller.update(next)
    expect(h.controller.getAppearance()).toEqual({ phase: 'armed', preset: next })
    h.pointer('pointerdown', 432, 272)
    h.pointer('pointerup', 432, 272)
    await Promise.resolve()
    expect(h.commit.mock.calls).toEqual([[next, { x: 0, y: 0 }]])
  })

  it('goes back to one key from a set', () => {
    const h = setup()
    h.controller.arm(blank(4, 2))
    h.pointer('pointermove', 400, 240)
    h.controller.arm(KEY_PALETTE_PRESETS[0])
    h.pointer('pointermove', 432, 272)
    expect(h.controller.getAppearance().previewPosition).toBeUndefined()
    expect(h.controller.getAppearance().previewKey?.position).toEqual({ x: 0, y: 0 })
  })

  it.each(['Escape', 'cancel'])('disappears with %s', async how => {
    const h = setup()
    h.controller.arm(blank(4, 2))
    h.pointer('pointermove', 400, 240)
    if (how === 'cancel') h.controller.cancel()
    else emit(h.keyboard, 'keydown', { code: 'Escape' })
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    h.pointer('pointerdown', 400, 240)
    h.pointer('pointerup', 400, 240)
    await Promise.resolve()
    expect(h.commit).not.toHaveBeenCalled()
  })

  it('is lifted above the finger by the height of the whole set', () => {
    vi.useFakeTimers()
    const h = setup(), set = blank(2, 5, '17mm')
    h.layout.editor = { ...h.layout.editor, snapMode: 'free' }
    h.press(set, 400, 600, 'touch')
    vi.advanceTimersByTime(TOUCH_SET_HOLD_MS)
    h.pointer('pointermove', 400, 460, 'touch')
    const lifted = liftedTouchClientPoint({ x: 400, y: 460 }, 5 * .8924, { x: 0, y: 64 })!
    const { previewPosition } = h.controller.getAppearance()
    expect(previewPosition!.x).toBeCloseTo(-.8924, 9)
    expect(previewPosition!.y).toBeCloseTo((lifted.y - 240) / 64 - 2.5 * .8924, 9)
  })
})

describe('a finger on the card of a set, among cards that scroll', () => {
  const hold = () => vi.advanceTimersByTime(TOUCH_SET_HOLD_MS)

  it('drags after a long press, and places where it is lifted', async () => {
    vi.useFakeTimers()
    const h = setup(), set = blank(2, 1)
    h.press(set, 400, 600, 'touch')
    vi.advanceTimersByTime(TOUCH_SET_HOLD_MS - 1)
    expect(h.controller.isTouchDragging()).toBe(false)
    expect(h.controller.getAppearance().phase).toBe('idle')
    vi.advanceTimersByTime(1)
    expect(h.controller.isTouchDragging()).toBe(true)
    expect(h.controller.getAppearance()).toEqual({ phase: 'drag', preset: set })
    h.pointer('pointermove', 400, 304, 'touch')
    // The lower edge is 32px above the finger: at 272.
    expect(h.controller.getAppearance().previewPosition).toEqual({ x: -1, y: -.5 })
    h.pointer('pointerup', 400, 304, 'touch')
    await Promise.resolve()
    expect(h.commit.mock.calls).toEqual([[set, { x: -1, y: -.5 }]])
    expect(h.controller.isTouchDragging()).toBe(false)
  })

  it.each([[400, 500], [400, 640], [460, 600]])('scrolls when it moves first, even towards the canvas (%i, %i)', async (x, y) => {
    vi.useFakeTimers()
    const h = setup()
    h.press(blank(2, 1), 400, 600, 'touch')
    h.pointer('pointermove', x, y, 'touch')
    hold()
    h.pointer('pointermove', 400, 240, 'touch')
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
    h.pointer('pointerup', 400, 240, 'touch')
    await Promise.resolve()
    expect(h.commit).not.toHaveBeenCalled()
    expect(h.controller.isActive()).toBe(false)
  })

  it.each(['pointercancel', 'cancel'])('does not start a drag after %s', how => {
    vi.useFakeTimers()
    const h = setup()
    h.press(blank(2, 1), 400, 600, 'touch')
    if (how === 'cancel') h.controller.cancel()
    else h.pointer('pointercancel', 400, 600, 'touch')
    hold()
    expect(h.controller.isActive()).toBe(false)
    expect(h.controller.getAppearance()).toEqual({ phase: 'idle' })
  })

  it.each([100, TOUCH_SET_HOLD_MS + 300])('arms the set when lifted in place after %ims', ms => {
    vi.useFakeTimers()
    const h = setup(), set = blank(2, 1)
    h.press(set, 400, 600, 'touch')
    vi.advanceTimersByTime(ms)
    h.pointer('pointerup', 402, 598, 'touch')
    hold()
    expect(h.controller.getAppearance()).toEqual({ phase: 'armed', preset: set })
  })

  it('leaves the single keys as they were: a drag towards the canvas starts at once', () => {
    vi.useFakeTimers()
    const h = setup()
    h.press(KEY_PALETTE_PRESETS[0], 400, 600, 'touch')
    h.pointer('pointermove', 400, 400, 'touch')
    expect(h.controller.getAppearance().phase).toBe('drag')
    h.controller.cancel()
    h.press(KEY_PALETTE_PRESETS[0], 400, 600, 'touch')
    hold()
    expect(h.controller.getAppearance().phase).toBe('idle')
  })
})
