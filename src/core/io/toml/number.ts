/** Round only at the output boundary. Large numbers use TOML floats, not unsafe integers. */
export function serializeNumber(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError('TOML export requires a finite number')
  const rounded = Number(value.toFixed(6))
  if (rounded === 0) return '0'
  if (Math.abs(rounded) >= 1e21) return rounded.toString()
  const fixed = rounded.toFixed(6).replace(/\.?0+$/, '')
  return Number.isInteger(rounded) && !Number.isSafeInteger(rounded) ? `${fixed}.0` : fixed
}

