import { useEffect, useRef, useState } from 'react'

/** How far down the screen, below what covers its top, a section counts as being read. */
export const READING_LINE_RATIO = .25

/**
 * The section being read: of the sections whose top has passed a line a quarter of the way down the
 * screen (below `coveredTop`, the bar covering the top, if any), the last one. None before the first
 * section reaches the line; the last one once the page is scrolled to its end, as a short last section may
 * never reach the line.
 *
 * It measures on scroll and resize, once per frame. Each section's top is read directly: an
 * IntersectionObserver only reports sections crossing an edge, and a long section can cover the line with
 * none crossing it.
 */
export function useCurrentSection(ids: readonly string[], coveredTop: () => number): string | undefined {
  const [current, setCurrent] = useState<string>()
  const live = useRef({ ids, coveredTop })
  useEffect(() => { live.current = { ids, coveredTop } })
  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const { ids: list, coveredTop: top } = live.current
      const line = top() + window.innerHeight * READING_LINE_RATIO
      const root = document.documentElement
      const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2 && window.scrollY > 0
      let found: string | undefined
      for (const id of list) {
        const section = document.getElementById(id)
        if (section && section.getBoundingClientRect().top <= line) found = id
      }
      setCurrent(atEnd && found !== undefined ? list[list.length - 1] : found)
    }
    const schedule = () => { if (frame === 0) frame = requestAnimationFrame(measure) }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    window.addEventListener('hashchange', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('hashchange', schedule)
    }
  }, [])
  return current
}
