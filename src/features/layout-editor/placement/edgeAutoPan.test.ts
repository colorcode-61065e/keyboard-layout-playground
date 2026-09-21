import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { createDefaultViewport, viewportPointToWorld } from '../../../core/viewport/viewport'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { attachPlacementInteractions } from './interactions'
import { matrix, testSvg } from '../viewport/testSvg'

let frames: Map<number, FrameRequestCallback>
let nextFrameId: number

beforeEach(() => {
  frames = new Map()
  nextFrameId = 1
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrameId++
    frames.set(id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id) })
})
afterEach(() => { vi.unstubAllGlobals() })

function setup() {
  const { svg, raw } = testSvg(matrix(64, 0, 0, 64, 400, 240))
  const keyboard = new EventTarget()
  Object.assign(raw, {
    contains: (target: unknown) => target === svg,
    getBoundingClientRect: () => ({ left: 0, right: 800, top: 0, bottom: 480, width: 800, height: 480 }),
  })
  const captures = new Set<number>()
  const button = Object.assign(new EventTarget(), {
    focus: vi.fn(),
    setPointerCapture: vi.fn((id: number) => captures.add(id)),
    hasPointerCapture: (id: number) => captures.has(id),
    releasePointerCapture: vi.fn((id: number) => captures.delete(id)),
  }) as unknown as HTMLButtonElement
  const layout = createDefaultLayout({ name: 'Placement without auto-pan' })
  layout.editor.snapMode = 'free'
  let viewport = createDefaultViewport()
  const size = { width: 800, height: 480 }
  const commit = vi.fn(() => true)
  const setState = vi.fn((next: typeof viewport) => { viewport = next })
  const controller = attachPlacementInteractions({
    svg, keyboard: keyboard as unknown as Window,
    getSettings: () => layout.editor,
    isBlocked: () => false,
    commit,
    setAppearance: vi.fn(),
    isCanvasPoint: point => point.x >= 0 && point.x <= 800 && point.y >= 0 && point.y <= 480,
    viewport: {
      getState: () => viewport,
      getSize: () => size,
      setState,
      clientToViewportLocal: client => ({ ...client }),
      clientToWorld: client => viewportPointToWorld(viewport, size, client),
    },
  })
  const event = (type: string, x: number, y: number, extras: Record<string, unknown> = {}) => {
    const value = new Event(type, { cancelable: true })
    Object.assign(value, { pointerId: 5, pointerType: 'touch', isPrimary: true, button: 0,
      clientX: x, clientY: y, ...extras })
    Object.defineProperty(value, 'target', { value: svg })
    return value as PointerEvent
  }
  const begin = (x = 400) => controller.beginPalettePointer(KEY_PALETTE_PRESETS[0], event('pointerdown', x, 520), button)
  const pointer = (type: string, x: number, y: number, extras: Record<string, unknown> = {}) => {
    keyboard.dispatchEvent(event(type, x, y, extras))
  }
  return { controller, commit, setState, begin, pointer, viewport: () => viewport }
}

describe('Palette Drag Placement never auto-pans', () => {
  it.each([[796, 200], [4, 200], [400, 4], [400, 476], [796, 476]])(
    'keeps Viewport still at Canvas edge (%s, %s) and commits drop', async (x, y) => {
    const h = setup()
    h.begin(x)
    h.pointer('pointermove', x, y)
    expect(h.controller.getAppearance().phase).toBe('drag')
    expect(frames.size).toBe(0)
    expect(h.viewport().centerWorld).toEqual({ x: 0, y: 0 })
    h.pointer('pointerup', x, y)
    await Promise.resolve()
    expect(frames.size).toBe(0)
    expect(h.commit).toHaveBeenCalledTimes(1)
    expect(h.setState).not.toHaveBeenCalled()
    h.controller.detach()
  })

  it('does not pan while approaching from outside, then previews inside', () => {
    const h = setup()
    h.begin(796)
    h.pointer('pointermove', 796, 500)
    expect(h.controller.getAppearance().previewKey).toBeUndefined()
    expect(frames.size).toBe(0)
    h.pointer('pointermove', 796, 100)
    expect(h.controller.getAppearance().phase).toBe('drag')
    expect(h.controller.getAppearance().previewKey).toBeDefined()
    expect(frames.size).toBe(0)
    expect(h.setState).not.toHaveBeenCalled()
    h.controller.cancel()
  })

  it('keeps pending and tap-to-place without frames; additional touch cannot take placement', () => {
    const h = setup()
    h.controller.arm(KEY_PALETTE_PRESETS[0])
    expect(frames.size).toBe(0)
    h.controller.cancel()
    h.begin(796)
    h.pointer('pointermove', 796, 200)
    expect(frames.size).toBe(0)
    h.pointer('pointerdown', 300, 200, { pointerId: 6, isPrimary: false })
    expect(h.controller.getAppearance().phase).toBe('drag')
    expect(frames.size).toBe(0)
    h.pointer('pointercancel', 796, 200)
    expect(frames.size).toBe(0)
    expect(h.commit).not.toHaveBeenCalled()
    h.controller.detach()
  })
})
