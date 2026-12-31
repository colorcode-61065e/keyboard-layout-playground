import type { LegendFontRenderSpec, ProfileVisualSpec, RenderTokens } from './types'

function profile(capInset: number, topInset: number, outerRadius: number, topRadius: number,
  surface: ProfileVisualSpec['surface'],
  rowMode: ProfileVisualSpec['rowMode'], surfaceRelief: ProfileVisualSpec['surfaceRelief'] = 'none'): ProfileVisualSpec {
  return { capInset, topInsetX: topInset, topInsetY: topInset, outerRadius, topRadius, surface,
    surfaceRelief, rowMode, topShiftY: 0 }
}
/** The font of legends and group names without a preset, and of other texts that take no preset. The metrics are those of Arial. */
export const DEFAULT_LEGEND_FONT: LegendFontRenderSpec = Object.freeze({ fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 400, fontStyle: 'normal',
  ascentEm: 1854 / 2048, descentEm: 434 / 2048 })
export const DEFAULT_RENDER_TOKENS = {
  baseOutline: { width: .015, color: '#000000', opacity: .28 },
  lighting: { direction: { x: -1, y: -1 } },
  baseRelief: { lowProfileMode: 'lower-wall', depthX: .010, depthY: .025, depth: .018, shadowStrength: .10, highlightStrength: .07 },
  profiles: {
    DCS: profile(.025, .10, .050, .045, 'cylindrical', 'sculpted'),
    OEM: profile(.025, .10, .050, .045, 'cylindrical', 'sculpted'),
    DSA: { ...profile(.025, .10, .055, .080, 'spherical', 'uniform'), topShiftY: -.030 },
    SA: profile(.025, .10, .055, .080, 'spherical', 'sculpted'),
    CHICKLET: profile(.050, .02, .070, .060, 'flat', 'uniform'),
    FLAT: profile(.025, .02, .040, .040, 'plain', 'uniform'),
    DOYS: profile(.025, .10, .070, .090, 'spherical', 'uniform', 'raised'),
    LAK: profile(.025, .11, .045, .050, 'cylindrical', 'uniform', 'raised'),
    LCK: profile(.025, .08, .060, .090, 'spherical', 'uniform', 'concave-spherical'),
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
  legend: { ...DEFAULT_LEGEND_FONT, padding: .05, frontHorizontalPadding: .04, frontPadding: .005, lineHeight: 1 },
  surface: { baseShadowAmount: .08, jewelTopLighten: .025, stoneFocusX: .30, stoneFocusY: .25, stoneMidStop: .55,
    stoneGradientRadius: 1 },
} satisfies RenderTokens
