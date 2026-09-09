import { describe, expect, it } from 'vitest';
import rawFixtures from './oracle-fixtures.json?raw';
import { deserializeKleSerializedData } from './deserializer';

interface Fixture { name: string; input: unknown; expected: unknown }
const fixtures = JSON.parse(rawFixtures) as { cases: Fixture[] };
function freeze(value: unknown): void {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
}

describe('KLE official behavior fixtures (independent oracle expectations)', () => {
  it.each(fixtures.cases)('$name', ({ input, expected }) => {
    freeze(input);
    expect(deserializeKleSerializedData(input)).toEqual(expected);
  });
});

describe('private deserializer boundaries', () => {
  it.each([null, {}, 'A', [null], [[null]], [[1]], [[[]]], [[], {}]])('rejects invalid structure %j', (value) => {
    expect(() => deserializeKleSerializedData(value)).toThrow(TypeError);
  });
  it.each([{ r: '' }, { rx: false }, { ry: '2' }, { a: 8 }, { w: '2' },
    { g: 0 }, { p: true }, { fa: [Infinity] }, { fa: [null] }])('rejects activated wrong types %j', (value) => {
    expect(() => deserializeKleSerializedData([[value, 'A']])).toThrow();
  });
  it('ignores unknown prototype-sensitive fields without touching any prototype', () => {
    const input: unknown = JSON.parse('[[{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"prototype":{"polluted":true}},"A"]]');
    const before = Object.getOwnPropertyDescriptors(Object.prototype);
    expect(deserializeKleSerializedData(input)).toEqual(deserializeKleSerializedData([['A']]));
    expect(Object.getOwnPropertyDescriptors(Object.prototype)).toEqual(before);
    expect(Object.hasOwn({}, 'polluted')).toBe(false);
  });
  it('does not read inherited properties or invoke known property getters', () => {
    expect(() => deserializeKleSerializedData([[Object.create({ w: 2 }), 'A']])).toThrow();
    let invoked = false;
    const property = Object.defineProperty({}, 'w', { get() { invoked = true; return 2; } });
    expect(() => deserializeKleSerializedData([[property, 'A']])).toThrow();
    expect(invoked).toBe(false);
  });
  it('is deterministic and independently owns output arrays and metadata', () => {
    const input = [{ background: { style: 'x' } }, [{ fa: [1, 9], t: '#123456\n#987654' }, 'A\nB', 'A\nB']];
    const baseline = structuredClone(input);
    const first = deserializeKleSerializedData(input);
    expect(deserializeKleSerializedData(input)).toEqual(first);
    first.keys[0].labels[0] = 'changed';
    first.keys[0].sizes[0] = 8;
    (first.metadata.background as { style: string }).style = 'changed';
    expect(first.keys[1].labels[0]).toBe('A');
    expect(input).toEqual(baseline);
    expect(deserializeKleSerializedData(input)).toEqual(deserializeKleSerializedData(baseline));
  });
});

// This is an invalid typed input, not an alternative representation of an absent size.
it('rejects the minimized oracle null-font anomaly without losing it silently', () => {
  const fixture = JSON.parse(rawFixtures) as { rejectedTypeProbe: { input: unknown; oracle: { keys: { sizes: unknown[] }[] } } };
  expect(fixture.rejectedTypeProbe.oracle.keys[0].sizes[0]).toEqual({});
  expect(() => deserializeKleSerializedData(fixture.rejectedTypeProbe.input)).toThrow(TypeError);
});

