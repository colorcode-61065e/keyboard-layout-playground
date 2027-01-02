/** Fixed-width UTF-16 encoding is injective even for arbitrary/lone-surrogate JS strings. */
function encode(value: string): string {
  return Array.from({ length: value.length }, (_, i) => value.charCodeAt(i).toString(16).padStart(4, '0')).join('')
}
export type BallResource = `ball-${'body' | 'grain' | 'flakes' | 'highlight' | 'sparkle' | 'veil' | 'gloss' | 'rim'}`
export function resourceId(namespace: string, keyId: string, role: 'concavity' | 'stone' | 'stone-gloss' | 'stone-specular' | 'gold-rim' | BallResource): string {
  return 'ij-' + encode(namespace) + '-' + encode(keyId) + '-' + role
}
