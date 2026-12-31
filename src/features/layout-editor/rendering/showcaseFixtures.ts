import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { Key, KeycapStyle, KeyboardLayout } from '../../../core/model/layout'
import { DEFAULT_LEGEND_FONT } from '../../../core/rendering/tokens'
import type { ProfileVisualSpec, RenderTokens } from '../../../core/rendering/types'

export interface ShowcaseCase { title: string; layout: KeyboardLayout; width: number; height: number }
export interface LightingComparisonCase extends ShowcaseCase { profile: KeycapStyle['profile'] }
export const STANDARD_SHOWCASE_PROFILES = ['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const

function baselineProfile(capInset: number, topInset: number, outerRadius: number, topRadius: number,
  surface: ProfileVisualSpec['surface'],
  rowMode: ProfileVisualSpec['rowMode'], surfaceRelief: ProfileVisualSpec['surfaceRelief'] = 'none'): ProfileVisualSpec {
  return { capInset, topInsetX: topInset, topInsetY: topInset, outerRadius, topRadius, surface,
    surfaceRelief, rowMode, topShiftY: 0 }
}
/** Phase 8A Final Baseline: an explicit snapshot of the accepted production tokens. */
export const PHASE_8A_FINAL_BASELINE_RENDER_TOKENS = {
  baseOutline: { width: .015, color: '#000000', opacity: .28 },
  lighting: { direction: { x: -1, y: -1 } },
  baseRelief: { lowProfileMode: 'lower-wall', depthX: .010, depthY: .025, depth: .018, shadowStrength: .10, highlightStrength: .07 },
  profiles: {
    DCS: baselineProfile(.025, .10, .050, .045, 'cylindrical', 'sculpted'),
    OEM: baselineProfile(.025, .10, .050, .045, 'cylindrical', 'sculpted'),
    DSA: { ...baselineProfile(.025, .10, .055, .080, 'spherical', 'uniform'), topShiftY: -.030 },
    SA: baselineProfile(.025, .10, .055, .080, 'spherical', 'sculpted'),
    CHICKLET: baselineProfile(.050, .02, .070, .060, 'flat', 'uniform'),
    FLAT: baselineProfile(.025, .02, .040, .040, 'plain', 'uniform'),
    DOYS: baselineProfile(.025, .10, .070, .090, 'spherical', 'uniform', 'raised'),
    LAK: baselineProfile(.025, .11, .045, .050, 'cylindrical', 'uniform', 'raised'),
    LCK: baselineProfile(.025, .08, .060, .090, 'spherical', 'uniform', 'concave-spherical'),
  },
  rows: {
    DCS: { 1: { topShiftY: -.040 }, 2: { topShiftY: -.020 }, 3: { topShiftY: 0 }, 4: { topShiftY: .030 }, 5: { topShiftY: -.055 } },
    OEM: { 1: { topShiftY: -.050 }, 2: { topShiftY: -.030 }, 3: { topShiftY: 0 }, 4: { topShiftY: .040 } },
    SA: { 1: { topShiftY: -.060 }, 2: { topShiftY: -.030 }, 3: { topShiftY: 0 }, 4: { topShiftY: .050 } },
  },
  profileRowFallbacks: { DCS: 1, OEM: 1, SA: 1 },
  jewel: { outerOutline: true, capInset: .0275, baseOuterRadius: .070, baseInnerInset: .055, baseInnerRadius: .080,
    goldRimWidth: .022, goldRim: { baseColor: '#A88B3D', highlightStrength: .12, shadowStrength: .18 }, stoneDiameterRatio: .667, stoneVerticalScale: .92,
    stoneOffsetX: 0, stoneOffsetY: 0, stoneHighlightStrength: .18, stoneShadowStrength: .20,
    contentShiftY: -.030,
    specular: { strength: .48, majorSize: .135, aspectRatio: .42, radialOffset: .72, orientation: 'tangent',
      fade: { midOffset: .50, midOpacity: .35 } },
    gloss: { strength: .13, majorSize: .48, aspectRatio: .28, radialOffset: .76, orientation: 'tangent',
      fade: { midOffset: .45, midOpacity: .20 } } },
  topHighlights: { standard: { strength: .10, width: .008 }, lowProfile: { strength: .06, width: .005 } },
  raisedRelief: { mode: 'body-face', faceInset: .025, faceOffsetY: -.015, wallShadowStrength: .20,
    highlightStrength: .12, highlightWidth: .010 },
  lckConcavity: { shadowStrength: .14, highlightStrength: .12, innerStrengthRatio: .45, spread: .50 },
  stepped: { depthX: .010, depthY: .020, wallShadowStrength: .14 },
  group: { paddingX: .10, paddingTop: .32, paddingBottom: .10, cornerRadius: .08,
    strokeWidth: .015, strokeOpacity: .65, labelInsetX: .10, labelInsetY: .05,
    labelFontSize: .26, labelMinFontSize: .18 },
  colors: { standard: '#F5F3ED', jewelBase: '#303034', jewelStone: '#8A63A8', legend: '#000000',
    background: '#E8E8E8', group: '#C9B5DD', tag: '#FFFFFF' },
  legend: { padding: .05, frontHorizontalPadding: .04, frontPadding: .005, lineHeight: 1, ...DEFAULT_LEGEND_FONT },
  surface: { baseShadowAmount: .08, jewelTopLighten: .025, stoneFocusX: .30, stoneFocusY: .25, stoneMidStop: .55,
    stoneGradientRadius: 1 },
} satisfies RenderTokens
/** Compatibility name for existing Phase 8A regression tests. */
export const SHOWCASE_BASELINE_RENDER_TOKENS = PHASE_8A_FINAL_BASELINE_RENDER_TOKENS
function key(id: string, profile: KeycapStyle['profile'] = 'DCS', width = 1, height = 1): Key {
  const value = createDefaultKey({ id, profile, position: { x: 0, y: 0 }, primary: { width, height } })
  // Phase 8A snapshot used an unset default size; GUI creation defaults may evolve.
  delete value.legend.defaultSize
  return value
}
function example(title: string, keys: Key[], width: number, height = 1): ShowcaseCase {
  const layout = createDefaultLayout({ name: title })
  layout.keys = keys
  return { title, layout, width, height }
}
export function createLightingComparisonCases(): LightingComparisonCase[] {
  return STANDARD_SHOWCASE_PROFILES.map(profile => ({ ...example(profile, ['#F5F3ED', '#8C929A', '#30343B'].map((color, i) => {
    const k = key('lighting-' + profile + '-' + i, profile)
    k.position.x = i * 1.15
    k.keycapStyle = { profile, color }
    k.legend.text.center = ['light', 'mid', 'dark'][i]
    k.legend.defaultSize = 1
    return k
  }), 3.45), profile }))
}
export function createProfileRowComparisonCases(): ShowcaseCase[] {
  return (['DCS', 'OEM', 'SA'] as const).map(profile => {
    const rows = profile === 'DCS' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]
    const values: (number | undefined)[] = [undefined, ...rows]
    return example(profile + ' / Profile Row', values.map((row, i) => {
      const k = key(profile + (row === undefined ? '-unset' : '-r' + row), profile)
      if (row !== undefined) k.keycapStyle.profileRow = row
      k.position.x = i * 1.15
      k.legend.text.center = row === undefined ? 'unset' : 'R' + row
      k.legend.defaultSize = 1
      return k
    }), values.length * 1.15)
  })
}
export function createDsaPositionComparisonCase(): ShowcaseCase {
  const k = key('dsa-position', 'DSA')
  k.keycapStyle = { profile: 'DSA', color: '#B7C3D3' }
  k.legend.text.center = 'DSA'
  k.legend.defaultSize = 1
  return example('DSA / Top Surface position', [k], 1)
}
export function createJewelStoneComparisonCase(): ShowcaseCase {
  const colors = ['#D8C3E8', '#8A63A8', '#3B2948']
  return example('JEWEL / stone light, mid, dark', colors.map((stoneColor, i) => {
    const k = key('jewel-stone-' + i, 'JEWEL')
    k.position.x = i * 1.15
    k.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor }
    k.legend.text['front-center'] = ['light', 'mid', 'dark'][i]
    k.legend.defaultSize = 1
    return k
  }), 3.45)
}
export function createShowcaseCases(): ShowcaseCase[] {
  const cases: ShowcaseCase[] = []
  cases.push(...createProfileRowComparisonCases())
  cases.push(example('Uniform profiles', (['DSA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const).map((p, i) => {
    const k = key(p, p); k.position.x = i * 1.15; k.legend.text.center = p; k.legend.defaultSize = 1
    k.legend.text['front-center'] = 'front'; return k
  }), 6.9))
  cases.push(example('JEWEL / same 12-position model', [key('jewel', 'JEWEL')], 1))
  cases.push(example('1u / 0.84u (16mm) / 0.89u (17mm) / 1.25u / 2u', [1, .84, .89, 1.25, 2].map((w, i, widths) => {
    const k = key('size' + i, 'DCS', w); k.position.x = widths.slice(0, i).reduce((a, b) => a + b + .15, 0)
    k.legend.text.center = w + 'u'; k.legend.defaultSize = 1; return k
  }), 6.75))
  const iso = key('iso', 'DCS', 1.25, 2)
  iso.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  iso.position.x = .25; iso.legend.text.center = 'Enter'; iso.keycapStyle = { profile: 'DCS', color: '#C86B4A' }
  const rotated: Key = { ...key('rotation', 'SA'), position: { x: 2.2, y: .15 }, rotation: 25 }
  rotated.keycapStyle = { profile: 'SA', color: '#466A95' }; rotated.legend.text.center = '25°'
  cases.push(example('ISO Enter union / rotated key + Legend', [iso, rotated], 3.5, 2))
  for (const p of ['DCS', 'JEWEL'] as const) {
    const k = key('12-' + p, p, 3, 2.5)
    LEGEND_POSITIONS.forEach((position, i) => { k.legend.text[position] = String(i) })
    k.legend.defaultSize = 1
    cases.push(example(p + ' / Legend positions 0–11', [k], 3, 2.5))
  }
  cases.push(example('Multiline / explicit newlines / preserved spaces', ['top-left', 'center', 'bottom-right', 'front-center'].map((pos, i) => {
    const k = key('multi' + i, 'DSA', 1.5, 1.5); k.position.x = i * 1.7
    k.legend.text[pos as typeof LEGEND_POSITIONS[number]] = 'A  B\n日本語\nC'
    k.legend.defaultSize = 1; return k
  }), 6.8, 1.8))
  cases.push(example('Legend sizes 1 / 3 / 5 / 9 + position overrides', [1, 3, 5, 9].map((size, i) => {
    const k = key('legend-size' + i, 'FLAT', 1.5, 1.5); k.position.x = i * 1.7
    k.legend.text.center = 'Aa'; k.legend.defaultSize = size
    k.legend.text['top-left'] = 'red'; k.legend.sizes['top-left'] = 1; k.legend.colors['top-left'] = '#C02F40'
    return k
  }), 6.8, 1.5))
  const invalid = key('invalid'); invalid.keycapStyle = { profile: 'DCS', color: 'invalid' }
  invalid.legend = { text: { center: 'fallback', 'top-left': 'default', 'bottom-right': 'override' },
    defaultColor: '#175A36', colors: { center: 'bad', 'bottom-right': '#884488' }, sizes: {}, defaultSize: 1 }
  const black = key('black'); black.position.x = 1.3; black.legend.text.center = 'black'
  black.legend.defaultSize = 1; black.legend.defaultColor = 'bad'; black.legend.colors.center = 'bad'
  const jewels = ['base', 'stone', 'both'].map((part, i) => {
    const k = key(part, 'JEWEL'); k.position.x = 2.6 + i * 1.2
    k.keycapStyle = { profile: 'JEWEL', baseColor: part !== 'stone' ? 'invalid' : '#244F66', stoneColor: part !== 'base' ? 'invalid' : '#CF7358' }
    return k
  })
  const fallback = example('Invalid colors: key / Legend / JEWEL base, stone, both', [invalid, black, ...jewels], 6)
  fallback.layout.appearance.backgroundColor = 'invalid'
  cases.push(fallback)
  for (const profile of STANDARD_SHOWCASE_PROFILES) {
    cases.push(example(profile + ' / solid Top + base outline: light, mid, dark', ['#F5F3ED', '#8C929A', '#30343B'].map((color, i) => {
      const k = key('outline-' + profile + i, profile)
      k.position.x = i * 1.15
      k.keycapStyle = { profile, color }
      k.legend.text.center = i === 0 ? 'light' : i === 1 ? 'mid' : 'dark'
      k.legend.defaultSize = 1
      return k
    }), 3.45))
  }
  const comparisonProfiles = STANDARD_SHOWCASE_PROFILES
  const comparisonKeys = comparisonProfiles.flatMap((profile, row) => [1, 1.25, 2, 1].map((width, column) => {
    const k: Key = { ...key('comparison-' + profile + '-' + column, profile, width),
      position: { x: [0, 1.2, 2.65, 5.15][column], y: row * 1.25 + (column === 3 ? .05 : 0) },
      rotation: column === 3 ? 25 : 0 }
    k.keycapStyle = { profile, color: '#C4CCD8' }
    k.legend.text.center = column === 0 ? profile + '\n1u' : column === 1 ? '1.25u' : column === 2 ? '2u' : '25°'
    k.legend.defaultSize = 1
    return k
  }))
  cases.push(example('Profile shape / relief comparison: 1u, 1.25u, 2u, rotated 1u', comparisonKeys, 6.7,
    comparisonProfiles.length * 1.25))
  const reliefProfiles = ['DSA', 'DOYS', 'LAK', 'LCK'] as const
  const reliefKeys = reliefProfiles.map((profile, i) => {
    const k = key('relief-' + profile, profile, 1.25)
    k.position.x = i * 1.55
    k.keycapStyle = { profile, color: '#B7C3D3' }
    k.legend.text.center = profile
    k.legend.defaultSize = 1
    return k
  })
  cases.push(example('Shared lighting relief: DSA base / DOYS raised / LAK raised / LCK spherical concavity', reliefKeys, 6.2, 1.1))
  const frontCases = [key('front-large', 'DCS', 1.5), key('front-multi', 'SA', 1.5),
    key('front-small', 'FLAT', 1.5), key('front-chicklet', 'CHICKLET', 1.5)]
  frontCases.forEach((k, i) => { k.position.x = i * 1.7; k.legend.defaultSize = [9, 9, 1, 9][i] })
  frontCases[0].legend.text['front-center'] = 'large'
  frontCases[1].legend.text['front-center'] = 'multi\nline'
  frontCases[2].legend.text['front-center'] = 'small'
  frontCases[3].legend.text['front-center'] = 'chicklet'
  frontCases[0].legend.text.center = 'top size 9'; frontCases[0].legend.sizes.center = 9
  cases.push(example('Front Legend vertical clamp / large, multiline, small, FLAT, CHICKLET', frontCases, 6.8, 1.2))
  return cases
}

