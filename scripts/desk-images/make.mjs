// Makes the pictures of the desk in exported images from their originals. Run with `npm run desk-images`;
// `npm run desk-images -- --check` only reports whether the files in the repository match what the script makes.
//
// Inputs: assets/desk-images-source/*.jpg (SOURCE.txt there says where they come from, and what is done to them).
// Outputs:
// - src/shared/desk-images/*: the pictures the app loads for an image with a desk. The build puts a hash of the content
//   into their names (public/_headers).
// - scripts/desk-images/tones.json: how light the pictures are from place to place, for the test that the names on the
//   desk can be read. It holds a hash of each picture it was made from.
//
// The pictures are read and written by an installed Chrome, without a window: set CHROME to its path if it is not
// found. Another version of Chrome can write other bytes for the same picture.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..')
const SOURCES = join(root, 'assets', 'desk-images-source'), OUTPUT = join(root, 'src', 'shared', 'desk-images')
const check = process.argv.includes('--check')

/** `evenOut` lightens the lower right corner of the light wood, which is darker in the original. */
const WOODS = [
  { name: 'wood-light-4x3', source: 'wood-light', ratio: 4 / 3, evenOut: true }, { name: 'wood-light-1x1', source: 'wood-light', ratio: 1, evenOut: true },
  { name: 'wood-dark-4x3', source: 'wood-dark-4x3', ratio: 4 / 3 }, { name: 'wood-dark-1x1', source: 'wood-dark-1x1', ratio: 1 },
]
const WOOD_WIDTH = 2048
const WOOD_BYTES = 350e3

// ---- In the page of Chrome. Each function is sent as text, so it uses nothing from outside itself but `tools`.

function tools() {
  const read = async base64 => createImageBitmap(await (await fetch('data:image/jpeg;base64,' + base64)).blob())
  const base64 = async blob => {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }
  const canvasOf = (width, height) => {
    const canvas = new OffscreenCanvas(width, height), context = canvas.getContext('2d', { willReadFrequently: true })
    context.imageSmoothingQuality = 'high'
    return { canvas, context }
  }
  const luma = ({ data }) => Float32Array.from({ length: data.length / 4 }, (_, i) => .2126 * data[i * 4] + .7152 * data[i * 4 + 1] + .0722 * data[i * 4 + 2])
  /** Averages over 2 * r + 1 pixels each way, three times: close to a Gaussian blur. The edge pixels go on beyond the edge. */
  const blur = (values, width, height, r) => {
    const clamp = (value, last) => Math.max(0, Math.min(last, value))
    const once = from => {
      const across = new Float32Array(from.length), down = new Float32Array(from.length)
      for (let y = 0; y < height; y++) {
        let sum = 0
        for (let k = -r; k <= r; k++) sum += from[y * width + clamp(k, width - 1)]
        for (let x = 0; x < width; x++) { across[y * width + x] = sum / (2 * r + 1); sum += from[y * width + clamp(x + r + 1, width - 1)] - from[y * width + clamp(x - r, width - 1)] }
      }
      for (let x = 0; x < width; x++) {
        let sum = 0
        for (let k = -r; k <= r; k++) sum += across[clamp(k, height - 1) * width + x]
        for (let y = 0; y < height; y++) { down[y * width + x] = sum / (2 * r + 1); sum += across[clamp(y + r + 1, height - 1) * width + x] - across[clamp(y - r, height - 1) * width + x] }
      }
      return down
    }
    return once(once(once(values)))
  }
  const deviation = values => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length)
  /** White above 0 and black below it, as opaque as the value, in `levels` steps: fewer steps make a smaller file. */
  const overlay = async (values, width, height, levels) => {
    const { canvas, context } = canvasOf(width, height), image = new ImageData(width, height)
    values.forEach((value, i) => {
      image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = value > 0 ? 255 : 0
      image.data[i * 4 + 3] = Math.round(Math.round(Math.min(1, Math.abs(value)) * levels) / levels * 255)
    })
    context.putImageData(image, 0, 0)
    return base64(await canvas.convertToBlob({ type: 'image/webp', quality: 1 }))
  }
  return { read, base64, canvasOf, luma, blur, deviation, overlay }
}

