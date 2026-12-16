/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Plugin, UserConfig } from 'vite'
import viteConfig, { withPageTitle } from '../../vite.config'
import { FALLBACK_PAGE, LEGACY_PATHS, PRODUCTION_PAGE_IDS, PRODUCTION_PAGES, legacyRewrites, redirectsFile } from './productionPages'
import { resolveProductionRoute } from './productionRouting'

const plugin = (viteConfig as UserConfig).plugins!.flat().find(item => (item as Plugin)?.name === 'production-pages') as Plugin
const pluginConfig = (plugin.config as () => UserConfig)()

describe('the production pages, one HTML and one entry each', () => {
  it.each(PRODUCTION_PAGE_IDS)('%s: its HTML loads its entry, which starts that page', page => {
    const { html, entry } = PRODUCTION_PAGES[page]
    const source = readFileSync(html, 'utf8')
    expect(source.match(/<script type="module" src="([^"]+)"><\/script>/g)).toEqual([`<script type="module" src="/${entry}"></script>`])
    expect(existsSync(entry)).toBe(true)
    const code = readFileSync(entry, 'utf8')
    expect(code).toContain(`startProductionPage('${page}', `)
  })

  it('builds exactly these HTML files, and serves each page at its path from them', () => {
    const input = pluginConfig.build!.rolldownOptions!.input as Record<string, string>
    expect(Object.keys(input).sort()).toEqual([...PRODUCTION_PAGE_IDS].sort())
    for (const page of PRODUCTION_PAGE_IDS) {
      expect(input[page].replace(/\\/g, '/').endsWith('/' + PRODUCTION_PAGES[page].html)).toBe(true)
      // Cloudflare serves /page from page.html, and / from index.html.
      const path = PRODUCTION_PAGES[page].path
      expect(PRODUCTION_PAGES[page].html).toBe(path === '/' ? 'index.html' : path.slice(1) + '.html')
    }
    // Unknown paths get index.html from the server: it must be the fallback page's.
    expect(PRODUCTION_PAGES[FALLBACK_PAGE].html).toBe('index.html')
  })

  it.each(PRODUCTION_PAGE_IDS)('%s: its HTML gets the title from PRODUCTION_PAGES, and has no title of its own', page => {
    const source = readFileSync(PRODUCTION_PAGES[page].html, 'utf8')
    expect(source).toContain('<title></title>')
    const built = withPageTitle(source, PRODUCTION_PAGES[page].html)
    expect(built.match(/<title>(.*)<\/title>/)![1].replace(/&amp;/g, '&')).toBe(PRODUCTION_PAGES[page].title)
  })

  it('refuses an HTML that is not a page\'s', () => {
    expect(() => withPageTitle('<title></title>', 'other.html')).toThrow(/not the HTML of a page/)
  })
})

describe('_redirects, made by the build from LEGACY_PATHS', () => {
  it('shows the HTML of each earlier path\'s page, with and without the trailing slash', () => {
    expect(redirectsFile().split('\n').filter(line => line && !line.startsWith('#'))).toEqual([
      '/apps/klp/guide /guide 200',
      '/apps/klp/guide/ /guide 200',
      '/toml-guide /guide 200',
      '/toml-guide/ /guide 200',
    ])
  })

  it('has a rule for every earlier path of a page other than the fallback, and none for the fallback\'s', () => {
    const rules = new Map(legacyRewrites())
    for (const [path, page] of Object.entries(LEGACY_PATHS)) {
      const needsRule = PRODUCTION_PAGES[page].html !== PRODUCTION_PAGES[FALLBACK_PAGE].html
      for (const from of [path, path + '/']) {
        expect(rules.get(from), from).toBe(needsRule ? PRODUCTION_PAGES[page].path : undefined)
        // The page shown there resolves the URL to the same page, and rewrites it to its own path.
        expect(resolveProductionRoute(new URL(from, 'https://klp.indivijewel.app')).page).toBe(page)
      }
    }
  })

  it('is written into the build output', () => {
    const emitted: { fileName: string; source: string }[] = []
    const generate = plugin.generateBundle as unknown as (this: { emitFile: (file: { fileName: string; source: string }) => void }) => void
    generate.call({ emitFile: file => { emitted.push(file) } })
    expect(emitted).toEqual([expect.objectContaining({ fileName: '_redirects', source: redirectsFile() })])
  })
})
