import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StudioIcon } from './StudioIcon'
import { HudIconButton } from '../../features/layout-editor/viewport/HudIcon'

it('uses one decorative outline grammar while the button retains its accessible name', () => {
  for (const name of ['menu', 'info', 'zoom-in', 'fit', 'undo', 'redo', 'copy', 'paste', 'delete', 'close'] as const) {
    const icon = renderToStaticMarkup(<StudioIcon name={name} />)
    expect(icon).toContain('aria-hidden="true"')
    expect(icon).toContain('viewBox="0 0 24 24"')
    expect(icon).toContain('stroke="currentColor"')
    expect(icon).toContain('stroke-width="1.75"')
    expect(icon).toContain('stroke-linecap="round"')
    expect(icon).toContain('stroke-linejoin="round"')
  }
  const button = renderToStaticMarkup(<HudIconButton icon="delete" label="Delete keys" />)
  expect(button).toContain('aria-label="Delete keys"')
  expect(button).toContain('aria-hidden="true"')
})
