白光明朝 (HakkouMincho): slices made by Keyboard Layout Playground
============================================================

These woff2 files are a modified version of 白光明朝 (HakkouMincho): the font is split into
125 files by Unicode range (subsetting), so that a web page loads only the files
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
- Language systems: in 56 of the files the subsetter dropped a language system of
  the original whose features do not apply to the file's characters. It is put back,
  with no features, so that a browser shapes that language (such as Japanese) as with
  the original font, not with the script's default features.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/hakkou-mincho-600.woff2 (in the repository; not served)
- SHA-256: 1285bf0ba504447cd7c2ca359e4e2c61d47d81fa2b61469e08553a571000eb7b

License
- SIL Open Font License 1.1 (no Reserved Font Name). The license and source files are next to these slices:
  hakkou-mincho-OFL.txt
  hakkou-mincho-SOURCE.txt
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs 1.6.4 (hb-subset), wawoff2 2.0.1. With the same tools and
sources the files come out byte for byte the same; `npm run fonts:slice -- --check` tells.
