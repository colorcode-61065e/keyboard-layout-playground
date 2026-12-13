黒薔薇シンデレラ (kurobara-cinderella): slices made by Keyboard Layout Playground
============================================================

These woff2 files are a modified version of 黒薔薇シンデレラ (kurobara-cinderella): the font is split into
122 files by Unicode range (subsetting), so that a web page loads only the files
holding the characters it shows. Nothing else in the design was changed.

Changes made to the original font
- Split by Unicode range: the ranges of @fontsource/noto-sans-jp 5.3.2, plus one
  file ("rest") for the characters no range holds.
- Hinting instructions removed; CFF subroutines expanded; default OpenType layout
  features kept. Every name record (copyright, license, version) is kept unchanged.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/kurobara-cinderella-400.woff2 (in the repository; not served)
- SHA-256: 22f178942b633f0defb74f0ed158283c9afb226c9e5bb08bbbf4afc5379cc19e

License
- MODI工場 terms for M+ FONTS derived fonts (see SOURCE). The license and source files are next to these slices:
  kurobara-cinderella-SOURCE.txt
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs 1.6.4 (hb-subset), wawoff2 2.0.1. With the same tools and
sources the files come out byte for byte the same; `npm run fonts:slice -- --check` tells.