/** Enlarged review cases are separate so the frozen original fixture set stays stable. */
export function createRaisedDetailCases(): ShowcaseCase[] {
  return (['DOYS', 'LAK'] as const).map(profile => example(profile + ' raised body: 1u / 1.25u / 2u',
    ['#F5F3ED', '#8C929A', '#30343B'].flatMap((color, row) => [1, 1.25, 2].map((width, column) => {
      const k = key('detail-' + profile + '-' + row + '-' + column, profile, width)
      k.position.x = [0, 1.25, 2.75][column]
      k.position.y = row * 1.25
      k.keycapStyle = { profile, color }
      k.legend.text.center = width + 'u'
      k.legend.defaultSize = 1
      return k
    })), 4.75, 3.5))
}

/** One stone per card keeps the enlarged comparison legible on phones. */
export function createJewelDetailCases(): ShowcaseCase[] {
  return createJewelStoneComparisonCase().layout.keys.map((k, i) => example(
    'JEWEL / ' + ['light', 'mid', 'dark'][i] + ' stone detail',
    [{ ...k, position: { x: 0, y: 0 } }], 1))
}

export function createTopHighlightComparisonCase(): ShowcaseCase {
  return example('Standard Top Highlight Comparison', STANDARD_SHOWCASE_PROFILES.map((profile, i) => {
    const k = key('top-highlight-' + profile, profile)
    k.position.x = i * 1.15
    k.keycapStyle = { profile, color: '#8C929A' }
    k.legend.text.center = profile
    k.legend.defaultSize = 1
    return k
  }), STANDARD_SHOWCASE_PROFILES.length * 1.15)
}
export function createCornerLegendComparisonCases(): ShowcaseCase[] {
  const positions = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
  return (['DCS', 'LAK', 'FLAT'] as const).map(profile => example(profile + ' 1u / corner Legend', positions.map((position, i) => {
    const k = key('corner-' + profile + '-' + position, profile)
    k.position.x = i * 1.15
    k.keycapStyle = { profile, color: '#C4CCD8' }
    k.legend.text[position] = ['TL', 'TR', 'BL', 'BR'][i]
    k.legend.defaultSize = 1
    return k
  }), 4.45))
}
function withSecondary(value: Key, stepped: boolean, secondary = {
  offsetX: -.25, offsetY: 0, width: 1.75, height: 1,
}): Key {
  value.shape.secondary = { ...secondary }
  value.shape.stepped = stepped
  return value
}

