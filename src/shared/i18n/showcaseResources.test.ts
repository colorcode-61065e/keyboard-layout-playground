/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appI18n } from './i18n'
import { en, ja } from './resources'
import { inspectResourceContract } from './resourceContract'
import { PRODUCTION_PAGES } from '../../app/productionPages'

/**
 * The modules the production build reaches from an entry through static imports: what its first chunks hold.
 * Dynamic import() (the development app, the TOML editor, fonts-ja.css) and `import type` are not followed.
 */
function staticImports(entry: string): Set<string> {
  const seen = new Set<string>()
  const resolve = (from: string, specifier: string) => {
    const base = normalize(join(dirname(from), specifier))
    return [base, base + '.ts', base + '.tsx', join(base, 'index.ts'), join(base, 'index.tsx')].find(path => existsSync(path) && /\.tsx?$/.test(path))
  }
  const visit = (file: string) => {
    if (seen.has(file)) return
    seen.add(file)
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) {
      if (!match[1].startsWith('.')) continue
      const target = resolve(file, match[1])
      if (target) visit(target)
    }
  }
  visit(normalize(entry))
  return seen
}

it('what images load later shares no module between two import()s, which the build would add to the first load', () => {
  const first = staticImports(PRODUCTION_PAGES['layout-sandbox'].entry), folder = 'src/features/layout-editor/io/'
  const imports = [...readFileSync(folder + 'imageExportParts.ts', 'utf8').matchAll(/ import\('([^']+)'\) :/g)].map(match => match[1])
  expect(imports).toHaveLength(2)
  const later = imports.flatMap(path => [...staticImports(folder + path + '.ts')].filter(file => !first.has(file)))
  expect(later.length).toBeGreaterThan(4)
  expect(later.filter((file, index) => later.indexOf(file) !== index)).toEqual([])
})

// Loaded only after the first test: adding them writes into the app's resources too (i18next extends the bundle).
const load = async () => (await import('./showcaseResources')).showcaseResources

describe('the development pages\' texts', () => {
  it('are not in the app\'s resources', () => {
    for (const resources of [en, ja]) {
      expect(resources).not.toHaveProperty('showcase')
      expect(resources).not.toHaveProperty('touchDebug')
      // The development app's navigation (Phase … names) is theirs too; app holds the production texts only.
      expect(resources.app).not.toHaveProperty('nav')
    }
  })

  it('are in English and Japanese, with the same messages and variables', async () => {
    const showcaseResources = await load()
    expect(inspectResourceContract(showcaseResources.en, { ja: showcaseResources.ja })).toEqual([])
  })

  it('show in both languages once a development page has loaded them', async () => {
    const showcaseResources = await load()
    expect(appI18n.t('showcase.touch.title', { lng: 'en' })).toBe(showcaseResources.en.showcase.touch.title)
    expect(appI18n.t('showcase.touch.title', { lng: 'ja' })).toBe(showcaseResources.ja.showcase.touch.title)
    expect(appI18n.t('touchDebug.none', { lng: 'ja' })).toBe(showcaseResources.ja.touchDebug.none)
    expect(appI18n.t('app.nav.touch', { lng: 'en' })).toBe(showcaseResources.en.app.nav.touch)
    expect(appI18n.t('app.nav.editor', { lng: 'ja' })).toBe(showcaseResources.ja.app.nav.editor)
    // Merged into app, the production texts there stay.
    expect(appI18n.t('app.language.label', { lng: 'ja' })).toBe(ja.app.language.label)
  })

  it.each(Object.values(PRODUCTION_PAGES).map(page => page.entry))('are not reached from the production entry %s, so production does not ship them', entry => {
    const reached = [...staticImports(entry)].map(path => path.replace(/\\/g, '/'))
    expect(reached).toContain('src/app/PageShell.tsx')
    expect(reached).toContain('src/shared/i18n/resources.ts')
    expect(reached.filter(path => /showcase/i.test(path))).toEqual([])
    expect(reached).not.toContain('src/DevelopmentApp.tsx')
    expect(reached).not.toContain('src/App.tsx')
    // Loaded only for an image with a case or a desk (io/imageExportParts.ts).
    for (const path of ['src/core/rendering/caseVisual.ts', 'src/core/rendering/roundedOutline.ts', 'src/core/geometry/convexGap.ts',
      'src/core/rendering/deskScene.ts', 'src/features/layout-editor/rendering/DeskVisual.tsx', 'src/features/layout-editor/io/deskPictures.ts']) {
      expect(existsSync(path)).toBe(true)
      expect(reached).not.toContain(path)
    }
  })
})
