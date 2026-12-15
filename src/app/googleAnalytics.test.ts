// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://klp.indivijewel.app/"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeProductionLocation } from './productionRouting'

const { render, createRoot } = vi.hoisted(() => {
  const render = vi.fn()
  return { render, createRoot: vi.fn(() => ({ render })) }
})
vi.mock('react-dom/client', () => ({ createRoot }))
vi.mock('../DevelopmentApp.tsx', () => ({ default: () => null }))
vi.mock('./LayoutEditorPage', () => ({ LayoutEditorPage: () => null }))
vi.mock('../features/toml-guide/TomlGuidePage', () => ({ TomlGuidePage: () => null }))

// Each page starts from its own HTML's entry (PRODUCTION_PAGES[page].entry): the guide's paths load the guide's.
const startPage = (canonicalPath: string) => canonicalPath === '/guide' ? import('../entries/toml-guide') : import('../main')

type TagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
const browserWindow = window as TagWindow
const initialTitle = document.title
let scripts: HTMLScriptElement[]

const commands = () => (browserWindow.dataLayer ?? []).map(command => Array.from(command as IArguments))

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('PROD', true)
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'G-AB12CD34EF')
  browserWindow.history.replaceState(null, '', '/')
  delete browserWindow.dataLayer
  delete browserWindow.gtag
  document.body.innerHTML = '<div id="root"></div>'
  scripts = []
  // Never insert the external tag in tests, even if resource loading is enabled later.
  vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
    if (node instanceof HTMLScriptElement) scripts.push(node)
    return node
  })
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  document.title = initialTitle
  browserWindow.history.replaceState(null, '', '/')
  delete browserWindow.dataLayer
  delete browserWindow.gtag
})

async function initialize() {
  const { initializeGoogleAnalytics } = await import('./googleAnalytics')
  initializeGoogleAnalytics()
  return initializeGoogleAnalytics
}

