Noto Sans JP: slices made by Keyboard Layout Playground
============================================================

These woff2 files are a modified version of Noto Sans JP: the font is split into
1 files by Unicode range (subsetting), so that a web page loads only the files
holding the characters it shows. Nothing else in the design was changed.

Changes made to the original font
- Split by Unicode range: the ranges of @fontsource/noto-sans-jp 5.3.2, plus one
  file ("rest") for the characters no range holds.
- Only one file is kept here: "extra", the 75 characters of the original that
  @fontsource/noto-sans-jp 5.3.2 400 does not have. For all other characters the
  app uses the @fontsource files themselves, whose glyphs and widths match the original.
- Characters with an empty glyph: none to leave out in this font.
  Characters blank by design stay in the lists even with an empty glyph: Unicode
  White_Space (the space among them), Default_Ignorable_Code_Point, control characters
  and the Braille blank U+2800.
- Glyph outlines, hinting and default OpenType layout features kept as they are.
  Every name record (copyright, license, version) is kept unchanged.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/noto-sans-jp-400.woff2 (in the repository; not served)
- SHA-256: 0d7a0c5d82ab6637d0644ebebf56c5ea68400cbc8cbcb6a49854e3daffdc2e76

License
- SIL Open Font License 1.1 (Reserved Font Name: Source). The license and source files are next to these slices:
  noto-sans-jp-OFL.txt
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs 1.6.4 (hb-subset), wawoff2 2.0.1. With the same tools and
sources the files come out byte for byte the same; `npm run fonts:slice -- --check` tells.
