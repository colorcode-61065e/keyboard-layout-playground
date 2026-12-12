/** How long to wait for the first contentful paint before loading anyway, where paint timing is not reported. */
export const FIRST_PAINT_FALLBACK_MS = 3000

/**
 * Runs `load` once, after the browser has painted text or an image for the first time (first-contentful-paint),
 * so what it fetches does not compete with that paint. Where the paint is not reported (no paint timing, a
 * page opened in the background), it runs after `fallbackMs` instead.
 */
export function afterFirstPaint(load: () => void, fallbackMs = FIRST_PAINT_FALLBACK_MS): void {
  let done = false
  let observer: PerformanceObserver | undefined
  const run = () => {
    if (done) return
    done = true
    observer?.disconnect()
    window.clearTimeout(fallback)
    load()
  }
  const fallback = window.setTimeout(run, fallbackMs)
  if (typeof PerformanceObserver === 'undefined') return
  try {
    observer = new PerformanceObserver(list => {
      // In a task of its own, so the paint's frame finishes first.
      if (list.getEntries().some(entry => entry.name === 'first-contentful-paint')) window.setTimeout(run, 0)
    })
    observer.observe({ type: 'paint', buffered: true })
  } catch {
    // Paint timing is not supported: the fallback runs it.
  }
}
