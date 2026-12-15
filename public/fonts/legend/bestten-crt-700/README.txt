BestTen CRT: slices made by Keyboard Layout Playground
============================================================

These woff2 files are a modified version of BestTen CRT: the font is split into
125 files by Unicode range (subsetting), so that a web page loads only the files
holding the characters it shows. Nothing else in the design was changed.

Changes made to the original font
- Split by Unicode range: the ranges of @fontsource/noto-sans-jp 5.3.2, plus one
  file ("rest") for the characters no range holds.
- Characters with an empty glyph: 2677 characters of the font, apart from those
  blank by design (below), have a glyph with no outline. The files still hold them
  unchanged, but they are left out of the unicode-range lists in the app, so a browser
  draws them with Noto Sans JP instead of drawing nothing.
  5 of the files hold only such characters: they are kept unchanged, but the
  app does not use them.
  Characters blank by design stay in the lists even with an empty glyph: Unicode
  White_Space (the space among them), Default_Ignorable_Code_Point, control characters
  and the Braille blank U+2800.
- Glyph outlines, hinting and default OpenType layout features kept as they are.
  Every name record (copyright, license, version) is kept unchanged.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/bestten-crt-700.woff2 (in the repository; not served)
- SHA-256: 5b062d94f7da5aab3097ff94947240887b57fc0202dceda6d1af6ffbc3d1c4d6

License
- M+ FONTS license. The license and source files are next to these slices:
  bestten-crt-LICENSE_E.txt
  bestten-crt-LICENSE_J.txt
  bestten-crt-README_E.txt
  bestten-crt-README_J.txt
  bestten-crt-ReadMe.txt
  bestten-crt-SOURCE.txt
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs 1.6.4 (hb-subset), wawoff2 2.0.1. With the same tools and
sources the files come out byte for byte the same; `npm run fonts:slice -- --check` tells.