/** Cut to the ratio around the middle, made smaller, and saved with the best quality that fits into `bytes`. */
async function makeWood({ read, base64, canvasOf }, { data, ratio, evenOut, longest, bytes }) {
  const image = await read(data)
  let x = 0, y = 0, width = image.width, height = image.height
  if (width / height > ratio) { x = (width - height * ratio) / 2; width = height * ratio } else { y = (height - width / ratio) / 2; height = width / ratio }
  const w = Math.round(Math.min(longest, width)), h = Math.round(w / ratio), { canvas, context } = canvasOf(w, h)
  context.drawImage(image, x, y, width, height, 0, 0, w, h)
  if (evenOut) {
    const lighter = context.createLinearGradient(w * .25, 0, w * .75, h)
    lighter.addColorStop(.25, 'rgba(255,255,255,0)'); lighter.addColorStop(1, 'rgba(255,255,255,.85)')
    context.globalCompositeOperation = 'soft-light'; context.fillStyle = lighter; context.fillRect(0, 0, w, h)
  }
  let low = .2, high = .95, best
  for (let i = 0; i < 8; i++) {
    const quality = (low + high) / 2, blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
    if (blob.size <= bytes || !best) best = blob
    if (blob.size <= bytes) low = quality; else high = quality
  }
  return base64(best)
}

/**
 * The grain of the leather without its colour and its uneven light, as a bright and a dark overlay. A strip beyond the
 * right and the lower edge fades into the start, so that the picture goes on across its edges.
 */
async function makeLeather({ read, canvasOf, luma, blur, deviation, overlay }, { data }) {
  const W = 900, H = 506, stripX = 130, stripY = 90, width = W + stripX, height = H + stripY, scale = 1288 / 900
  const image = await read(data), { context } = canvasOf(width, height)
  context.drawImage(image, (image.width - width * scale) / 2, (image.height - height * scale) / 2, width * scale, height * scale, 0, 0, width, height)
  const light = luma(context.getImageData(0, 0, width, height)), uneven = blur(light, width, height, 14), grain = light.map((value, i) => value - uneven[i])
  // Sine and cosine keep the strength of the grain where two parts of it mix.
  const share = (at, strip) => at < strip ? [Math.sin((at + .5) / strip * Math.PI / 2), Math.cos((at + .5) / strip * Math.PI / 2)] : [1, 0]
  const across = (x, y) => { const [own, other] = share(x, stripX); return own * grain[y * width + x] + (other ? other * grain[y * width + x + W] : 0) }
  const tile = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [own, other] = share(y, stripY); tile[y * W + x] = own * across(x, y) + (other ? other * across(x, y + H) : 0) }
  const most = 3 * deviation(tile), values = tile.map(value => value / most)
  return { 'leather-bright': await overlay(values.map(value => Math.max(0, value)), W, H, 15), 'leather-dark': await overlay(values.map(value => Math.min(0, value)), W, H, 15) }
}

/** What is lighter and darker than the average of the light, as a bright and a dark overlay; the strongest place is opaque. */
async function makeDaylight({ read, canvasOf, luma, blur, overlay }, { data }) {
  const image = await read(data), width = 640, height = Math.round(width * image.height / image.width), { context } = canvasOf(width, height)
  context.drawImage(image, 0, 0, width, height)
  const light = luma(context.getImageData(0, 0, width, height)), soft = blur(light, width, height, 3)
  let mean = 0, least = 255, most = 0
  for (const value of light) mean += value
  mean /= light.length
  for (const value of soft) { least = Math.min(least, value); most = Math.max(most, value) }
  const top = Math.max((most - mean) / (255 - mean), (mean - least) / mean)
  const values = soft.map(value => (value > mean ? (value - mean) / (255 - mean) : (value - mean) / mean)).map(value => value / top)
  return { 'daylight-bright': await overlay(values.map(value => Math.max(0, value)), width, height, 255), 'daylight-dark': await overlay(values.map(value => Math.min(0, value)), width, height, 255) }
}

/** Not from a picture: random numbers, always the same ones, blurred a little and freed of their broad patches. It goes on across its edges. */
async function makeGrain({ deviation, overlay }) {
  const size = 320
  let seed = 20261231
  const random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const noise = Float32Array.from({ length: size * size }, () => random() + random() + random() - 1.5)
  const gauss = sigma => {
    const reach = Math.ceil(3 * sigma), kernel = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / 2 / sigma / sigma)), sum = kernel.reduce((a, b) => a + b)
    const weights = kernel.map(value => value / sum), across = new Float32Array(size * size), down = new Float32Array(size * size)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let total = 0; for (let k = -reach; k <= reach; k++) total += weights[k + reach] * noise[y * size + (x + k + size) % size]; across[y * size + x] = total }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let total = 0; for (let k = -reach; k <= reach; k++) total += weights[k + reach] * across[(y + k + size) % size * size + x]; down[y * size + x] = total }
    return down
  }
  const fine = gauss(.6), broad = gauss(4), values = fine.map((value, i) => value - broad[i]), most = 3 * deviation(values)
  return { grain: await overlay(values.map(value => value / most), size, size, 7) }
}

/**
 * In each of `columns` x `rows` parts of a picture: the average colour of the darkest third of the pixels, of the next
 * third, and of the lightest. For an overlay: how opaque it is on average.
 */
