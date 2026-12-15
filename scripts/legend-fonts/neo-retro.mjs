// Places the official Neo Retro Webfont for local development: npm run fonts:neo-retro.
//
// Neo Retro (廻想体 ネクスト ユーピー B) is not in the repository: its terms allow the official Webfont on one's own
// site, not redistribution here. Download the official WEB FONT package from https://moji-waku.com/kaiso/ yourself
// and put Kaisotai-Next-UP-B.woff2 at SOURCE below. This script copies it, byte for byte, to TARGET, which the
// development server serves (registry.ts) and Git ignores (.gitignore). The production build leaves it out
// (vite.config.ts); production loads the file from VITE_NEO_RETRO_FONT_URL instead.
//
// It downloads nothing and changes nothing in the font. `npm run fonts:neo-retro -- --check` only tells whether
// TARGET is the same file.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SOURCE = 'assets/fonts-source/kaisotai-next-up-b/kaiso_up_web/Kaisotai-Next-UP-B.woff2'
const TARGET = 'public/fonts/legend/kaisotai-next-up-b-600.woff2'
// The official file this project checked against its terms. Another file stops the copy.
const SOURCE_SHA256 = '57a5725019bcd6f91daf8b69675dc363a679fc89b5f60316a82cc39be8a45664'
const check = process.argv.includes('--check')

function stop(message) {
  console.error(message)
  process.exit(1)
}

if (!existsSync(join(root, SOURCE))) {
  stop([
    `Neo Retro: the official font is not here: ${SOURCE}`,
    'Nothing is downloaded. To use Neo Retro in development:',
    '  1. Download the official WEB FONT package from https://moji-waku.com/kaiso/ and read its terms.',
    `  2. Put Kaisotai-Next-UP-B.woff2 from it at ${SOURCE}.`,
    '  3. Run npm run fonts:neo-retro again.',
    'Without it, the other presets work as usual; Neo Retro draws with the fallback font.',
  ].join('\n'))
}
const bytes = readFileSync(join(root, SOURCE))
const hash = createHash('sha256').update(bytes).digest('hex')
if (hash !== SOURCE_SHA256) {
  stop(`Neo Retro: ${SOURCE} is not the official file this project checked (SHA-256 ${hash}, expected ${SOURCE_SHA256}). Nothing was copied.`)
}
if (bytes.subarray(0, 4).toString('latin1') !== 'wOF2') stop(`Neo Retro: ${SOURCE} is not a WOFF2 file. Nothing was copied.`)

const target = join(root, TARGET)
const same = existsSync(target) && Buffer.compare(readFileSync(target), bytes) === 0
if (check) {
  if (!same) stop(`Neo Retro: ${TARGET} ${existsSync(target) ? 'differs from' : 'is missing; it is a copy of'} ${SOURCE}. Run npm run fonts:neo-retro.`)
  console.log(`Neo Retro: ${TARGET} is the official file (${bytes.length} bytes).`)
} else if (same) {
  console.log(`Neo Retro: ${TARGET} is already the official file (${bytes.length} bytes).`)
} else {
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, bytes)
  console.log(`Neo Retro: copied ${SOURCE} to ${TARGET} (${bytes.length} bytes).`)
}
