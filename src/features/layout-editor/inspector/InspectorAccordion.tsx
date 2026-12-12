import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import './inspectorAccordion.css'

export interface InspectorAccordionItem<Id extends string> {
  readonly id: Id
  readonly label: string
  /** The value shown at the right of the heading, such as 0° or DCS. */
  readonly summary?: ReactNode
  /** The warning count, as a small mark before the chevron. */
  readonly warnings?: ReactNode
  readonly content: () => ReactNode
}

/** The nearest ancestor that scrolls vertically: the sheet's or the card's body. */
function scrollParent(element: Element): HTMLElement | undefined {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY
    if (overflow === 'auto' || overflow === 'scroll') return node
  }
  return undefined
}

/**
 * Brings an item that just opened to the top of what scrolls, under the sticky tabs: where its heading sticks.
 * Without it, opening an item below a long open one (the legends) would close that one, the content above would
 * shrink and the heading just pressed would jump out of sight.
 */
function scrollItemToTop(item: HTMLElement) {
  const container = scrollParent(item)
  const heading = item.firstElementChild
  if (!container || !heading) return
  const stickyTop = Number.parseFloat(getComputedStyle(heading).top) || 0
  const natural = item.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
  container.scrollTop = Math.max(0, natural - stickyTop)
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
export function InspectorAccordion<Id extends string>({ items, open, onOpenChange, className = '' }: {
  items: readonly InspectorAccordionItem<Id>[]
  open: Id | undefined
  onOpenChange: (open: Id | undefined) => void
  className?: string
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
  return <div className={`inspector-accordion ${className}`.trim()}>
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
            <strong>{item.label}</strong>
            {item.summary !== undefined && <span className="selection-row-summary">{item.summary}</span>}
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
