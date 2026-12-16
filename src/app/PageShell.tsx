import { Suspense, useMemo, useState, type ComponentType } from 'react'
import type { ProductionPage } from './productionPages'
import { SiteNav } from './site/SiteNav'
import { LEGEND_FONT_FACE_CSS } from '../shared/legend-fonts/registry'
import { SiteNavSlotsContext } from '../shared/ui/siteNavSlots'

/** The site navigation and one page. Each page's entry (src/entries/) renders it with only its own page. */
export function PageShell({ page, Page }: { page: ProductionPage; Page: ComponentType }) {
  // The navigation's slots, filled by the page through portals.
  const [brand, setBrand] = useState<HTMLElement | null>(null)
  const [actions, setActions] = useState<HTMLElement | null>(null)
  const slots = useMemo(() => ({ brand, actions }), [actions, brand])
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <SiteNav page={page} brandSlotRef={setBrand} actionsSlotRef={setActions} />
    <SiteNavSlotsContext.Provider value={slots}><Suspense fallback={null}><Page /></Suspense></SiteNavSlotsContext.Provider>
  </>
}
