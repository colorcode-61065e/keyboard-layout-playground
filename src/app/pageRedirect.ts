// The safety net of the per-page HTML: when the server answers a page's URL with another page's HTML (its
// routing not in effect), the entry goes to the URL once more, so the server can answer with the right HTML.
// Only once per URL in a short time: a server that keeps answering wrongly must not make the page go round. The
// entry then shows a notice with a link to the URL instead of the page (PageUnavailable, src/entries/start.tsx):
// an entry holds only its own page's code.

const STORAGE_KEY = 'klp.pageRedirect'
/** How long a redirect to a URL counts as just tried. */
export const PAGE_REDIRECT_WINDOW_MS = 10_000

function sessionStore(): Storage | undefined {
  try { return window.sessionStorage } catch { return undefined }
}

/**
 * Whether to go to `target` now, noting that it was tried. False when it was tried within the window, or when
 * session storage is unavailable (no way to tell a repeat): the caller then shows the notice instead.
 */
export function claimPageRedirect(target: string, storage = sessionStore(), now = Date.now()): boolean {
  if (!storage) return false
  try {
    const previous = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as { target?: unknown; at?: unknown } | null
    if (previous?.target === target && typeof previous.at === 'number' && now - previous.at >= 0 && now - previous.at < PAGE_REDIRECT_WINDOW_MS) return false
    storage.setItem(STORAGE_KEY, JSON.stringify({ target, at: now }))
    return true
  } catch {
    return false
  }
}

/** Forget a tried redirect once a page opened from its own HTML. */
export function clearPageRedirect(storage = sessionStore()): void {
  try { storage?.removeItem(STORAGE_KEY) } catch { /* Nothing to forget without storage. */ }
}

/**
 * Loads `target` (a path with its query and hash) in place of this document. Going to the very same URL that has
 * a hash would only scroll, so that case reloads instead.
 */
export function goToPage(target: string, location: Pick<Location, 'href' | 'replace' | 'reload'> = window.location): void {
  if (new URL(target, location.href).href === location.href) location.reload()
  else location.replace(target)
}