export function createSteppedComparisonCases(): ShowcaseCase[] {
  const profiles = ['DSA', 'DCS', 'FLAT', 'DOYS', 'LCK', 'LAK'] as const
  const colors = ['#F5F3ED', '#8C929A', '#30343B']
  return profiles.map((profile, index) => {
    const continuous = {
      ...withSecondary(key('continuous-' + profile, profile, 1.25), false),
      position: { x: .25, y: 0 },
    }
    continuous.keycapStyle = { profile, color: colors[index % colors.length] }
    continuous.legend.text.center = profile
    continuous.legend.text['front-center'] = 'continuous'
    continuous.legend.defaultSize = 1
    const stepped = {
      ...withSecondary(key('stepped-' + profile, profile, 1.25), true),
      position: { x: 2.5, y: 0 },
    }
    stepped.keycapStyle = structuredClone(continuous.keycapStyle)
    stepped.legend.text.center = profile
    stepped.legend.text['front-center'] = 'stepped'
    stepped.legend.defaultSize = 1
    return example(profile + ' / same geometry: continuous vs stepped', [continuous, stepped], 4.25, 1)
  })
}

export function createSteppedShadowBlendDetailCase(): ShowcaseCase {
  const colors = [
    { label: 'light', value: '#F5F3ED' },
    { label: 'mid', value: '#8C929A' },
    { label: 'dark', value: '#30343B' },
  ]
  return example('Stepped shadow blend detail: light / mid / dark', colors.map((color, index) => {
    const value = {
      ...withSecondary(key('stepped-shadow-blend-' + color.label, 'DCS', 1.25), true),
      position: { x: .25 + index * 2.15, y: 0 },
    }
    value.keycapStyle = { profile: 'DCS', color: color.value }
    value.legend.text.center = color.label
    value.legend.defaultSize = 1
    return value
  }), 6.25, 1)
}

