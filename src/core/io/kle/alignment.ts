// Serialized slots, established by the oracle's twelve distinct label fixture.
// Centering retains the leading row/column, moving it to the center of that face.
const slotCoordinates = [
  [0, 0], [2, 0], [0, 2], [2, 2], [3, 0], [3, 2],
  [1, 0], [1, 2], [0, 1], [1, 1], [2, 1], [3, 1],
] as const;
export function alignKleSlots<T>(values: readonly (T | null)[], alignment: number): (T | null)[] {
  const result: (T | null)[] = Array(12).fill(null);
  slotCoordinates.forEach(([row, column], index) => {
    let r: number = row;
    let c: number = column;
    if (row === 3) {
      if (alignment & 4) {
        if (column !== 0) return;
        c = 1;
      }
    } else {
      if (alignment & 1) {
        if (column !== 0) return;
        c = 1;
      }
      if (alignment & 2) {
        if (row !== 0) return;
        r = 1;
      }
    }
    result[r * 3 + c] = values[index] ?? null;
  });
  return result;
}
