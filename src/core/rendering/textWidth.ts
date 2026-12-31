/**
 * How wide a line of text is, about, without measuring it: the same in every browser, on the page and in an image, and
 * before the font is loaded. Kerning is left out, which makes some lines a little narrower than said here.
 * All widths are in 1/100 of the font size.
 */
export interface FontWidths {
  /** Of U+0020 to U+007E, one by one: the letters of one font differ up to fourfold. */
  readonly ascii: readonly number[]
  /** Of Greek and Cyrillic letters, on average. */
  readonly alphabet: number
  /** Of hiragana and katakana, on average. */
  readonly kana: number
  /** Of kanji and of all that is not named here. */
  readonly wide: number
}

const ARIAL_WIDTHS: FontWidths = {
  ascii: [28, 28, 35, 56, 56, 89, 67, 19, 33, 33, 39, 58, 28, 33, 28, 28, 56, 56, 56, 56, 56, 56, 56, 56, 56, 56, 28, 28, 58, 58, 58, 56,
    102, 67, 67, 72, 72, 67, 61, 78, 72, 28, 50, 67, 56, 83, 72, 78, 67, 78, 72, 67, 61, 72, 67, 94, 67, 67, 61, 28, 28, 28, 47, 56,
    33, 56, 56, 50, 56, 56, 28, 56, 56, 22, 22, 50, 22, 83, 56, 56, 56, 56, 33, 50, 28, 56, 50, 72, 50, 50, 50, 33, 26, 33, 58],
  alphabet: 62, kana: 100, wide: 100,
}
/** Fonts of the system draw these: hangul, which no Legend Font has, and emoji. */
const HANGUL = 100, EMOJI = 137

function characterWidth(character: string, widths: FontWidths): number {
  const codepoint = character.codePointAt(0)!
  if (codepoint < 0x20) return widths.ascii[0]
  if (codepoint <= 0x7e) return widths.ascii[codepoint - 0x20]
  // Joiners, variation selectors, accents of their own and skin tones add nothing to the character before them.
  if (/[\p{M}\p{Cf}\p{Emoji_Modifier}]/u.test(character)) return 0
  if (codepoint < 0x250) {
    const letter = character.normalize('NFD').charCodeAt(0)
    return widths.ascii[(letter <= 0x7e ? letter : 0x6e) - 0x20]
  }
  if (codepoint >= 0x370 && codepoint < 0x530) return widths.alphabet
  if (codepoint >= 0x3041 && codepoint <= 0x30ff) return widths.kana
  if (codepoint >= 0xff61 && codepoint <= 0xff9f) return widths.wide / 2
  // Dashes and quotation marks.
  if (codepoint >= 0x2010 && codepoint <= 0x201f && codepoint !== 0x2014) return widths.wide / 2
  if (/\p{Script=Hangul}/u.test(character)) return HANGUL
  if (/\p{Emoji_Presentation}/u.test(character)) return EMOJI
  return widths.wide
}

/** Relative to the font size. */
export function estimateTextWidthEm(text: string, widths: FontWidths = ARIAL_WIDTHS): number {
  let sum = 0, joined = false
  for (const character of text) {
    // An emoji made of several is drawn as one.
    if (!joined) sum += characterWidth(character, widths)
    joined = character === '\u200d'
  }
  return sum / 100
}