export function createSteppedVariationCases(): ShowcaseCase[] {
  const variations = [
    { label: 'contains', secondary: { offsetX: -.25, offsetY: -.2, width: 1.5, height: 1.4 } },
    { label: 'left', secondary: { offsetX: -.5, offsetY: 0, width: 1, height: 1 } },
    { label: 'right', secondary: { offsetX: .5, offsetY: 0, width: 1, height: 1 } },
    { label: 'down', secondary: { offsetX: 0, offsetY: .5, width: 1, height: 1 } },
    { label: 'hidden', secondary: { offsetX: .25, offsetY: .25, width: .5, height: .5 } },
  ] as const
  const geometryKeys = variations.map((variation, index) => {
    const value = {
      ...withSecondary(key('stepped-' + variation.label), true, variation.secondary),
      position: { x: [0.5, 2.25, 4, .5, 2.25][index], y: index < 3 ? .2 : 2 },
    }
    value.keycapStyle = { profile: 'DCS', color: '#8C929A' }
    value.legend.text.center = variation.label
    value.legend.defaultSize = 1
    return value
  })
  const rotated = {
    ...withSecondary(key('stepped-rotated', 'DCS', 1.25), true),
    position: { x: .6, y: .3 },
    rotation: 15,
  }
  rotated.keycapStyle = { profile: 'DCS', color: '#F5F3ED' }
  rotated.legend.text.center = '15°'; rotated.legend.defaultSize = 1
  const missing = { ...key('stepped-missing', 'DSA'), position: { x: 2.5, y: .2 } }
  missing.shape.stepped = true
  missing.keycapStyle = { profile: 'DSA', color: '#8C929A' }
  missing.legend.text.center = 'no Secondary'; missing.legend.defaultSize = 1
  const jewel = {
    ...withSecondary(key('stepped-jewel', 'JEWEL', 1.25), true),
    position: { x: 4.25, y: .2 },
  }
  jewel.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }
  jewel.legend.text['front-center'] = 'JEWEL'; jewel.legend.defaultSize = 1
  return [example('Stepped geometry variations: contains / left / right / down / hidden', geometryKeys, 5.75, 3.5),
    example('Rotated 15° / no Secondary fallback / JEWEL stepped', [rotated, missing, jewel], 6, 1.7)]
}
export function createJewelBrassComparisonCase(): ShowcaseCase {
  return example('JEWEL / brass on light, mid, dark bases', ['#E5E0D5', '#88848A', '#303034'].map((baseColor, i) => {
    const k = key('jewel-brass-' + i, 'JEWEL')
    k.position.x = i * 1.15
    k.keycapStyle = { profile: 'JEWEL', baseColor, stoneColor: '#8A63A8' }
    return k
  }), 3.45)
}

