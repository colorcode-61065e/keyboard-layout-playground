M PLUS 1p: slices made by Keyboard Layout Playground
============================================================

These woff2 files are a modified version of M PLUS 1p: the font is split into
123 files by Unicode range (subsetting), so that a web page loads only the files
holding the characters it shows. Nothing else in the design was changed.

Changes made to the original font
- Split by Unicode range: the ranges of @fontsource/noto-sans-jp 5.3.2, plus one
  file ("rest") for the characters no range holds.
- Characters with an empty glyph: none to leave out in this font.
  Characters blank by design stay in the lists even with an empty glyph: Unicode
  White_Space (the space among them), Default_Ignorable_Code_Point, control characters
  and the Braille blank U+2800.
- Glyph outlines, hinting and default OpenType layout features kept as they are.
  Every name record (copyright, license, version) is kept unchanged.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/m-plus-1p-400.woff2 (in the repository; not served)
- SHA-256: cb81afe7f3d0cbd37af6cd4edc70c5862aab7c5c0861adb3bf1e62270cc71c91

License
- SIL Open Font License 1.1. The license and source files are next to these slices:
  m-plus-1p-OFL.txt
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs 1.6.4 (hb-subset), wawoff2 2.0.1. With the same tools and
sources the files come out byte for byte the same; `npm run fonts:slice -- --check` tells.
