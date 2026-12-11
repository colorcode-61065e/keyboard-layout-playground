import { describe, expect, it } from 'vitest'
import { easeOutCubic, selectionRevealShift } from './revealSelection'

describe('revealing a selection above the phone detail sheet', () => {
  const band = { visibleTop: 70, visibleBottom: 400 }
  it('leaves the view alone when the selection already shows above the sheet', () => {
    expect(selectionRevealShift({ top: 200, bottom: 260, ...band })).toBe(0)
    expect(selectionRevealShift({ top: 340, bottom: 400, ...band })).toBe(0)
  })
  it('moves up just enough to bring the bottom of the selection above the sheet', () => {
    expect(selectionRevealShift({ top: 450, bottom: 510, ...band })).toBe(110)
    expect(selectionRevealShift({ top: 380, bottom: 420, ...band })).toBe(20)
  })
  it('never pushes the top of the selection above the visible band', () => {
    expect(selectionRevealShift({ top: 300, bottom: 900, ...band })).toBe(230)
    expect(selectionRevealShift({ top: 50, bottom: 900, ...band })).toBe(0)
  })
  it('eases out from 0 to 1', () => {
    expect(easeOutCubic(0)).toBe(0)
    expect(easeOutCubic(1)).toBe(1)
    expect(easeOutCubic(.5)).toBeGreaterThan(.5)
  })
})

describe('revealing a selection below the open fine controls', () => {
  const band = { visibleTop: 260, visibleBottom: 688 }
  it('moves down just enough to bring the top of the selection below the panel', () => {
    expect(selectionRevealShift({ top: 200, bottom: 260, ...band })).toBe(-60)
    expect(selectionRevealShift({ top: 250, bottom: 300, ...band })).toBe(-10)
  })
  it('never pushes the bottom of the selection below the band', () => {
    expect(selectionRevealShift({ top: 100, bottom: 680, ...band })).toBe(-8)
  })
  it('leaves the view alone when the selection already shows between the panel and the toolbar', () => {
    expect(selectionRevealShift({ top: 260, bottom: 688, ...band })).toBe(0)
  })
})
