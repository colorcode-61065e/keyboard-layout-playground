import { vi } from 'vitest'

/** Test double for the browser's affine CTM, including off-diagonal terms. */
export function matrix(a: number, b: number, c: number, d: number, e: number, f: number) {
  return { a, b, c, d, e, f, inverse() {
    const det = a * d - b * c
    return matrix(d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det)
  } }
}
export function testSvg(ctm = matrix(64, 0, 0, 64, 400, 240)) {
  const captures = new Set<number>()
  const svg = Object.assign(new EventTarget(), {
    getScreenCTM: vi.fn<() => ReturnType<typeof matrix> | null>(() => ctm),
    createSVGPoint: () => ({ x: 0, y: 0, matrixTransform(m: ReturnType<typeof matrix>) {
      return { x: m.a * this.x + m.c * this.y + m.e, y: m.b * this.x + m.d * this.y + m.f }
    } }),
    viewBox: { baseVal: { x: -6.25, y: -3.75, width: 12.5, height: 7.5 } },
    setPointerCapture: vi.fn((id: number) => captures.add(id)),
    hasPointerCapture: vi.fn((id: number) => captures.has(id)),
    releasePointerCapture: vi.fn((id: number) => captures.delete(id)),
    focus: vi.fn(),
  })
  return { svg: svg as unknown as SVGSVGElement, raw: svg }
}
export function emit(target: EventTarget, type: string, properties: Record<string, unknown> = {}) {
  const event = new Event(type, { cancelable: true })
  Object.assign(event, properties)
  target.dispatchEvent(event)
  return event
}
