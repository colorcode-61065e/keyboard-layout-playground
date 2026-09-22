import { describe, expect, it } from 'vitest'
import { ACCENT_CANDIDATES, contrastRatio } from './accentCandidates'

describe('Phase 15D-A accent review palettes', () => {
  it('keeps stable IDs and adopts G while retaining A–F for review history', () => {
    expect(ACCENT_CANDIDATES.map(candidate => [candidate.id, candidate.main])).toEqual([
      ['a', '#67449A'], ['b', '#8E4585'], ['c', '#8062A2'], ['d', '#8F5E91'],
      ['e', '#8C57C8'], ['f', '#9F56B8'], ['g', '#9958BD'],
    ])
    expect(ACCENT_CANDIDATES.slice(4).every(candidate => candidate.impression?.en && candidate.impression.ja)).toBe(true)
  })

  it('keeps every family readable with a clear focus and selected border', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21)
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1)
    for (const candidate of ACCENT_CANDIDATES) {
      expect(contrastRatio('#FFFFFF', candidate.main), candidate.id).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(candidate.text, candidate.soft), candidate.id).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(candidate.focus, '#F5F4F7'), candidate.id).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(candidate.focus, '#FFFFFF'), candidate.id).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(candidate.main, candidate.soft), candidate.id).toBeGreaterThanOrEqual(3)
      expect(contrastRatio('#FFFFFF', candidate.hover), candidate.id).toBeGreaterThan(contrastRatio('#FFFFFF', candidate.main))
      expect(contrastRatio('#FFFFFF', candidate.active), candidate.id).toBeGreaterThan(contrastRatio('#FFFFFF', candidate.hover))
      expect(contrastRatio('#FFFFFF', candidate.softHover), candidate.id).toBeGreaterThan(contrastRatio('#FFFFFF', candidate.soft))
    }
  })

  it('makes E–G lighter than their C / D references while preserving white primary text', () => {
    const byId = Object.fromEntries(ACCENT_CANDIDATES.map(candidate => [candidate.id, candidate]))
    expect(contrastRatio('#FFFFFF', byId.e.main)).toBeLessThan(contrastRatio('#FFFFFF', byId.c.main))
    expect(contrastRatio('#FFFFFF', byId.f.main)).toBeLessThan(contrastRatio('#FFFFFF', byId.d.main))
    expect(contrastRatio('#FFFFFF', byId.g.main)).toBeGreaterThanOrEqual(4.5)
  })

  it('matches the adopted G contrast measurements after rounding to two decimals', () => {
    const g = ACCENT_CANDIDATES.find(candidate => candidate.id === 'g')!
    expect([g.main, g.hover, g.active, g.soft, g.softHover, g.text, g.focus]).toEqual([
      '#9958BD', '#864AA9', '#744095', '#F6EEF9', '#EDE0F4', '#693982', '#9958BD',
    ])
    expect(contrastRatio('#FFFFFF', g.main).toFixed(2)).toBe('4.68')
    expect(contrastRatio(g.text, g.soft).toFixed(2)).toBe('7.38')
    expect(contrastRatio(g.focus, '#F5F4F7').toFixed(2)).toBe('4.27')
    expect(contrastRatio(g.focus, '#FFFFFF').toFixed(2)).toBe('4.68')
    expect(contrastRatio(g.main, g.soft).toFixed(2)).toBe('4.13')
  })
})
