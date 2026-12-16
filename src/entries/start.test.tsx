// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://klp.indivijewel.app/"}
import { isValidElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { render, createRoot, goToPage } = vi.hoisted(() => {
  const render = vi.fn()
  return { render, createRoot: vi.fn(() => ({ render })), goToPage: vi.fn() }
})
vi.mock('react-dom/client', () => ({ createRoot }))
vi.mock('../app/LayoutEditorPage', () => ({ LayoutEditorPage: () => null }))
vi.mock('../features/toml-guide/TomlGuidePage', () => ({ TomlGuidePage: () => null }))
vi.mock('../features/toml-editor/TomlEditorPage', () => ({ TomlEditorPage: () => null }))
vi.mock('../app/pageRedirect', async original => ({ ...await original<typeof import('../app/pageRedirect')>(), goToPage }))

const ENTRIES = {
  'layout-sandbox': () => import('../main'),
  'toml-guide': () => import('./toml-guide'),
  'toml-editor': () => import('./toml-editor'),
} as const

/** Opens `url` with the HTML of `entry`'s page, as a server would answer it. */
async function open(url: string, entry: keyof typeof ENTRIES) {
  vi.resetModules()
  window.history.replaceState(null, '', url)
  await ENTRIES[entry]()
}
/** The page the shell was rendered with, and whether that was the page's own component. */
function rendered() {
  if (!render.mock.calls.length) return undefined
  const strict = render.mock.calls.at(-1)![0] as ReactElement<{ children: ReactElement<{ children: ReactElement<{ page: string; Page: { name: string } }> }> }>
  const shell = strict.props.children.props.children
  expect(isValidElement(shell)).toBe(true)
  return { page: shell.props.page, component: shell.props.Page.name }
}

beforeEach(() => {
  vi.stubEnv('PROD', true)
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', '')
  sessionStorage.clear()
  render.mockClear(); createRoot.mockClear(); goToPage.mockClear()
  document.body.innerHTML = '<div id="root"></div>'
})
afterEach(() => {
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
})

describe('the safety net of the per-page HTML', () => {
  it.each([
    ['/guide?q=1#rows', 'layout-sandbox', '/guide?q=1#rows'],
    ['/toml-guide/?q=1#toml=version%20%3D%201', 'layout-sandbox', '/guide?q=1#toml=version%20%3D%201'],
    ['/apps/klp/guide#rows', 'toml-editor', '/guide#rows'],
    ['/toml-editor#toml=a', 'toml-guide', '/toml-editor#toml=a'],
    ['/?q=1#toml=a', 'toml-guide', '/?q=1#toml=a'],
    ['/unknown?q=1#x', 'toml-editor', '/?q=1#x'],
  ] as const)('%s with the %s HTML goes to %s, keeping the query and the hash', async (url, entry, target) => {
    await open(url, entry)
    expect(goToPage).toHaveBeenCalledExactlyOnceWith(target)
    expect(render).not.toHaveBeenCalled()
    // Nothing is rewritten before going: the URL loads as it was asked for.
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(url)
  })

  it('goes there only once: answered with the wrong HTML again, it shows a link to the page instead', async () => {
    await open('/guide?q=1#rows', 'layout-sandbox')
    expect(goToPage).toHaveBeenCalledTimes(1)
    await open('/guide?q=1#rows', 'layout-sandbox')
    expect(goToPage).toHaveBeenCalledTimes(1)
    expect(rendered()).toEqual({ page: 'toml-guide', component: '' })
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/guide?q=1#rows')
  })

  it('shows the page and forgets a tried redirect once the right HTML answers', async () => {
    await open('/guide#rows', 'layout-sandbox')
    expect(sessionStorage.length).toBe(1)
    await open('/guide#rows', 'toml-guide')
    expect(rendered()).toEqual({ page: 'toml-guide', component: 'TomlGuidePage' })
    expect(sessionStorage.length).toBe(0)
    // So a later wrong answer for the same URL is tried once more.
    await open('/guide#rows', 'layout-sandbox')
    expect(goToPage).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['/', 'layout-sandbox', 'LayoutEditorPage', '/'],
    ['/apps/klp?q=1#toml=a', 'layout-sandbox', 'LayoutEditorPage', '/?q=1#toml=a'],
    ['/toml-guide#rows', 'toml-guide', 'TomlGuidePage', '/guide#rows'],
    ['/guide/', 'toml-guide', 'TomlGuidePage', '/guide'],
    ['/toml-editor', 'toml-editor', 'TomlEditorPage', '/toml-editor'],
  ] as const)('%s with its own page\'s HTML shows the page at %4$s', async (url, entry, component, canonical) => {
    await open(url, entry)
    expect(goToPage).not.toHaveBeenCalled()
    expect(rendered()).toEqual({ page: entry, component })
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(canonical)
  })
})
