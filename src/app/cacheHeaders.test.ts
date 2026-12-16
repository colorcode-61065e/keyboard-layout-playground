import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { unhashedAssets } from '../../vite.config'
import { PRODUCTION_PAGES } from './productionPages'

const publicDir = join(import.meta.dirname, '../../public')
const headersFile = readFileSync(join(publicDir, '_headers'), 'utf8')
const LONG_CACHE = 'public, max-age=31536000, immutable'

type Rule = { pattern: string; headers: [string, string][] }

/** The rules of a _headers file: a path line, then indented "Name: value" lines. */
function parseHeaders(text: string): Rule[] {
  const rules: Rule[] = []
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: [] })
    else {
      const [name, ...value] = line.trim().split(':')
      rules.at(-1)!.headers.push([name.trim(), value.join(':').trim()])
    }
  }
  return rules
}

/**
 * Whether a _headers path pattern matches `path`, as Cloudflare matches them: a splat (*) takes any characters,
 * a :placeholder any characters but "/". Checked with wrangler: /fonts/legend/:font/:range.:hash.woff2 matches
 * the slices and not README.txt or nope.woff2 in the same folder.
 */
function matches(pattern: string, path: string) {
  const source = pattern
    .split(/(\*|:[A-Za-z]\w*)/)
    .map(part => part === '*' ? '.*' : part.startsWith(':') ? '[^/]+' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('')
  return new RegExp(`^${source}$`).test(path)
}

const rules = parseHeaders(headersFile)
const longCached = (path: string) =>
  rules.some(rule => matches(rule.pattern, path) && rule.headers.some(([name, value]) => name === 'Cache-Control' && value === LONG_CACHE))

const publicFiles = readdirSync(publicDir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => '/' + relative(publicDir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter(path => path !== '/_headers')

const SLICE = /^\/fonts\/legend\/[^/]+\/([a-z0-9-]+)\.([0-9a-f]{10})\.woff2$/

describe('public/_headers', () => {
  it('stays within what Cloudflare reads: at most 100 rules, lines of at most 2,000 characters', () => {
    expect(rules.length).toBeLessThanOrEqual(100)
    for (const line of headersFile.split('\n')) expect(line.length).toBeLessThanOrEqual(2000)
    for (const rule of rules) expect(rule.headers.length).toBeGreaterThan(0)
  })

  it('keeps the build\'s hashed files in /assets/ for a year', () => {
    for (const file of ['shared-oaWC4fCg.js', 'layout-sandbox-U7Sx7FXY.css', 'noto-sans-jp-0-400-normal-DBpdCeh6.woff2']) {
      expect(longCached(`/assets/${file}`), file).toBe(true)
    }
  })

  it('keeps every font slice for a year, and each slice\'s name carries the hash of its content', () => {
    const slices = publicFiles.filter(path => path.endsWith('.woff2'))
    expect(slices.length).toBeGreaterThan(100)
    for (const path of slices) {
      const hash = SLICE.exec(path)?.[2]
      expect(hash, path).toBeDefined()
      expect(createHash('sha256').update(readFileSync(join(publicDir, path))).digest('hex').slice(0, 10), path).toBe(hash)
      expect(longCached(path), path).toBe(true)
    }
  })

  it('leaves every other public file (README, licenses, favicon) to be asked about on each visit', () => {
    const others = publicFiles.filter(path => !path.endsWith('.woff2'))
    expect(others).toContain('/favicon.svg')
    expect(others).toContain('/fonts/legend/licenses/kaisotai-next-up-b-SOURCE.txt')
    expect(others.filter(path => path.endsWith('/README.txt')).length).toBeGreaterThan(5)
    for (const path of others) expect(longCached(path), path).toBe(false)
  })

  it('leaves the pages, under every path they are served at, to be asked about on each visit', () => {
    const pages = Object.values(PRODUCTION_PAGES).flatMap(page => [page.path, `/${page.html}`])
    for (const path of [...pages, '/toml-guide', '/apps/klp/guide', '/layout-sandbox', '/unknown']) {
      expect(longCached(path), path).toBe(false)
    }
  })

  it('does not keep a font file without a hash in its name', () => {
    expect(longCached('/fonts/legend/m-plus-1p-400/nope.woff2')).toBe(false)
    expect(longCached('/fonts/legend/kaisotai-next-up-b-600.woff2')).toBe(false)
  })
})

describe('unhashedAssets (the build fails on these)', () => {
  const built = new Set(['shared-oaWC4fCg.js', 'fonts-ja-DSKBcHgc.css', 'notes.txt', 'logo.svg'])

  it('accepts the files the build named [name]-[hash].[ext]', () => {
    expect(unhashedAssets(['shared-oaWC4fCg.js', 'fonts-ja-DSKBcHgc.css'], built)).toEqual([])
  })

  it('finds a file whose name has no hash', () => {
    expect(unhashedAssets(['notes.txt', 'logo.svg', 'shared-oaWC4fCg.js'], built)).toEqual(['notes.txt', 'logo.svg'])
  })

  it('finds a file the build did not write, such as one copied from public/assets/', () => {
    expect(unhashedAssets(['copied-AbCd1234.js'], built)).toEqual(['copied-AbCd1234.js'])
  })

  it('finds a folder or a file in one', () => {
    expect(unhashedAssets(['sub', 'sub/shared-oaWC4fCg.js'], built)).toEqual(['sub', 'sub/shared-oaWC4fCg.js'])
  })
})