it.each(['__proto__', 'constructor', 'prototype'])('ignores %s in metadata and row properties', (name) => {
  const field = JSON.stringify(name);
  const input: unknown = JSON.parse(`[{${field}:{"polluted":true}},[{${field}:{"prototype":{"polluted":true}}},"A"]]`);
  const prototypes = [Object.prototype, Array.prototype, Function.prototype];
  const before = prototypes.map(value => Object.getOwnPropertyDescriptors(value));
  const result = deserializeKleSerializedData(input);
  const after = prototypes.map(value => Object.getOwnPropertyDescriptors(value));
  // Compare descriptor identity and attributes; do not recursively traverse native prototypes.
  after.forEach((descriptors, index) => {
    expect(Reflect.ownKeys(descriptors)).toEqual(Reflect.ownKeys(before[index]));
    for (const key of Reflect.ownKeys(descriptors)) {
      const previous = Reflect.get(before[index], key) as PropertyDescriptor;
      const current = Reflect.get(descriptors, key) as PropertyDescriptor;
      for (const field of ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'] as const) {
        expect(current[field]).toBe(previous[field]);
      }
    }
  });
  expect(result).toEqual(deserializeKleSerializedData([{}, ['A']]));
});

describe('review regressions: malformed numeric values and containers', () => {
  const numericProperties = ['r', 'rx', 'ry', 'a', 'x', 'y', 'w', 'h', 'x2', 'y2', 'w2', 'h2', 'f', 'f2'];
  it.each(numericProperties.flatMap(property => [NaN, Infinity, -Infinity].map(value => ({ property, value }))))(
    'rejects $property = $value before truthy filtering', ({ property, value }) => {
      expect(() => deserializeKleSerializedData([[{ [property]: value }, 'A']])).toThrow(TypeError);
    },
  );
  it.each([NaN, Infinity, -Infinity])('rejects non-finite font size %s', (value) => {
    expect(() => deserializeKleSerializedData([[{ fa: [value] }, 'A']])).toThrow(TypeError);
  });
  it.each([
    { name: 'top level', input: Array(1) },
    { name: 'row', input: [Array(1)] },
    { name: 'font array', input: [[{ fa: Array(1) }, 'A']] },
  ])('rejects a hole in $name', ({ input }) => {
    expect(() => deserializeKleSerializedData(input)).toThrow(TypeError);
  });
  it.each([
    { name: 'relative offset', input: [[{ x: Number.MAX_VALUE }, { x: Number.MAX_VALUE }, 'A']] },
    { name: 'key advance', input: [[{ x: Number.MAX_VALUE, w: Number.MAX_VALUE }, 'A', 'B']] },
  ])('rejects cursor overflow from $name', ({ input }) => {
    expect(() => deserializeKleSerializedData(input)).toThrow(TypeError);
  });
});

it('keeps metadata switch defaults separate from the complete key-level switch state', () => {
  const output = deserializeKleSerializedData([
    { switchMount: 'cherry', switchBrand: 'Default brand', switchType: 'Default type' },
    ['A', { sm: 'alps', sb: 'Key brand' }, 'B', { sm: '', sb: '', st: 'Key type' }, 'C'],
  ]);
  expect(output.metadata).toMatchObject({ switchMount: 'cherry', switchBrand: 'Default brand', switchType: 'Default type' });
  expect(output.keys.map(({ switchMount, switchBrand, switchType }) => [switchMount, switchBrand, switchType])).toEqual([
    ['', '', ''], ['alps', 'Key brand', ''], ['alps', 'Key brand', 'Key type'],
  ]);
});

it('shares no mutable legend arrays or metadata between keys and invocations', () => {
  const input = [{ background: { style: 'background' } }, [{ fa: [1, 9], t: '#123456\n#987654' }, 'A\nB', 'A\nB']];
  const first = deserializeKleSerializedData(input);
  const second = deserializeKleSerializedData(input);
  for (const field of ['labels', 'colors', 'sizes'] as const) {
    expect(first.keys[0][field]).not.toBe(first.keys[1][field]);
    expect(first.keys[0][field]).not.toBe(second.keys[0][field]);
  }
  expect(first.metadata).not.toBe(second.metadata);
  expect(first.metadata.background).not.toBe(second.metadata.background);
  first.keys[0].colors[6] = 'changed';
  (first.metadata.background as { style: string }).style = 'changed';
  expect(second).toEqual(deserializeKleSerializedData(input));
});
