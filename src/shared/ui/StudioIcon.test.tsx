import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StudioIcon } from './StudioIcon'

it('uses one decorative outline grammar', () => {
  for (const name of ['menu', 'info', 'zoom-in', 'fit', 'undo', 'redo', 'copy', 'paste', 'delete', 'close'] as const) {
    const icon = renderToStaticMarkup(<StudioIcon name={name} />)
    expect(icon).toContain('aria-hidden="true"')
    expect(icon).toContain('viewBox="0 0 24 24"')
    expect(icon).toContain('stroke="currentColor"')
    expect(icon).toContain('stroke-width="1.75"')
    expect(icon).toContain('stroke-linecap="round"')
    expect(icon).toContain('stroke-linejoin="round"')
  }
})
