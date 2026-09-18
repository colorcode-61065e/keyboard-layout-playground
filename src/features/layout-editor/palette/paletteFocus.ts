/** Scroll only the rail; scrollIntoView would also move the page / canvas. */
export function revealPalettePreset(button: HTMLButtonElement) {
  const rail = button.parentElement
  if (!rail || rail.scrollWidth <= rail.clientWidth) return
  const card = button.getBoundingClientRect()
  const viewport = rail.getBoundingClientRect()
  if (card.left < viewport.left) rail.scrollBy({ left: card.left - viewport.left, behavior: 'instant' })
  else if (card.right > viewport.right) rail.scrollBy({ left: card.right - viewport.right, behavior: 'instant' })
}
