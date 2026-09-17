indiviJewel Studio - Legend Web Fonts

These web fonts are derived by format conversion from the original
font files stored under assets/fonts-source/.

For source provenance, copyright notices, upstream URLs, and license
details, see each family's SOURCE.txt and license files under
assets/fonts-source/.

Generated web font files must not be treated as the authoritative
source copies.

Full fonts; no subsetting, reweighting, renaming, or fallback additions.
Regenerate: .venv/Scripts/python.exe -B tools/fonts/build_legend_fonts.py
Verify only: add --check; verify regeneration: add --check --reproducible
Toolchain: fontTools 4.65.0, Brotli 1.2.0; WOFF2 preprocessing disabled.

Output WOFF2 -> source TTF/OTF -> license provenance

noto-sans-jp-400.woff2 (internal weight 400)
  -> assets/fonts-source/noto-sans-jp/static/NotoSansJP-Regular.ttf
  -> licenses/noto-sans-jp-OFL.txt
  -> assets/fonts-source/noto-sans-jp/SOURCE.txt

m-plus-1p-400.woff2 (internal weight 400)
  -> assets/fonts-source/m-plus-1p/MPLUS1p-Regular.ttf
  -> licenses/m-plus-1p-OFL.txt
  -> assets/fonts-source/m-plus-1p/SOURCE.txt

m-plus-rounded-1c-400.woff2 (internal weight 400)
  -> assets/fonts-source/m-plus-rounded-1c/MPLUSRounded1c-Regular.ttf
  -> licenses/m-plus-rounded-1c-OFL.txt
  -> assets/fonts-source/m-plus-rounded-1c/SOURCE.txt

dotgothic16-400.woff2 (internal weight 400)
  -> assets/fonts-source/dotgothic16/DotGothic16-Regular.ttf
  -> licenses/dotgothic16-OFL.txt
  -> assets/fonts-source/dotgothic16/SOURCE.txt

kurobara-cinderella-400.woff2 (internal weight 400)
  -> assets/fonts-source/kurobara-cinderella/kurobara-cinderella.ttf
  -> licenses/kurobara-cinderella-SOURCE.txt
  -> assets/fonts-source/kurobara-cinderella/SOURCE.txt

mochiy-pop-one-400.woff2 (internal weight 400)
  -> assets/fonts-source/mochiy-pop-one/MochiyPopOne-Regular.ttf
  -> licenses/mochiy-pop-one-OFL.txt
  -> assets/fonts-source/mochiy-pop-one/SOURCE.txt

hachi-maru-pop-400.woff2 (internal weight 400)
  -> assets/fonts-source/hachi-maru-pop/HachiMaruPop-Regular.ttf
  -> licenses/hachi-maru-pop-OFL.txt
  -> assets/fonts-source/hachi-maru-pop/SOURCE.txt

hakkou-mincho-600.woff2 (internal weight 600)
  -> assets/fonts-source/hakkou-mincho/HakkouMincho.ttf
  -> licenses/hakkou-mincho-OFL.txt
  -> assets/fonts-source/hakkou-mincho/SOURCE.txt

nikumaru-font-800.woff2 (internal weight 800)
  -> assets/fonts-source/nikumaru-font/07にくまるフォント.otf
  -> licenses/nikumaru-font-SOURCE.txt
  -> assets/fonts-source/nikumaru-font/SOURCE.txt

bestten-crt-700.woff2 (internal weight 700)
  -> assets/fonts-source/bestten-crt/BestTen-CRT.otf
  -> licenses/bestten-crt-SOURCE.txt
  -> assets/fonts-source/bestten-crt/SOURCE.txt

851-gochikakutto-400.woff2 (internal weight 400)
  -> assets/fonts-source/851-gochikakutto/851Gkktt_005.ttf
  -> licenses/851-gochikakutto-SOURCE.txt
  -> assets/fonts-source/851-gochikakutto/SOURCE.txt

License / provenance notes
- OFL files are byte-for-byte copies of local OFL.txt files.
- Rounded: the embedded notice is preserved:
  Copyright 2016 The Rounded M+ Project Authors.
  Its OFL.txt has no copyright header; preserve the embedded notice.
- Kurobara Cinderella is NOT an OFL font. See its copied SOURCE.txt and
  https://modi.jpn.org/licence.php for the recorded MODI usage terms.
  fsType 0x0008 is retained; permission is based on SOURCE provenance.
- Hakkou Mincho: https://booth.pm/ja/items/8292561
  Updated source SOURCE.txt records the official page's OFL 1.1 declaration.
  licenses/hakkou-mincho-OFL.txt is a standard SIL license text copy;
  it is NOT an author-supplied font-specific copyright/RFN notice.
  No author-specific copyright notice or RFN declaration was confirmed.
  No RFN declaration was found in the embedded name table.
  The retained '(c) 2017-2024 Adobe (http://www.adobe.com/).' notice is
  treated as inherited metadata, not confirmed copyright of the Hakkou author.
  The official single face remains 600 / SemiBold; runtime uses 600.
- Mochiy Pop One: U+2606 WHITE STAR is absent, just as in the source.
- Noto Sans JP: source OFL reserves the name 'Source'.
- Format-only differences: fontTools sets head.flags bit 11 and recalculates
  head.checkSumAdjustment; it drops Hakkou's empty unsigned DSIG table.
  All other decompressed font table bytes are identical to the sources.

Visual candidate set (2026-09-18; not final): neutral, modern, kawaii, gothic,
starlight, pixel, neo-retro, electric. Old assets are retained, not loaded.
Nikumaru (800) / BestTen CRT (700): M+ license + README copies in licenses/.
851 (400): custom terms, not OFL; see licenses/851-gochikakutto-SOURCE.txt.
851 U+2661 is mapped but has an empty outline; native fallback may not occur.

Neo Retro / Kaisotai local setup (Git-unmanaged official WOFF2):
Download the official WEB FONT package from https://moji-waku.com/kaiso/
Place Kaisotai-Next-UP-B.woff2 under assets/fonts-source/kaisotai-next-up-b/kaiso_up_web/
Then run the build script with --copy-official-webfont (or add --check to verify).
It copies unchanged to public/fonts/legend/kaisotai-next-up-b-600.woff2.
This optional file is ignored by Git. Never commit the official binary.
npm run build does not require it. Missing runtime file uses fallback.
Deployment must place the official file separately; private injection is not implemented.
Web use is allowed; general redistribution/conversion remains unconfirmed.
See licenses/kaisotai-next-up-b-SOURCE.txt. U+2661 is missing (Noto fallback).
Historical audit HOLD for public binary redistribution is not rescinded.
Hangyaku / Magical is excluded pending author permission.
