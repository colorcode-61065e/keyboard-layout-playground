import { createContext, useContext } from 'react'

/**
 * Places in the site navigation that the page fills through a portal: right of the product name (`brand`) and
 * the page's own actions (`actions`). Null where the navigation has not mounted, or is not there at all (a
 * showcase): the page then shows those controls itself.
 */
export interface SiteNavSlots {
  readonly brand: HTMLElement | null
  readonly actions: HTMLElement | null
}

export const SiteNavSlotsContext = createContext<SiteNavSlots>({ brand: null, actions: null })

export function useSiteNavSlots(): SiteNavSlots {
  return useContext(SiteNavSlotsContext)
}
