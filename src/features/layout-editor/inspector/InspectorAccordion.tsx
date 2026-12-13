import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { scrollItemToTop } from './accordionScroll'
import './inspectorAccordion.css'

export interface InspectorAccordionItem<Id extends string> {
  readonly id: Id
  readonly label: string
  /** The value shown at the right of the heading, such as 0° or DCS. */
  readonly summary?: ReactNode
  /** The warning count, as a small mark before the chevron. */
  readonly warnings?: ReactNode
  /** Replaces the name and the summary in the heading, for a richer row (a group's mark, name, ID and members). */
  readonly headingContent?: ReactNode
  readonly content: () => ReactNode
}

/**
 * Detail sections that open in place, one at a time: pressing a heading opens its section and closes the open
 * one; pressing the open heading closes it. Each heading is a button with aria-expanded and aria-controls; the
 * open content is a region named by its heading. The open heading sticks to the top while its content scrolls,
 * so a long section can be closed from anywhere in it. Which item is open belongs to the caller, so it can stay
 * open across selections.
 *
 * The headings are not marked as inspector navigation: a field left half-typed commits on the blur that moving
 * to a heading causes, as it does when focus leaves it for anything else.
 */
export function InspectorAccordion<Id extends string>({ items, open, onOpenChange, className = '', sticky = true }: {
  items: readonly InspectorAccordionItem<Id>[]
  open: Id | undefined
  onOpenChange: (open: Id | undefined) => void
  className?: string
  /** Whether the open heading sticks; a list inside an open section does not, so two headings never stack. */
  sticky?: boolean
}) {
  const id = useId()
  const itemRefs = useRef(new Map<Id, HTMLElement>())
  const scrollRequest = useRef<Id | undefined>(undefined)
  useLayoutEffect(() => {
    const requested = scrollRequest.current
    scrollRequest.current = undefined
    if (requested === undefined || requested !== open) return
    const item = itemRefs.current.get(requested)
    if (item) scrollItemToTop(item)
  }, [open])
  return <div className={`inspector-accordion ${className}`.trim()} data-sticky={sticky ? undefined : 'false'}>
    {items.map(item => {
      const expanded = item.id === open
      const headingId = `${id}-${item.id}-heading`
      const panelId = `${id}-${item.id}-panel`
      return <section key={item.id} className="inspector-accordion-item" data-section={item.id} data-open={expanded || undefined}
        ref={element => { if (element) itemRefs.current.set(item.id, element); else itemRefs.current.delete(item.id) }}>
        <h3 className="inspector-accordion-heading">
          <button type="button" id={headingId} aria-expanded={expanded} aria-controls={panelId}
            onClick={() => {
              const next = expanded ? undefined : item.id
              scrollRequest.current = next
              onOpenChange(next)
            }}>
            {item.headingContent ?? <><strong>{item.label}</strong>
              {item.summary !== undefined && <span className="selection-row-summary">{item.summary}</span>}</>}
            {item.warnings}
            <span className="inspector-accordion-chevron" aria-hidden="true"><StudioIcon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} /></span>
          </button>
        </h3>
        <div id={panelId} className="inspector-accordion-panel" role="region" aria-labelledby={headingId} hidden={!expanded}>
          {expanded && item.content()}
        </div>
      </section>
    })}
  </div>
}
