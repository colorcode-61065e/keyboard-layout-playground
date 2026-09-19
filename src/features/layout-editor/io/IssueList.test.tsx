import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { IssueList } from './IssueList'
import { ImportSummary } from './DocumentDialog'

it('shows unknown codes, original order and exact supplied diagnostics without invented locations', () => {
  const html = renderToStaticMarkup(<IssueList issues={[
    { severity: 'warning', code: 'unknown.future_code', message: '<script>literal</script>', path: 'keys[7].attribute', entityId: '<b>target</b>' },
    { severity: 'info', code: 'future.info', message: 'Second issue', path: '' },
    { severity: 'parse-error', code: 'syntax', message: 'Syntax message', path: '', line: 4, column: 9 },
  ]} />)
  expect(html).toContain('1 errors · 1 warnings · 1 info')
  expect(html).toContain('unknown.future_code')
  expect(html).toContain('&lt;script&gt;literal&lt;/script&gt;')
  expect(html).toContain('&lt;b&gt;target&lt;/b&gt;')
  expect(html).not.toContain('<script>')
  expect(html).toContain('Line: 4 · Column: 9')
  expect(html.match(/Line:/g)).toHaveLength(1)
  expect(html.indexOf('unknown.future_code')).toBeLessThan(html.indexOf('future.info'))
  expect(html.indexOf('future.info')).toBeLessThan(html.indexOf('syntax'))
})
it('summary escapes metadata, includes zero-key entities and explicitly shows unset metadata', () => {
  const layout = createDefaultLayout({ name: '<img src="invalid">', description: ' A\n B ' })
  layout.groups = [{ id: 'g', name: 'G', color: '#000000' }]
  layout.tags = [{ id: 't', name: 'T', color: '#FFFFFF' }]
  const html = renderToStaticMarkup(<ImportSummary layout={layout} format="toml" />)
  expect(html).toContain('0 keys · 1 groups · 1 tags')
  expect(html).toContain('&lt;img')
  expect(html).not.toContain('<img')
  expect(html).toContain(' A\n B ')
  expect(html).toContain('Empty / not specified')
})
