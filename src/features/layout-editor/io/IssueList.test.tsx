import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { IssueList } from './IssueList'
import { ImportSummary } from './DocumentDialog'
import { appI18n } from '../../../shared/i18n/i18n'

it('shows unknown codes, original order and exact supplied diagnostics without invented locations', () => {
  const html = renderToStaticMarkup(<IssueList issues={[
    { severity: 'warning', code: 'unknown.future_code', message: '<script>literal</script>', path: 'keys[7].attribute', entityId: '<b>target</b>' },
    { severity: 'info', code: 'future.info', message: 'Second issue', path: '' },
    { severity: 'parse-error', code: 'syntax', message: 'Syntax message', path: '', line: 4, column: 9 },
  ]} />)
  expect(html).toContain('1 error · 1 warning · 1 info')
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
  expect(html).toContain('0 keys · 1 group · 1 tag')
  expect(html).toContain('&lt;img')
  expect(html).not.toContain('<img')
  expect(html).toContain(' A\n B ')
  expect(html).toContain('Empty / not specified')
})

it('translates known codes with original details and falls back when a known message lacks required structured data', async () => {
  await appI18n.changeLanguage('ja')
  const html = renderToStaticMarkup(<IssueList issues={[
    { severity: 'warning', code: 'switch.missing', message: 'Switch Mount is unspecified', path: 'keys[0].switchMount', entityId: 'key-1' },
    { severity: 'warning', code: 'kle.export.groups_loss', message: 'KLE does not retain Groups or membership.', path: 'groups' },
    { severity: 'warning', code: 'switch.incompatible_width', message: 'Original fallback because entity is absent.', path: 'keys[0].switchMount' },
  ]} kind="export" />)
  expect(html).toContain('スイッチの種類が指定されていません')
  expect(html).toContain('KLE JSONにはグループ')
  expect(html).toContain('原文')
  expect(html).toContain('Switch Mount is unspecified')
  expect(html).toContain('Original fallback because entity is absent.')
  expect(html).not.toContain('{{entityId}}')
  await appI18n.changeLanguage('en')
})

it('translates PNG limits and unsupported fonts from stable codes while preserving missing-value fallback', async () => {
  await appI18n.changeLanguage('ja')
  const html = renderToStaticMarkup(<IssueList issues={[
    { severity: 'error', code: 'image.png_size_limit', message: 'Original size message.', path: 'dimensions',
      values: { width: 4096, height: 4096, maxLongEdge: 4096, maxPixels: 16000000 } },
    { severity: 'error', code: 'image.font_unsupported_png', message: 'Original unsupported message.', path: 'font' },
    { severity: 'error', code: 'image.png_size_limit', message: 'Fallback for missing values.', path: 'dimensions' },
  ]} kind="export" />)
  expect(html).toContain('PNGの大きさ 4096 × 4096 px')
  expect(html).toContain('今のPNGの作り方に対応していません')
  expect(html).toContain('Fallback for missing values.')
  expect(html).not.toContain('{{width}}')
  expect(html).toContain('Original size message.')
  await appI18n.changeLanguage('en')
})
