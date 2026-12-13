にくまるフォント (07NikumaruFont): slices made by Keyboard Layout Playground
============================================================

These woff2 files are a modified version of にくまるフォント (07NikumaruFont): the font is split into
123 files by Unicode range (subsetting), so that a web page loads only the files
holding the characters it shows. Nothing else in the design was changed.

Changes made to the original font
- Split by Unicode range: the ranges of @fontsource/noto-sans-jp 5.3.2, plus one
  file ("rest") for the characters no range holds.
- Hinting instructions removed; CFF subroutines expanded; default OpenType layout
  features kept. Every name record (copyright, license, version) is kept unchanged.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/nikumaru-font-800.woff2 (in the repository; not served)
- SHA-256: f414e3b25b278b326f22a3d4eff880ee7a80589b3d10a6b491cf1c72b27c0d81

License
- M+ FONTS license. The license and source files are next to these slices:
  nikumaru-font-LICENSE_E.txt
  nikumaru-font-LICENSE_J.txt
  nikumaru-font-README_E.txt
  nikumaru-font-README_J.txt
  nikumaru-font-ReadMe.txt
  nikumaru-font-SOURCE.txt
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs 1.6.4 (hb-subset), wawoff2 2.0.1. With the same tools and
sources the files come out byte for byte the same; `npm run fonts:slice -- --check` tells.
