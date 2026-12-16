import react from '@vitejs/plugin-react'
import { readdir, rm } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { PRODUCTION_PAGE_IDS, PRODUCTION_PAGES, legacyRewrites, redirectsFile } from './src/app/productionPages.ts'

function excludeLocalNeoRetroFontFromProduction(): Plugin {
  let outputPath = ''
  return {
    name: 'exclude-local-neo-retro-font-from-production',
    apply: 'build',
    configResolved(config) {
      outputPath = resolve(config.root, config.build.outDir, 'fonts/legend/kaisotai-next-up-b-600.woff2')
    },
    async closeBundle() {
      await rm(outputPath, { force: true })
    },
  }
}

/** A name the build gives a file in /assets/: [name]-[hash].[ext], the hash being 8 URL-safe characters. */
const HASHED_ASSET = /^[^/\\]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/

/**
 * The files in /assets/ (`files`, relative to it) that public/_headers must not keep for a year: a name without a
 * hash, or a file the build did not write (`built`), such as one copied from public/assets/ under its own name.
 */
export function unhashedAssets(files: readonly string[], built: ReadonlySet<string>): string[] {
  return files.filter(file => !HASHED_ASSET.test(file) || !built.has(file))
}

/** Fails the build when /assets/ holds a file without a content hash in its name (see public/_headers). */
function onlyHashedAssets(): Plugin {
  let assetsDir = ''
  let prefix = ''
  const built = new Set<string>()
  return {
    name: 'only-hashed-assets',
    apply: 'build',
    configResolved(config) {
      assetsDir = resolve(config.root, config.build.outDir, config.build.assetsDir)
      prefix = config.build.assetsDir + '/'
    },
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) if (fileName.startsWith(prefix)) built.add(fileName.slice(prefix.length))
    },
    async closeBundle() {
      const files = (await readdir(assetsDir, { recursive: true })).map(file => file.replaceAll('\\', '/'))
      const unhashed = unhashedAssets(files, built)
      if (unhashed.length > 0) {
        throw new Error(`${prefix} must only hold files named [name]-[hash].[ext] by the build, as public/_headers keeps them for a year: ${unhashed.join(', ')}`)
      }
    },
  }
}

/** The page whose HTML file is `file` (a path or a name). */
export function pageOfHtml(file: string) {
  return PRODUCTION_PAGE_IDS.find(page => PRODUCTION_PAGES[page].html === basename(file))
}

/** `html` with the title of its page (PRODUCTION_PAGES) in its empty <title>. */
export function withPageTitle(html: string, file: string): string {
  const page = pageOfHtml(file)
  if (!page) throw new Error(`${file} is not the HTML of a page in PRODUCTION_PAGES`)
  const title = PRODUCTION_PAGES[page].title.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  return html.replace('<title></title>', `<title>${title}</title>`)
}

/**
 * One HTML per production page, all from PRODUCTION_PAGES (src/app/productionPages.ts): the build's inputs, each
 * HTML's title, and _redirects (from LEGACY_PATHS). `vite preview` answers the pages' paths and their earlier
 * paths as Cloudflare does.
 */
function productionPages(): Plugin {
  return {
    name: 'production-pages',
    config: () => ({ build: { rolldownOptions: {
      input: Object.fromEntries(PRODUCTION_PAGE_IDS.map(page => [page, resolve(import.meta.dirname, PRODUCTION_PAGES[page].html)])),
      // What two or more pages share (React, i18n, the navigation, the base CSS窶ｦ) goes into one chunk, so a page
      // loads its own chunk and that one: few files, as each file is a request on every visit (they revalidate).
      output: { codeSplitting: { groups: [{ name: 'shared', minShareCount: 2 }] } },
    } } }),
    transformIndexHtml: { order: 'pre', handler: (html, context) => withPageTitle(html, context.filename) },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_redirects', source: redirectsFile() })
    },
    configurePreviewServer(server) {
      const rewrites = new Map(legacyRewrites())
      server.middlewares.use((request, _response, next) => {
        const url = new URL(request.url ?? '/', 'http://preview')
        const path = rewrites.get(url.pathname) ?? url.pathname.replace(/(.)\/+$/, '$1')
        const page = PRODUCTION_PAGE_IDS.find(item => PRODUCTION_PAGES[item].path === path)
        if (page) request.url = '/' + PRODUCTION_PAGES[page].html + url.search
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), excludeLocalNeoRetroFontFromProduction(), productionPages(), onlyHashedAssets()],
  // Pyodide only runs in a module worker (the Death Metal Logo Generator's worker imports it).
  worker: { format: 'es' },
})
