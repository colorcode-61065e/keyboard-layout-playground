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
export function scrollItemToTop(item: HTMLElement) {
  const container = scrollParent(item)
  const heading = item.firstElementChild
  if (!container || !heading) return
  // Where the heading comes to rest: its own sticky offset, or, for a heading that does not stick (an item of a
  // list inside an open section), just below the sticking heading of the section around it.
  const parent = item.parentElement?.closest('.inspector-accordion-item[data-open]')?.firstElementChild
  const stickyTop = getComputedStyle(heading).position === 'sticky' || !parent
    ? Number.parseFloat(getComputedStyle(heading).top) || 0
    : (Number.parseFloat(getComputedStyle(parent).top) || 0) + parent.getBoundingClientRect().height
  const natural = item.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
  container.scrollTop = Math.max(0, natural - stickyTop)
}

