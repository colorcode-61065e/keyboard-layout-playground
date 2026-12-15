// wawoff2 (a dev dependency of npm run fonts:slice) ships no types; the tests read woff2 files with it.
declare module 'wawoff2' {
  const woff2: {
    compress(data: Uint8Array): Promise<Uint8Array>
    decompress(data: Uint8Array): Promise<Uint8Array>
  }
  export default woff2
}