export function createGroupShowcaseCases(): {
  horizontal: ShowcaseCase
  grid: ShowcaseCase
  rotated: ShowcaseCase
  diagonal: ShowcaseCase
  single: ShowcaseCase
  colors: ShowcaseCase
  adjacent: ShowcaseCase
  independence: ShowcaseCase
  profiles: ShowcaseCase
  stepped: ShowcaseCase
  themeColors: ShowcaseCase
  jewels: ShowcaseCase
} {
  const groupedKey = (id: string, groupId: string, label: string, x: number, y: number,
    color = '#F5F3ED', rotation = 0) => {
    const value: Key = { ...key(id, 'DCS'), groupId, position: { x, y }, rotation }
    value.keycapStyle = { profile: 'DCS', color }
    value.legend.text.center = label
    value.legend.defaultSize = 1
    return value
  }
  const groupCase = (title: string, keys: Key[], groups: KeyboardLayout['groups'], width: number, height: number) => {
    const result = example(title, keys, width, height)
    result.layout.groups = groups.map(group => ({ ...group }))
    return result
  }
  const horizontal = groupCase('Horizontal four-key Group', ['Q', 'W', 'E', 'R'].map((label, index) =>
    groupedKey('group-row-' + label, 'row', label, index * 1.1, 0)),
  [{ id: 'row', name: 'Home row', color: '#C9B5DD' }], 4.3, 1)
  const grid = groupCase('2 × 3 Group', ['Q', 'W', 'E', 'A', 'S', 'D'].map((label, index) =>
    groupedKey('group-grid-' + label, 'grid', label, (index % 3) * 1.1, Math.floor(index / 3) * 1.1)),
  [{ id: 'grid', name: 'Main cluster', color: '#AFC7DF' }], 3.2, 2.1)
  const rotated = groupCase('Rotated keys / horizontal World AABB', ['15° A', '15° B', '15° C'].map((label, index) =>
    groupedKey('group-rotated-' + index, 'rotated', label, .4 + index * 1.3, .2, '#C4CCD8', 15)),
  [{ id: 'rotated', name: 'Rotated 15°', color: '#C9B5DD' }], 4.1, 1.65)
  const diagonal = groupCase('Diagonal key placement / horizontal World AABB', ['Q', 'W', 'E', 'R'].map((label, index) =>
    groupedKey('group-diagonal-' + label, 'diagonal', label, index * 1.1, .15 + index * .35, '#D8D2C4')),
  [{ id: 'diagonal', name: 'Diagonal placement', color: '#B7D8C2' }], 4.3, 2.2)
  const single = groupCase('One-key Group', [groupedKey('group-single', 'single', '1 key', 0, 0, '#C4CCD8')],
    [{ id: 'single', name: 'Single', color: '#C9B5DD' }], 1, 1)
  const groupColors = [
    { id: 'light', name: 'light', color: '#E8DFF0' },
    { id: 'mid', name: 'mid', color: '#9373AD' },
    { id: 'dark', name: 'dark', color: '#3F2B50' },
  ]
  const colors = groupCase('Group color: light / mid / dark', groupColors.map((group, index) =>
    groupedKey('group-color-' + group.id, group.id, group.name, index * 1.5, 0, '#D4D8DE')),
  groupColors, 4, 1)
  const adjacentGroups = [
    { id: 'first', name: 'First', color: '#B9D6ED' },
    { id: 'second', name: 'Second', color: '#D8BDD8' },
  ]
  const adjacent = groupCase('Adjacent Groups / array-order overlap', [
    groupedKey('group-first-a', 'first', 'A', 0, 0, '#D9E5EF'),
    groupedKey('group-first-b', 'first', 'B', 1.05, 0, '#D9E5EF'),
    groupedKey('group-second-a', 'second', 'C', 2, 0, '#E8DCE8'),
    groupedKey('group-second-b', 'second', 'D', 3.05, 0, '#E8DCE8'),
  ], adjacentGroups, 4.05, 1)
  const independence = groupCase('Key color independence: white / blue / red / dark',
    ['#F5F3ED', '#3366CC', '#C94747', '#282B32'].map((color, index) =>
      groupedKey('group-independence-' + index, 'independence', ['white', 'blue', 'red', 'dark'][index], index * 1.1, 0, color)),
    [{ id: 'independence', name: 'Blue theme', color: '#3566A8' }], 4.3, 1)
  const profileNames = ['DCS', 'DSA', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const
  const profiles = groupCase('Group theme across Profile structure', profileNames.map((profile, index) => {
    const value: Key = { ...key('group-profile-' + profile, profile), groupId: 'profiles', position: { x: index * 1.1, y: 0 } }
    value.keycapStyle = { profile, color: ['#F5F3ED', '#3366CC', '#C94747', '#282B32', '#D9B44A', '#5A8F63'][index] }
    value.legend.text.center = profile
    value.legend.defaultSize = 1
    return value
  }), [{ id: 'profiles', name: 'Profile structure', color: '#4D6FAE' }], 6.5, 1)
  const steppedKey: Key = { ...groupedKey('group-stepped-dcs', 'stepped-theme', 'stepped DCS', .3, .1, '#C94747'),
    shape: { primary: { width: 1.25, height: 1 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.75, height: 1 }, stepped: true } }
  const stepped = groupCase('DCS stepped / themed lower plane', [steppedKey],
    [{ id: 'stepped-theme', name: 'Stepped', color: '#3566A8' }], 1.8, 1.1)
  const themeGroups = [
    { id: 'red', name: 'red', color: '#A84444' },
    { id: 'blue', name: 'blue', color: '#3566A8' },
    { id: 'green', name: 'green', color: '#39784B' },
    { id: 'purple', name: 'purple', color: '#744E9C' },
  ]
  const themeColors = groupCase('Group themes: red / blue / green / purple', themeGroups.map((group, index) =>
    groupedKey('group-theme-' + group.id, group.id, group.name, index * 1.5, 0, '#8C929A')),
  themeGroups, 5.5, 1)
  const jewelGroups = themeGroups.filter(group => group.id !== 'green')
  const jewels = groupCase('JEWEL Group theme: red / blue / purple', jewelGroups.map((group, index) => {
    const value: Key = { ...key('group-jewel-' + group.id, 'JEWEL'), groupId: group.id,
      position: { x: index * 1.5, y: 0 } }
    value.keycapStyle = { profile: 'JEWEL', baseColor: ['#303034', '#E5E0D5', '#646068'][index],
      stoneColor: ['#8A63A8', '#C94747', '#3566A8'][index] }
    value.legend.text['front-center'] = group.name
    value.legend.defaultSize = 1
    return value
  }), jewelGroups, 4, 1)
  return { horizontal, grid, rotated, diagonal, single, colors, adjacent,
    independence, profiles, stepped, themeColors, jewels }
}
