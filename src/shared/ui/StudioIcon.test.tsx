import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StudioIcon, type StudioIconName } from './StudioIcon'

const NAMES: readonly StudioIconName[] = ['zoom-in', 'zoom-out', 'fit', 'undo', 'redo', 'duplicate', 'copy', 'paste', 'delete',
  'menu', 'info', 'close', 'pointer', 'multi-select', 'pan', 'more', 'chevron-up', 'chevron-down', 'chevron-right', 'keyboard',
  'book', 'code', 'file', 'layers', 'folder', 'download', 'help', 'external', 'plus', 'minus', 'reset', 'tag', 'sliders', 'settings', 'check-circle', 'alert-circle', 'list', 'search']

it('uses one decorative outline grammar with a 2px line at 24px', () => {
  for (const name of NAMES) {
    const icon = renderToStaticMarkup(<StudioIcon name={name} />)
    expect(icon, name).toContain('aria-hidden="true"')
    expect(icon, name).toContain('viewBox="0 0 24 24"')
    expect(icon, name).toContain('width="24"')
    expect(icon, name).toContain('stroke="currentColor"')
    expect(icon, name).toContain('stroke-width="2"')
    expect(icon, name).toContain('stroke-linecap="round"')
    expect(icon, name).toContain('stroke-linejoin="round"')
    expect(icon, name).toMatch(/<(path|circle|rect)/)
  }
})

it('keeps the line 2px on screen when an icon sits beside text at 20px or 18px', () => {
  expect(renderToStaticMarkup(<StudioIcon name="file" size={20} />)).toContain('stroke-width="2.4"')
  expect(renderToStaticMarkup(<StudioIcon name="external" size={18} />)).toMatch(/stroke-width="2\.66\d*"/)
})