async function measure(_tools, { data, type, columns, rows, opacity }) {
  const image = await createImageBitmap(await (await fetch(`data:${type};base64,${data}`)).blob())
  const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
  context.drawImage(image, 0, 0)
  const pixels = context.getImageData(0, 0, image.width, image.height).data
  const linear = value => (value /= 255) <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  const shades = 3
  const parts = Array.from({ length: columns * rows }, () => [])
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    const i = (y * image.width + x) * 4
    parts[Math.floor(y * rows / image.height) * columns + Math.floor(x * columns / image.width)].push(opacity ? pixels[i + 3] / 255 : i)
  }
  if (opacity) return { opacity: parts.map(part => Math.round(part.reduce((a, b) => a + b) / part.length * 1000) / 1000) }
  const luminance = i => .2126 * linear(pixels[i]) + .7152 * linear(pixels[i + 1]) + .0722 * linear(pixels[i + 2])
  return { colors: parts.map(part => {
    const sorted = part.map(i => [luminance(i), i]).sort((a, b) => a[0] - b[0]).map(entry => entry[1])
    return Array.from({ length: shades }, (_, shade) => {
      const own = sorted.slice(Math.floor(sorted.length * shade / shades), Math.floor(sorted.length * (shade + 1) / shades))
      return '#' + [0, 1, 2].map(channel => Math.round(own.reduce((sum, i) => sum + pixels[i + channel], 0) / own.length).toString(16).padStart(2, '0')).join('').toUpperCase()
    }).join(' ')
  }) }
}

// ---- Chrome

const chromePath = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(path => path && existsSync(path))
if (!chromePath) throw new Error('Chrome was not found. Set CHROME to its path.')

async function openChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'desk-images-'))
  const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const address = await new Promise((resolve, reject) => {
    let output = ''
    chrome.stderr.on('data', data => { output += data; const found = /ws:\/\/\S+/.exec(output); if (found) resolve(found[0]) })
    chrome.on('exit', () => reject(new Error('Chrome did not start.\n' + output)))
  })
  const socket = new WebSocket(address), waiting = new Map()
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('Chrome does not answer.')) })
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data), entry = waiting.get(id)
    waiting.delete(id)
    if (entry) error ? entry.reject(new Error(error.message)) : entry.resolve(result)
  }
  let count = 0
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { waiting.set(++count, { resolve, reject }); socket.send(JSON.stringify({ id: count, method, params, sessionId })) })
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  return {
    version: (await send('Browser.getVersion')).product,
    async run(task, input) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(${task})((${tools})(), ${JSON.stringify(input ?? {})})`, awaitPromise: true, returnByValue: true }, sessionId)
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value
    },
    async close() {
      const gone = new Promise(resolve => chrome.on('exit', resolve))
      await send('Browser.close').catch(() => {})
      await gone
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    },
  }
}

// ----

const sourceOf = name => {
  const path = join(SOURCES, name + '.jpg')
  if (!existsSync(path)) throw new Error(`${path} is missing: see SOURCE.txt next to it.`)
  return readFileSync(path).toString('base64')
}
const chrome = await openChrome()
const files = new Map()
let tones
try {
  for (const { name, source, ratio, evenOut = false } of WOODS) files.set(name + '.jpg', await chrome.run(makeWood, { data: sourceOf(source), ratio, evenOut, longest: WOOD_WIDTH, bytes: WOOD_BYTES }))
  for (const made of [await chrome.run(makeLeather, { data: sourceOf('leather') }), await chrome.run(makeDaylight, { data: sourceOf('daylight') }), await chrome.run(makeGrain)]) {
    for (const [name, data] of Object.entries(made)) files.set(name + '.webp', data)
  }
  tones = {}
  for (const [file, data] of files) if (/^(wood|daylight)/.test(file)) {
    const size = { columns: 24, rows: 18 }
    tones[file] = { sha256: createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex'), ...size,
      ...await chrome.run(measure, { data, type: file.endsWith('.jpg') ? 'image/jpeg' : 'image/webp', ...size, opacity: file.startsWith('daylight') }) }
  }
} finally { await chrome.close() }

const results = [...files].map(([file, data]) => ({ path: join(OUTPUT, file), file, content: Buffer.from(data, 'base64') }))
results.push({ path: join(here, 'tones.json'), file: 'tones.json', content: Buffer.from('{\n' + Object.entries(tones).map(([file, tone]) => `  ${JSON.stringify(file)}: ${JSON.stringify(tone)}`).join(',\n') + '\n}\n') })
let different = 0
for (const { path, file, content } of results) {
  const same = existsSync(path) && readFileSync(path).equals(content)
  if (!same) different++
  if (!same && !check) writeFileSync(path, content)
  console.log(`${file}: ${(content.length / 1000).toFixed(0)} kB, ${same ? 'as in the repository' : check ? 'DIFFERENT from the repository' : 'written'}`)
}
console.log(chrome.version)
if (check && different) process.exitCode = 1
