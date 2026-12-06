// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://indivijewel.app/"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeProductionLocation } from './productionRouting'

const { render, createRoot } = vi.hoisted(() => {
  const render = vi.fn()
  return { render, createRoot: vi.fn(() => ({ render })) }
})
vi.mock('react-dom/client', () => ({ createRoot }))
vi.mock('../App.tsx', () => ({ default: () => null }))
vi.mock('../DevelopmentApp.tsx', () => ({ default: () => null }))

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
    browserWindow.history.replaceState(null, '', '/apps/klp?layout=secret&search=typed#legend')
    document.title = 'User supplied layout title'
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://example.com/private-layout?legend=secret#text')
    await initialize()

    expect(commands()).toEqual([
      ['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }],
      ['js', expect.any(Date)],
      ['config', 'G-AB12CD34EF', {
        page_location: 'https://indivijewel.app/apps/klp',
        page_title: 'indiviJewel Box — Keyboard Layout Playground',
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
    browserWindow.history.replaceState(null, '', '/apps/klp/guide#rotation')
    await initialize()
    expect(commands()[2]).toEqual(['config', 'G-AB12CD34EF', expect.objectContaining({
      page_location: 'https://indivijewel.app/apps/klp/guide',
      page_title: 'indiviJewel Box — KLP TOML Guide',
    })])
  })

  it.each([undefined, '', ' ', 'G-', 'UA-123456-1', 'GTM-AB123', 'g-AB12CD34EF',
    'G-lowercase', 'G-AB12_CD34EF', 'G-AB12CD34EF&extra=1', ' G-AB12CD34EF', 'G-AB12CD34EF\n'])(
    'does not load the tag or touch globals for missing/invalid ID %s', async id => {
    browserWindow.history.replaceState(null, '', '/apps/klp')
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', id)
    await initialize()
    expect(scripts).toHaveLength(0)
    expect(browserWindow.dataLayer).toBeUndefined()
    expect(browserWindow.gtag).toBeUndefined()
  })

  it.each([
    'http://localhost:5173/apps/klp',
    'http://localhost:4173/apps/klp',
    'https://127.0.0.1/apps/klp',
    'https://indivijewel-studio.pages.dev/apps/klp',
    'https://abc123.indivijewel-studio.pages.dev/apps/klp',
    'https://main.indivijewel-studio.pages.dev/apps/klp',
    'https://studio.indivijewel-keys.com/apps/klp',
    'https://preview.indivijewel-keys.com/apps/klp',
    'https://www.indivijewel.app/apps/klp',
    'https://preview.indivijewel.app/apps/klp',
    'https://indivijewel.app.example.com/apps/klp',
    'http://indivijewel.app/apps/klp',
    'https://indivijewel.app:8443/apps/klp',
  ])('does not measure non-production origin %s, even in a production build', async href => {
    vi.stubGlobal('window', { location: new URL(href) })
    await initialize()
    expect(scripts).toHaveLength(0)
    expect(window).not.toHaveProperty('dataLayer')
    expect(window).not.toHaveProperty('gtag')
  })

  it('does not measure Development, even on the official domain', async () => {
    browserWindow.history.replaceState(null, '', '/apps/klp')
    vi.stubEnv('PROD', false)
    vi.stubEnv('DEV', true)
    await initialize()
    expect(scripts).toHaveLength(0)
    expect(browserWindow.dataLayer).toBeUndefined()
  })

  it.each(['/toml-editor', '/unknown', '/layout-playground', '/toml-guide', '/apps/klp/viewer', '/apps/klp/'])('does not initialize before routing resolves %s to an implemented page', async path => {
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
    browserWindow.history.replaceState(null, '', '/apps/klp?layout=changed#text')
    init()
    expect(scripts).toHaveLength(1)
    expect(commands().filter(command => command[0] === 'config')).toHaveLength(1)
    expect(commands().filter(command => command[0] === 'event')).toHaveLength(0)
  })

  it.each(['', 'not a URL', 'data:text/plain,secret'])('does not send an unusable referrer %s', async referrer => {
    browserWindow.history.replaceState(null, '', '/apps/klp')
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)
    await initialize()
    expect(commands()[2][2]).toHaveProperty('page_referrer', '')
  })

  it('preserves existing dataLayer entries', async () => {
    browserWindow.history.replaceState(null, '', '/apps/klp')
    const existing = [['existing']]
    browserWindow.dataLayer = existing
    await initialize()
    expect(browserWindow.dataLayer).toBe(existing)
    expect(commands()[0]).toEqual(['existing'])
  })
})

describe('application startup', () => {
  it.each([
    ['/apps/klp', '/apps/klp', 'indiviJewel Box — Keyboard Layout Playground'],
    ['/apps/klp?layout=private#legend', '/apps/klp', 'indiviJewel Box — Keyboard Layout Playground'],
    ['/layout-playground?layout=private#legend', '/apps/klp', 'indiviJewel Box — Keyboard Layout Playground'],
    ['/layout-sandbox', '/apps/klp', 'indiviJewel Box — Keyboard Layout Playground'],
    ['/toml-guide#rows', '/apps/klp/guide', 'indiviJewel Box — KLP TOML Guide'],
    ['/', '/', 'indiviJewel Box'],
    ['/?editor', '/', 'indiviJewel Box'],
    ['/?showcase=io&layout=private#legend', '/', 'indiviJewel Box'],
    ['/apps/klp/viewer', '/', 'indiviJewel Box'],
    ['/keys/models', '/keys/models', 'indiviJewel Box — 3D Models'],
    ['/keys/models/', '/keys/models', 'indiviJewel Box — 3D Models'],
    ['/apps/klp/guide/#rows', '/apps/klp/guide', 'indiviJewel Box — KLP TOML Guide'],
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
    await import('../main')
    expect(scripts).toHaveLength(1)
    expect(commands()[2][2]).toHaveProperty('page_location', 'https://indivijewel.app' + canonicalPath)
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
