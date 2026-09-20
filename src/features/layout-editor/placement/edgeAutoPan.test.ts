import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { createDefaultViewport, viewportPointToWorld } from '../../../core/viewport/viewport'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { attachPlacementInteractions } from './interactions'
import { matrix, testSvg } from '../viewport/testSvg'

let frames: Map<number, FrameRequestCallback>
let nextFrameId: number

function runFrame(timestamp: number) {
  const entry = frames.entries().next().value as [number, FrameRequestCallback] | undefined
  if (!entry) throw new Error('Expected placement auto-pan frame')
  frames.delete(entry[0])
  entry[1](timestamp)
}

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
  const layout = createDefaultLayout({ name: 'Placement auto-pan' })
  layout.editor.snapMode = 'free'
  let viewport = createDefaultViewport()
  const size = { width: 800, height: 480 }
  const commit = vi.fn(() => true)
  const statuses = vi.fn()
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
      setState: next => { viewport = next },
      clientToViewportLocal: client => ({ ...client }),
      clientToWorld: client => viewportPointToWorld(viewport, size, client),
    },
    onEdgeAutoPanChange: statuses,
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
  return { controller, commit, statuses, begin, pointer, viewport: () => viewport }
}

describe('Palette Drag Placement edge auto-pan', () => {
  it('uses actual pointer edges, live Viewport preview, and commits one placement after stationary pan', async () => {
    const h = setup()
    h.begin(796)
    h.pointer('pointermove', 796, 200)
    expect(h.controller.getAppearance().phase).toBe('drag')
    expect(frames.size).toBe(1)
    const before = h.controller.getAppearance().previewKey!.position
    runFrame(0)
    runFrame(100)
    expect(h.viewport().centerWorld.x).toBeGreaterThan(0)
    expect(h.controller.getAppearance().previewKey!.position.x).toBeGreaterThan(before.x)
    h.pointer('pointerup', 796, 200)
    await Promise.resolve()
    expect(frames.size).toBe(0)
    expect(h.commit).toHaveBeenCalledTimes(1)
    h.controller.detach()
  })

  it('does not use the 24px lifted preview for edge activation', () => {
    const h = setup()
    h.begin()
    h.pointer('pointermove', 400, 100)
    expect(h.controller.getAppearance().phase).toBe('drag')
    expect(h.controller.getAppearance().previewKey).toBeDefined()
    expect(frames.size).toBe(0)
    h.controller.cancel()
  })

  it('excludes pending and tap-to-place, keeps the placement driver during an additional touch, and cleans up cancel', () => {
    const h = setup()
    h.controller.arm(KEY_PALETTE_PRESETS[0])
    expect(frames.size).toBe(0)
    h.controller.cancel()
    h.begin(796)
    h.pointer('pointermove', 796, 200)
    expect(frames.size).toBe(1)
    h.pointer('pointerdown', 300, 200, { pointerId: 6, isPrimary: false })
    expect(frames.size).toBe(1)
    h.pointer('pointercancel', 796, 200)
    expect(frames.size).toBe(0)
    expect(h.commit).not.toHaveBeenCalled()
    h.controller.detach()
  })
})
