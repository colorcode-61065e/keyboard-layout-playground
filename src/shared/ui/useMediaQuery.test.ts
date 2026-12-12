import { expect, it } from 'vitest'
import { PHONE_MEDIA_QUERY } from './useMediaQuery'

it('switches every page to its phone layout at the same width, 900px', () => {
  expect(PHONE_MEDIA_QUERY).toBe('(max-width: 900px)')
})
