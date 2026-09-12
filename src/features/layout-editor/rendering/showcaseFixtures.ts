import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { Key, KeycapStyle, KeyboardLayout } from '../../../core/model/layout'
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
/** Fixed 1,717-test Revised snapshot, captured before Legend padding / specular expansion. */
export const SHOWCASE_BASELINE_RENDER_TOKENS = {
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
  jewel: { capInset: .0275, baseOuterRadius: .070, baseInnerInset: .055, baseInnerRadius: .080,
    goldRimWidth: .022, goldRim: { baseColor: '#A88B3D', highlightStrength: .12, shadowStrength: .18 }, stoneDiameterRatio: .667, stoneVerticalScale: .92,
    stoneOffsetX: 0, stoneOffsetY: 0, stoneHighlightStrength: .18, stoneShadowStrength: .20,
    contentShiftY: -.030,
    specular: { strength: .48, majorSize: .09, aspectRatio: .42, radialOffset: .72, orientation: 'tangent',
      fade: { midOffset: .50, midOpacity: .35 } },
    gloss: { strength: .13, majorSize: .48, aspectRatio: .28, radialOffset: .76, orientation: 'tangent',
      fade: { midOffset: .45, midOpacity: .20 } } },
  topHighlights: { standard: { strength: .10, width: .008 }, lowProfile: { strength: .06, width: .005 } },
  raisedRelief: { mode: 'body-face', faceInset: .025, faceOffsetY: -.015, wallShadowStrength: .20,
    highlightStrength: .12, highlightWidth: .010 },
  lckConcavity: { shadowStrength: .14, highlightStrength: .12, innerStrengthRatio: .45, spread: .50 },
  colors: { standard: '#F5F3ED', jewelBase: '#303034', jewelStone: '#8A63A8', legend: '#000000',
    background: '#E8E8E8', group: '#C9B5DD', tag: '#FFFFFF' },
  legend: { padding: .04, frontHorizontalPadding: .04, frontPadding: .005, lineHeight: 1, fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 400, fontStyle: 'normal' },
  surface: { baseShadowAmount: .08, jewelTopLighten: .025, stoneFocusX: .30, stoneFocusY: .25, stoneMidStop: .55,
    stoneGradientRadius: 1 },
} satisfies RenderTokens
function key(id: string, profile: KeycapStyle['profile'] = 'DCS', width = 1, height = 1): Key {
  return createDefaultKey({ id, profile, position: { x: 0, y: 0 }, primary: { width, height } })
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
  cases.push(example('1u / 0.85u / 0.9u / 1.25u / 2u', [1, .85, .9, 1.25, 2].map((w, i, widths) => {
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
export function createJewelBrassComparisonCase(): ShowcaseCase {
  return example('JEWEL / brass on light, mid, dark bases', ['#E5E0D5', '#88848A', '#303034'].map((baseColor, i) => {
    const k = key('jewel-brass-' + i, 'JEWEL')
    k.position.x = i * 1.15
    k.keycapStyle = { profile: 'JEWEL', baseColor, stoneColor: '#8A63A8' }
    return k
  }), 3.45)
}
