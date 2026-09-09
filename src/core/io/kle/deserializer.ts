/** Private conformance candidate; returns pre-rotation KLE coordinates, not Internal Model. */
export interface KleDeserializedKey {
  x: number; y: number; width: number; height: number;
  x2: number; y2: number; width2: number; height2: number;
  rotationX: number; rotationY: number; rotationAngle: number;
  profile: string; color: string;
  switchMount: string; switchBrand: string; switchType: string;
  nub: boolean; stepped: boolean; decal: boolean; ghost: boolean;
  labels: (string | null)[]; colors: (string | null)[]; sizes: (number | null)[];
  defaultColor: string; defaultSize: number;
}

export interface KleDeserializedMetadata {
  name: string; author: string; notes: string; backcolor: string; radii: string;
  switchMount: string; switchBrand: string; switchType: string;
  background?: unknown;
}

export interface KleDeserializedKeyboard {
  metadata: KleDeserializedMetadata;
  keys: KleDeserializedKey[];
}

type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Expected a KLE property object');
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError('Expected a plain KLE property object');
  }
  return value as RecordValue;
}

// Read own data properties only: inherited fields and getters are not JSON data.
function own(value: RecordValue, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (descriptor && !('value' in descriptor)) throw new TypeError('Expected JSON data');
  const result: unknown = descriptor?.value;
  // NaN is falsy, but unlike KLE's empty-value sentinels it is never valid input.
  if (typeof result === 'number' && !Number.isFinite(result)) number(result);
  return result;
}
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('Expected a finite KLE number');
  return value;
}
function string(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('Expected a KLE string');
  return value;
}
function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new TypeError('Expected a KLE boolean');
  return value;
}

// Serialized slots, established by the oracle's twelve distinct label fixture.
// Centering retains the leading row/column, moving it to the center of that face.
const slotCoordinates = [
  [0, 0], [2, 0], [0, 2], [2, 2], [3, 0], [3, 2],
  [1, 0], [1, 2], [0, 1], [1, 1], [2, 1], [3, 1],
] as const;
function align<T>(values: readonly (T | null)[], alignment: number): (T | null)[] {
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

function denseArray(value: unknown): asserts value is unknown[] {
  if (!Array.isArray(value)) throw new TypeError('Expected a KLE array');
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, i);
    if (!descriptor || !('value' in descriptor)) throw new TypeError('Expected dense JSON array data');
  }
}

function nextShape() {
  return { width: 1, height: 1, x2: 0, y2: 0, width2: 0, height2: 0,
    nub: false, stepped: false, decal: false };
}

/** Accepts parsed JSON. Wrong activated value types are rejected, never JS-coerced. */
export function deserializeKleSerializedData(data: unknown): KleDeserializedKeyboard {
  denseArray(data);
  const metadata: KleDeserializedMetadata = {
    name: '', author: '', notes: '', backcolor: '#eeeeee', radii: '',
    switchMount: '', switchBrand: '', switchType: '',
  };
  const keys: KleDeserializedKey[] = [];
  const cursor = { x: 0, y: 0 };
  const cluster = { rotationX: 0, rotationY: 0, rotationAngle: 0 };
  const persistent = { profile: '', color: '#cccccc', switchMount: '', switchBrand: '',
    switchType: '', ghost: false, defaultColor: '#000000', defaultSize: 3 };
  let pending = nextShape();
  let alignment = 4;
  let colorSlots: (string | null)[] = Array(12).fill(null);
  let fontSlots: (number | null)[] = [];

  data.forEach((row: unknown, rowIndex) => {
    if (!Array.isArray(row)) {
      if (rowIndex !== 0) throw new TypeError('KLE metadata must precede rows');
      const source = record(row);
      for (const field of ['name', 'author', 'notes', 'backcolor', 'radii',
        'switchMount', 'switchBrand', 'switchType'] as const) {
        const value = own(source, field);
        if (value !== undefined) metadata[field] = string(value);
      }
      const background = own(source, 'background');
      if (background !== undefined) metadata.background = structuredClone(background);
      return;
    }
    denseArray(row);
    row.forEach((item: unknown, itemIndex) => {
      if (typeof item === 'string') {
        const labels = align(item.split('\n'), alignment);
        const sizes = align(fontSlots, alignment);
        const colors = [...colorSlots];
        for (let i = 0; i < 12; i++) {
          if (!labels[i] || sizes[i] === persistent.defaultSize) sizes[i] = null;
          if (!labels[i] || colors[i] === persistent.defaultColor) colors[i] = null;
        }
        keys.push({ ...cursor, ...cluster, ...persistent, ...pending,
          width2: pending.width2 || pending.width,
          height2: pending.height2 || pending.height,
          labels, colors, sizes });
        cursor.x = number(cursor.x + pending.width);
        pending = nextShape();
        return;
      }
      const properties = record(item);
      for (const [property, field] of [
        ['r', 'rotationAngle'], ['rx', 'rotationX'], ['ry', 'rotationY'],
      ] as const) {
        const value = own(properties, property);
        if (value != null) {
          if (itemIndex !== 0) throw new TypeError('Rotation cluster properties must begin a row');
          cluster[field] = number(value);
        }
      }
      if (own(properties, 'rx') != null || own(properties, 'ry') != null) {
        cursor.x = cluster.rotationX;
        cursor.y = cluster.rotationY;
      }
      const a = own(properties, 'a');
      if (a != null) {
        alignment = number(a);
        if (!Number.isInteger(alignment) || alignment < 0 || alignment > 7) throw new RangeError('Invalid KLE alignment');
      }
      for (const axis of ['x', 'y'] as const) {
        const value = own(properties, axis);
        if (value) cursor[axis] = number(cursor[axis] + number(value));
      }
      for (const [property, field] of [['w', 'width'], ['h', 'height']] as const) {
        const value = own(properties, property);
        if (value) {
          pending[field] = number(value);
          pending[field === 'width' ? 'width2' : 'height2'] = number(value);
        }
      }
      for (const [property, field] of [['x2', 'x2'], ['y2', 'y2'], ['w2', 'width2'], ['h2', 'height2']] as const) {
        const value = own(properties, property);
        if (value) pending[field] = number(value);
      }
      for (const [property, field] of [['n', 'nub'], ['l', 'stepped'], ['d', 'decal']] as const) {
        const value = own(properties, property);
        if (value) pending[field] = boolean(value);
      }
      const ghost = own(properties, 'g');
      if (ghost != null) persistent.ghost = boolean(ghost);
      for (const [property, field] of [
        ['p', 'profile'], ['c', 'color'], ['sm', 'switchMount'], ['sb', 'switchBrand'], ['st', 'switchType'],
      ] as const) {
        const value = own(properties, property);
        if (value) persistent[field] = string(value);
      }
      // Color alignment is resolved when t is set; font alignment when a key is emitted.
      const t = own(properties, 't');
      if (t) {
        const values = string(t).split('\n');
        persistent.defaultColor = values[0];
        colorSlots = align(values, alignment);
      }
      const f = own(properties, 'f');
      if (f) { persistent.defaultSize = number(f); fontSlots = []; }
      const f2 = own(properties, 'f2');
      if (f2) {
        for (let i = 1; i < 12; i++) fontSlots[i] = number(f2);
      }
      const fa = own(properties, 'fa');
      if (fa) {
        denseArray(fa);
        fontSlots = fa.map((value: unknown) => number(value));
      }
    });
    cursor.x = cluster.rotationX;
    cursor.y += 1;
  });
  return { metadata, keys };
}
