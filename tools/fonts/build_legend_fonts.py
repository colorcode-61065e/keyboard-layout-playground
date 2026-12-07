
"""Build and validate full Legend WOFF2 assets (including retained historical candidates).

Run with the existing repository environment:
  .venv/Scripts/python.exe -B tools/fonts/build_legend_fonts.py
  .venv/Scripts/python.exe -B tools/fonts/build_legend_fonts.py --check --reproducible

--check performs no writes. --reproducible compares a second in-memory build.
JSON verification results go to stdout; progress goes to stderr.
No downloads, source writes, subsetting, normalization, renaming, or reweighting.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import hashlib
import importlib.metadata
from io import BytesIO
import json
from pathlib import Path
import re
import struct
import sys

try:
    from fontTools.ttLib import TTFont
    from fontTools.ttLib.woff2 import WOFF2FlavorData, WOFF2Writer
    from fontTools.pens.boundsPen import BoundsPen
except ImportError as exc:
    raise SystemExit("Use the repository .venv with fontTools/Brotli. "
                     "This script does not install dependencies.") from exc

ROOT = Path(__file__).resolve().parents[2]
SOURCE_ROOT = ROOT / "assets/fonts-source"
OUTPUT_ROOT = ROOT / "public/fonts/legend"
# docs/ holds private working documents and is not in the public repository.
PRIVATE_BUILD_MANIFEST = ROOT / "docs/research/legend-font-build-manifest.txt"
AUDIT = ROOT / "docs/research/legend-font-source-audit.md"
PINNED_TOOLS = {"fonttools": "4.65.0", "brotli": "1.2.0"}
QA_STRINGS = r"""A B C X Y Z
0 1 2 3 9
Esc Tab Caps Shift Ctrl Alt Fn Enter Backspace Delete Home End PgUp PgDn
英数 かな 無変換 変換 半角/全角
@ # $ % & - _ + = [ ] { } \ | / ? : ; ~ ^ ¥
← ↑ → ↓
☆ ♡""".split()
QA = set(map(ord, "".join(QA_STRINGS)))


@dataclass(frozen=True)
class FontSpec:
    id: str
    family: str
    preset: str
    source: str
    output: str
    weight: int
    expected_families: tuple[str, ...]
    expected_codepoints: int
    source_sha256: str
    expected_fs_type: int = 0
    expected_blank_qa: tuple[int, ...] = ()


# Explicit inputs: never discover or guess a Regular face.
# This archive/build manifest includes retired assets; the active eight are in registry.ts.
# Historical preset labels below document their original use, not current registration.
MANIFEST = (
    FontSpec('noto-sans-jp', 'Noto Sans JP', 'neutral', 'assets/fonts-source/noto-sans-jp/static/NotoSansJP-Regular.ttf', 'public/fonts/legend/noto-sans-jp-400.woff2', 400, ('Noto Sans JP',), 16732, 'd930d5d52d15231c283089760f84584272ad5e37e14607ba0d19c798e7a9caec'),
    FontSpec('m-plus-1p', 'M PLUS 1p', 'modern', 'assets/fonts-source/m-plus-1p/MPLUS1p-Regular.ttf', 'public/fonts/legend/m-plus-1p-400.woff2', 400, ('M PLUS 1p',), 8331, '7809b9305f26e961044a202c85fb13cfd2171f711fb04f010f3b8aafdc0d70c2'),
    FontSpec('m-plus-rounded-1c', 'M PLUS Rounded 1c', 'rounded', 'assets/fonts-source/m-plus-rounded-1c/MPLUSRounded1c-Regular.ttf', 'public/fonts/legend/m-plus-rounded-1c-400.woff2', 400, ('Rounded Mplus 1c',), 8201, '20675c35244fe1d0f142c91b13761bbb0cfb4f47e584206ecf07e12cc70fb7db'),
    FontSpec('dotgothic16', 'DotGothic16', 'pixel', 'assets/fonts-source/dotgothic16/DotGothic16-Regular.ttf', 'public/fonts/legend/dotgothic16-400.woff2', 400, ('DotGothic16',), 8231, 'ff706ab702fd4446207c70af564f68b62205c9972f1917f68ba739c61bb6aa18'),
    FontSpec('kurobara-cinderella', '黒薔薇シンデレラ', 'gothic', 'assets/fonts-source/kurobara-cinderella/kurobara-cinderella.ttf', 'public/fonts/legend/kurobara-cinderella-400.woff2', 400, ('kurobara-cinderella', '黒薔薇シンデレラ'), 14967, '7eb144f6781107438b35f8d761efff9a6db6a8c2710b560bee520f73e5928025'),
    FontSpec('mochiy-pop-one', 'Mochiy Pop One', 'kawaii', 'assets/fonts-source/mochiy-pop-one/MochiyPopOne-Regular.ttf', 'public/fonts/legend/mochiy-pop-one-400.woff2', 400, ('Mochiy Pop One',), 14293, '804216a2fc04a905af594e2a7514a9bfc55a4276f3c5160ec487d55227669a4d'),
    FontSpec('hachi-maru-pop', 'Hachi Maru Pop', 'retro-kawaii', 'assets/fonts-source/hachi-maru-pop/HachiMaruPop-Regular.ttf', 'public/fonts/legend/hachi-maru-pop-400.woff2', 400, ('Hachi Maru Pop',), 7470, 'a1460e0fb8608bca3cc74f91605ccdb84f62c9b9808061037b4f5ccaad489a17'),
    FontSpec('hakkou-mincho', '白光明朝', 'starlight', 'assets/fonts-source/hakkou-mincho/HakkouMincho.ttf', 'public/fonts/legend/hakkou-mincho-600.woff2', 600, ('HakkouMincho SemiBold',), 16726, 'b920c685065b2cc119db814531e97a7824e0867d0345c9ab90cc5b98abc2330c'),
    FontSpec('nikumaru-font', 'にくまるフォント', 'kawaii', 'assets/fonts-source/nikumaru-font/07にくまるフォント.otf', 'public/fonts/legend/nikumaru-font-800.woff2', 800, ('07NikumaruFont', '07にくまるフォント'), 9804, '32146e718f54705267003b11df2013553c7e17d224a0fd49cca50353e81ccd87', 8),
    FontSpec('bestten-crt', 'BestTen CRT', 'pixel', 'assets/fonts-source/bestten-crt/BestTen-CRT.otf', 'public/fonts/legend/bestten-crt-700.woff2', 700, ('BestTen-CRT', 'ベストテン-CRT'), 10196, '5a86d03ea2345e95ebe79174a62122300525b141b6c5db9d564270bad7b3621a', 8),
    FontSpec('851-gochikakutto', '851ゴチカクット', 'electric', 'assets/fonts-source/851-gochikakutto/851Gkktt_005.ttf', 'public/fonts/legend/851-gochikakutto-400.woff2', 400, ('851Gkktt', '851ゴチカクット'), 15036, 'c30194deb421feb7d187d1a4197d8afbf7f3a77b2d6ed6b85018e28e78390ff8', 8, (0x2661,)),
)
ACTIVE_RUNTIME_IDS = frozenset({
    "noto-sans-jp", "m-plus-1p", "kurobara-cinderella", "hakkou-mincho",
    "nikumaru-font", "bestten-crt", "851-gochikakutto",
})

OFFICIAL_WEB_SOURCE = SOURCE_ROOT / "kaisotai-next-up-b/kaiso_up_web/Kaisotai-Next-UP-B.woff2"
OFFICIAL_WEB_OUTPUT = OUTPUT_ROOT / "kaisotai-next-up-b-600.woff2"
OFFICIAL_WEB_SHA = "57a5725019bcd6f91daf8b69675dc363a679fc89b5f60316a82cc39be8a45664"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(message)


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def source_snapshot() -> dict:
    return {p.relative_to(ROOT).as_posix(): {
                "bytes": p.stat().st_size, "sha256": sha(p.read_bytes())}
            for p in sorted(SOURCE_ROOT.rglob("*")) if p.is_file()}


def original_audit_hashes() -> dict[str, str]:
    # This manifest remains historical, including the pre-update SOURCE.txt.
    pattern = r"\| \[(assets/fonts-source/[^\]]+)\]\([^\n]+?\) \| \d+ \| " + chr(96) + r"([a-f0-9]{64})" + chr(96) + r" \|"
    hashes = dict(re.findall(pattern, AUDIT.read_text(encoding="utf-8")))
    require(len(hashes) == 46, "Expected the historical 46-file audit manifest")
    return hashes


def metadata(font: TTFont) -> dict:
    o, h = font["OS/2"], font["head"]
    return {
        "names": [{"nameID": n.nameID, "platformID": n.platformID,
                   "encodingID": n.platEncID, "languageID": n.langID,
                   "value": n.toUnicode()} for n in font["name"].names],
        "weight": o.usWeightClass, "width": o.usWidthClass,
        "fsType": o.fsType, "fsSelection": o.fsSelection,
        "macStyle": h.macStyle, "italic": bool(o.fsSelection & 1),
        "oblique": bool(o.fsSelection & (1 << 9)),
        "macItalic": bool(h.macStyle & 2),
        "italicAngle": font["post"].italicAngle,
        "unitsPerEm": h.unitsPerEm, "glyphCount": font["maxp"].numGlyphs,
    }


def unicode_map(font: TTFont) -> dict[int, int]:
    result = {}
    for subtable in font["cmap"].tables:
        if subtable.isUnicode():
            for cp, name in subtable.cmap.items():
                gid = font.getGlyphID(name)
                if gid:
                    require(cp not in result or result[cp] == gid,
                            f"Conflicting Unicode cmap at U+{cp:04X}")
                    result[cp] = gid
    best = {cp: font.getGlyphID(name)
            for cp, name in font.getBestCmap().items() if font.getGlyphID(name)}
    require(result == best, "Unicode union and preferred cmap differ")
    return result


class PreservingWOFF2Writer(WOFF2Writer):
    def _setHeadTransformFlag(self):
        # fontTools 4.65.0 normally decompiles/recompiles head here, interpreting
        # zero timestamps as Unix dates. Set only the format-required flag in raw
        # bytes so Nikumaru's original timestamps are preserved as well.
        raw = bytearray(self.tables["head"].data)
        struct.pack_into(">H", raw, 16, struct.unpack_from(">H", raw, 16)[0] | (1 << 11))
        self.tables["head"].data = bytes(raw)


def convert(source: Path) -> bytes:
    with TTFont(source, lazy=True, recalcBBoxes=False, recalcTimestamp=False) as font:
        output = BytesIO()
        writer = PreservingWOFF2Writer(output, len(font.reader.keys()),
            sfntVersion=font.sfntVersion,
            flavorData=WOFF2FlavorData(transformedTables=set()))
        for tag in font.reader.keys():
            writer[tag] = font.reader[tag]
        writer.close()
        return output.getvalue()


def validate(spec: FontSpec, source_bytes: bytes, output_bytes: bytes) -> dict:
    require(sha(source_bytes) == spec.source_sha256, f"{spec.id}: source hash changed")
    with TTFont(BytesIO(source_bytes), lazy=False, checkChecksums=2,
                recalcBBoxes=False, recalcTimestamp=False) as src, \
         TTFont(BytesIO(output_bytes), lazy=False, checkChecksums=2,
                recalcBBoxes=False, recalcTimestamp=False) as dst:
        require(src.flavor is None and dst.flavor == "woff2", f"{spec.id}: format")
        require(src.sfntVersion == dst.sfntVersion, f"{spec.id}: sfnt version")
        require(not dst.flavorData.transformedTables, f"{spec.id}: transforms enabled")
        src_tags, dst_tags = set(src.reader.keys()), set(dst.reader.keys())
        removed = sorted(src_tags - dst_tags)
        require(not dst_tags - src_tags, f"{spec.id}: added tables")
        if removed:
            require(removed == ["DSIG"], f"{spec.id}: removed tables: {removed}")
            require(src.reader["DSIG"] == struct.pack(">IHH", 1, 0, 0),
                    f"{spec.id}: only an empty unsigned DSIG may be dropped")
        identical = []
        head_change = {}
        for tag in sorted(dst_tags):
            left, right = src.reader[tag], dst.reader[tag]
            if tag == "head":
                require(len(left) == len(right), f"{spec.id}: head length")
                src_flags = struct.unpack(">H", left[16:18])[0]
                dst_flags = struct.unpack(">H", right[16:18])[0]
                require(dst_flags == src_flags | (1 << 11),
                        f"{spec.id}: unexpected head flags")
                # Only checksum adjustment and the lossless-transform flag vary.
                masked = []
                for raw in (left, right):
                    raw = bytearray(raw)
                    raw[8:12] = b"\0" * 4
                    raw[16:18] = struct.pack(">H", struct.unpack(">H", raw[16:18])[0] & ~(1 << 11))
                    masked.append(raw)
                require(masked[0] == masked[1], f"{spec.id}: unexpected head changes")
                head_change = {"source_flags": src_flags, "woff2_flags": dst_flags,
                               "source_checksum": left[8:12].hex(),
                               "woff2_checksum": right[8:12].hex()}
            else:
                require(left == right, f"{spec.id}: table changed: {tag}")
                identical.append(tag)
        src.ensureDecompiled()
        dst.ensureDecompiled()
        require("fvar" not in src and "fvar" not in dst, f"{spec.id}: must be static")
        sm, dm = metadata(src), metadata(dst)
        require(sm == dm, f"{spec.id}: metadata mismatch")
        families = sorted({n["value"] for n in sm["names"] if n["nameID"] == 1})
        require(families == sorted(spec.expected_families), f"{spec.id}: wrong family")
        require(sm["weight"] == spec.weight and sm["width"] == 5,
                f"{spec.id}: unexpected weight/width")
        require(not any(sm[k] for k in ("italic", "oblique", "macItalic", "italicAngle")),
                f"{spec.id}: not normal")
        require(sm["fsType"] == (8 if spec.id == "kurobara-cinderella" else spec.expected_fs_type),
                f"{spec.id}: fsType mismatch")
        if spec.id == "hakkou-mincho":
            require(any(n["nameID"] == 17 and n["value"] == "SemiBold"
                        for n in dm["names"]), "Hakkou must remain SemiBold")
        before, after = unicode_map(src), unicode_map(dst)
        missing, added = sorted(before.keys() - after.keys()), sorted(after.keys() - before.keys())
        require(before == after, f"{spec.id}: cmap changed")
        require(len(before) == spec.expected_codepoints, f"{spec.id}: cmap baseline")
        qa_missing = sorted(QA - after.keys())
        require(qa_missing == ([0x2606] if spec.id == "mochiy-pop-one" else []),
                f"{spec.id}: unexpected QA coverage")
        if "glyf" in dst:
            for name in dst.getGlyphOrder():
                dst["glyf"][name].getCoordinates(dst["glyf"])
        glyphs, best = dst.getGlyphSet(), dst.getBestCmap()
        blank_qa = []
        for cp in sorted(QA & after.keys()):
            pen = BoundsPen(glyphs)
            glyphs[best[cp]].draw(pen)
            if pen.bounds is None:
                blank_qa.append(cp)
        require(tuple(blank_qa) == spec.expected_blank_qa, f"{spec.id}: unexpected blank QA")
        return {"id": spec.id, "family": spec.family, "preset": spec.preset,
                "source": spec.source, "output": spec.output,
                "source_sha256": sha(source_bytes), "woff2_sha256": sha(output_bytes),
                "source_size": len(source_bytes), "woff2_size": len(output_bytes),
                "woff2_percent_of_source": round(100 * len(output_bytes) / len(source_bytes), 4),
                "metadata": dm, "metadata_preserved": True,
                "source_codepoints": len(before), "woff2_codepoints": len(after),
                "missing": missing, "added": added, "qa_missing": qa_missing, "qa_blank": blank_qa,
                "identical_tables": identical, "removed_tables": removed,
                "head_change": head_change}


def license_files() -> dict[str, Path]:
    files = {
        f"licenses/{family}-{name}": SOURCE_ROOT / family / name
        for family, name in (
            ("noto-sans-jp", "OFL.txt"),
            ("m-plus-1p", "OFL.txt"),
            ("kurobara-cinderella", "SOURCE.txt"),
            ("hakkou-mincho", "OFL.txt"),
        )
    }
    for family, subdir, readme_name in [
        ("nikumaru-font", "mplus-TESTFLIGHT-058", "ReadMe_Windows.txt"),
        ("bestten-crt", "mplus_bitmap_fonts", "ReadMe.txt")]:
        for name in ("LICENSE_J", "LICENSE_E", "README_J", "README_E"):
            files[f"licenses/{family}-{name}.txt"] = SOURCE_ROOT / family / subdir / name
        files[f"licenses/{family}-ReadMe.txt"] = SOURCE_ROOT / family / readme_name
    for family in ("nikumaru-font", "bestten-crt", "851-gochikakutto", "kaisotai-next-up-b"):
        files[f"licenses/{family}-SOURCE.txt"] = SOURCE_ROOT / family / "SOURCE.txt"
    return files


def official_webfont(check: bool) -> dict:
    # Opt-in, byte-for-byte local placement only. Never enters convert()/MANIFEST.
    raw = OFFICIAL_WEB_SOURCE.read_bytes()
    require(sha(raw) == OFFICIAL_WEB_SHA, "Official Kaisotai source changed")
    with TTFont(BytesIO(raw), recalcTimestamp=False) as font:
        require(font.flavor == "woff2", "Official face must already be WOFF2")
        meta = metadata(font)
        require(meta["weight"] == 600 and meta["width"] == 4 and meta["fsType"] == 8,
                "Official Kaisotai metadata changed")
        cmap = unicode_map(font)
        require(len(cmap) == 5039 and sorted(QA - cmap.keys()) == [0x2661], "Official QA changed")
    if check:
        require(OFFICIAL_WEB_OUTPUT.read_bytes() == raw, "Official runtime copy differs")
    else:
        OFFICIAL_WEB_OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OFFICIAL_WEB_OUTPUT.write_bytes(raw)
        require(OFFICIAL_WEB_OUTPUT.read_bytes() == raw, "Official copy verification failed")
    return {"source": OFFICIAL_WEB_SOURCE.relative_to(ROOT).as_posix(),
            "output": OFFICIAL_WEB_OUTPUT.relative_to(ROOT).as_posix(),
            "sha256": sha(raw), "bytes": len(raw), "metadata": meta,
            "codepoints": len(cmap), "qa_missing": [0x2661], "byte_identical": True}


def readme() -> bytes:
    text = [
        "indiviJewel Studio - private Legend Web Font build/provenance manifest", "",
        "These web fonts are derived by format conversion from the original",
        "font files stored under assets/fonts-source/.", "",
        "For source provenance, copyright notices, upstream URLs, and license",
        "details, see each family's SOURCE.txt and license files under",
        "assets/fonts-source/.", "",
        "Generated web font files must not be treated as the authoritative",
        "source copies.", "",
        "Full fonts; no subsetting, reweighting, renaming, or fallback additions.",
        "Regenerate: .venv/Scripts/python.exe -B tools/fonts/build_legend_fonts.py",
        "Verify only: add --check; verify regeneration: add --check --reproducible",
        "Toolchain: fontTools 4.65.0, Brotli 1.2.0; WOFF2 preprocessing disabled.",
        "", "Validated WOFF2 candidate -> source TTF/OTF -> license provenance",
    ]
    for s in MANIFEST:
        license_name = s.id + ("-SOURCE.txt" if s.id in ("kurobara-cinderella", "nikumaru-font", "bestten-crt", "851-gochikakutto") else "-OFL.txt")
        publication = "public runtime" if s.id in ACTIVE_RUNTIME_IDS else "private reproducibility check; no public runtime asset"
        license_reference = f"licenses/{license_name}" if s.id in ACTIVE_RUNTIME_IDS else f"assets/fonts-source/{s.id}/OFL.txt"
        text.extend(["", f"{Path(s.output).name} (internal weight {s.weight}; {publication})",
                     f"  -> {s.source}", f"  -> {license_reference}",
                     f"  -> assets/fonts-source/{s.id}/SOURCE.txt"])
    text.extend([
        "", "License / provenance notes",
        "- OFL files are byte-for-byte copies of local OFL.txt files.",
        "- Rounded: the embedded notice is preserved:",
        "  Copyright 2016 The Rounded M+ Project Authors.",
        "  Its OFL.txt has no copyright header; preserve the embedded notice.",
        "- Kurobara Cinderella is NOT an OFL font. See its copied SOURCE.txt and",
        "  https://modi.jpn.org/licence.php for the recorded MODI usage terms.",
        "  fsType 0x0008 is retained; permission is based on SOURCE provenance.",
        "- Hakkou Mincho: https://booth.pm/ja/items/8292561",
        "  Updated source SOURCE.txt records the official page's OFL 1.1 declaration.",
        "  licenses/hakkou-mincho-OFL.txt is a standard SIL license text copy;",
        "  it is NOT an author-supplied font-specific copyright/RFN notice.",
        "  No author-specific copyright notice or RFN declaration was confirmed.",
        "  No RFN declaration was found in the embedded name table.",
        "  The retained '(c) 2017-2024 Adobe (http://www.adobe.com/).' notice is",
        "  treated as inherited metadata, not confirmed copyright of the Hakkou author.",
        "  The official single face remains 600 / SemiBold; runtime uses 600.",
        "- Mochiy Pop One: U+2606 WHITE STAR is absent, just as in the source.",
        "- Noto Sans JP: source OFL reserves the name 'Source'.",
        "- Format-only differences: fontTools sets head.flags bit 11 and recalculates",
        "  head.checkSumAdjustment; it drops Hakkou's empty unsigned DSIG table.",
        "  All other decompressed font table bytes are identical to the sources.", "",
    ])
    text.extend([
        "Visual candidate set (2026-09-18; not final): neutral, modern, kawaii, gothic,",
        "starlight, pixel, neo-retro, electric. Retired sources/provenance are retained",
        "privately; their generated WOFF2 and license copies are not published.",
        "Nikumaru (800) / BestTen CRT (700): M+ license + README copies in licenses/.",
        "851 (400): custom terms, not OFL; see licenses/851-gochikakutto-SOURCE.txt.",
        "851 U+2661 is mapped but has an empty outline; native fallback may not occur.",
        "", "Neo Retro / Kaisotai local setup (Git-unmanaged official WOFF2):",
        "Download the official WEB FONT package from https://moji-waku.com/kaiso/",
        "Place Kaisotai-Next-UP-B.woff2 under assets/fonts-source/kaisotai-next-up-b/kaiso_up_web/",
        "Then run the build script with --copy-official-webfont (or add --check to verify).",
        "It copies unchanged to public/fonts/legend/kaisotai-next-up-b-600.woff2.",
        "This optional file is ignored by Git. Never commit the official binary.",
        "npm run build excludes this local copy from dist. Development may use it locally.",
        "Production requires VITE_NEO_RETRO_FONT_URL to point to the own-site R2 asset.",
        "Missing/invalid production configuration makes Neo Retro explicitly unavailable.",
        "Web use is allowed; general redistribution/conversion remains unconfirmed.",
        "See licenses/kaisotai-next-up-b-SOURCE.txt. U+2661 is missing (Noto fallback).",
        "Historical audit HOLD for public binary redistribution is not rescinded.",
        "Hangyaku / Magical is excluded pending author permission.", "",
    ])
    return "\n".join(text).encode("utf-8")


def run(args: argparse.Namespace) -> dict:
    versions = {name: importlib.metadata.version(name) for name in PINNED_TOOLS}
    require(versions == PINNED_TOOLS,
            f"Toolchain mismatch: {versions}; expected {PINNED_TOOLS}. No packages installed.")
    before = source_snapshot()
    historical = original_audit_hashes()
    differences = [{"path": path, "audit_sha256": old,
                    "current_sha256": before.get(path, {}).get("sha256")}
                   for path, old in historical.items()
                   if before.get(path, {}).get("sha256") != old]
    require(set(historical) <= set(before), "Historical source files missing")
    require([d["path"] for d in differences] ==
            ["assets/fonts-source/hakkou-mincho/SOURCE.txt"],
            "Unexpected historical changes; only updated Hakkou SOURCE is expected")
    for s in MANIFEST:
        require(before[s.source]["sha256"] == s.source_sha256 and
                (s.source not in historical or historical[s.source] == s.source_sha256),
                f"{s.id}: source differs from audit")
    artifacts = {rel: path.read_bytes() for rel, path in license_files().items()}
    private_manifest = readme()
    if args.check:
        require(PRIVATE_BUILD_MANIFEST.read_bytes() == private_manifest,
                "Private build manifest differs")
    else:
        PRIVATE_BUILD_MANIFEST.write_bytes(private_manifest)
    fonts = []
    try:
        for s in MANIFEST:
            print(f'{"Checking" if args.check else "Building"} {s.id}', file=sys.stderr, flush=True)
            source, output = ROOT / s.source, ROOT / s.output
            data = output.read_bytes() if args.check and s.id in ACTIVE_RUNTIME_IDS else convert(source)
            fonts.append(validate(s, source.read_bytes(), data))
            if args.reproducible:
                require(convert(source) == data, f"{s.id}: regeneration differs")
            if s.id in ACTIVE_RUNTIME_IDS:
                artifacts[output.name] = data
        official = official_webfont(args.check) if args.copy_official_webfont else None
        require(before == source_snapshot(), "Source changed during conversion")
        # Do not publish partially validated font sets.
        for rel, content in artifacts.items():
            target = OUTPUT_ROOT / rel
            if args.check:
                require(target.read_bytes() == content, f"Public artifact differs: {rel}")
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
                require(target.read_bytes() == content, f"Write verification failed: {rel}")
        return {"python": sys.version, "tools": versions, "fonts": fonts,
                "source_total": sum(r["source_size"] for r in fonts),
                "woff2_total": sum(r["woff2_size"] for r in fonts),
                "source_file_count": len(before), "source_unchanged": True,
                "historical_differences": differences,
                "reproducible": args.reproducible, "official_webfont": official}
    finally:
        require(before == source_snapshot(), "Source changed during this run")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify existing assets; no writes")
    parser.add_argument("--reproducible", action="store_true", help="also regenerate and compare bytes")
    parser.add_argument("--copy-official-webfont", action="store_true", help="opt-in local official Kaisotai copy/verification; never conversion")
    args = parser.parse_args()
    result = run(args)
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

