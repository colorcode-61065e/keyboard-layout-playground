import { useCallback, useSyncExternalStore } from 'react'

/**
 * The phone layouts of all three pages: at most 900px wide. Tablets get them too, so at one width every page
 * has the same top of the screen.
 */
export const PHONE_MEDIA_QUERY = '(max-width: 900px)'

function query(media: string): MediaQueryList | undefined {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(media) : undefined
}

/** Whether `media` matches now; false where matchMedia is unavailable (server rendering, jsdom). */
export function matchesMedia(media: string): boolean {
  return query(media)?.matches ?? false
}

/** Live result of a media query. */
export function useMediaQuery(media: string): boolean {
  const subscribe = useCallback((notify: () => void) => {
    const list = query(media)
    if (!list) return () => {}
    // Older engines (and some test doubles) only have addListener.
    if (typeof list.addEventListener === 'function') {
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    }
    list.addListener?.(notify)
    return () => list.removeListener?.(notify)
  }, [media])
  return useSyncExternalStore(subscribe, () => matchesMedia(media), () => false)
}
