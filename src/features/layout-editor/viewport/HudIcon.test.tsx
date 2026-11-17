import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HudIconButton } from './HudIcon'

it('keeps the decorative icon hidden while the button retains its accessible name', () => {
  const button = renderToStaticMarkup(<HudIconButton icon="delete" label="Delete keys" />)
  expect(button).toContain('aria-label="Delete keys"')
  expect(button).toContain('aria-hidden="true"')
})
