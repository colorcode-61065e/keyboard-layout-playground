/**
 * Where a control showing several values at once (a multi-selection) starts when it is moved: the most
 * common value, the smaller on a tie.
 */
export function mixedStartValue<T extends number | string>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))[0]?.[0]
}