describe('direct GA4 initialization', () => {
  it('queues one automatic page view with safe metadata and advertising disabled', async () => {
    browserWindow.history.replaceState(null, '', '/?layout=secret&search=typed#legend')
    document.title = 'User supplied layout title'
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://example.com/private-layout?legend=secret#text')
    await initialize()

    expect(commands()).toEqual([
      ['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }],
      ['js', expect.any(Date)],
      ['config', 'G-AB12CD34EF', {
        page_location: 'https://klp.indivijewel.app/',
        page_title: 'Keyboard Layout Playground',
        page_referrer: 'https://example.com',
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        send_page_view: true,
      }],
    ])
    expect(typeof browserWindow.gtag).toBe('function')
    expect(scripts).toHaveLength(1)
    expect(scripts[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF')
    expect(scripts[0].async).toBe(true)
    expect(scripts[0].referrerPolicy).toBe('origin')
    expect(browserWindow.location.search).toBe('?layout=secret&search=typed')
    expect(browserWindow.location.hash).toBe('#legend')
  })

  it('measures the TOML guide with its own canonical location and fixed title', async () => {
    browserWindow.history.replaceState(null, '', '/guide#rotation')
    await initialize()
    expect(commands()[2]).toEqual(['config', 'G-AB12CD34EF', expect.objectContaining({
      page_location: 'https://klp.indivijewel.app/guide',
      page_title: 'KLP TOML Guide — Keyboard Layout Playground',
    })])
  })

  it.each([undefined, '', ' ', 'G-', 'UA-123456-1', 'GTM-AB123', 'g-AB12CD34EF',
    'G-lowercase', 'G-AB12_CD34EF', 'G-AB12CD34EF&extra=1', ' G-AB12CD34EF', 'G-AB12CD34EF\n'])(
    'does not load the tag or touch globals for missing/invalid ID %s', async id => {
    browserWindow.history.replaceState(null, '', '/')
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', id)
    await initialize()
    expect(scripts).toHaveLength(0)
    expect(browserWindow.dataLayer).toBeUndefined()
    expect(browserWindow.gtag).toBeUndefined()
  })

  it.each([
    'http://localhost:5173/',
    'http://localhost:4173/',
    'https://127.0.0.1/',
    'https://indivijewel-studio.pages.dev/',
    'https://abc123.indivijewel-studio.pages.dev/',
    'https://main.indivijewel-studio.pages.dev/',
    'https://studio.indivijewel-keys.com/',
    'https://preview.indivijewel-keys.com/',
    'https://indivijewel.app/',
    'https://www.klp.indivijewel.app/',
    'https://preview.klp.indivijewel.app/',
    'https://klp.indivijewel.app.example.com/',
    'http://klp.indivijewel.app/',
    'https://klp.indivijewel.app:8443/',
  ])('does not measure non-production origin %s, even in a production build', async href => {
    vi.stubGlobal('window', { location: new URL(href) })
    await initialize()
    expect(scripts).toHaveLength(0)
    expect(window).not.toHaveProperty('dataLayer')
    expect(window).not.toHaveProperty('gtag')
  })

  it('does not measure Development, even on the official domain', async () => {
    browserWindow.history.replaceState(null, '', '/')
    vi.stubEnv('PROD', false)
    vi.stubEnv('DEV', true)
    await initialize()
    expect(scripts).toHaveLength(0)
    expect(browserWindow.dataLayer).toBeUndefined()
  })

  it.each(['/toml-editor/', '/unknown', '/layout-playground', '/toml-guide', '/apps/klp/viewer', '/apps/klp', '/apps/klp/guide/'])('does not initialize before routing resolves %s to an implemented page', async path => {
    browserWindow.history.replaceState(null, '', path)
    await initialize()
    expect(scripts).toHaveLength(0)
  })

  it('initializes only once across repeated calls, normalization, and subsequent history changes', async () => {
    browserWindow.history.replaceState(null, '', '/layout-playground?editor')
    const init = await initialize()
    expect(scripts).toHaveLength(0)
    normalizeProductionLocation(browserWindow.location, browserWindow.history)
    init()
    init()
    normalizeProductionLocation(browserWindow.location, browserWindow.history)
    init()
    browserWindow.history.replaceState(null, '', '/?layout=changed#text')
    init()
    expect(scripts).toHaveLength(1)
    expect(commands().filter(command => command[0] === 'config')).toHaveLength(1)
    expect(commands().filter(command => command[0] === 'event')).toHaveLength(0)
  })

  it.each(['', 'not a URL', 'data:text/plain,secret'])('does not send an unusable referrer %s', async referrer => {
    browserWindow.history.replaceState(null, '', '/')
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)
    await initialize()
    expect(commands()[2][2]).toHaveProperty('page_referrer', '')
  })

  it('preserves existing dataLayer entries', async () => {
    browserWindow.history.replaceState(null, '', '/')
    const existing = [['existing']]
    browserWindow.dataLayer = existing
    await initialize()
    expect(browserWindow.dataLayer).toBe(existing)
    expect(commands()[0]).toEqual(['existing'])
  })
})

describe('application startup', () => {
  it.each([
    ['/', '/', 'Keyboard Layout Playground'],
    ['/?layout=private#legend', '/', 'Keyboard Layout Playground'],
    ['/apps/klp?layout=private#legend', '/', 'Keyboard Layout Playground'],
    ['/layout-playground?layout=private#legend', '/', 'Keyboard Layout Playground'],
    ['/layout-sandbox', '/', 'Keyboard Layout Playground'],
    ['/?editor', '/', 'Keyboard Layout Playground'],
    ['/?showcase=io&layout=private#legend', '/', 'Keyboard Layout Playground'],
    ['/apps/klp/viewer', '/', 'Keyboard Layout Playground'],
    ['/toml-guide#rows', '/guide', 'KLP TOML Guide — Keyboard Layout Playground'],
    ['/apps/klp/guide/#rows', '/guide', 'KLP TOML Guide — Keyboard Layout Playground'],
    ['/guide/#rows', '/guide', 'KLP TOML Guide — Keyboard Layout Playground'],
  ] as const)(
    'normalizes %s to %s before config and renders without waiting for tag load', async (path, canonicalPath, title) => {
    browserWindow.history.replaceState({ marker: true }, '', path)
    const replace = vi.spyOn(browserWindow.history, 'replaceState')
    const append = vi.mocked(document.head.appendChild)
    append.mockImplementation(node => {
      expect(browserWindow.location.pathname).toBe(canonicalPath)
      expect(commands().filter(command => command[0] === 'config')).toHaveLength(1)
      if (node instanceof HTMLScriptElement) scripts.push(node)
      return node
    })
    await startPage(canonicalPath)
    expect(scripts).toHaveLength(1)
    expect(commands()[2][2]).toHaveProperty('page_location', 'https://klp.indivijewel.app' + canonicalPath)
    expect(commands()[2][2]).toHaveProperty('page_title', title)
    expect(document.title).toBe(title)
    // Only a path, query or hash that changes is rewritten; a kept query and hash are not.
    expect(replace).toHaveBeenCalledTimes(path.split(/[?#]/)[0] === canonicalPath && !/editor|showcase/.test(path) ? 0 : 1)
    expect(browserWindow.history.state).toEqual({ marker: true })
    expect(createRoot).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledTimes(1)
    scripts[0].dispatchEvent(new Event('load'))
    scripts[0].dispatchEvent(new Event('error'))
    expect(commands().filter(command => command[0] === 'config')).toHaveLength(1)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it.each([undefined, 'invalid'])('renders normally without Measurement ID %s', async id => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', id)
    await import('../main')
    expect(browserWindow.location.pathname).toBe('/')
    expect(scripts).toHaveLength(0)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('keeps Development routing and rendering without initializing GA4', async () => {
    vi.stubEnv('PROD', false)
    vi.stubEnv('DEV', true)
    browserWindow.history.replaceState(null, '', '/?showcase=visual-design')
    await import('../main')
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(1))
    expect(browserWindow.location.pathname + browserWindow.location.search).toBe('/?showcase=visual-design')
    expect(scripts).toHaveLength(0)
  })

  it('renders even when script insertion fails', async () => {
    vi.mocked(document.head.appendChild).mockImplementation(() => { throw new Error('Tag blocked') })
    await import('../main')
    expect(render).toHaveBeenCalledTimes(1)
    const { initializeGoogleAnalytics } = await import('./googleAnalytics')
    initializeGoogleAnalytics()
    expect(document.head.appendChild).toHaveBeenCalledTimes(1)
  })
})
