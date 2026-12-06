/**
 * Hands a TOML document from another page to the Keyboard Layout Playground through the URL
 * fragment. The fragment is never sent to the server or to analytics, and it survives a page
 * opened in a new tab, where the Playground's per-tab session storage does not.
 */
const PREFIX = '#toml='

export function tomlHandoffUrl(sandboxPath: string, toml: string): string {
  return sandboxPath + PREFIX + encodeURIComponent(toml)
}

/** The handed-off TOML in this fragment, or undefined when there is none or it is malformed. */
export function readTomlHandoff(hash: string): string | undefined {
  if (!hash.startsWith(PREFIX)) return undefined
  try { return decodeURIComponent(hash.slice(PREFIX.length)) } catch { return undefined }
}

/** Drop a taken handoff from the address so a reload does not offer it again. */
export function clearTomlHandoff(location: Location, history: History): void {
  if (location.hash.startsWith(PREFIX)) history.replaceState(history.state, '', location.pathname + location.search)
}
